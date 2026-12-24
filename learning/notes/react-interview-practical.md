---
title: Interview bank · Live coding, debugging and frontend system design
track: React
date: 2026-12-01
summary: Ten live-coding exercises in React 19 and TypeScript, six debugging cases from production and three frontend system design rounds. Each has a short answer, a full solution, what great candidates add and likely follow-up questions.
---

The code on the shared screen is good. It has been good for eleven minutes, and in all that time nobody has said a word. The interviewer writes one short note: "Why like this?"

Ten things to build, six bugs to find and three products to design wait here. Solve them aloud, and an interviewer can follow your reasons as well as your code.

## Learning objectives

After reading this page, you'll be able to:

- Plan a live-coding round and say your choices out loud.
- Solve common React tasks with safe patterns.
- Find the root cause of a bug with a clear method.
- Lead a frontend system design discussion from needs to trade-offs.

## In short

The other parts of the React interview bank test what you *know*. This one tests what you can *build, fix and design* with a time limit:

- **10 live-coding drills** (practice exercises) with full React 19 + TypeScript solutions;
- **6 debugging cases** from PulseStream's production history;
- **3 frontend system design rounds**.

Each one gives a short answer first, then more depth, then the follow-ups that interviewers really ask.

> **Aha!** In a live round, nobody expects perfect code. They expect you to **say out loud** your good decisions, in this order. The state shape comes first. Then the normal path. Then races (answers arriving in the wrong order), errors and accessibility.

## How frontend interview loops run

Read the last column of the table first. Working code is only one of the things that bring points.

> [!TIP]
> Before you write code, ask what you may use. For example, ask if a data library is allowed.

Interview processes differ between companies, but most senior frontend processes look like this:

| Round | Length | What you do | What they score |
|---|---|---|---|
| Technical screen | 45–60 min | A small component or hook in a shared editor, plus JavaScript questions | Basic knowledge, communication |
| Live coding (1–2 rounds) | 45–60 min | Build a part of a screen from start to end: the drills below | Working code, how you think in React, edge cases, accessibility |
| Debugging or code review | 45 min | Find and fix bugs in an existing component or PR | Method: symptom, guess, evidence, root cause |
| Frontend system design | 45–60 min | Design a part of a product: chat, dashboard, feed | Structure, trade-offs, speed, accessibility, security |
| Behaviour and leadership | 45 min | Past projects, conflict, influence | Size of your work and ownership (see [Tier 3](#react-interview-tier3)) |

**The rhythm of a 45-minute live-coding round:**

```mermaid
flowchart LR
  A["Clarify<br/>3 to 5 min"] --> B["Types and state shape<br/>5 min"]
  B --> C["Happy path that runs<br/>15 min"]
  C --> D["Harden: races, errors, a11y<br/>10 min"]
  D --> E["Tests and follow-ups<br/>10 min"]
```

After about fifteen minutes, the search box works. "Done," says the candidate.

"Type a bit faster," says the interviewer.

The candidate types three letters quickly, and for a moment the wrong names stand there. "Not done," says the candidate. "An old answer came late. I'd like to repair that next."

**How to talk while you code:**

- **Ask about the environment first.** "Can I use TanStack Query, or should I write the fetch myself?" Both answers are fine. Not asking is not.
- **Write the types before the JSX.** A discriminated union for state shows the interviewer that you thought about impossible states before they ask.
- **Say what you are skipping.** "I will write the styles directly for now and come back to keyboard support." Skipping on purpose shows that you set priorities. It does not show that you do not know.

**Red flags that interviewers listen for:**

- loading data in an effect with no cleanup;
- `key={index}` on a list that changes order;
- a `useEffect` to calculate derived state;
- ignoring keyboard users;
- saying "I would just use a library" without being able to explain what the library does.

The last point often comes like this:

"I'd just use a library," says the candidate.

"Good. And what does it do for you?"

Two sentences are enough for an answer: it keeps each result under its own search, so an old result can't replace a new one.

---

## Live-coding drills

These ten tasks are small parts of a real app. Try each one yourself first, then compare with the solution.

**Think of it like this:** practising scales on a piano. Short, repeated drills make the common moves easy when it counts.

### Drill 1 · Debounced search with race-free fetching

**The task:** *"Here is a creator search box. Call `/api/creators?q=` while the user types, but do not send too many requests, and never show results for an older search. You have 25 minutes."*

**Hint:** These are two separate problems: *when* to load (debounce: wait until typing pauses) and *which answer wins* (cancel, or label each result with its search).

**Short answer:** Debounce the input **value**, not the fetch function. Load in an effect that depends on the delayed value. Cancel the previous request in the cleanup. Show a result only if its search matches the current one.

**Solution:**

**`useDebouncedValue.ts`**

```ts
import { useEffect, useState } from "react";

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
```

**`CreatorSearch.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useDebouncedValue } from "./useDebouncedValue";

type Creator = { id: string; handle: string; displayName: string };

type SearchResult =
  | { query: string; status: "success"; creators: Creator[] }
  | { query: string; status: "error"; message: string };

const MIN_LENGTH = 2;

export function CreatorSearch() {
  const [input, setInput] = useState("");
  const query = useDebouncedValue(input.trim(), 300);
  const [result, setResult] = useState<SearchResult | null>(null);

  useEffect(() => {
    if (query.length < MIN_LENGTH) return;
    const controller = new AbortController();

    fetch(`/api/creators?q=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Search failed (${res.status})`);
        const creators = (await res.json()) as Creator[];
        setResult({ query, status: "success", creators });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return; // superseded, not a failure
        setResult({ query, status: "error", message: error instanceof Error ? error.message : "Search failed" });
      });

    return () => controller.abort();
  }, [query]);

  // Derived during render: only a result for the *current* query is ever shown.
  const tooShort = query.length < MIN_LENGTH;
  const current = !tooShort && result?.query === query ? result : null;
  const isLoading = !tooShort && current === null;

  return (
    <div role="search">
      <label htmlFor="creator-search">Search creators</label>
      <input id="creator-search" type="search" value={input} onChange={(e) => setInput(e.target.value)} />
      <p aria-live="polite">
        {isLoading ? "Searching…" : current?.status === "success" ? `${current.creators.length} results` : ""}
      </p>
      {current?.status === "error" && <p role="alert">{current.message}</p>}
      {current?.status === "success" && (
        <ul>
          {current.creators.map((c) => (
            <li key={c.id}>
              <a href={`/@${c.handle}`}>{c.displayName}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

**What great candidates add:**
- **Two layers of safety:** cancelling saves network data, and the search label makes sure the result is correct.
- **Store nothing that you can calculate.** "Loading" and "too short" are calculated during render.
- **The production version** is a few lines of TanStack Query. Use `queryKey: ["creators", "search", query]`, `queryFn: ({ signal }) => search(query, signal)`, `enabled: query.length >= 2` and `placeholderData: keepPreviousData`. The cache key *is* the fix for the race ([Chapter 8](#react-server-state)).

**Follow-up:** *Why not use `useDeferredValue` instead of a debounce?*

**Answer:** They solve different problems. `useDeferredValue` lets React draw a slow list with a value that lags behind, while the input stays quick. But it does not reduce **network** calls: a fetch that depends on the delayed value still runs for almost every key press. For example, five quick letters can still mean five requests. With a debounce, they mean one.

Debounce the network, and delay the slow rendering. On Geeta's cheap phone you might use both.

**Follow-up:** *How would you test the race?*

**Answer:** With MSW, make the handler for `q=pr` answer after 500 ms and for `q=pri` after 50 ms. With user-event, type "pri" and move fake timers past the debounce. Check that the "pri" results appear and that the "pr" results never appear, even after the slow answer arrives ([Chapter 14](#react-testing)).

---

### Drill 2 · Fix a stale-closure timer bug

**The task:** *"Rohan's Drop countdown freezes at 59 seconds. Find the bug, fix it, then make the countdown exact."*

```tsx
// Rohan's version
export function DropCountdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const id = setInterval(() => setLeft(left - 1), 1000);
    return () => clearInterval(id);
  }, []); // the lint warning was "fixed" by deleting `left`
  return <p>{left}s left</p>;
}
```

**Hint:** What value of `left` does the interval callback see on the tenth tick?

**Short answer:** The interval function remembered `left` from the **first render** (60), so every tick sets 60 − 1 = 59. A functional update (`setLeft(l => l - 1)`) fixes the freeze. For exact time, do not count ticks at all: calculate the time left from the end time.

**Solution:**

**`DropCountdown.tsx`**

```tsx
import { useEffect, useEffectEvent, useState } from "react";

type DropCountdownProps = {
  endsAt: number; // epoch ms, from the server
  onExpire?: () => void;
};

