---
title: Chapter 4 · Escaping React: refs and imperative interop
track: React
date: 2026-12-01
summary: Autoplay on scroll, focus on open, a measured comment sheet and the end of forwardRef — what a ref really is, when the DOM node exists, ref as a prop and ref cleanups in React 19, useImperativeHandle, Fragment refs, useLayoutEffect with ResizeObserver, IntersectionObserver, portals and wrapping imperative libraries safely.
---

## In short

React draws the UI from state, but some things can't be drawn: focusing an input, playing a video, measuring a box, or driving a third-party player. **Refs** are React's official escape hatch. A ref is a box that React carries between renders but **doesn't watch**. This chapter covers when the box holds a DOM node, how React 19 made refs a plain prop, how to expose a small command API instead of raw nodes, how to measure without flicker, how to render outside the parent with portals, and how to wrap imperative libraries so they survive Strict Mode.

## The crisis

**Month 5. A Tuesday. About 50,000 users.**

It's 9:10 a.m. in the Pune office. Ishaan drops a rival app on your desk like evidence: every clip starts the instant it lands on screen and stops when it leaves.

Ishaan Kapoor (CEO) wants the feed to feel like TV: "Videos play when you scroll to them and pause when you scroll away. Like every other app on Kunal's phone. We launch Anushka's Drop preview reels on Friday."

PulseStream plays video through **ClipKit**, a third-party player with an imperative API: `createPlayer(container)`, `play()`, `pause()`, `seek()`, `destroy()`. React can't render a ClipKit player as JSX. Somebody has to *command* it.

**Wednesday 16:40.** Mihir Agarwal's first version is on the staging environment. It listens to `scroll` on `window`, runs `document.querySelectorAll(".clip")`, and calls `getBoundingClientRect()` on 60 videos for every scroll event. It also calls `createPlayer(...)` directly in the component body, so **every render creates a new player**. After ten minutes of scrolling on Tejas's test phone, the tab holds **212** ClipKit instances, uses about **900 MB** of memory, and plays **three** soundtracks at once.

**Thursday 10:15.** A second ticket: "Focus the message box when chat opens." Mihir writes:

```tsx
function openChat() {
  setIsChatOpen(true);
  document.getElementById("chat-input")!.focus();
}
```

In the 10% rollout, the error tracker logs **1,840** `TypeError: Cannot read properties of null (reading 'focus')` in the first hour. Every single open fails.

**Thursday 15:30.** On phones, the comment sheet slides up over the bottom of the video, so the video area must shrink by the sheet's height. Mihir measures the sheet in `useEffect`. Avni Chaturvedi (product designer) records the screen in slow motion: for **one frame**, the sheet covers the Drop's price tag, then the video jumps. "It looks broken," she says. "Because for 16 milliseconds, it is."

**Thursday 18:00.** Tejas Iyengar reviews Avni's design-system pull request. All **31** components are wrapped in `forwardRef`, each with a `displayName` line and generic-type gymnastics: about **400 lines** of boilerplate whose only job is to pass a ref through.

> **Mihir:** "Do we really have to wrap every component like this?"
>
> **Tejas:** "Not since React 19. But that's the least of today's problems."

**Friday, 09:00.** You gather the four of them.

> **You:** "Every one of these bugs is the same mistake: reaching around React instead of through it. React owns the DOM. It creates nodes during **commit**, and it can replace them at any time. `getElementById` before commit finds nothing. A player created during render is created again on every render. A measurement after paint is one frame late."
>
> **Avni:** "So we stop touching the DOM?"
>
> **You:** "No. We touch it the way React expects: through **refs**, at the right moment, and we always clean up. React gives us an escape hatch. We just have to use the door instead of the window."

## How it works in plain English

### 1. A ref is a box React doesn't watch

**In plain English:** a ref keeps something between renders without React caring what's in it. Change it as often as you like; the screen never notices.

