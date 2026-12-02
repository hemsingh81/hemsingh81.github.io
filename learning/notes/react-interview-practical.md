---
title: Interview bank · Live coding, debugging and frontend system design
track: React
date: 2026-12-01
summary: Ten React 19 and TypeScript live-coding drills, six production debugging scenarios and three frontend system design rounds, each with a short answer, a complete solution, what great candidates add and realistic follow-ups.
---

## In short

The other tiers of the React interview bank test what you *know*. This one tests what you can *build, fix and design* against the clock: **10 live-coding drills** with complete React 19 + TypeScript solutions, **6 debugging scenarios** from PulseStream's production history and **3 frontend system design rounds**. Each item gives a short answer first, then depth, then the follow-ups interviewers actually ask.

> **Aha!** In a live round, nobody expects perfect code. They expect you to **narrate** good decisions: the state shape first, then the happy path, then races, errors and accessibility, in that order and out loud.

## How frontend interview loops run

Loops vary by company, but most senior frontend loops share a shape:

| Round | Length | What you do | What they score |
|---|---|---|---|
| Technical screen | 45–60 min | A small component or hook in a shared editor, plus JavaScript questions | Fundamentals, communication |
| Live coding (1–2 rounds) | 45–60 min | Build a UI piece end to end: the drills below | Working code, React mental model, edge cases, accessibility |
| Debugging or code review | 45 min | Find and fix bugs in an existing component or PR | Method: symptom, hypothesis, evidence, root cause |
| Frontend system design | 45–60 min | Design a product surface: chat, dashboard, feed | Structure, trade-offs, performance, accessibility, security |
| Behavioural and leadership | 45 min | Past projects, conflict, influence | Scope and ownership (see [Tier 3](#react-interview-tier3)) |

**The 45-minute live-coding rhythm:**

```mermaid
flowchart LR
  A["Clarify<br/>3 to 5 min"] --> B["Types and state shape<br/>5 min"]
  B --> C["Happy path that runs<br/>15 min"]
  C --> D["Harden: races, errors, a11y<br/>10 min"]
  D --> E["Tests and follow-ups<br/>10 min"]
```

**How to talk while you code:**

- **Ask about the environment first.** "Can I use TanStack Query, or should I write the fetch by hand?" Both answers are fine. Not asking isn't.
- **Write the types before the JSX.** A discriminated union for state tells the interviewer you've thought about impossible states before they ask.
- **Say what you're skipping.** "I'll hard-code the styles and come back to keyboard support." A conscious skip reads as prioritisation, not ignorance.

**Red flags interviewers listen for:** fetching in an effect with no cleanup, `key={index}` on a list that reorders, a `useEffect` to compute derived state, ignoring keyboard users, and saying "I'd just use a library" without being able to explain what the library does.

---

## Live-coding drills

### Drill 1 · Debounced search with race-free fetching

**The prompt:** *"Here's a creator search box. Call `/api/creators?q=` as the user types, but don't hammer the API, and never show results for an older query. You have 25 minutes."*

**Hint:** These are two separate problems: *when* to fetch (debounce) and *which response wins* (abort, or tag each result with its query).

**Short answer:** Debounce the input **value** rather than the fetch function. Fetch in an effect keyed on the debounced value, abort the previous request in the cleanup, and only render a result whose query matches the current one.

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
- **Belt and braces:** aborting saves bandwidth, and the query tag guarantees correctness.
- **Nothing stored that can be derived.** "Loading" and "too short" are computed during render.
- **The production version** is three lines of TanStack Query: `queryKey: ["creators", "search", query]`, `queryFn: ({ signal }) => search(query, signal)`, `enabled: query.length >= 2` and `placeholderData: keepPreviousData`. The cache key *is* the race fix ([Chapter 8](#react-server-state)).

**Follow-up:** *Why not use `useDeferredValue` instead of a debounce?*

**Answer:** They solve different problems. `useDeferredValue` lets React render an expensive list with a lagging value while the input stays responsive, but it doesn't reduce **network** calls: a fetch keyed on the deferred value still fires for almost every keystroke. Debounce the network, and defer the expensive rendering. On Savita's budget phone you might use both.

**Follow-up:** *How would you test the race?*

**Answer:** With MSW, make the handler for `q=an` respond after 500 ms and `q=anu` after 50 ms. With user-event, type "anu" and advance fake timers past the debounce. Assert that the "anu" results appear and that the "an" results never appear, even after the slow response lands ([Chapter 14](#react-testing)).

---

### Drill 2 · Fix a stale-closure timer bug

**The prompt:** *"Mihir's Drop countdown freezes at 59 seconds. Find the bug, fix it, then make the countdown accurate."*

```tsx
// Mihir's version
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

**Short answer:** The interval closure captured `left` from the **first render's snapshot** (60), so every tick sets 60 − 1 = 59. A functional update (`setLeft(l => l - 1)`) fixes the freeze. For accuracy, don't count ticks at all: derive the remaining time from a deadline.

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
- **Why ticks drift.** Intervals are throttled in background tabs and delayed by long tasks. Deriving from `endsAt` self-corrects on the next tick.
- **Clock skew.** The device clock can be wrong. Send `serverNow` with `endsAt` and apply the offset.
- **Strict Mode** runs setup, cleanup and setup again in development, so if the component mounts already expired, `onExpire` fires twice in development. Make the handler idempotent.

**Follow-up:** *Why is `useEffectEvent` better than adding `onExpire` to the dependencies?*

**Answer:** If `onExpire` is an inline arrow in the parent, it's a new function on every render, so the effect would tear down and restart the interval on every parent render. `useEffectEvent` gives the effect a stable function that always reads the latest props, so the effect depends only on what it actually synchronises: `expired`.

**Follow-up:** *A grid shows 200 Drop countdowns. What changes?*

**Answer:** Don't run 200 intervals. Create one shared clock store (a single interval plus a subscriber set) and read it with `useSyncExternalStore`, so every tile re-renders from one tick. Tiles that are off screen can unsubscribe through `<Activity>` or virtualisation.

---

### Drill 3 · A typed `useLocalStorage` with `useSyncExternalStore`

**The prompt:** *"Write a `useLocalStorage` hook. It must be typed, stay in sync across components and tabs, survive server rendering, and not crash in privacy mode."*

**Hint:** localStorage is an **external store**. What must `getSnapshot` return so that React doesn't loop?

**Short answer:** Subscribe to the `storage` event (other tabs) plus a custom event (this tab), and use the **raw string** as the snapshot, because strings compare by value. Parse and validate it in `useMemo`, give a `null` server snapshot, and read fresh from storage inside the setter.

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
- **Validate what you read.** localStorage is user-editable and may hold a value from an older version of the app. The type guard turns garbage into the fallback.
- **SSR for free.** During hydration React uses the server snapshot (`null`, so the fallback), then re-renders with the real value. There's no hydration mismatch.
- **Stable inputs.** Pass a module-level constant for an object `fallback`, or the memo and setter change identity on every render. The React Compiler memoises an inline literal in the caller for you.
- **Never store secrets or tokens here** ([Chapter 15](#react-security)).

**Follow-up:** *Why not `useState` initialised from localStorage, plus an effect that writes back?*

**Answer:** Two components with the same key drift apart, other tabs never sync, and SSR forces a flash or a mismatch. `useSyncExternalStore` gives one source of truth, tear-free snapshots and explicit server behaviour.

**Follow-up:** *What happens if `getSnapshot` returns `JSON.parse(raw)`?*

**Answer:** Every call returns a new object. React compares snapshots with `Object.is`, sees a "change" every time, re-renders, calls `getSnapshot` again and loops. React warns that the result of `getSnapshot` should be cached. Snapshots must be immutable and stable between changes.

---

### Drill 4 · A virtualised 10,000-row list

**The prompt:** *"PulseBoard's orders page renders 10,000 rows and freezes for two seconds. Make it smooth."*

**Hint:** The browser can lay out about 30 visible rows cheaply. What happens to the other 9,970?

**Short answer:** Virtualise: render only the rows in (and just around) the viewport inside a spacer as tall as the full list, and position each visible row absolutely. TanStack Virtual handles the maths.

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
- **Accessibility.** `aria-setsize` and `aria-posinset` tell screen readers "row 512 of 10,000", even though only 30 rows exist in the DOM. The scroll container is focusable for keyboard scrolling. `role="list"` restores list semantics that some browsers drop when list styles are removed.
- **Stable keys** come from order IDs, not indexes, so a re-sorted list doesn't reuse the wrong rows.
- **Filtering** goes in a transition (`useTransition`) so typing stays urgent ([Chapter 11](#react-performance)).
- **React Compiler note.** The compiler's lint may flag `useVirtualizer` as an incompatible library and skip that component. That's fine, and expected (check the docs).

**Follow-up:** *Rows have variable heights because comments wrap. What changes?*

**Answer:** Measure them. Pass `ref={virtualizer.measureElement}` and `data-index={row.index}` on each row, drop the fixed `height`, and give a generous `estimateSize`. Expect small scroll jumps as estimates are corrected; more overscan and better estimates reduce them.

**Follow-up:** *What does virtualisation break?*

**Answer:** Find-in-page (off-screen rows don't exist), printing, anchor links and screen-reader browse modes. Mitigate with in-app search, server-side pagination and export. For a few hundred rows, CSS `content-visibility: auto` keeps everything in the DOM.

---

### Drill 5 · An optimistic like with rollback

**The prompt:** *"Likes feel slow on PulseStream: the heart waits 400 ms for the server. Make it instant, and handle failure honestly."*

**Hint:** Update the cache **before** the request, remember the old value, and restore it if the request fails.

**Short answer:** With TanStack Query: in `onMutate`, cancel in-flight fetches, snapshot the cached post, write the optimistic value and return the snapshot. In `onError`, restore the snapshot, and in `onSettled`, invalidate to resync with the server. With React 19 and a Server Action, `useOptimistic` does the rollback automatically when the transition ends.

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

One tap through the TanStack Query version:

```mermaid
sequenceDiagram
  participant K as Kunal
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
- **`useOptimistic` only shows the optimistic value while the transition runs.** The Server Action must refresh the real data (for example with `updateTag` or `refresh()` in Next.js 16), or the like visibly "un-happens" when the transition ends.
- **Idempotent API.** `PUT` and `DELETE` with the desired state survive retries and double taps; a "toggle" endpoint doesn't.
- **Update every copy** of the post (the feed's infinite query too) with `setQueriesData`.

**Follow-up:** *Kunal taps the heart five times in a second. What happens?*

**Answer:** Each tap sends the desired final state, and `cancelQueries` stops a refetch from overwriting the optimistic value. For strict ordering, TanStack Query v5 can serialise mutations that share a `scope` (check the docs). On the server, a like is idempotent set membership, not a counter increment.

**Follow-up:** *When should you NOT be optimistic?*

**Answer:** When failure is likely, or when a wrong guess costs money or trust: Drop checkout, payments, inventory during a Mega Drop, and anything irreversible. There, show a pending state and confirm only on the server's answer ([Chapter 8](#react-server-state)).

---

### Drill 6 · An accessible modal with a focus trap and a portal

**The prompt:** *"Build the 'Report comment' modal. Keyboard and screen-reader users must be able to use it fully."*

**Hint:** List what has to happen when it opens (focus moves in, background inert, Escape works) and when it closes (focus returns to the trigger).

**Short answer:** Render into `document.body` with a portal, and use `role="dialog"`, `aria-modal="true"` and `aria-labelledby`. On open, remember the focused element, make the app root `inert`, lock scrolling and focus the first control. Trap Tab and Shift+Tab, close on Escape, and restore everything in the cleanup.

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
- **The platform can do most of this.** A native `<dialog>` opened with `showModal()` gives you the top layer, an inert background and Escape handling. A headless library (React Aria, Radix UI) adds the edge cases ([Chapter 13](#react-a11y-design-system)). Write it by hand in the interview, then say what you'd use in production.
- **Nested modals** need a stack, so that only the top one traps focus and Escape closes one layer at a time.

**Follow-up:** *Why a portal, and what's the gotcha?*

**Answer:** A portal escapes ancestors' `overflow: hidden`, transforms and stacking contexts, which would otherwise clip the modal or trap it under other layers. The gotcha: React events **bubble through the React tree**, not the DOM tree. A click inside the modal still reaches an `onClick` on the component that rendered it, even though the DOM nodes live under `body`.

**Follow-up:** *How do you test it?*

**Answer:** With Testing Library and user-event: open it, assert focus is inside, tab past the last control and assert it wraps, press `{Escape}` and assert the trigger has focus again. Add an axe check and a Playwright test for real focus behaviour ([Chapter 14](#react-testing)).

---

### Drill 7 · An infinite feed with IntersectionObserver

**The prompt:** *"Build PulseStream's home feed: load 20 posts, and load the next 20 when the user nears the bottom."*

**Hint:** Watch a sentinel element below the list, not scroll events. In React 19, a ref callback can return its own cleanup.

**Short answer:** Use `useInfiniteQuery` with a cursor, and an IntersectionObserver on a sentinel with a generous `rootMargin`. Fetch the next page when the sentinel intersects, unless a fetch is already running or there are no more pages.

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
- **Why the ref callback re-runs:** when `isFetchingNextPage` flips, the callback changes, React runs the old cleanup and attaches a fresh observer, which fires at once if the sentinel is still visible.
- **A "Load more" button** as a fallback, so keyboard users can reach the footer and older browsers still work.
- **The ARIA feed pattern:** `role="feed"`, `aria-busy` while loading, and articles with `aria-posinset` (and `aria-setsize` of −1 while the total is unknown).

**Follow-up:** *Why a cursor and not `?page=3`?*

**Answer:** New posts arrive at the top while Kunal scrolls. With offsets, page 3 shifts down and he sees duplicates, or misses posts. An opaque cursor ("after this item") stays stable. The backend side of this is in [the news feed case study](#sd-case-news-feed).

**Follow-up:** *After 40 pages, Savita's phone crawls. What do you do?*

**Answer:** Cap memory and DOM size. Virtualise the list with dynamic measurement, use `maxPages` in `useInfiniteQuery` (which needs `getPreviousPageParam` so dropped pages can come back), unload off-screen media, and add `content-visibility: auto` on cards.

---

### Drill 8 · A compound Tabs component

**The prompt:** *"Design system time. Build `Tabs` so teams can write `<Tabs.Root>`, `<Tabs.List>`, `<Tabs.Tab>` and `<Tabs.Panel>`, with full keyboard support."*

**Hint:** The parts need shared state without prop drilling. Then follow the WAI-ARIA tabs pattern for roles and arrow keys.

**Short answer:** Root owns the selected value (controlled or uncontrolled) and shares it through context. Tabs use `role="tab"` with `aria-selected` and `aria-controls` and a roving `tabIndex`. Arrow keys, Home and End move between tabs and select them, and each panel uses `role="tabpanel"` with `aria-labelledby`.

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
- **The props union makes misuse a type error:** either controlled (`value` plus `onValueChange`) or uncontrolled (`defaultValue`), never both.
- **React 19 idioms:** `use(TabsContext)` and `<TabsContext value>` as the provider, with no `.Provider`. Compound components are in [Chapter 2](#react-components), and Context in [Chapter 7](#react-context-state).

**Follow-up:** *Teams want inactive panels to keep their state (a half-filled form). How?*

**Answer:** Render every panel and wrap each in `<Activity mode={selected === value ? "visible" : "hidden"}>` (React 19.2). Hidden panels keep their state and DOM, their effects are cleaned up while hidden, and they render at low priority. The simpler option is the `hidden` attribute, but then effects keep running.

**Follow-up:** *Why context and not `cloneElement` to inject props?*

**Answer:** `cloneElement` only reaches *direct* children, so it breaks when someone wraps a tab in a tooltip, and it's hard to type. Context works at any depth with a typed contract.

---

### Drill 9 · A form with React Hook Form, Zod and server errors

**The prompt:** *"Build 'Schedule a Drop': a title, a price in rupees and a start time. Validate on the client, and show the server's errors on the right fields."*

**Hint:** One Zod schema shared with the server. Map the server's `422` response onto fields with `setError`.

**Short answer:** Use `useForm` with `zodResolver(dropSchema)` for instant client validation. On submit, POST with an idempotency key. On a `422`, call `setError(field, { type: "server", message })` for each field error, plus `setError("root.server", …)` for form-level errors, and focus the first bad field.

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
- **The server is the authority.** The BFF runs `dropSchema.safeParse(body)` too, plus rules only it can check ("you already have a Drop at that time"). Zod 4's error helpers (such as `z.flattenError`; check the docs) shape the `422` body.
- **`valueAsNumber`** keeps the form values typed as numbers, so the schema's input and output types match.
- **An idempotency key** generated once per form instance makes a double submit or a retried request create one Drop, not two.
- **Accessible errors:** `aria-invalid`, `aria-describedby`, a `role="alert"` summary and focus on the first invalid field ([Chapter 10](#react-forms)).

**Follow-up:** *Why React Hook Form instead of controlled inputs for a 40-field form?*

**Answer:** Controlled inputs re-render the whole form on every keystroke. React Hook Form registers mostly uncontrolled inputs and re-renders only what subscribes to a change. At 40 fields, that's laggy versus instant.

**Follow-up:** *How would this look with React 19 form Actions?*

**Answer:** `<form action={formAction}>` with `useActionState(scheduleDrop, initialState)`, where `scheduleDrop` is a Server Function that parses `FormData` with the same schema and returns `{ fieldErrors, formError }`. It works before JavaScript loads. RHF still gives nicer instant field feedback, and the two combine.

---

### Drill 10 · A `useReducer` checkout state machine

**The prompt:** *"Checkout has nine booleans and once showed 'loading' and 'error' together. Rebuild it so impossible states can't exist. The Drop holds stock for 10 minutes."*

**Hint:** Model **states** as a discriminated union, model **events** as another, and make the reducer the only place transitions happen.

**Short answer:** Six states, each carrying only the data valid in it. The reducer switches on state, then event, and ignores invalid transitions. Side effects (PayFlex calls, timers) live in handlers and effects, never in the reducer.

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

The six states and every transition the reducer allows; any other event, including a result for an abandoned attempt, is ignored:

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
- **A pure reducer is trivially testable:** a Vitest table of `(state, event) → expected state`, including "a late success for an abandoned attempt is ignored".
- **Strict Mode calls reducers twice** in development, which is why `crypto.randomUUID()` lives in the handler.
- **Two IDs, two jobs.** `attemptId` guards the UI against stale results, and `checkoutId` is the idempotency key that protects the customer's money ([Chapter 3](#react-state)).

**Follow-up:** *Why not `useState` with a few booleans?*

**Answer:** Nine booleans have 512 combinations, and maybe six are valid; that's how "loading and error at once" happened. A union makes invalid states unrepresentable, and the reducer keeps every transition in one place.

**Follow-up:** *When would you reach for XState?*

**Answer:** For hierarchical or parallel states, delayed transitions, spawned actors or a visual statechart for product managers. For six flat states, a typed reducer is simpler.

---

## Debugging scenarios

Use the same method every time, out loud: **symptom → hypothesis → evidence → root cause → fix → guard** (a test or a lint rule so it can't come back).

### Scenario 1 · The effect that never stops

**Symptoms:** PulseBoard's revenue chart flickers. The network tab shows `/api/revenue` firing continuously, and Sid's API dashboard shows one browser making 40 requests a second.

**Short answer:** An object or array created during render sits in the effect's dependency list, and the effect sets state. Each render creates a new object, the effect runs again, sets state and causes another render, and the loop goes on.

**Diagnosis:** Add `console.count("revenue effect")` or check the React DevTools Profiler's "why did this render?". Then look at the dependencies:

```tsx
const filters = { creatorId, from: range.from, to: range.to }; // new object every render
useEffect(() => {
  fetchRevenue(filters).then(setData); // setData -> render -> new filters -> effect again
}, [filters]);
```

**Fix:** Depend on primitives and build the object *inside* the effect, with an abort. Better still, let the query key do the work:

```tsx
const { data = [] } = useQuery({
  queryKey: ["revenue", creatorId, range.from, range.to],
  queryFn: ({ signal }) => fetchRevenue({ creatorId, from: range.from, to: range.to }, signal),
});
```

**Guard:** `react-hooks/exhaustive-deps` as an error, plus an MSW test that asserts exactly one request ([Chapter 5](#react-effects)).

### Scenario 2 · A hydration mismatch

**Symptoms:** After PulseStream Web's move to Next.js, creator pages log a hydration error. React 19's diff shows the server rendered "5 minutes ago" and the client "6 minutes ago". On some pages, the whole subtree re-renders on the client.

**Short answer:** Server HTML and the client's first render must match exactly. Time, locale, time zone, `typeof window` branches, random IDs and invalid HTML nesting all break that.

**Diagnosis:** Read React's diff, then check for `Date.now()`, `toLocaleString()` without a fixed time zone, `Math.random()`, `typeof window` branches in render, a `<div>` inside a `<p>`, and extensions injecting attributes.

**Fix:** Render something deterministic on the server, then switch on the client after hydration:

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

**Guard:** Use `suppressHydrationWarning` only on a single element whose text legitimately differs, such as a timestamp (it works one level deep), and run an E2E test that fails on console errors ([Chapter 12](#react-server-components)).

### Scenario 3 · State that resets unexpectedly

**Symptoms:** In live chat, Kunal's half-typed message vanishes every time a new message arrives. Nothing calls `setText("")`.

**Short answer:** The composer is being **remounted**. React preserves state by component **type and position** in the tree. A component defined inside another component is a new type on every render, and a changing `key` or a changed wrapper does the same.

**Diagnosis:** Add `useEffect(() => () => console.log("unmount"), [])` to the composer. It logs on every message. Then look at the parent:

```tsx
function ChatPanel({ messages }: { messages: Message[] }) {
  function Composer() { /* useState for the text */ } // a NEW component type every render
  return (<><MessageList messages={messages} /><Composer /></>);
}
```

**Fix:** Move `Composer` to module scope. Also check for `key={messages.length}` or `key={Math.random()}` on the composer, and for `{isMobile ? <Sheet><Composer /></Sheet> : <Composer />}`, which changes the composer's position when the layout flips.

**Guard:** The React Compiler's lint flags components created during render, and a test types, receives a message and asserts the text survives ([Chapter 1](#react-how-it-works)).

### Scenario 4 · Context causing app-wide re-renders

**Symptoms:** During a Drop, typing in search lags. The Profiler shows 1,400 components re-rendering every second, each with "Context changed".

**Short answer:** One context holds fast-changing data (the live viewer count) next to slow data (user, theme, cart). Every tick creates a new value, and every consumer re-renders, whether or not it reads the count.

**Diagnosis:** The Profiler's "why did this render?" points at `LiveAppContext`. Its value is `{ user, theme, cart, viewerCount }`, and `viewerCount` changes every second.

**Fix:** Split contexts by how often they change, and move high-frequency values to an external store with selectors:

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

Now only the one badge that shows the count re-renders. Zustand with selectors does the same with less code ([Chapter 7](#react-context-state)).

**Guard:** A review rule: nothing that changes every second goes in context.

### Scenario 5 · Chunk-load errors after every deploy

**Symptoms:** After each PulseBoard deploy, Application Insights shows a spike of "Failed to fetch dynamically imported module: /assets/Checkout-9f3a1c.js", lasting about two hours.

**Short answer:** Users with an old tab open still run the old `index` bundle, which references content-hashed chunks that the deploy deleted. When they navigate to a lazily loaded route, the chunk is gone.

**Diagnosis:** The failing URLs are old hashes from sessions that began before the deploy.

**Fix:** Keep the previous releases' assets for a few days (they're immutable, so this is safe), tell users when a new version is available, and reload once on a preload error:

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

For Next.js, look at its version-skew protection options for your host (check the docs). The deploy side, including keeping old assets on Static Web Apps or Blob Storage behind Front Door, is in [Chapter 16](#react-azure-deploy).

**Guard:** An E2E test that loads build N, deploys build N+1 and then navigates.

### Scenario 6 · A Server Action that trusts client input

**Symptoms:** A creator's Drop price changed to ₹1 overnight. The logs show it came through the `updateDropPrice` Server Action, from another creator's session.

**Short answer:** Server Functions are **public HTTP endpoints**. Their arguments are attacker-controlled. This one trusted a `creatorId` argument for authorisation and never validated the price.

**Diagnosis:**

```ts
"use server";
export async function updateDropPrice(dropId: string, creatorId: string, priceRupees: number) {
  await db.drops.update({ where: { id: dropId, creatorId }, data: { priceRupees } }); // trusts the caller
}
```

**Fix:** Authenticate from the session, authorise against the resource, and validate everything:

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

**Guard:** A security test that calls the action directly with another creator's Drop. And keep the RSC packages patched: the React2Shell advisory in December 2025 showed that the Server Function endpoint *itself* is attack surface ([Chapter 15](#react-security)).

---

## Frontend system design rounds

### The framework

Frontend system design is not backend design with a browser drawn on top. Interviewers want to see how you structure the **client**: rendering, state, data flow, performance on real devices, accessibility and security. Use these eight beats, and keep the backend to a box with an API unless they ask for more.

| Beat | Questions to answer | Time (45 min) |
|---|---|---|
| **1 · Requirements** | Users, devices, network, scale, SEO, real-time, offline, i18n. What's out of scope? | 5 |
| **2 · Architecture** | Rendering strategy (CSR, SSR, RSC), the component tree, team boundaries | 8 |
| **3 · Data and state model** | Server state, client state, URL state. Entity shapes, cache keys, normalisation | 7 |
| **4 · Interfaces and APIs** | Component contracts, endpoints, pagination, the real-time protocol | 6 |
| **5 · Performance** | Budgets, Core Web Vitals, code splitting, virtualisation, Savita's phone | 6 |
| **6 · Accessibility** | Semantics, focus, live regions, keyboard, reduced motion | 4 |
| **7 · Security** | XSS, tokens, CSRF, CSP, trusting input | 4 |
| **8 · Observability** | Real-user monitoring, errors, custom metrics, feature flags | 5 |

> **Watch out!** The classic failure is spending 30 minutes on the backend. Say "I'll treat the backend as an API" and move on unless pulled back.

### Round 1 · PulseStream live chat for a Mega Drop

**The prompt:** *"Design the live chat panel for Anushka's Mega Drop: two million concurrent viewers, on everything from laptops to Savita's budget Android."*

**Short answer:** Keep the socket and the message buffer **outside React** in a store, flush batched updates to the UI about 10 times a second, cap and virtualise the visible list, isolate the composer so typing never waits for the list, and treat the stream as a *sampled broadcast*, not a guaranteed-delivery chat.

**1 · Requirements.** A fast stream with slow mode (one message per 10 seconds), highlighted creator and moderator messages, deletes and one pinned message. Typing INP under 200 ms on low-end phones, patchy networks, and Hindi, Spanish and Japanese text. Out of scope: every viewer seeing every message. The server **samples** ([the chat case study](#sd-case-chat) covers the backend).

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

The store keeps a ring buffer of 300 messages, and each flush publishes a new immutable array as the snapshot. The composer's text stays local state.

**4 · Interfaces.** Fetch a short-lived ticket with the session cookie and send it in the socket's first frame, not the URL, so it never lands in logs. Events carry a `seq`. Sends are a `POST` with a `clientMessageId`, so a retry never double-posts. On reconnect, resume after the last `seq`, or jump to live.

**5 · Performance.** Flush batches in a transition so typing stays urgent. Cap the DOM at about 150 rows and virtualise, with memoised rows (the React Compiler does this). Auto-scroll only near the bottom, otherwise show "48 new messages ↓". Pause rendering in hidden tabs.

**6 · Accessibility.** `role="log"` announces every message by default, which floods a screen reader at 50 a second. Turn its `aria-live` off, announce only mentions and creator messages through a separate polite region, and offer **Pause chat**.

**7 · Security.** Text only, never `dangerouslySetInnerHTML`. Links pass an `https:` allowlist with `rel="ugc noopener noreferrer"`. Client slow mode is UX; the server enforces limits.

**8 · Observability.** Messages rendered per second, flush duration, long tasks, composer INP, reconnects and socket errors, as sampled custom events in Application Insights.

**Follow-up:** *Why not call `setMessages` for every socket event?*

**Answer:** Socket events arrive in separate tasks, so 50 events a second means up to 50 renders a second of a big list. Flushing a store every 100 ms caps it at 10, whatever the message rate, and makes dropping messages easy when the client can't keep up.

**Follow-up:** *Savita loses signal for 30 seconds. What does she see, and what happens on reconnect?*

**Answer:** A "Reconnecting…" banner over a readable chat, with pending sends marked "Not sent, tap to retry". Reconnect with exponential backoff **and jitter**, so two million clients don't return in the same second ([System Design, Chapter 8](#sd-resilience)), then resume from the last `seq` or skip to live.

**Follow-up:** *INP on the composer is 700 ms during the Drop. Where do you look?*

**Answer:** Record a trace with React's Performance Tracks. Usually the list re-renders in the keystroke's task. Keep composer state local, flush list updates in a transition (or `useDeferredValue`), virtualise and check rows are memoised ([Chapter 11](#react-performance)).

### Round 2 · PulseBoard's analytics dashboard

**The prompt:** *"Design the PulseBoard dashboard Anushka's team uses during and after a Drop: KPIs, charts, a big orders table, filters and CSV export."*

**Short answer:** Make the URL the source of truth for filters. Fetch every widget's data **in parallel** through TanStack Query with key factories, give each widget its own Suspense and error boundary, stream live KPIs over SSE into the query cache, virtualise the orders table with server-side sort and paging, and run exports as server jobs.

**1 · Requirements.** Teams of 5 to 10 with roles (owner, analyst, moderator). Twelve widgets, date ranges with comparison, shareable links, live tiles every 5 seconds during a Drop, and up to 200,000 orders. Mostly laptops. Data comes from Tanvi's pre-aggregated store.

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

**3 · Data and state model.** **URL state** holds the filters, validated with a schema ([Chapter 9](#react-routing)). **Server state** lives in TanStack Query, keyed by those filters (`dashboardKeys.revenue(creatorId, range)`). **UI state** stays local. SSE events patch only the KPI keys with `setQueryData`.

**4 · Interfaces.** `GET /creators/{id}/metrics/revenue?from&to&granularity` returns pre-aggregated buckets, `GET /creators/{id}/orders?cursor&sort&filter` sorts and filters on the server, and `POST /creators/{id}/exports` returns a job ID.

**5 · Performance.** The loader prefetches every widget in parallel, so nothing waterfalls, and each widget suspends on its own. Charts are lazy-loaded, `keepPreviousData` keeps the old chart visible while a new range loads, the table is virtualised, and heavy transforms run in a Web Worker.

**6 · Accessibility.** Charts get a text summary and a "view as table" toggle, colour is never the only signal, and live tiles announce only threshold alerts ("Sold out"), not every tick.

**7 · Security.** The BFF holds tokens and the browser gets an HttpOnly cookie. Authorisation is per creator and role on the server (analysts can't see payouts). Exports escape cells starting with `=`, `+`, `-` or `@` to block spreadsheet formula injection.

**8 · Observability.** Per-widget load time as custom marks, query error rate by key, Web Vitals, and feature flags for new widgets, with correlation IDs from the fetch wrapper to the backend ([Chapter 8](#react-server-state)).

**Follow-up:** *One widget's API takes 8 seconds. How do you stop it dragging down the page?*

**Answer:** Its own Suspense and error boundary so siblings render, a query that starts in parallel, stale data while it refreshes, and a timeout with "Retry". Then fix the cause with Tanvi: a pre-aggregated endpoint.

**Follow-up:** *A shared link must show exactly what I see. How?*

**Answer:** Every view-defining choice goes in the URL, validated so bad links fall back safely. Resolve "last 7 days" to absolute dates when sharing, and include the time zone, or a colleague in Madrid sees a different "today".

**Follow-up:** *Anushka wants to export two million rows.*

**Answer:** Not in the browser. A server-side job streams the rows to Blob Storage and notifies her with a short-lived link, and the browser only shows progress.

### Round 3 · A news feed with infinite scroll

**The prompt:** *"Design PulseStream's home feed on the web: mixed video and image posts, infinite scroll, likes and comments, fast on mid-range phones."* (The backend's fan-out and ranking are in [the news feed case study](#sd-case-news-feed).)

**Short answer:** Server-render the first page as Server Components for a fast LCP, continue with a cursor-based `useInfiniteQuery` on the client, virtualise with measured heights, let a single viewport observer decide which one video autoplays, and show a "new posts" pill instead of inserting content above the reader.

**1 · Requirements.** 20-post pages, muted autoplay of one video at a time when half visible, optimistic likes, a "12 new posts" pill, scroll restored on Back, and LCP under 2.5 seconds on 4G. No autoplay for data-saver or reduced-motion users.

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

**3 · Data and state model.** Page 1 arrives from the server as the infinite query's initial data. The cache holds `InfiniteData<FeedPage>` with `{ items, nextCursor }` pages, and the detail view has its own key. The "active video ID" is a tiny external store written by the viewport observer.

**4 · Interfaces.** `GET /v1/feed?cursor={opaque}&limit=20` returns `{ items, nextCursor }`, a polled or pushed new-post count drives the pill, and likes are an idempotent `PUT` or `DELETE`.

**5 · Performance.** Server-render page 1 and preload only the first poster. Give media explicit dimensions (no CLS), prefetch about two screens early, bound memory with `maxPages` and virtualisation, and unload off-screen videos. Keep cards as Server Components, with `"use client"` only on the like button and player.

**6 · Accessibility.** The ARIA feed pattern (as in Drill 7), a "Load more" fallback, captions, visible pause controls, and autoplay that respects `prefers-reduced-motion`.

**7 · Security.** Captions and comments render as text. Links go through a URL allowlist. Impression analytics carry IDs, never personal data in URLs.

**8 · Observability.** Batch impressions with `navigator.sendBeacon`, and track scroll depth, video start time and Web Vitals by device class, so Savita's experience is measured, not guessed.

**Follow-up:** *Kunal likes a post in the feed, opens it, unlikes it in the detail view and goes back. How does the feed stay correct?*

**Answer:** Both views read one query cache. The mutation updates the detail key, patches the item in every cached feed page with `setQueriesData`, and invalidates on settle, so the feed shows the right state instantly when he returns. A normalised entity store is the alternative when many views share many entities.

**Follow-up:** *Back navigation loses the scroll position. Fix it.*

**Answer:** Keep the infinite query cached (a long enough `gcTime`) so the same pages render instantly, save the scroll offset or first visible item ID per history entry in `sessionStorage`, and restore it after the first render (the virtualiser's initial offset helps). Refetching from page 1 would point the offset at different content.

**Follow-up:** *How do you show new posts without moving what Kunal is reading?*

**Answer:** Never insert above the viewport. Show the pill, and on tap, refetch and scroll to the top in one deliberate motion. If something must go above, rely on scroll anchoring (`overflow-anchor`) or adjust the offset in a layout effect.

---

## Key takeaways

1. **Narrate decisions in a fixed order:** types and state shape, happy path, then races, errors and accessibility.
2. **Most live-coding bugs are timing bugs.** Abort or tag requests, use functional updates, and derive instead of storing.
3. **External stores belong in `useSyncExternalStore`** with stable snapshots, whether that's localStorage, sockets, clocks or viewer counts.
4. **Accessibility is part of "working".** Focus management, ARIA patterns (dialog, tabs, feed) and live regions are scored, not optional.
5. **Debug with a method:** symptom, hypothesis, evidence, root cause, fix, guard. Identity, dependencies and keys explain most "weird" React bugs.
6. **Server Functions are public endpoints.** Authenticate, authorise and validate inside every one, and keep RSC packages patched.
7. **Frontend system design is about the client:** rendering, state ownership, real devices, accessibility, security and observability.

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