function format(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function DropCountdown({ endsAt, onExpire }: DropCountdownProps) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, endsAt - now);
  const expired = remaining === 0;

  // Always calls the latest onExpire without re-subscribing the timer (React 19.2).
  const notifyExpired = useEffectEvent(() => onExpire?.());

  useEffect(() => {
    if (expired) {
      notifyExpired();
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [expired]);

  return <p role="timer">{expired ? "The Drop is live!" : `Starts in ${format(remaining)}`}</p>;
}
```

**What great candidates add:**
- **Why counting ticks goes wrong.** Browsers slow intervals in background tabs, and long tasks delay them. Calculating from `endsAt` corrects itself on the next tick.
- **Clock difference.** The device clock can be wrong. Send `serverNow` with `endsAt` and correct for the difference.
- **Strict Mode** runs setup, cleanup and setup again in development. So if the component mounts when time is already over, `onExpire` runs twice in development. Make the handler safe to run twice.

**Follow-up:** *Why is `useEffectEvent` better than adding `onExpire` to the dependencies?*

**Answer:** If `onExpire` is an inline arrow function in the parent, it is new on every render. So the effect would stop and restart the interval on every parent render. `useEffectEvent` gives the effect a function that stays the same and always reads the newest props.

So the effect depends only on what it really keeps in step with: `expired`.

**Follow-up:** *A grid shows 200 Drop countdowns. What changes?*

**Answer:** Do not run 200 intervals. Create one shared clock store (one interval and a list of subscribers) and read it with `useSyncExternalStore`, so one tick re-renders every tile. Tiles that are off screen can unsubscribe through `<Activity>` or virtualisation.

---

### Drill 3 · A typed `useLocalStorage` with `useSyncExternalStore`

**The task:** *"Write a `useLocalStorage` hook. It must have types, stay the same across components and tabs, work with server rendering, and not crash in private browsing."*

**Hint:** localStorage is an **external store**. What must `getSnapshot` return so that React doesn't loop?

**Short answer:** Subscribe to the `storage` event (other tabs) and to your own event (this tab). Use the **raw string** as the snapshot, because strings are compared by their value. Read and check it in `useMemo`. Give `null` as the server snapshot. Inside the setter, read the newest value from storage.

**Solution:**

**`useLocalStorage.ts`**

```ts
import { useCallback, useMemo, useSyncExternalStore } from "react";

const SAME_TAB_EVENT = "pulse:local-storage";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(SAME_TAB_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SAME_TAB_EVENT, onChange);
  };
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // blocked storage: privacy mode, sandboxed iframe
  }
}

function decode<T>(raw: string | null, fallback: T, validate?: (data: unknown) => data is T): T {
  if (raw === null) return fallback;
  try {
    const data: unknown = JSON.parse(raw);
    if (validate) return validate(data) ? data : fallback;
    return data as T;
  } catch {
    return fallback;
  }
}

type SetValue<T> = (next: T | ((prev: T) => T)) => void;

export function useLocalStorage<T>(
  key: string,
  fallback: T,
  validate?: (data: unknown) => data is T,
): readonly [T, SetValue<T>] {
  // The snapshot is the raw string, so an unchanged value never triggers a re-render.
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  const value = useMemo(() => decode(raw, fallback, validate), [raw, fallback, validate]);

  const setValue = useCallback<SetValue<T>>(
    (next) => {
      const prev = decode(readRaw(key), fallback, validate); // fresh, never a stale closure
      const resolved = next instanceof Function ? next(prev) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // Quota exceeded or blocked: keep showing what's actually stored.
      }
      window.dispatchEvent(new Event(SAME_TAB_EVENT));
    },
    [key, fallback, validate],
  );

  return [value, setValue] as const;
}
```

**Usage:** `const [theme, setTheme] = useLocalStorage<Theme>("pulse.theme", "system", isTheme)`, where `isTheme` is a type guard that checks for `"light"`, `"dark"` or `"system"`.

How a write in either tab reaches every component, and why an unchanged value costs nothing:

```mermaid
flowchart TB
  set["setValue in this tab"] --> write["localStorage.setItem"]
  write --> ev1["Dispatch the same-tab event"]
  other["Another tab writes"] --> ev2["storage event"]
  ev1 --> sub["subscribe callback"]
  ev2 --> sub
  sub --> snap["getSnapshot reads<br/>the raw string"]
  snap --> same{"Same string<br/>by Object.is?"}
  same -->|"yes"| skip["No re-render"]
  same -->|"no"| rerender["Re-render, useMemo<br/>decodes and validates"]
```

**What great candidates add:**
- **Check what you read.** Users can edit localStorage, and it may hold a value from an older version of the app. The type check turns bad data into the default value.
- **Server rendering works for free.** During hydration, React uses the server snapshot (`null`, so the default value), then renders again with the real value. There is no hydration mismatch.
- **Keep inputs the same.** For an object `fallback`, pass a constant from module level. If not, the memo and the setter change on every render. React Compiler memoises an inline object in the caller for you.
- **Never store secrets or tokens here** ([Chapter 15](#react-security)).

**Follow-up:** *Why not `useState` initialised from localStorage, plus an effect that writes back?*

**Answer:** Two components with the same key drift apart, other tabs never update, and SSR causes a flash or a mismatch. For example, the switch in the header says "dark", and the settings page still says "light". `useSyncExternalStore` gives one true source, no tearing and clear behaviour on the server.

**Follow-up:** *What happens if `getSnapshot` returns `JSON.parse(raw)`?*

**Answer:** Every call returns a new object. React compares snapshots with `Object.is`, sees a "change" every time, renders again, calls `getSnapshot` again and loops. React warns that the result of `getSnapshot` should be cached. A snapshot must not change in place and must stay the same until the data changes.

---

### Drill 4 · A virtualised 10,000-row list

**The task:** *"PulseBoard's orders page draws 10,000 rows and freezes for two seconds. Make it smooth."*

**Hint:** The browser can lay out about 30 visible rows cheaply. What happens to the other 9,970?

**Short answer:** Virtualise. Draw only the rows on screen (and a few around them), inside a spacer as tall as the full list. Place each visible row by its exact position. TanStack Virtual does the maths.

**Solution:**

**`OrdersList.tsx`**

```tsx
import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