**The everyday analogy:** in [Chapter 3](#react-state), each render was a **photograph**: state frozen for that moment. A ref is different. It's a **pocket notebook** you carry from photograph to photograph. You can write in it any time, and the next photo sees what you wrote. But writing in it **never takes a new photo**: React doesn't re-render when a ref changes. Where the analogy breaks: the notebook belongs to one component instance; remount it, or change its `key`, and you get a blank one.

```tsx
const toastTimer = useRef<number | null>(null); // { current: null }, the same object every render

function showToast() {
  toastTimer.current = window.setTimeout(hideToast, 3000); // change it freely: no re-render
}
```

`useRef(initial)` returns a plain object `{ current: initial }`. React hands back **the same object** on every render. Conceptually it's `useState({ current: initial })[0]` with the setter thrown away.

Here's the difference across two renders:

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
| Changing it re-renders | No | Yes |
| How you change it | Assign `ref.current` | Call the set function |
| Read during render | No (except lazy initialisation) | Yes |
| Good for | Timer IDs, DOM nodes, library instances, in-flight flags | Anything shown on screen |

> **Aha!** If the value appears on screen, it's **state**. If it only helps your code do its job (an ID, a node, an instance), it's a **ref**.

**A real-life worked example: the like count that lagged.** Mihir keeps a reel's likes in `likesRef` "to save renders". Kunal taps three times: the ref goes to 3, the screen still says **0**. Eight seconds later a chat message causes a render and the count jumps to **3**. In state, every tap shows at once.

> **Boundary check:** a ref is local, mutable and invisible. It isn't shared between instances, doesn't survive a remount or reload, and never triggers a render.

**Edge cases and exceptions:**

- **`useRef(expensive())` runs `expensive()` on every render** and discards the result. Use lazy initialisation (section 2) for anything costly.
- **A `key` change resets the box.** Keying a player by `videoId` gives each video a fresh ref: usually what you want, occasionally why a timer ID "vanished".

### 2. Refs for values: timers, previous values, latest callbacks, instances

**In plain English:** any value your code must remember, but the viewer never sees, can live in a ref.

**The everyday analogy:** the restaurant's whiteboard shows diners the specials (state); the chef's notepad holds the oven timer (refs). Scribbling on the notepad never reprints the menu.

Four everyday uses:

**Timer and request IDs.** The chat "typing…" indicator clears its previous timer on every keystroke. The ID never appears on screen, so it lives in a ref (and the timer is cleared again on unmount):

```tsx
const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

function handleKeyDown() {
  sendTyping(true);
  if (typingTimer.current) clearTimeout(typingTimer.current);
  typingTimer.current = setTimeout(() => sendTyping(false), 2000);
}
```

**Previous values used in handlers.** Watch-time analytics should only report every 5 seconds of progress:

```tsx
const lastReported = useRef(0);

function handleTimeUpdate(seconds: number) {
  if (seconds - lastReported.current >= 5) {
    lastReported.current = seconds;
    trackWatchTime(videoId, seconds);
  }
}
```

If you need the previous value **to render something** (an up or down arrow), use the state pattern from [Chapter 3](#react-state), not a ref.

**A real-life worked example: the watch-time ticks.** `timeupdate` fires about four times a second. At 4.9 s nothing is sent; at 5.1 s a report goes and `lastReported` becomes 5.1. A minute's viewing sends about 12 calls, not 240, with zero re-renders.

**Edge cases and exceptions:**

- **Seeking backwards.** Kunal scrubs from 60 s back to 10 s; `10 - 60` is negative, so nothing reports until 65 s. Reset the ref when `seconds < lastReported.current`.
- **Child layout effects run before the parent's**, so a child calling the "latest callback" ref in its own layout effect still sees the previous callback.

**Latest callback.** A subscription set up once must call the **newest** `onTick` prop, not the one from the first render. The classic pattern updates a ref after every render:

```tsx
const onTickRef = useRef(onTick);
useLayoutEffect(() => {
  onTickRef.current = onTick; // updated after render, never during it
});
```

For effects, React 19.2 made this official: **`useEffectEvent`** creates a function that always sees the latest props without being a dependency. [Chapter 5](#react-effects) covers it; this chapter's production code uses it.

**Instances.** A library object, an `AbortController`, a `WebSocket`: things you create once and talk to.

> **Boundary check:** a value ref is only as fresh as your last write. Anything derived from props or state belongs in render, not in a ref you must remember to update.

**The golden rule: don't read or write `ref.current` during render.** Rendering must be pure. React may render a component several times before committing, or throw a render away (concurrent rendering, Strict Mode). A ref written during a discarded render leaks into the real one, and a ref read during render produces UI that won't update when the ref changes:

```tsx
function ViewCounter() {
  const renders = useRef(0);
  renders.current += 1;                         // ❌ write during render
  return <p>Rendered {renders.current} times</p>; // ❌ read during render
}
```

Read and write refs in **event handlers and effects**. The one exception is **lazy initialisation**, which React's docs explicitly allow because it behaves the same however many times it runs:

```tsx
const tracker = useRef<WatchTimeTracker | null>(null);
if (tracker.current === null) {
  tracker.current = new WatchTimeTracker(videoId); // ✅ created once, pure, no DOM
}
```

> **Watch out!** The compiler-powered rules in `eslint-plugin-react-hooks` v6 flag many ref reads during render, and React Compiler skips components that break the Rules of React. Treat those warnings as bugs.

### 3. DOM refs: when does the node exist?

**In plain English:** a DOM ref holds the real browser element React created, so you can do what JSX can't, like focusing it. It only exists once React has built it.

**The everyday analogy:** a hotel key card: none before check-in, dead after check-out. Where the analogy breaks: React can quietly move you to a new room; change the element's type or `key` and the ref points at a new node.

Pass a ref object to a JSX element's `ref` attribute, and React puts the DOM node into `ref.current`:

```tsx
const inputRef = useRef<HTMLTextAreaElement>(null);
return <textarea ref={inputRef} />;
```

The important question is **when**:

```mermaid
flowchart LR
  R["Render<br/>your function runs<br/>ref.current still null on mount"] --> C["Commit<br/>React creates DOM nodes<br/>and sets ref.current"]
  C --> L["Layout effects<br/>measure here"]
  L --> P["Browser paints"]
  P --> E["Effects<br/>focus, play, subscribe"]
  E -.->|"on unmount"| U["Cleanups run<br/>ref.current back to null"]
```

On the first render, the node doesn't exist yet: your function is still deciding what to create. React sets `ref.current` during **commit**, then runs layout effects, the browser paints, and then effects run. That's Mihir's chat bug: `setIsChatOpen(true)` only **queued** a render, so on the next line the input hadn't been created. The fixes come in section 10.

**A real-life worked example: Thursday's 1,840 errors, step by step.** The click handler calls `setIsChatOpen(true)` (queued), then `getElementById("chat-input")` in the same tick: `null`, and `.focus()` throws. Only after the handler returns does React render and commit the textarea. Chapter 1's [trigger, render, commit](#react-how-it-works/h-5-trigger-render-commit-the-three-steps-of-every-update) fixes that order.

In TypeScript, `useRef<HTMLTextAreaElement>(null)` gives a `RefObject` whose `current` is `HTMLTextAreaElement | null`. Always handle `null`: the node is missing before mount, after unmount, and while conditionally hidden.

> **Boundary check:** a DOM ref says which node React committed last, not that it's visible or focusable. Inside a `display: none` parent it exists, measures zero and refuses focus.

**Edge cases and exceptions:**

- **Inside a Suspense boundary**, the ref stays `null` while the fallback shows.
- **Two elements sharing one object ref:** the last one committed wins, silently. Use a callback ref with a `Map` (section 5).

> **Mini-challenge:** Mihir's second attempt puts `useEffect(() => { inputRef.current?.focus(); }, [])` in the page component, which renders `{isChatOpen && <ChatPanel />}` and passes `inputRef` down. Chat opens; focus doesn't move. Why?

<details><summary>Answer</summary>

An effect with `[]` runs once, when the **page** mounts. At that moment chat was closed, the input didn't exist and `inputRef.current` was `null`. Opening chat later doesn't re-run it. Focus where the input's lifetime begins: an effect inside `ChatPanel` (which mounts when chat opens), a callback ref, or `flushSync` in the click handler.

</details>

### 4. `ref` as a prop: goodbye `forwardRef`

**In plain English:** parents often need the real element inside your component, say to focus an input. React 19 lets them pass a ref like any other prop.

**The everyday analogy:** the old block of flats needed a porter to carry each parcel upstairs (`forwardRef`); React 19 put a letterbox on every door.

Before React 19, a function component **couldn't receive** a `ref` prop. React stripped it off, so design systems wrapped everything in `forwardRef`:

```tsx
// Before React 19
export const ChatInput = forwardRef<HTMLTextAreaElement, ChatInputProps>(function ChatInput(props, ref) {
  return <textarea ref={ref} {...props} />;
});
ChatInput.displayName = "ChatInput";
```

**React 19** made `ref` a regular prop for function components:

```tsx
// React 19
type ChatInputProps = ComponentProps<"textarea">; // includes ref

export function ChatInput({ ref, ...props }: ChatInputProps) {
  return <textarea ref={ref} {...props} />;
}
```

What changed for Avni's 31 components:

- **No wrapper, no `displayName`.** The component is a plain function again.
- **Generic components work.** `forwardRef` lost generic type parameters, which forced casts in components like `Select<T>`. A plain function keeps them.
- **Wrappers pass refs automatically.** Because `ref` is now in `props`, a higher-order component that spreads its props passes the ref along.
- `forwardRef` **still works** in React 19, and React has said it will be deprecated in a future version. Check the React 19 upgrade guide on react.dev for the codemod.
- **Class components** are unchanged: a ref to a class component still gives you the instance.

> **Legacy vs modern:** String refs (`ref="input"` with `this.refs.input`) and `ReactDOM.findDOMNode` are gone in React 19. If an old PulseBoard admin screen still uses them, it's on the migration list in [Chapter 17](#react-architecture).

**A real-life worked example: Avni's pull request, round two.** The codemod rewrites all 31 components: about 400 lines of wrapper vanish, `Select<T>` loses its casts, and callers change nothing.

> **Boundary check:** a library that still supports React 18 consumers must keep `forwardRef`, because React 18 strips `ref` from props.

**Edge cases and exceptions:**

- **A wrapper that spreads `{...props}` now forwards `ref` too**, possibly onto the wrong element (an outer `div`). Destructure `ref` and place it deliberately.
- **TypeScript:** `ComponentProps<"textarea">` includes `ref`; `ComponentPropsWithoutRef` doesn't.

### 5. Callback refs and ref cleanup functions

**In plain English:** you give React a function; it's called when the element appears, and whatever it returns is called when the element goes.

**The everyday analogy:** a cloakroom: coat in, ticket out (attach); ticket back, coat out (cleanup).

Instead of an object, `ref` can take a **function**. React calls it with the DOM node when the node is attached. Since **React 19**, the function can **return a cleanup**, which React calls when the node is detached:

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

This solves a problem object refs can't: a **list of refs**. You can't call `useRef` in a loop, but one `useRef(new Map())` plus a callback ref per item gives you "scroll to the comment being replied to" with `commentNodes.current.get(id)?.scrollIntoView()`.

Details worth knowing:

- **Before React 19** there was no cleanup; React called the callback again with `null` on detach. If your callback returns a cleanup, React 19 skips that `null` call. The parameter type still includes `null`, so keep the guard.
- **Don't return values by accident.** `ref={(node) => (current = node)}` returns the node, and React 19's TypeScript types reject it. Use a block body: `ref={(node) => { current = node; }}`.
- **Inline callbacks are new functions every render.** When the function changes, React runs the old cleanup and calls the new callback. That's correct but wasteful if the callback creates observers. Stabilise it with `useCallback`, or let React Compiler memoise it.
- **Callback refs combine refs.** A component that needs its own ref *and* the caller's needs a merged ref; the production code includes a small `mergeRefs`.

**A real-life worked example: scroll to the comment being answered.** 200 comments are mounted, so the `Map` holds 200 nodes. Kunal taps Reply on comment 4812 and `get(4812)?.scrollIntoView()` centres it. A moderator deletes comment 4790; its cleanup runs and the `Map` drops to 199. No leak, however long the Drop runs.

> **Boundary check:** the `Map` holds only **mounted** nodes. Once [Chapter 11](#react-performance) virtualises the list, off-screen comments return `undefined`; scroll by index through the virtualiser.

**Edge cases and exceptions:**

- **Strict Mode runs ref callbacks twice on mount in development** (attach, cleanup, attach). A cleanup that doesn't undo the attach shows up as a doubled entry.
- **Index keys** reattach nodes on every reorder. Key by `comment.id`.

### 6. `useImperativeHandle`: expose commands, not internals

**In plain English:** when a parent must tell a child to *do* something, the child hands over a short list of commands instead of its insides.

**The everyday analogy:** a hotel TV comes with a remote, not a screwdriver and the back panel.

Feed code needs to play and pause videos. The lazy option is to hand it the raw ClipKit player or the container `div`. Then every caller can call any of ClipKit's 40 methods, and swapping vendors means touching every caller.

`useImperativeHandle` lets a component decide **exactly** what its ref exposes:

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

The parent gets a small, typed remote control. The methods read `playerRef` **when called** (in handlers or effects), never during render.

Use it for **commands**: play, pause, seek, focus, scroll to item. Don't use it for anything you can express as a **prop**. `isOpen={true}` beats `modalRef.current.open()`, because props flow through React's rendering and imperative calls don't.

**A real-life worked example: the vendor spike (illustrative).** In year 2, PulseStream trials a second video vendor. Thirty-seven call sites use `VideoPlayerHandle`, so the spike edits **one** file and zero callers.

> **Boundary check:** a handle is `null` before commit and after unmount, so every call is `ref.current?.play()`. A handle with `[]` dependencies that reads a prop directly reads the first render's value forever.

**Edge cases and exceptions:**

- **Commands before the instance is ready**, like `seek(30)` before `load` finishes: queue them in the child, or return a promise.

### 7. Fragment refs: a group of children, no wrapper `div`

**In plain English:** a Fragment ref acts on a group of siblings (observe them, focus the first) without a wrapper element that would upset your layout.

**The everyday analogy:** a teacher counts the class on the playground without making them line up first. Where the analogy breaks: only the children in the playground count; a Fragment ref acts on its top-level DOM children, not everything nested inside.

To track impressions (did a viewer actually see the "Upcoming Drops" row?), you need an IntersectionObserver on the row's cards. The old way was a wrapper `div` just to hold a ref, which breaks CSS grid and flex layouts that expect the cards as direct children.

**React 19.3** made **Fragment refs** stable. A `ref` on `<Fragment>` gives you a **FragmentInstance**, an object that acts on the fragment's DOM children without adding a node. Shape only; check react.dev's `Fragment` reference for the exact methods:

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

The FragmentInstance also offers event listeners, focus helpers and rectangle queries over its children. Note that the `<>` shorthand can't take a ref (or a key); write `<Fragment>`.

**A real-life worked example: the "Upcoming Drops" grid.** Eight cards, four columns. With a wrapper `div`, the grid sees one child and stacks everything in column one. `SeenTracker` keeps eight grid children and observes all eight.

> **Boundary check:** `onSeen` fires every time a card enters view, so impressions need a "seen already" guard. Fragment refs are new in 19.3; check react.dev for the exact methods.

**Edge cases and exceptions:**

- **The inline ref callback is new every render**, so the observer is torn down and rebuilt each time `SeenTracker` renders. Stabilise it with `useCallback` or React Compiler if the row re-renders often.

### 8. Measuring without flicker: `useLayoutEffect` and ResizeObserver

**In plain English:** `useLayoutEffect` runs in the gap between "React changed the page" and "the screen shows it", so you can measure and adjust unseen.

**The everyday analogy:** the theatre crew moves the scenery while the curtain is down; `useEffect` moves it with the audience watching. Where the analogy breaks: the curtain is down for one frame, about 16 ms at 60 Hz, so heavy work delays the show.

Mihir's comment sheet measured itself in `useEffect`. Effects usually run **after the browser paints**, so the viewer saw one frame with the wrong layout:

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

`useLayoutEffect` has the same signature as `useEffect`, but runs **after React updates the DOM and before the browser paints**. If you set state inside it, React re-renders **synchronously**, still before paint. The viewer only ever sees the corrected layout.

The costs:

- **It blocks painting.** Keep it to reading layout and setting state. Fetching or heavy work belongs in `useEffect`.
- **It doesn't run on the server.** Server HTML can't contain the measurement. Older React versions printed a warning when such a component rendered on the server; check react.dev's `useLayoutEffect` page for your version. Either way, design a sensible first paint, or render the measured part only on the client ([Chapter 12](#react-server-components)).

A layout effect measures **once per commit**. Sizes also change *between* renders: the viewer drags the sheet, the keyboard opens, a font loads. **ResizeObserver** reports those changes; you observe the element in the layout effect and disconnect in cleanup.

> **Watch out!** If a ResizeObserver callback changes the size of the element it observes, the browser can report "ResizeObserver loop completed with undelivered notifications". Observe one element and resize a **different** one.

**A real-life worked example: Avni's recording (illustrative pixels).** Viewport 800 px, sheet 320 px.

| Frame | `useEffect` | `useLayoutEffect` |
|---|---|---|
| 1 | Video 800 px; sheet hides the price | Video 480 px |
| 2 | Video 480 px | Video 480 px |

> **Boundary check:** it fixes the first frame only, and costs paint time: a 40 ms measure-and-re-render makes that frame 40 ms late. Measure, set state, get out.

**Edge cases and exceptions:**

- **A `display: none` parent** (a closed drawer) measures 0; ResizeObserver re-measures when it opens.
- **Late web fonts** change text height after you measure; ResizeObserver catches that too.

> 🔗 **Deep dive:** where it sits among the effect hooks: [Ch 5 · useLayoutEffect and useInsertionEffect, briefly](#react-effects/h-10-uselayouteffect-and-useinsertioneffect-briefly).

> **Aha!** Ask CSS first. Flexbox, grid, `dvh` units and container queries solve most layout problems with zero JavaScript. PulseStream measures the sheet only because the viewer can drag it to any height.

### 9. IntersectionObserver: autoplay on scroll, done right

**In plain English:** the browser tells you when an element enters or leaves view, instead of you checking positions on every scroll.

**The everyday analogy:** a lifeguard told "shout when anyone crosses the rope" instead of measuring every swimmer every second. Where the analogy breaks: callbacks arrive asynchronously, a moment after the crossing.

Mihir's scroll handler asked "where is every video?" sixty times per scroll event, and each `getBoundingClientRect()` can force the browser to recalculate layout. **IntersectionObserver** turns the question around: the browser tells you when an element **crosses a visibility threshold**, without forcing layout.

```tsx
const observer = new IntersectionObserver(
  (entries) => { /* entry.intersectionRatio: how much is visible, 0 to 1 */ },
  { threshold: [0, 0.6], rootMargin: "0px" },
);
observer.observe(element);
// cleanup: observer.disconnect()
```

Rules for video autoplay on the web:

- **Autoplay muted.** Browsers generally allow muted autoplay and often block autoplay with sound. `play()` returns a promise that **rejects** (often with `NotAllowedError`) when blocked, so always catch it.
- **Play inline on iPhones** with the `playsinline` attribute (ClipKit's `playsInline` option).
- **Respect `prefers-reduced-motion`.** If the viewer asked for less motion, don't autoplay.
- **Pick a threshold** such as 60%, so in a full-height feed only one video qualifies at a time.
- **For long feeds, share one observer** across all items rather than one per video. [Chapter 6](#react-custom-hooks) builds `useIntersectionObserver`.

**A real-life worked example (illustrative rates).** A fast flick fires about 60 scroll events a second; measuring 60 videos each time is about 3,600 rectangle reads a second. The Friday version gets a few callbacks a second, one per video crossing 0% or 60%, and no layout reads.

> **Boundary check:** "visible" means "inside the root's box", not "seen". A video 70% covered by the comment sheet still counts as visible, and a hidden tab isn't noticed: pause on `visibilitychange` too.

**Edge cases and exceptions:**

- **A video taller than the viewport may never reach 60%.** The ratio is against the element's own height: a clip 1.8 screens tall tops out near 55%. Lower the threshold for tall items.
- **Two short clips can both pass 60%.** Track the current video in one place and pause the previous one.
- **The callback fires once straight after `observe()`** with the starting state; that isn't a scroll.

> 🔗 **Deep dive:** the shared observer is built in [Ch 6 · useIntersectionObserver: infinite scroll and autoplay](#react-custom-hooks/h-7-useintersectionobserver-infinite-scroll-and-autoplay).

### 10. Focus management and accessibility

**In plain English:** focus is where the keyboard points. Moving it at the right moment helps; at the wrong one, it loses people.

**The everyday analogy:** a cinema usher lights the way to your seat, and back to the door you came in by.

Moving focus is the most common reason to touch the DOM, and the most common source of accessibility bugs. The element must **exist** before you can focus it, so there are three correct places:

1. **An effect in the component that renders the input**, on mount. If the chat panel is only mounted while open, "on mount" means "when the viewer opened chat". This is what the production code does.
2. **A callback ref**, which runs the moment the node is attached.
3. **`flushSync`**, when focus must move in the same handler that changed state:

```tsx
import { flushSync } from "react-dom";

function openChat() {
  flushSync(() => setIsChatOpen(true)); // React renders and commits right now
  inputRef.current?.focus();            // the input exists
}
```

`flushSync` forces a synchronous render and hurts performance if overused; one call in a click handler is fine.

The accessibility rules ([Chapter 13](#react-a11y-design-system) goes deeper):

- **Move focus only in response to a user action.** Opening chat: yes. Page load: no. Stealing focus disorients screen-reader users, and on phones focusing an input pops up the keyboard.
- **Return focus when you close something.** Closing a dialog should put focus back on the button that opened it.
- **Use `focus({ preventScroll: true })`** when the page shouldn't jump.
- **Keep focus visible.** Style `:focus-visible`; never remove outlines without a replacement.

**A real-life worked example: Kunal opens chat.** He taps **Chat**, `ChatPanel` mounts and focuses the textarea, and he types "size 9?" without another tap. Closing returns focus to **Chat**, so a keyboard user's next Tab continues from there.

> **Boundary check:** `focus()` fails silently on hidden, disabled or `inert` elements. On iOS Safari the keyboard typically opens only if focus happens inside the tap's own handler, one real reason to pick `flushSync` over an effect. Test on a device.

**Edge cases and exceptions:**

- **The trigger is gone** when you return focus (the comment was deleted): focus falls to `body`. Fall back to a stable landmark such as the list heading.
- **`flushSync` during render or in a layout effect** can't flush; React warns. Keep it in event handlers.

### 11. Portals: render somewhere else, behave as if you didn't

**In plain English:** a portal places a component's elements elsewhere in the page, usually at the end of `body`, while React still treats them as part of the same family.

**The everyday analogy:** a patient moved to a ward on another floor stays on the same consultant's list. Where the analogy breaks: the floor plan (DOM) and the list (React tree) disagree, and Tab order and `contains()` read only the floor plan.

A size-guide modal opened from a product card has a CSS problem. The card has `overflow: hidden` and a `transform`, which clip the modal and trap its `z-index`. The modal needs to be in the DOM **outside** the card.

`createPortal(children, domNode)` from `react-dom` renders children into a different DOM node, while keeping them in the **same place in the React tree**:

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

Because the modal is still a **React** child of `ProductCard`:

- **Context flows through.** The modal sees the same theme, language and cart contexts.
- **Events bubble through the React tree, not the DOM tree.** A click inside the modal bubbles to `ProductCard`'s `onClick`, which navigates to the product page. Fix it by stopping propagation at the modal's root, or better, by rendering the modal outside the clickable card.
- **"Click outside" checks need care.** `cardElement.contains(event.target)` is false for portal content, though React treats it as inside.

> **Boundary check:** a portal moves DOM, not ownership: error boundaries, Suspense and context above the card still apply. It needs its target node, so render portals on the client.

**Edge cases and exceptions:**

- **Tab order follows the DOM**, so portal content comes after the footer unless you move focus in (the production `Modal` does) and mark the rest `inert`.
- **Every React event bubbles through the React tree**, not just clicks. Stopping `click` doesn't stop `keydown`.

> **Mini-challenge:** A product card opens the product page when it gets an Enter `keydown`. The production `Modal` is open inside it with a "Notify me" email field. Kunal types his email and presses Enter. What happens?

<details><summary>Answer</summary>

The keydown bubbles through the **React** tree to the card, which navigates away mid-form. The `Modal` stops `click` at its root, not `keydown`. Stop that too, or render the modal outside the interactive card.

</details>

> **Aha!** The browser now has native tools for some of this. A `<dialog>` opened with `showModal()` sits in the **top layer** (above everything, no `z-index` wars), makes the rest of the page inert and closes on Escape. The `popover` attribute does similar work for menus and tooltips. Check browser support for your audience; a portal still gives you full control.

### 12. Integrating imperative libraries: the recipe

**In plain English:** libraries built to be commanded work in React if you give them their own space and clean up after them.

**The everyday analogy:** React is the landlord; ClipKit rents one flat. The landlord never enters the flat, and the tenant hands back the keys and leaves it empty.

ClipKit, ChartKit, maps, rich-text editors: all want a DOM node and expect you to call methods on them. They work fine in React if you follow one recipe:

1. **Give the library an empty container that React never renders children into.** React owns everything it renders; the library owns everything inside its container. Never share.
2. **Create the instance in an effect**, after the container exists, and keep it in a ref. Never during render.
3. **Destroy it in the effect's cleanup**: unsubscribe events, disconnect observers, call `destroy()`.
4. **Sync props with separate effects, one concern each:** `[src]` calls `load`, `[muted]` calls `setMuted`. Recreate the instance only when a constructor-only option changes, or key the wrapper.
5. **Route library events through `useEffectEvent`**, so handlers see the latest props without re-subscribing.
6. **Expose a small handle** with `useImperativeHandle` if parents need commands.

Strict Mode tests the recipe for you. In development, React runs every effect **setup, then cleanup, then setup again**:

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

> **Try this yourself:** Add `console.log("create")` and `console.log("destroy")` to the player effect, open the page in development, and you'll see create, destroy, create. Delete the cleanup and you'll see two players. Build for production and you'll see one create.

If your cleanup is missing, you'll see two players in development. That's not Strict Mode being annoying; it's a preview of the leak you'd get in production every time a viewer navigates away and back.

**A real-life worked example: counting players.** With the recipe, a viewer who opens 30 watch pages in an hour has **one** live player at a time. Without cleanup, all 30 stay alive with their audio buffers. [Ch 5 · Strict Mode's double run is a feature](#react-effects/h-9-strict-mode-s-double-run-is-a-feature) explains the dev double run.

> **Boundary check:** the recipe assumes creation is synchronous. With `await import("clipkit")` or an `init()` promise, cleanup can run before the instance exists, and the late instance is never destroyed.

**Edge cases and exceptions:**

- **Async creation:** set `cancelled = true` in cleanup, and destroy the instance as soon as it resolves if `cancelled`.
- **A container hidden at creation** gives the library zero size; call `resize()` when it shows, as the ChartKit wrapper does.

For server rendering, remember effects never run on the server, and a library that touches `window` when **imported** must be loaded on the client only, with a dynamic `import()` ([Chapter 12](#react-server-components)).

### 13. The anti-patterns: reaching around React

**In plain English:** every row is one mistake in a different costume: changing something React owns without telling React.

**The everyday analogy:** a diner who walks into the kitchen to adjust their own order, just before the chef plates the original on top.

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| Refs to bypass state (`isPlayingRef` drives the play icon) | Changing a ref doesn't re-render; the UI goes stale | State for anything on screen |
| `document.querySelector` or `getElementById` | Breaks with two instances, races the commit, ignores portals | A ref on the element |
| Mutating DOM React renders (`innerHTML`, `appendChild`, `remove`) | React's picture of the DOM diverges; later updates crash with errors such as "Failed to execute 'removeChild' on 'Node'" | Change state; let the library own only its empty container |
| Setting attributes React also sets | The next render overwrites your change | Make it a prop |
| Layout reads in render or scroll handlers | Forced layout on every frame | Layout effects, ResizeObserver, IntersectionObserver |
| `useImperativeHandle` for everything | Logic hides from React's data flow and from tests | Props for state, handles only for commands |

**A real-life worked example:** Mihir's Wednesday diff hit three rows at once: `querySelectorAll(".clip")`, `createPlayer` in the component body, and `getBoundingClientRect()` in a scroll handler.

> **Boundary check:** writing `style.height` on an element React never styles, as `ChatInput` does, is safe. The rule covers what React itself renders.

### 14. How Angular and Vue do it

**In plain English:** every framework offers a sanctioned handle to the real element, available after it's built.

**The everyday analogy:** three hotel chains, three key cards, one rule: card at check-in, back at check-out.

| Need | React | Angular | Vue |
|---|---|---|---|
| Reference an element | `useRef` with a `ref` prop | `viewChild()` signal query or `@ViewChild` with `ElementRef` | `useTemplateRef()` (Vue 3.5) or a `ref` attribute |
| When it's ready | After commit: layout effects, effects, ref callbacks | After view init: `ngAfterViewInit`, `afterNextRender` | `onMounted` |
| Expose methods to a parent | `useImperativeHandle` | Public methods on the child component class | `defineExpose` |
| Render elsewhere | `createPortal` | CDK Portal and Overlay | The built-in `Teleport` component |
| Raw DOM writes | Discouraged; refs at the edges | Discouraged; `Renderer2` | Discouraged |

The ideas are the same everywhere: the framework owns the DOM, you get a sanctioned handle after it's created, and you clean up what you start. Angular's render-hook APIs have changed across recent versions, so check the docs for yours. If you've done [the Angular track](#ng-story), `viewChild()` is the closest cousin of a React DOM ref.

**A real-life worked example: focusing chat.** React: an effect in `ChatPanel`. Angular: `afterNextRender` with `viewChild()`. Vue: `onMounted` with `useTemplateRef()`.

> **Boundary check:** the parallel holds for timing, not reactivity. Angular's signal queries update templates when the element appears; a React ref read in JSX never does.

## Trade-offs and anti-patterns

### Tool by tool

| Tool | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useRef` (value) | Remember without re-rendering | Timer IDs, instances, in-flight flags, latest callbacks | Anything shown on screen | No renders | Invisible to React; easy to misuse |
| DOM ref | Reach a real node | Focus, scroll, measure, media, library mounts | Changing content React renders | Direct and fast | Only valid after commit |
| `ref` as a prop | Pass refs into function components | Every component that wraps an element | Class components (still instance refs) | No `forwardRef`; generics work | Older libraries still use `forwardRef` |
| Callback ref with cleanup | Run code on attach and detach | Lists of refs, per-node observers, merging refs | A single simple ref | Precise lifecycle | Inline callbacks re-run when identity changes |
| `useImperativeHandle` | A small command API | Play, pause, seek, focus, scroll to item | Anything expressible as a prop | Encapsulated, typed | Imperative; harder to test |
| Fragment ref | Act on a group without a wrapper | Impressions, focus across grid children | When a wrapper element is harmless | No extra DOM | New in 19.3; smaller API |
| `useLayoutEffect` | Measure before paint | Sheets, tooltips, anything that would flicker | Fetching, subscriptions | No flicker | Blocks paint; no-op on the server |
| Portal | Render outside the parent's DOM | Modals, toasts, popovers escaping overflow or stacking | Inline content | Escapes CSS traps, keeps context | React-tree bubbling; accessibility is your job |
| Library wrapper | Reuse imperative libraries | Video, charts, maps, editors | When a good React-native library exists | Proven libraries | Lifecycle bugs if the recipe is skipped |

### Common mistakes

1. **Focusing or measuring right after `setState`.** The node isn't committed yet. Use an effect, a callback ref or `flushSync`.
2. **Creating library instances during render.** One instance per render, none destroyed.
3. **Missing cleanup**, then disabling Strict Mode to hide the double instance.
4. **Reading `ref.current` in JSX** and expecting the UI to update.
5. **`useEffect` for measurements that affect layout.** One wrong frame per change.
6. **Forgetting a portal's React-tree bubbling**, so clicks in a modal trigger the card behind it.
7. **Exposing the raw DOM node or library instance** when three methods would do.
8. **Autoplaying with sound**, or ignoring the rejected `play()` promise.
9. **Stealing focus** on page load, or never returning it after a dialog closes.

> **Legacy vs modern:**
>
> | Legacy | Modern (React 19.3) |
> |---|---|
> | String refs, `this.refs` | Removed in 19: object or callback refs |
> | `createRef()` in class components | `useRef` in function components (`createRef` is still fine in classes) |
> | `forwardRef` with `displayName` | `ref` as a regular prop |
> | `findDOMNode` | Removed in 19: put a ref on the element you need |
> | `componentDidMount` for DOM work | Ref callbacks, layout effects and effects |
> | Callback ref called with `null` on detach | Return a cleanup function |

### How to choose

Start with **props and state**. Reach for a ref only when you need something React can't express declaratively: focus, scroll, measure, media playback or a third-party instance. Then:

- a value that mustn't re-render → `useRef`;
- a DOM node → a `ref` prop (a callback ref for lists or attach/detach logic);
- a group of nodes without a wrapper → a Fragment ref;
- a command API for parents → `useImperativeHandle`;
- a measurement that affects layout → `useLayoutEffect` plus ResizeObserver;
- content that must escape its parent's CSS → a portal (or native `<dialog>`);
- an imperative library → the six-step recipe.

The same choices as a flowchart:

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

> **Mini-challenge:** Anushka wants chat that sticks to the newest message unless the viewer has scrolled up. Which tools do you need, and where does "at the bottom?" live?

<details><summary>Answer</summary>

A DOM ref on the list, read in `onScroll`; "pinned" is a **value ref**, since it changes constantly and isn't shown. A `useLayoutEffect` on the message count scrolls to the bottom before paint if pinned. A "New messages" button, once added, is **state**.

</details>

## The production code

PulseStream Web is still a **Vite + React 19.3 SPA**. **ClipKit** and **ChartKit** are made-up libraries; their type declarations are included so everything compiles under strict TypeScript.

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

One effect creates and destroys the player; separate effects sync each prop; a handle exposes three commands. ClipKit owns everything inside the container `div`.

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

Effects run child-first, so the player exists before this observer starts. The threshold means only the video that is at least 60% visible plays.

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

What happens as a viewer scrolls past a video:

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

The input accepts the caller's ref **and** needs its own for auto-growing, so it merges them with a callback ref that uses React 19 cleanups.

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

The panel is mounted only while chat is open, so focusing on mount is focusing **because the viewer asked**. The parent that unmounts it returns focus to the "Chat" button.

> **Mini-challenge:** Mihir deletes the `useMemo` in `ChatInput`: `const mergedRef = mergeRefs(innerRef, ref);`. Chat still works. What happens on every keystroke, and when does it hurt?

<details><summary>Answer</summary>

Each render makes a new callback ref, so React runs the old cleanup (refs set to `null`) and the new callback (set back) per keystroke. Harmless for object refs; costly once a caller passes a callback ref that creates an observer. Keep the `useMemo`, or let React Compiler memoise it.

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

The modal renders into `#modal-root`, a sibling of the app root, so it escapes every `overflow` and stacking context. While it's open, the app root is `inert` (not focusable, clickable or read by screen readers), which traps focus without a hand-written focus loop. On close, focus returns to whatever opened it.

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

Usage: `{isSizeGuideOpen && <Modal title="Size guide" onClose={() => setIsSizeGuideOpen(false)}>…</Modal>}`. This version supports one modal at a time; for stacked dialogs, use native `<dialog>` or a headless library such as React Aria ([Chapter 13](#react-a11y-design-system)).

### A ChartKit wrapper

The creator stats page (the seed of PulseBoard) uses **ChartKit**. Same recipe: create in an effect, recreate only when a constructor-only option changes, sync the rest, route events through `useEffectEvent`, resize with a ResizeObserver, destroy in cleanup.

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

- [ ] No `document.querySelector` or `getElementById` for React-rendered elements; lint for it in feature code.
- [ ] Refs are never read or written during render, except lazy initialisation; the `eslint-plugin-react-hooks` v6 recommended rules are on.
- [ ] Every imperative instance (player, chart, observer, listener) is created in an effect and **destroyed in its cleanup**. Strict Mode stays on in development.
- [ ] Libraries get an **empty container** React never renders into.
- [ ] Components expose **handles** (`VideoPlayerHandle`), not raw nodes or vendor instances.
- [ ] New components take `ref` as a prop; no new `forwardRef`. Ref callbacks use block bodies and return cleanups.
- [ ] Measurements that affect layout use `useLayoutEffect` plus ResizeObserver, and CSS was tried first.
- [ ] Autoplay is muted, inline, catches rejected `play()` promises and respects `prefers-reduced-motion`.
- [ ] Focus moves only after user actions and returns to the trigger on close; `:focus-visible` is styled.
- [ ] Modals render through a portal, mark the background `inert` and stop event propagation at their root.
- [ ] Charts and videos have text alternatives (`aria-label`, `figcaption`).
- [ ] Browser APIs that don't exist in jsdom (IntersectionObserver, ResizeObserver) are mocked in unit tests or covered in Playwright ([Chapter 14](#react-testing)).

## War stories

> **Production war story: "Strict Mode creates two players".** Month 5, the following week. Mihir's second version created ClipKit in an effect but had no cleanup. In development he saw two players stacked in one container, so he removed `<StrictMode>` from `main.tsx` to "fix" it. In production, every visit to a watch page leaked one player. Viewers who binge-watched for an hour carried 150 dead players and their audio buffers, and Kunal's mid-range phone started reloading the tab. Restoring Strict Mode and adding `player.destroy()` in cleanup fixed both. Lesson: the double mount was the **test**, not the bug.

> **Production war story: translation extensions versus React (a long-running public issue).** Browser translation features and some extensions rewrite text nodes in the page. React still holds references to the original nodes, so a later update can crash with "Failed to execute 'removeChild' on 'Node'". It's a well-known example of the rule in this chapter: **only React may change what React renders**. Teams reduce the damage with error boundaries around volatile areas, by wrapping dynamic text in its own elements, and with `translate="no"` on content that must not be rewritten (prices, usernames).

> **Production war story: the modal that bought the wrong thing (a common pattern).** A "quick view" modal is opened from inside a clickable product card and rendered through a portal. The DOM says the modal is in `body`; React says it's inside the card. Clicking "Add to wishlist" in the modal bubbles through the React tree to the card's `onClick`, which navigates away mid-action. Teams either render the modal outside the clickable element or stop propagation at the modal root, as PulseStream's `Modal` does.

## Interview corner

**Q: What's the difference between `useRef` and `useState`?**
Both persist across renders. Setting state schedules a re-render and gives the next render a new snapshot; changing `ref.current` does neither. Use state for anything on screen, refs for timer IDs, DOM nodes and instances. Don't read or write refs during render, except for lazy initialisation. More in [Tier 1](#react-interview-tier1).

**Q: Why is `inputRef.current` null right after `setIsOpen(true)`?**
The set call only queues a render. React creates the input and assigns the ref during commit, after your handler finishes. Focus in an effect in the component that renders the input, in a callback ref, or with `flushSync` if it must happen in the same handler. Follow-ups in [Tier 2](#react-interview-tier2).

**Q: How did React 19 change refs?**
`ref` is a regular prop for function components, so `forwardRef` isn't needed (and will be deprecated later). Ref callbacks can return a cleanup function. React 19.3 added stable Fragment refs, so a group of children can be observed or focused without a wrapper element.

**Q: `useLayoutEffect` or `useEffect` for measuring a tooltip?**
`useLayoutEffect`: it runs after the DOM update and before paint, so a state update from the measurement re-renders before the user sees anything. It blocks painting, so keep it short, and it doesn't run on the server. Architecture-level follow-ups are in [Tier 3](#react-interview-tier3).

**Q: Live coding: wrap a third-party map library in a component.**
Empty container with a ref; create in an effect, store the instance in a ref, destroy in cleanup; one effect per synced prop; events through `useEffectEvent`; a small `useImperativeHandle` API; and show that Strict Mode's double mount leaves exactly one instance. Practise it in [the practical round](#react-interview-practical).

## Check your understanding

1. Kunal taps a heart whose count lives in a ref. What does the screen show?

<details><summary>Answer</summary>

The old count, until something else causes a render; then it jumps. On-screen values belong in state.

</details>

2. Why is `inputRef.current` `null` right after `setIsChatOpen(true)`?

<details><summary>Answer</summary>

The setter only queues a render; React sets the ref during commit, after the handler returns.

</details>

3. A reel 1.8 screens tall never autoplays at `threshold: 0.6`. Why?

<details><summary>Answer</summary>

The ratio is against the element's own height, so it peaks near 0.55. Lower the threshold for tall items.

</details>

4. Measuring a tooltip with no flicker: `useEffect` or `useLayoutEffect`, and the cost?

<details><summary>Answer</summary>

`useLayoutEffect`, which runs before paint. It blocks painting and doesn't run on the server.

</details>

5. Size guide in an `overflow: hidden` card: portal or `<dialog>` with `showModal()`?

<details><summary>Answer</summary>

Both escape the clipping. `<dialog>` gives the top layer, an inert background and Escape for free; a portal gives full control. Both need focus return, and portal events still bubble through the React tree.

</details>

6. Development shows two ClipKit players. What's wrong, and what's the wrong fix?

<details><summary>Answer</summary>

No cleanup calls `destroy()`. Removing Strict Mode hides it and leaks one player per navigation in production.

</details>

## Key takeaways

1. **A ref is a box React doesn't watch.** Changing it never re-renders; anything on screen belongs in state.
2. **Don't read or write refs during render**, except lazy initialisation. Use them in handlers and effects.
3. **DOM refs are set during commit.** Focus and measure after it: effects, layout effects, callback refs, or `flushSync` when you must.
4. **React 19 made `ref` a prop** and gave ref callbacks cleanups. New code doesn't need `forwardRef`.
5. **Expose commands, not internals**, with `useImperativeHandle`, and prefer props whenever state can express it.
6. **Measure in `useLayoutEffect`** to avoid flicker, track later changes with ResizeObserver, and try CSS first.
7. **Portals move DOM, not React**: context flows and events bubble through the React tree.
8. **Wrap imperative libraries with the recipe**: empty container, create in an effect, destroy in cleanup, sync per prop. Strict Mode's double mount is your free leak test.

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