type Order = { id: string; buyer: string; amountPaise: number; status: "paid" | "pending" | "refunded" };
type OrdersListProps = { orders: Order[] };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function OrdersList({ orders }: OrdersListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: orders.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 8,
    getItemKey: (index) => orders[index]?.id ?? index,
  });

  return (
    <div ref={scrollRef} tabIndex={0} aria-label={`${orders.length} orders`} style={{ height: 600, overflowY: "auto" }}>
      <ul role="list" style={{ height: virtualizer.getTotalSize(), position: "relative", margin: 0, padding: 0 }}>
        {virtualizer.getVirtualItems().map((row) => {
          const order = orders[row.index];
          if (!order) return null;
          return (
            <li
              key={row.key}
              aria-posinset={row.index + 1}
              aria-setsize={orders.length}
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: row.size, transform: `translateY(${row.start}px)` }}
            >
              {order.buyer} · {inr.format(order.amountPaise / 100)} · {order.status}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
```

**What great candidates add:**
- **Accessibility.** `aria-setsize` and `aria-posinset` tell screen readers "row 512 of 10,000", although only 30 rows exist in the DOM. The scroll box can get focus, so you can scroll with the keyboard. `role="list"` brings back list meaning that some browsers drop when list styles are removed.
- **Stable keys** come from order IDs, not indexes, so a list that was sorted again does not reuse the wrong rows.
- **Filtering** goes into a transition (`useTransition`), so typing stays urgent ([Chapter 11](#react-performance)).
- **A note on React Compiler.** Its lint may report `useVirtualizer` as a library that does not work with it, and skip that component. That is fine and expected (check the docs).

**Follow-up:** *Rows have variable heights because comments wrap. What changes?*

**Answer:** Measure them. Pass `ref={virtualizer.measureElement}` and `data-index={row.index}` on each row, remove the fixed `height`, and give a generous `estimateSize`. Expect small scroll jumps while estimates are corrected. More extra rows and better estimates reduce them.

**Follow-up:** *What does virtualisation break?*

**Answer:** Find in page (rows off screen do not exist), printing, links to a place on the page, and reading modes of screen readers. For example, Priya searches for an order number with Ctrl+F. The browser finds nothing, although the order is in the list. To help, add search inside the app, pages from the server and export. For a few hundred rows, CSS `content-visibility: auto` keeps everything in the DOM.

---

### Drill 5 · An optimistic like with rollback

**The task:** *"Likes feel slow on PulseStream: the heart waits 400 ms for the server. Make it instant, and handle failure honestly."*

**Hint:** Update the cache **before** the request, remember the old value, and put it back if the request fails.

**Short answer:** With TanStack Query:

- in `onMutate`, cancel loads already on the way, save a copy of the cached post, write the optimistic value and return the copy;
- in `onError`, put the copy back;
- in `onSettled`, invalidate, to match the server again.

With React 19 and a Server Action, `useOptimistic` undoes the value automatically when the transition ends.

**Solution (TanStack Query v5):**

**`useSetLike.ts`**

```ts
import { useMutation, useQueryClient } from "@tanstack/react-query";

export type Post = { id: string; likeCount: number; likedByMe: boolean };

export const postKeys = {
  detail: (id: string) => ["posts", "detail", id] as const,
};

async function putLike(postId: string, liked: boolean): Promise<Post> {
  // Idempotent: send the desired final state, not "toggle".
  const res = await fetch(`/api/posts/${postId}/like`, { method: liked ? "PUT" : "DELETE" });
  if (!res.ok) throw new Error(`Like failed (${res.status})`);
  return (await res.json()) as Post;
}

export function useSetLike(postId: string) {
  const queryClient = useQueryClient();
  const key = postKeys.detail(postId);

  return useMutation({
    mutationFn: (liked: boolean) => putLike(postId, liked),
    onMutate: async (liked) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Post>(key);
      queryClient.setQueryData<Post>(key, (old) =>
        old && old.likedByMe !== liked
          ? { ...old, likedByMe: liked, likeCount: old.likeCount + (liked ? 1 : -1) }
          : old,
      );
      return { previous };
    },
    onError: (_error, _liked, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
```

One tap in the TanStack Query version:

```mermaid
sequenceDiagram
  participant K as Raju
  participant M as useSetLike mutation
  participant C as Query cache
  participant A as Like API
  K->>M: Taps the heart
  M->>C: cancelQueries for the post
  M->>C: Snapshot the previous post
  M->>C: setQueryData, liked and the count plus 1
  C-->>K: The heart fills at once
  M->>A: PUT like, the desired final state
  alt Request fails
    A-->>M: Error
    M->>C: onError restores the snapshot
  else Request succeeds
    A-->>M: The updated post
  end
  M->>C: onSettled invalidates the post to resync
```

**Solution (React 19 `useOptimistic` with a Server Action):**

**`LikeButton.tsx`**

```tsx
"use client";
import { useOptimistic, useState, useTransition } from "react";
import { setLikeAction } from "./actions"; // returns { ok: true } or { ok: false, message }

type LikeState = { liked: boolean; count: number };
type LikeButtonProps = { postId: string; initial: LikeState };

export function LikeButton({ postId, initial }: LikeButtonProps) {
  const [optimistic, setOptimistic] = useOptimistic(initial, (state: LikeState, liked: boolean) => ({
    liked,
    count: state.count + (liked ? 1 : -1),
  }));
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onClick() {
    const next = !optimistic.liked;
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setLikeAction(postId, next);
      if (!result.ok) setError(result.message); // the optimistic value is dropped when the transition ends
    });
  }

  return (
    <>
      <button type="button" aria-pressed={optimistic.liked} onClick={onClick}>
        Like <span aria-hidden="true">♥</span> {optimistic.count}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
```

**What great candidates add:**
- **`useOptimistic` shows the optimistic value only while the transition runs.** The Server Action must refresh the real data (for example with `updateTag` or `refresh()` in Next.js 16). If not, the like visibly disappears when the transition ends.
- **An API that is safe to repeat.** `PUT` and `DELETE` with the wanted state survive retries and double taps. A "toggle" address does not.
- **Update every copy** of the post (also the endless feed query) with `setQueriesData`.

**Follow-up:** *Raju taps the heart five times in a second. What happens?*

**Answer:** Each tap sends the wanted final state, and `cancelQueries` stops a reload from replacing the optimistic value. If the order must be exact, TanStack Query v5 can run mutations with the same `scope` one after another (check the docs).

On the server, a like means "this user is in the set of likers", not "add one to a counter".

**Follow-up:** *When should you NOT be optimistic?*

**Answer:** When failure is likely, or when a wrong guess costs money or trust: Drop checkout, payments, stock during a Mega Drop, and anything that cannot be undone. There, show a waiting state and confirm only after the server answers ([Chapter 8](#react-server-state)). For example, "It's yours!" and then "Sorry, sold out" hurts more than a short wait.

---

### Drill 6 · An accessible modal with a focus trap and a portal

**The task:** *"Build the 'Report comment' pop-up window. People who use a keyboard or a screen reader must be able to use it fully."*

**Hint:** List what must happen when it opens. Focus moves in, the page behind is inactive, and Escape works. Then list what happens when it closes. Focus returns to the button that opened it.

**Short answer:** Draw it into `document.body` with a portal, and use `role="dialog"`, `aria-modal="true"` and `aria-labelledby`. On open:

- remember the focused element;
- make the app root `inert` (inactive);
- stop page scrolling;
- focus the first control.

Keep Tab and Shift+Tab inside, close on Escape, and undo everything in the cleanup.

**Solution:**

**`Modal.tsx`**

```tsx
import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  appRootId?: string;
};

export function Modal({ open, onClose, title, children, appRootId = "root" }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appRoot = document.getElementById(appRootId);
    const previousOverflow = document.body.style.overflow;

    appRoot?.setAttribute("inert", ""); // background: unfocusable and hidden from assistive tech
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel)?.focus();

    return () => {
      appRoot?.removeAttribute("inert");
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus(); // focus goes back to the trigger
    };
  }, [open, appRootId]);

  if (!open) return null;

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown} className="modal-panel">
        <h2 id={titleId}>{title}</h2>
        {children}
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>,
    document.body,
  );
}
```

**What great candidates add:**
- **The browser can do most of this.** A native `<dialog>` opened with `showModal()` gives you the top layer, an inactive background and Escape handling. A headless library (React Aria, Radix UI) handles the edge cases ([Chapter 13](#react-a11y-design-system)). In the interview, write it by hand, then say what you would use in production.
- **Pop-ups inside pop-ups** need a stack, so only the top one keeps focus and Escape closes one layer at a time.

**Follow-up:** *Why a portal, and what can surprise you?*

**Answer:** A portal gets out of the parents' `overflow: hidden`, transforms and stacking contexts. These would otherwise cut off the pop-up or hide it under other layers. The surprise: React events **move up through the React tree**, not the DOM tree.

So a click inside the pop-up still reaches an `onClick` on the component that rendered it, although the DOM elements are under `body`.

**Follow-up:** *How do you test it?*

"It opens, and it closes," says the candidate.

"And without the mouse?" asks the interviewer.

The candidate presses Tab a few times and looks for the focus. "Then I'd start my test exactly here."

**Answer:** With Testing Library and user-event:

1. Open it and check that focus is inside.
2. Tab past the last control and check that focus goes back to the first.
3. Press `{Escape}` and check that the opening button has focus again.

Add an axe check and a Playwright test for real focus behaviour ([Chapter 14](#react-testing)).

---

### Drill 7 · An infinite feed with IntersectionObserver

**The task:** *"Build PulseStream's home feed: load 20 posts, and load the next 20 when the user gets near the bottom."*

**Hint:** Watch a marker element below the list, not scroll events. In React 19, a ref callback can return its own cleanup.

**Short answer:** Use `useInfiniteQuery` with a cursor (a pointer to the next page), and an IntersectionObserver on a marker element with a large `rootMargin`. Load the next page when the marker comes into view, unless a load is already running or there are no more pages.

**Solution:**

**`Feed.tsx`**

```tsx
import { useCallback } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";

type FeedItem = { id: string; creator: string; caption: string };
type FeedPage = { items: FeedItem[]; nextCursor: string | null };

async function fetchFeed(cursor: string | null, signal: AbortSignal): Promise<FeedPage> {
  const url = cursor ? `/api/feed?cursor=${encodeURIComponent(cursor)}&limit=20` : "/api/feed?limit=20";
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Feed failed (${res.status})`);
  return (await res.json()) as FeedPage;
}

export function Feed() {
  const { data, status, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["feed", "home"],
    queryFn: ({ pageParam, signal }) => fetchFeed(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  // React 19: the ref callback returns a cleanup, so no effect is needed.
  const sentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || !hasNextPage || isFetchingNextPage) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) void fetchNextPage();
        },
        { rootMargin: "800px 0px" }, // start loading about two screens early
      );
      observer.observe(node);
      return () => observer.disconnect();
    },
    [fetchNextPage, hasNextPage, isFetchingNextPage],
  );

  if (status === "pending") return <p>Loading your feed…</p>;
  if (status === "error") return <p role="alert">{error.message}</p>;

  const items = data.pages.flatMap((page) => page.items);

  return (
    <>
      <div role="feed" aria-busy={isFetchingNextPage} aria-label="Home feed">
        {items.map((item, index) => (
          <article key={item.id} aria-posinset={index + 1} aria-setsize={hasNextPage ? -1 : items.length} tabIndex={0}>
            <h3>{item.creator}</h3>
            <p>{item.caption}</p>
          </article>
        ))}
      </div>
      <div ref={sentinelRef} aria-hidden="true" />
      {hasNextPage && (
        <button type="button" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </button>
      )}
    </>
  );
}
```

**What great candidates add:**
- **Why the ref callback runs again:** when `isFetchingNextPage` changes, the callback changes. React runs the old cleanup and attaches a new observer, which fires at once if the marker is still visible.
- **A "Load more" button** as a backup, so keyboard users can reach the footer and older browsers still work.
- **The ARIA feed pattern:** `role="feed"`, `aria-busy` while loading, and articles with `aria-posinset` (and `aria-setsize` of −1 while the total is unknown).

**Follow-up:** *Why a cursor and not `?page=3`?*

**Answer:** New posts arrive at the top while Raju scrolls. With page numbers, page 3 moves down, and he sees duplicates or misses posts. A cursor ("after this item") stays correct. The backend side is in [the news feed case study](#sd-case-news-feed).

**Follow-up:** *After 40 pages, Geeta's phone is very slow. What do you do?*

**Answer:** Limit memory and DOM size. Virtualise the list and measure rows as you go. Use `maxPages` in `useInfiniteQuery` (it needs `getPreviousPageParam`, so dropped pages can return). Unload images and videos that are off screen, and add `content-visibility: auto` to cards.

---

### Drill 8 · A compound Tabs component

**The task:** *"Design system time. Build `Tabs` so teams can write `<Tabs.Root>`, `<Tabs.List>`, `<Tabs.Tab>` and `<Tabs.Panel>`, with full keyboard support."*

**Hint:** The parts need shared state without passing props through layers. Then follow the WAI-ARIA tabs pattern for roles and arrow keys.

**Short answer:** Root holds the selected value (controlled or uncontrolled) and shares it through context. Tabs use `role="tab"` with `aria-selected` and `aria-controls`, and a roving `tabIndex` (only the active tab can be reached with Tab). Arrow keys, Home and End move between tabs and select them. Each panel uses `role="tabpanel"` with `aria-labelledby`.

**Solution:**

**`Tabs.tsx`**

```tsx
import { createContext, use, useId, useState, type KeyboardEvent, type ReactNode } from "react";

type TabsContextValue = { baseId: string; value: string; select: (value: string) => void };
const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(part: string): TabsContextValue {
  const ctx = use(TabsContext);
  if (!ctx) throw new Error(`Tabs.${part} must be rendered inside Tabs.Root`);
  return ctx;
}

type RootProps = { children: ReactNode } & (
  | { value: string; onValueChange: (value: string) => void; defaultValue?: never }
  | { defaultValue: string; onValueChange?: (value: string) => void; value?: never }
);

function Root({ children, value, defaultValue, onValueChange }: RootProps) {
  const baseId = useId();
  const [internal, setInternal] = useState(defaultValue ?? "");
  const current = value ?? internal;
  const select = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  return <TabsContext value={{ baseId, value: current, select }}>{children}</TabsContext>;
}

function List({ label, children }: { label: string; children: ReactNode }) {
  const { select } = useTabs("List");
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'));
    const index = tabs.findIndex((tab) => tab === document.activeElement);
    if (index === -1) return;
    const nextIndex =
      event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length
      : event.key === "Home" ? 0
      : event.key === "End" ? tabs.length - 1
      : null;
    if (nextIndex === null) return;
    event.preventDefault();
    const target = tabs[nextIndex];
    target?.focus();
    if (target?.dataset.value) select(target.dataset.value); // automatic activation
  }
  return <div role="tablist" aria-label={label} onKeyDown={onKeyDown}>{children}</div>;
}

function Tab({ value, children, disabled = false }: { value: string; children: ReactNode; disabled?: boolean }) {
  const { baseId, value: selected, select } = useTabs("Tab");
  const isSelected = selected === value;
  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-selected={isSelected}
      aria-controls={`${baseId}-panel-${value}`}
      tabIndex={isSelected ? 0 : -1}
      disabled={disabled}
      data-value={value}
      onClick={() => select(value)}
    >
      {children}
    </button>
  );
}

function Panel({ value, children }: { value: string; children: ReactNode }) {
  const { baseId, value: selected } = useTabs("Panel");
  if (selected !== value) return null;
  return (
    <div role="tabpanel" id={`${baseId}-panel-${value}`} aria-labelledby={`${baseId}-tab-${value}`} tabIndex={0}>
      {children}
    </div>
  );
}

export const Tabs = { Root, List, Tab, Panel };
```

**What great candidates add:**
- **The props type makes wrong use a type error:** either controlled (`value` plus `onValueChange`) or uncontrolled (`defaultValue`), never both.
- **React 19 style:** `use(TabsContext)`, and `<TabsContext value>` as the provider, without `.Provider`. Compound components are in [Chapter 2](#react-components), and Context is in [Chapter 7](#react-context-state).

**Follow-up:** *Teams want inactive panels to keep their state (a half-filled form). How?*

**Answer:** Render every panel and wrap each in `<Activity mode={selected === value ? "visible" : "hidden"}>` (React 19.2). Hidden panels keep their state and DOM, their effects are cleaned up while hidden, and they render at low priority. A simpler way is the `hidden` attribute, but then effects keep running.

**Follow-up:** *Why context and not `cloneElement` to inject props?*

**Answer:** `cloneElement` reaches only *direct* children. So it breaks when someone wraps a tab in a tooltip, and it is hard to type. Context works at any depth, with a typed contract.

---

### Drill 9 · A form with React Hook Form, Zod and server errors

**The task:** *"Build 'Schedule a Drop': a title, a price in rupees and a start time. Check the input in the browser, and show the server's errors on the right fields."*

**Hint:** Use one Zod schema shared with the server. Put the server's `422` answer onto the fields with `setError`.

**Short answer:** Use `useForm` with `zodResolver(dropSchema)` for instant checks in the browser. On submit, POST with an idempotency key (an ID that makes a repeat safe). On a `422`, call `setError(field, { type: "server", message })` for each field error, plus `setError("root.server", …)` for errors about the whole form. Then focus the first wrong field.

**Solution:**

**`dropSchema.ts`** (shared with the BFF)

```ts
import { z } from "zod";

export const dropSchema = z.object({
  title: z.string().trim().min(3, "Give the Drop a title of at least 3 characters").max(80),
  priceRupees: z.number({ error: "Enter a price" }).min(1, "The minimum price is ₹1").max(500_000),
  startsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Pick a start time"),
});

export type DropInput = z.infer<typeof dropSchema>;
```

**`ScheduleDropForm.tsx`**

```tsx
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { dropSchema, type DropInput } from "./dropSchema";

type ServerErrors = { fieldErrors?: Partial<Record<keyof DropInput, string>>; formError?: string };
type CreateResult = { ok: true; id: string } | { ok: false; errors: ServerErrors };

const FIELDS = ["title", "priceRupees", "startsAt"] as const;

async function createDrop(input: DropInput, idempotencyKey: string): Promise<CreateResult> {
  const res = await fetch("/api/drops", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
  if (res.ok) return { ok: true, id: ((await res.json()) as { id: string }).id };
  if (res.status === 422) return { ok: false, errors: (await res.json()) as ServerErrors };
  return { ok: false, errors: { formError: "Something went wrong. Please try again." } };
}

export function ScheduleDropForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DropInput>({
    resolver: zodResolver(dropSchema),
    defaultValues: { title: "", startsAt: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const result = await createDrop(values, idempotencyKey);
    if (result.ok) return onCreated(result.id);
    let focused = false;
    for (const name of FIELDS) {
      const message = result.errors.fieldErrors?.[name];
      if (!message) continue;
      setError(name, { type: "server", message }, { shouldFocus: !focused });
      focused = true;
    }
    if (result.errors.formError) setError("root.server", { type: "server", message: result.errors.formError });
  });

  const a11y = (name: keyof DropInput) => ({
    id: `drop-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `drop-${name}-error` : undefined,
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors.root?.server && <p role="alert">{errors.root.server.message}</p>}

      <label htmlFor="drop-title">Title</label>
      <input {...a11y("title")} {...register("title")} />
      {errors.title && <p id="drop-title-error">{errors.title.message}</p>}

      <label htmlFor="drop-priceRupees">Price (₹)</label>
      <input {...a11y("priceRupees")} type="number" step="0.01" {...register("priceRupees", { valueAsNumber: true })} />
      {errors.priceRupees && <p id="drop-priceRupees-error">{errors.priceRupees.message}</p>}

      <label htmlFor="drop-startsAt">Starts at</label>
      <input {...a11y("startsAt")} type="datetime-local" {...register("startsAt")} />
      {errors.startsAt && <p id="drop-startsAt-error">{errors.startsAt.message}</p>}

      <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Scheduling…" : "Schedule Drop"}</button>
    </form>
  );
}
```

**What great candidates add:**
- **The server decides.** The BFF also runs `dropSchema.safeParse(body)`, plus rules that only it can check ("you already have a Drop at that time"). Zod 4's error helpers (such as `z.flattenError`; check the docs) shape the `422` body.
- **`valueAsNumber`** keeps the form values as number types, so the input and output types of the schema match.
- **An idempotency key** created once for each form means a double submit or a retried request creates one Drop, not two.
- **Errors that everyone can use:** `aria-invalid`, `aria-describedby`, a `role="alert"` summary and focus on the first wrong field ([Chapter 10](#react-forms)).

**Follow-up:** *Why React Hook Form instead of controlled inputs for a 40-field form?*

**Answer:** Controlled inputs re-render the whole form on every key press. React Hook Form registers mostly uncontrolled inputs and re-renders only the parts that subscribe to a change. With 40 fields, this is the difference between slow and instant.

**Follow-up:** *How would this look with React 19 form Actions?*

**Answer:** `<form action={formAction}>` with `useActionState(scheduleDrop, initialState)`. Here `scheduleDrop` is a Server Function that reads `FormData` with the same schema and returns `{ fieldErrors, formError }`. It works before JavaScript loads. RHF still gives nicer instant messages on each field, and you can combine the two.

---

### Drill 10 · A `useReducer` checkout state machine

**The task:** *"Checkout has nine true/false values and once showed 'loading' and 'error' together. Rebuild it so impossible states cannot exist. The Drop holds stock for 10 minutes."*

**Hint:** Describe **states** as a discriminated union and **events** as another one. Make the reducer the only place where states change.

**Short answer:** Six states, each with only the data that makes sense in it. The reducer switches on the state, then on the event, and ignores changes that are not allowed. Side effects (PayFlex calls, timers) live in handlers and effects, never in the reducer.

**Solution:**

**`checkoutMachine.ts`**

```ts
export type CartLine = { sku: string; qty: number; pricePaise: number };
export type Address = { line1: string; city: string; pin: string };

export type CheckoutState =
  | { step: "cart"; lines: CartLine[] }
  | { step: "details"; lines: CartLine[]; address: Address | null; error: string | null }
  | { step: "paying"; lines: CartLine[]; address: Address; attemptId: string }
  | { step: "failed"; lines: CartLine[]; address: Address; reason: string }
  | { step: "confirmed"; orderId: string }
  | { step: "expired" };

export type CheckoutEvent =
  | { type: "PROCEED" }
  | { type: "BACK" }
  | { type: "SUBMIT_DETAILS"; address: Address; attemptId: string }
  | { type: "RETRY"; attemptId: string }
  | { type: "PAYMENT_SUCCEEDED"; attemptId: string; orderId: string }
  | { type: "PAYMENT_FAILED"; attemptId: string; reason: string }
  | { type: "HOLD_EXPIRED" };

export function checkoutReducer(state: CheckoutState, event: CheckoutEvent): CheckoutState {
  switch (state.step) {
    case "cart":
      if (event.type === "PROCEED" && state.lines.length > 0)
        return { step: "details", lines: state.lines, address: null, error: null };
      return event.type === "HOLD_EXPIRED" ? { step: "expired" } : state;
    case "details":
      if (event.type === "BACK") return { step: "cart", lines: state.lines };
      if (event.type === "SUBMIT_DETAILS")
        return { step: "paying", lines: state.lines, address: event.address, attemptId: event.attemptId };
      return event.type === "HOLD_EXPIRED" ? { step: "expired" } : state;

    case "paying":
      // Ignore late results from an abandoned attempt. Hold expiry is decided server-side once paying.
      if (event.type === "PAYMENT_SUCCEEDED" && event.attemptId === state.attemptId)
        return { step: "confirmed", orderId: event.orderId };
      if (event.type === "PAYMENT_FAILED" && event.attemptId === state.attemptId)
        return { step: "failed", lines: state.lines, address: state.address, reason: event.reason };
      return state;

    case "failed":
      if (event.type === "RETRY")
        return { step: "paying", lines: state.lines, address: state.address, attemptId: event.attemptId };
      if (event.type === "BACK")
        return { step: "details", lines: state.lines, address: state.address, error: state.reason };
      return event.type === "HOLD_EXPIRED" ? { step: "expired" } : state;

    case "confirmed":
    case "expired":
      return state;

    default: {
      const unreachable: never = state;
      return unreachable;
    }
  }
}
```

The six states and every change that the reducer allows. Any other event is ignored, including a result for an attempt that was given up:

```mermaid
stateDiagram-v2
  state "cart" as Cart
  state "details" as Details
  state "paying" as Paying
  state "failed" as Failed
  state "confirmed" as Confirmed
  state "expired" as Expired
  [*] --> Cart
  Cart --> Details: PROCEED
  Details --> Cart: BACK
  Details --> Paying: SUBMIT_DETAILS
  Paying --> Confirmed: PAYMENT_SUCCEEDED
  Paying --> Failed: PAYMENT_FAILED
  Failed --> Paying: RETRY
  Failed --> Details: BACK
  Cart --> Expired: HOLD_EXPIRED
  Details --> Expired: HOLD_EXPIRED
  Failed --> Expired: HOLD_EXPIRED
```

**`Checkout.tsx`**

```tsx
import { useEffect, useReducer } from "react";
import { checkoutReducer, type Address, type CartLine, type CheckoutState } from "./checkoutMachine";
import { chargeWithPayFlex } from "./payflex";
import { CartStep, DetailsStep } from "./steps";

type CheckoutProps = { checkoutId: string; lines: CartLine[]; holdExpiresAt: number };

export function Checkout({ checkoutId, lines, holdExpiresAt }: CheckoutProps) {
  const [state, dispatch] = useReducer(checkoutReducer, lines, (l): CheckoutState => ({ step: "cart", lines: l }));

  useEffect(() => {
    const id = setTimeout(() => dispatch({ type: "HOLD_EXPIRED" }), Math.max(0, holdExpiresAt - Date.now()));
    return () => clearTimeout(id);
  }, [holdExpiresAt]);

  async function pay(address: Address, isRetry: boolean) {
    const attemptId = crypto.randomUUID(); // impure, so it's created here, never in the reducer
    dispatch(isRetry ? { type: "RETRY", attemptId } : { type: "SUBMIT_DETAILS", address, attemptId });
    try {
      // checkoutId is the idempotency key: a retry can never charge twice.
      const { orderId } = await chargeWithPayFlex({ checkoutId, address });
      dispatch({ type: "PAYMENT_SUCCEEDED", attemptId, orderId });
    } catch (error) {
      dispatch({ type: "PAYMENT_FAILED", attemptId, reason: error instanceof Error ? error.message : "Payment failed" });
    }
  }

  switch (state.step) {
    case "cart":
      return <CartStep lines={state.lines} onProceed={() => dispatch({ type: "PROCEED" })} />;
    case "details":
      return <DetailsStep initial={state.address} error={state.error} onBack={() => dispatch({ type: "BACK" })} onSubmit={(a) => void pay(a, false)} />;
    case "paying":
      return <p role="status">Confirming your payment with PayFlex…</p>;
    case "failed":
      return (
        <div role="alert">
          {state.reason} <button type="button" onClick={() => void pay(state.address, true)}>Try again</button>
        </div>
      );
    case "confirmed":
      return <p role="status">Order {state.orderId} is confirmed.</p>;
    case "expired":
      return <p role="alert">Your 10-minute hold expired and the items went back on sale.</p>;
  }
}
```

**What great candidates add:**
- **A pure reducer is very easy to test:** a Vitest table of `(state, event) → expected state`, including "a late success for a given-up attempt is ignored".
- **Strict Mode calls reducers twice** in development. That is why `crypto.randomUUID()` lives in the handler.
- **Two IDs, two jobs.** `attemptId` protects the screen from old results. `checkoutId` is the idempotency key that protects the customer's money ([Chapter 3](#react-state)).

**Follow-up:** *Why not `useState` with a few booleans?*

**Answer:** Nine true/false values have 512 combinations, and maybe six are valid. That is how "loading and error at the same time" happened. A union makes invalid states impossible to write, and the reducer keeps every change in one place.

**Follow-up:** *When would you reach for XState?*

**Answer:** For states inside states or in parallel, delayed changes, started actors, or a picture of the states for product managers. For six simple states, a typed reducer is easier.

---

## Debugging scenarios

These six cases start with a symptom, as real bugs do.

Use the same method every time, and say it out loud. The method is **symptom → guess → evidence → root cause → fix → guard**. The guard is a test or a lint rule, so the bug cannot come back.

### Scenario 1 · The effect that never stops

**Symptoms:** PulseBoard's revenue chart flickers. The network tab shows `/api/revenue` being called without stopping, and Amit's API dashboard shows one browser making 40 requests a second.

**Short answer:** An object or array created during render is in the effect's dependency list, and the effect sets state. Each render creates a new object, the effect runs again, sets state and causes another render. The loop never ends.

**Finding the cause:** Add `console.count("revenue effect")`, or check "why did this render?" in the React DevTools Profiler. Then look at the dependencies:

```tsx
const filters = { creatorId, from: range.from, to: range.to }; // new object every render
useEffect(() => {
  fetchRevenue(filters).then(setData); // setData -> render -> new filters -> effect again
}, [filters]);
```

**Fix:** Depend on simple values and build the object *inside* the effect, with cancelling. Even better, let the query key do the work:

```tsx
const { data = [] } = useQuery({
  queryKey: ["revenue", creatorId, range.from, range.to],
  queryFn: ({ signal }) => fetchRevenue({ creatorId, from: range.from, to: range.to }, signal),
});
```

**Guard:** `react-hooks/exhaustive-deps` set to error, plus an MSW test that checks for exactly one request ([Chapter 5](#react-effects)).

### Scenario 2 · A hydration mismatch

**Symptoms:** After PulseStream Web moved to Next.js, creator pages log a hydration error (the server HTML and the browser's render do not match). React 19's comparison shows that the server drew "5 minutes ago" and the browser "6 minutes ago". For example, one second between the server and the phone can be enough for that. On some pages, the whole part of the tree is rendered again in the browser.

**Short answer:** The server HTML and the browser's first render must match exactly. These break that: time, locale, time zone, `typeof window` branches, random IDs and wrong HTML nesting.

**Finding the cause:** Read React's comparison. Then check for:

- `Date.now()`;
- `toLocaleString()` without a fixed time zone;
- `Math.random()`;
- `typeof window` branches during render;
- a `<div>` inside a `<p>`;
- browser extensions that add attributes.

**Fix:** Draw something that is always the same on the server, then change it in the browser after hydration:

**`PostedAt.tsx`**

```tsx
"use client";
import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
const ist = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function relative(date: Date): string {
  const minutes = Math.round((date.getTime() - Date.now()) / 60_000);
  return Math.abs(minutes) < 60 ? rtf.format(minutes, "minute") : rtf.format(Math.round(minutes / 60), "hour");
}

// Props stay serialisable (a string), so a Server Component can render this.
export function PostedAt({ iso }: { iso: string }) {
  // false on the server and during hydration, true afterwards
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const date = new Date(iso);
  return <time dateTime={iso}>{isClient ? relative(date) : ist.format(date)}</time>;
}
```

**Guard:** Use `suppressHydrationWarning` only on one element whose text is allowed to differ, such as a time (it works one level deep). Also run an end-to-end test that fails on console errors ([Chapter 12](#react-server-components)).

### Scenario 3 · State that resets unexpectedly

**Symptoms:** In live chat, the message that Raju has half typed disappears every time a new message arrives. No code calls `setText("")`.

"So something empties the box," says the candidate, and searches the code. Nothing does.

"And now?" asks the interviewer.

It's quiet for a moment. "Then perhaps nobody empties it," says the candidate. "Perhaps it's a new box."

**Short answer:** The message box is being **remounted** (removed and created again). React keeps state by the component's **type and position** in the tree. A component defined inside another component is a new type on every render. A changing `key` or a changed wrapper does the same.

**Finding the cause:** Add `useEffect(() => () => console.log("unmount"), [])` to the message box. It logs on every message. Then look at the parent:

```tsx
function ChatPanel({ messages }: { messages: Message[] }) {
  function Composer() { /* useState for the text */ } // a NEW component type every render
  return (<><MessageList messages={messages} /><Composer /></>);
}
```

**Fix:** Move `Composer` to module level. Also check for `key={messages.length}` or `key={Math.random()}` on the message box. And check for `{isMobile ? <Sheet><Composer /></Sheet> : <Composer />}`, which changes its position when the layout changes.

**Guard:** React Compiler's lint reports components created during render. A test types, receives a message and checks that the text is still there ([Chapter 1](#react-how-it-works)).

### Scenario 4 · Context causing app-wide re-renders

**Symptoms:** During a Drop, typing in search is slow. The Profiler shows 1,400 components rendering again every second, each with "Context changed".

**Short answer:** One context holds fast-changing data (the live viewer count) together with slow data (user, theme, cart). Every update creates a new value, and every reader renders again, even if it does not use the count.

**Finding the cause:** The Profiler's "why did this render?" points at `AppContext`. Its value is `{ user, theme, cart, viewerCount }`, and `viewerCount` changes every second.

**Fix:** Split contexts by how often they change, and move fast-changing values to an external store with selectors:

**`viewerCountStore.ts`**

```ts
import { useSyncExternalStore } from "react";

let count = 0;
const listeners = new Set<() => void>();

export const viewerCountStore = {
  set(next: number) {
    count = next;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => count,
};

export function useViewerCount(): number {
  return useSyncExternalStore(viewerCountStore.subscribe, viewerCountStore.get, viewerCountStore.get);
}
```

Now only the one badge that shows the count renders again. Zustand with selectors does the same with less code ([Chapter 7](#react-context-state)).

**Guard:** A review rule: nothing that changes every second goes into context.

### Scenario 5 · Chunk-load errors after every deploy

**Symptoms:** After each PulseBoard deploy, Application Insights shows many errors "Failed to fetch dynamically imported module: /assets/Checkout-9f3a1c.js". This lasts about two hours.

**Short answer:** Users with an old tab open still run the old `index` bundle. It points to chunks named by their content, which the deploy deleted. When they open a page that loads on demand, the chunk is gone. For example, Priya opens PulseBoard in the morning, and the deploy comes at noon. In the afternoon, she clicks on a page that she hasn't opened yet.

**Finding the cause:** The failing addresses have old hashes, from sessions that started before the deploy.

**Fix:** Keep the assets of earlier releases for a few days (they never change, so this is safe). Tell users when a new version is ready, and reload once on a preload error:

**`main.tsx`** (Vite)

```ts
window.addEventListener("vite:preloadError", (event) => {
  const key = `reloaded-for-${import.meta.env.VITE_BUILD_SHA}`;
  try {
    if (sessionStorage.getItem(key)) return; // already tried: let the error boundary show a message
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});
```

For Next.js, look at its version-skew protection options for your host (check the docs). The deploy side is in [Chapter 16](#react-azure-deploy), including how to keep old assets on Static Web Apps or Blob Storage behind Front Door.

**Guard:** An end-to-end test that loads build N, deploys build N+1 and then changes page.

### Scenario 6 · A Server Action that trusts client input

**Symptoms:** A creator's Drop price changed to ₹1 overnight. The logs show that it came through the `updateDropPrice` Server Action, from another creator's session.

**Short answer:** Server Functions are **public HTTP endpoints**. An attacker controls their arguments. This one trusted a `creatorId` argument to decide permission, and never checked the price.

"But only the owner sees the button," says the candidate.

"Does every request come from your button?" asks the interviewer.

"No," says the candidate slowly. "So the server has to ask again, every time."

**Finding the cause:**

```ts
"use server";
export async function updateDropPrice(dropId: string, creatorId: string, priceRupees: number) {
  await db.drops.update({ where: { id: dropId, creatorId }, data: { priceRupees } }); // trusts the caller
}
```

**Fix:** Find out who the user is from the session, check that they may change this item, and check all input:

**`app/drops/actions.ts`**

```ts
"use server";
import { z } from "zod";
import { updateTag } from "next/cache";
import { getSession } from "@/server/auth";
import { drops } from "@/server/data";

const input = z.object({ dropId: z.string().min(1).max(64), priceRupees: z.number().int().min(1).max(500_000) });

export async function updateDropPrice(raw: unknown) {
  const session = await getSession(); // identity comes from the cookie, never from arguments
  if (!session) return { ok: false as const, error: "Please sign in again." };

  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "That price isn't valid." };

  const drop = await drops.findById(parsed.data.dropId);
  if (!drop || drop.creatorId !== session.creatorId) return { ok: false as const, error: "Drop not found." };
  if (drop.status !== "scheduled") return { ok: false as const, error: "Live Drops can't be repriced." };

  await drops.updatePrice(drop.id, parsed.data.priceRupees);
  updateTag(`drop:${drop.id}`);
  return { ok: true as const };
}
```

**Guard:** A security test that calls the action directly with another creator's Drop. And keep the RSC packages patched. The React2Shell advisory in December 2025 showed that the Server Function endpoint *itself* can be attacked ([Chapter 15](#react-security)).

---

## Frontend system design rounds

These rounds ask you to design the browser side of a product. Start with users and needs, and only then talk about tools.

> [!IMPORTANT]
> Keep the backend as a box with an API, unless the interviewer asks for more.

### The framework

Frontend system design is not backend design with a browser added on top. Interviewers want to see how you structure the **browser side**: rendering, state, data flow, speed on real devices, accessibility and security. Use these eight steps.

| Step | Questions to answer | Time (45 min) |
|---|---|---|
| **1 · Requirements** | Users, devices, network, scale, SEO, real-time, offline, i18n. What is not included? | 5 |
| **2 · Architecture** | Rendering strategy (CSR, SSR, RSC), the component tree, team boundaries | 8 |
| **3 · Data and state model** | Server state, client state, URL state. Entity shapes, cache keys, normalisation | 7 |
| **4 · Interfaces and APIs** | Component contracts, endpoints, pagination, the real-time protocol | 6 |
| **5 · Performance** | Budgets, Core Web Vitals, code splitting, virtualisation, Geeta's phone | 6 |
| **6 · Accessibility** | Semantics, focus, live regions, keyboard, reduced motion | 4 |
| **7 · Security** | XSS, tokens, CSRF, CSP, trusting input | 4 |
| **8 · Observability** | Real-user monitoring, errors, custom metrics, feature flags | 5 |

> **Watch out!** The usual failure is to spend 30 minutes on the backend. Say "I will treat the backend as an API" and move on, unless they pull you back.

The candidate has drawn three servers and a queue. "And what does Geeta see now?" asks the interviewer.

The candidate looks at the board. There's no phone on it. "Let me start again," says the candidate. "With her."

### Round 1 · PulseStream live chat for a Mega Drop

**The task:** *"Design the live chat panel for Priya's Mega Drop: two million people watching at the same time, on everything from laptops to Geeta's cheap Android."*

**Short answer:**

- Keep the socket and the message buffer **outside React**, in a store.
- Send updates to the screen in groups, about 10 times a second.
- Limit and virtualise the visible list.
- Keep the message box separate, so typing never waits for the list.
- Treat the stream as a *sample of a broadcast*, not a chat where every message must arrive.

**1 · Requirements.** A fast stream with slow mode (one message every 10 seconds), marked messages from the creator and moderators, deletes and one pinned message. Typing INP under 200 ms on cheap phones, unstable networks, and Hindi, Spanish and Japanese text.

"Two million people are watching," says the interviewer. "Does Raju see every message?"

"No, and nobody could read them all," says the candidate. "He's angry only when his own typing gets slow."

Not included: every viewer seeing every message. The server sends only a **sample** ([the chat case study](#sd-case-chat) explains the backend).

**2 · Architecture.**

```mermaid
flowchart LR
  subgraph Browser["Viewer browser"]
    CONN["Connection manager<br/>WebSocket, backoff, resume"]
    STORE["Chat store<br/>ring buffer of 300"]
    LIST["Message list<br/>virtualised rows"]
    COMP["Composer<br/>local state, slow mode"]
  end
  GW["Realtime gateway<br/>pub/sub per room"]
  API["Chat API<br/>send, moderate, limits"]
  GW -->|"sampled stream"| CONN
  CONN -->|"batched every 100 ms"| STORE
  STORE -->|"useSyncExternalStore"| LIST
  COMP -->|"POST with clientMessageId"| API
  API --> GW
```

**3 · Data and state model.** Messages and events are discriminated unions:

```ts
type ChatMessage = {
  id: string;
  seq: number;
  clientMessageId?: string; // dedupes my own optimistic message
  author: { id: string; name: string; role: "viewer" | "creator" | "moderator" };
  text: string;
  status: "sent" | "pending" | "failed";
};

type ChatEvent =
  | { type: "message"; message: ChatMessage }
  | { type: "delete"; id: string }
  | { type: "pin"; id: string | null }
  | { type: "slow-mode"; seconds: number };
```

The store keeps a ring buffer (a fixed-size list that drops the oldest) of 300 messages. Each update publishes a new array that never changes, as the snapshot. The text in the message box stays local state.

**4 · Interfaces.** Get a short-lived ticket with the session cookie. Send it in the first message of the socket, not in the URL, so it never appears in logs. Events carry a `seq` (sequence number).

Sending is a `POST` with a `clientMessageId`, so a retry never posts twice. After reconnecting, continue after the last `seq`, or jump to live.

**5 · Performance.** Send groups of updates in a transition, so typing stays urgent. Keep at most about 150 rows in the DOM and virtualise, with memoised rows (React Compiler does this). Scroll automatically only when the reader is near the bottom. If not, show "48 new messages ↓". Stop rendering in hidden tabs.

**6 · Accessibility.** `role="log"` announces every message by default, which is far too much for a screen reader at 50 a second. Turn its `aria-live` off. Announce only mentions and creator messages through a separate polite area, and offer **Pause chat**.

**7 · Security.** Text only, never `dangerouslySetInnerHTML`. Links must be on an `https:` allowlist, with `rel="ugc noopener noreferrer"`. Slow mode in the browser is only for the user's comfort; the server enforces the limits.

**8 · Observability.** Send these to Application Insights as custom events (a sample of them). Send messages drawn per second, time for each update and long tasks. Also send INP of the message box, reconnects and socket errors.

**Follow-up:** *Why not call `setMessages` for every socket event?*

**Answer:** Socket events arrive in separate tasks. So 50 events a second means up to 50 renders a second of a big list. Updating from a store every 100 ms limits it to 10, however many messages arrive. It also makes it easy to drop messages when the browser cannot keep up.

**Follow-up:** *Geeta loses signal for 30 seconds. What does she see, and what happens on reconnect?*

**Answer:** She sees a "Reconnecting…" message over a chat that she can still read. Her waiting messages are marked "Not sent, tap to retry". Reconnect with exponential backoff (wait longer each time) **and jitter** (a random extra wait). Then two million browsers do not return in the same second ([System Design, Chapter 8](#sd-resilience)).

Then continue from the last `seq`, or skip to live.

**Follow-up:** *INP on the composer is 700 ms during the Drop. Where do you look?*

**Answer:** Record a trace with React's Performance Tracks. Usually the list renders again in the same task as the key press. Keep the message box state local, update the list in a transition (or with `useDeferredValue`), virtualise and check that rows are memoised ([Chapter 11](#react-performance)).

### Round 2 · PulseBoard's analytics dashboard

**The task:** *"Design the PulseBoard dashboard that Priya's team uses during and after a Drop: key numbers (KPIs), charts, a big table of orders, filters and CSV export."*

**Short answer:**

- The URL is the one true source for filters.
- Load the data for every widget **in parallel** through TanStack Query with key factories.
- Give each widget its own Suspense and error boundary.
- Send live KPIs over SSE into the query cache.
- Virtualise the orders table, with sorting and pages on the server.
- Run exports as server jobs.

**1 · Requirements.** Teams of 5 to 10 with roles (owner, analyst, moderator). Twelve widgets, date ranges with comparison, links that can be shared, live tiles every 5 seconds during a Drop, and up to 200,000 orders. Mostly laptops. The data comes from Nisha's store of totals calculated in advance.

**2 · Architecture.**

```mermaid
flowchart TB
  URL["URL search params<br/>range, drop, compare"]
  subgraph App["PulseBoard SPA"]
    LOADER["Route loader<br/>prefetch all widgets"]
    QC["TanStack Query cache<br/>key factories"]
    KPI["KPI tiles<br/>live every 5 s"]
    CHARTS["Charts<br/>lazy ChartKit chunk"]
    TABLE["Orders table<br/>virtualised, server paged"]
  end
  BFF["BFF<br/>cookie session, aggregates"]
  SSE["Live metrics<br/>SSE stream"]
  URL --> LOADER --> QC
  QC --> KPI
  QC --> CHARTS
  QC --> TABLE
  QC -->|"HTTPS"| BFF
  SSE -.->|"setQueryData"| KPI
```

**3 · Data and state model.** **URL state** holds the filters, checked with a schema ([Chapter 9](#react-routing)). **Server state** lives in TanStack Query, with keys made from those filters (`dashboardKeys.revenue(creatorId, range)`). **UI state** stays local. SSE events change only the KPI keys with `setQueryData`.

**4 · Interfaces.**

- `GET /creators/{id}/metrics/revenue?from&to&granularity` returns totals calculated in advance.
- `GET /creators/{id}/orders?cursor&sort&filter` sorts and filters on the server.
- `POST /creators/{id}/exports` returns a job ID.

**5 · Performance.** The loader loads every widget in parallel, so requests do not wait for each other, and each widget suspends on its own. Charts are loaded only when needed. `keepPreviousData` keeps the old chart visible while a new date range loads. The table is virtualised, and heavy calculations run in a Web Worker.

**6 · Accessibility.** Charts get a text summary and a "view as table" button. Colour is never the only sign. Live tiles announce only alerts at a limit ("Sold out"), not every update.

**7 · Security.** The BFF holds the tokens, and the browser gets an HttpOnly cookie. The server checks permission by creator and role (analysts cannot see payouts). Exports escape cells that start with `=`, `+`, `-` or `@`, to block spreadsheet formula injection.

**8 · Observability.** Load time of each widget as custom marks, query error rate by key, Web Vitals and feature flags for new widgets. Correlation IDs go from the fetch wrapper to the backend ([Chapter 8](#react-server-state)).

**Follow-up:** *One widget's API takes 8 seconds. How do you stop it slowing the whole page?*

**Answer:**

- Give it its own Suspense and error boundary, so the other widgets still show.
- Start its query in parallel.
- Show old data while it refreshes.
- Add a time limit with "Retry".

Then fix the cause with Nisha: an endpoint with totals calculated in advance.

**Follow-up:** *A shared link must show exactly what I see. How?*

**Answer:** Put every choice that changes the view into the URL, and check it, so bad links fall back safely. When sharing, turn "last 7 days" into fixed dates and include the time zone. For example, a link that Priya sends on Friday would show other days on Monday. If not, a colleague in Madrid sees a different "today".

**Follow-up:** *Priya wants to export two million rows.*

**Answer:** Not in the browser. A server job writes the rows to Blob Storage and sends her a short-lived link. The browser only shows progress.

### Round 3 · A news feed with infinite scroll

**The task:** *"Design PulseStream's home feed on the web. It has video and image posts mixed, endless scrolling, likes and comments. It must be fast on mid-range phones."* (How the backend sends and ranks posts is in [the news feed case study](#sd-case-news-feed).)

**Short answer:**

- Render the first page on the server as Server Components, for a fast LCP.
- Continue in the browser with a cursor-based `useInfiniteQuery`.
- Virtualise, and measure the height of rows.
- Let one viewport observer decide which single video plays automatically.
- Show a small "new posts" button instead of adding content above the reader.

**1 · Requirements.** Show pages of 20 posts. Play one muted video automatically at a time, when half visible. Use optimistic likes and a "12 new posts" button. Restore the scroll position on Back. Keep LCP under 2.5 seconds on 4G. No automatic video for users with data saver or reduced motion.

**2 · Architecture.**

```mermaid
flowchart TB
  subgraph Server["Next.js server"]
    RSC["Feed page<br/>Server Component, page 1"]
  end
  subgraph Client["Browser"]
    FEED["Feed list<br/>useInfiniteQuery, virtualised"]
    VIEW["Viewport observer<br/>sentinel and autoplay"]
    PLAYER["Active video<br/>one at a time"]
    PILL["New posts pill"]
  end
  FAPI["Feed API<br/>cursor pages"]
  RSC -->|"HTML and page 1 data"| FEED
  FEED -->|"next cursor"| FAPI
  VIEW --> FEED
  VIEW --> PLAYER
  FAPI -.->|"newer posts count"| PILL
```

**3 · Data and state model.** Page 1 arrives from the server as the first data of the infinite query. The cache holds `InfiniteData<FeedPage>` with pages of `{ items, nextCursor }`, and the detail view has its own key. The ID of the playing video is in a very small external store, which the viewport observer writes.

**4 · Interfaces.** `GET /v1/feed?cursor={opaque}&limit=20` returns `{ items, nextCursor }`. A count of new posts, checked regularly or pushed, controls the button. Likes are a `PUT` or `DELETE` that is safe to repeat.

**5 · Performance.** Render page 1 on the server and load only the first video poster early. Give images and videos a fixed size (no layout shift), load about two screens early, limit memory with `maxPages` and virtualisation, and unload videos that are off screen.

Keep cards as Server Components, with `"use client"` only on the like button and the video player.

**6 · Accessibility.** The ARIA feed pattern (as in Drill 7), a "Load more" backup, captions, visible pause controls, and automatic video that respects `prefers-reduced-motion`.

**7 · Security.** Captions and comments are shown as text. Links go through a URL allowlist. Data about which posts were seen carries IDs, never personal data in URLs.

**8 · Observability.** Send "post seen" records in groups with `navigator.sendBeacon`. Track how far people scroll, video start time and Web Vitals by device class, so Geeta's experience is measured, not guessed.

**Follow-up:** *Raju likes a post in the feed, opens it, unlikes it in the detail view and goes back. How does the feed stay correct?*

**Answer:** Both views read one query cache. The mutation updates the detail key, changes the item in every cached feed page with `setQueriesData`, and invalidates when the request ends. So the feed shows the right state at once when he returns.

Another choice is a normalised store (each item stored once), when many views share many items.

**Follow-up:** *Back navigation loses the scroll position. Fix it.*

**Answer:** Keep the infinite query cached (a long enough `gcTime`), so the same pages show at once. Save the scroll position, or the ID of the first visible item, for each history entry in `sessionStorage`.

Restore it after the first render (the virtualiser's starting position helps). Loading again from page 1 would make the position point at different content.

**Follow-up:** *How do you show new posts without moving what Raju is reading?*

**Answer:** Never add content above what is on screen. Show the button. On tap, load again and scroll to the top in one clear movement. If something must be added above, use scroll anchoring (`overflow-anchor`) or correct the scroll position in a layout effect.

---

## Key takeaways

1. **Say your decisions in a fixed order:** types and state shape, the normal path, then races, errors and accessibility.
2. **Most live-coding bugs are timing bugs.** Cancel or label requests, use functional updates, and calculate values instead of storing them.
3. **External stores belong in `useSyncExternalStore`** with stable snapshots, for localStorage, sockets, clocks or viewer counts.
4. **Accessibility is part of "working".** Focus handling, ARIA patterns (dialog, tabs, feed) and live areas are scored. They are not optional.
5. **Debug with a method:** symptom, guess, evidence, root cause, fix, guard. Object identity, dependencies and keys explain most "strange" React bugs.
6. **Server Functions are public endpoints.** Check the user, check permission and check input inside every one, and keep RSC packages patched.
7. **Frontend system design is about the browser side:** rendering, who owns state, real devices, accessibility, security and observability.

## Check your knowledge

**1. In a live-coding round, what should you say out loud first?**

<details><summary>Show answer</summary>

Start with the types and the shape of the state. Then cover the normal path, and after that races, errors and accessibility.

</details>

**2. How do you stop an old search result from appearing?**

<details><summary>Show answer</summary>

Cancel the previous request in the effect cleanup. Also show a result only if its search matches the current one.

</details>

**3. A chart calls the same API without stopping. What is a likely cause?**

<details><summary>Show answer</summary>

An object or array made during render is in the effect's dependencies, and the effect sets state. Each render then starts the effect again.

</details>

## Next steps

- [Interview bank · Tier 3, principal and architect](#react-interview-tier3)
- [Chapter 5 · Mastering useEffect, and when you don't need it](#react-effects)
- [Chapter 14 · Testing strategy](#react-testing)

## Sources

- react.dev, "useSyncExternalStore", "useOptimistic", "useEffectEvent", "useReducer" and "createPortal" references: https://react.dev/reference/react
- react.dev, "Synchronizing with Effects", "You Might Not Need an Effect" and "Preserving and Resetting State": https://react.dev/learn
- react.dev, "hydrateRoot" (hydration mismatches) and "Activity": https://react.dev/reference/react-dom/client/hydrateRoot and https://react.dev/reference/react/Activity
- React blog, "React 19.2" (`useEffectEvent`, `<Activity>`, Performance Tracks): https://react.dev/blog
- TanStack Query v5, "Optimistic Updates" and "Infinite Queries": https://tanstack.com/query/latest
- TanStack Virtual v3: https://tanstack.com/virtual/latest
- React Hook Form, `useForm` and `setError`: https://react-hook-form.com/docs
- Zod 4 documentation: https://zod.dev
- Next.js docs, "Server Actions and Mutations" and "Data Security": https://nextjs.org/docs
- Vite, "Building for Production" (load error handling, `vite:preloadError`): https://vite.dev/guide/build
- WAI-ARIA Authoring Practices Guide: Dialog (Modal), Tabs and Feed patterns: https://www.w3.org/WAI/ARIA/apg/patterns/
- MDN: IntersectionObserver, AbortController, the `inert` attribute and `<dialog>`: https://developer.mozilla.org/
- web.dev, "Interaction to Next Paint (INP)": https://web.dev/articles/inp
- Testing Library, user-event v14: https://testing-library.com/docs/user-event/intro
- OWASP, "CSV Injection": https://owasp.org/www-community/attacks/CSV_Injection
