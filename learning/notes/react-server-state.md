---
title: Chapter 8 · Server state with TanStack Query
track: React
date: 2026-12-01
summary: Why PulseBoard's launch fired 23 waterfall requests, fetched one endpoint six times, showed stale numbers and slow likes, and how TanStack Query v5 fixes it with query keys, staleTime and gcTime, deduplication, invalidation, optimistic updates, pagination, infinite scroll, prefetching, Suspense and a typed fetch wrapper with correlation IDs.
---

## In short

Data from your API isn't **your** state. It's a **cached copy of someone else's**, and it goes stale. Fetching it with `useEffect` and `useState` means hand-building a cache, badly, in every component. This chapter replaces PulseBoard's 40 hand-rolled fetch effects with **TanStack Query v5**: one cache keyed by **query keys**, with stale-while-revalidate, deduplication, retries, invalidation, optimistic updates, pagination, infinite scroll, prefetching and Suspense. Every request also carries a **correlation ID** through a typed fetch wrapper.

## The crisis

**Year 2, autumn. 9 million users.** PulseBoard, the creator analytics dashboard, opens to the top 500 creators.

**Tuesday, 10:00.** Ishaan Kapoor (CEO) announces it: "Every number about your channel, live."

Anushka is in a hotel room between two shoots, laptop balanced on a suitcase, a brand call in twenty minutes. She wants one number: what last week's Drop earned.

**10:03.** Anushka Rathore opens PulseBoard on hotel Wi-Fi. A spinner, then cards pop in one at a time. The layout jumps four times. The dashboard is complete after **6.2 seconds**.

**10:06.** Tejas Iyengar reproduces it with a test creator of similar size. The Network panel shows **23 requests in five waves**:

```text
wave 1  GET /me
wave 2  GET /creators/42
          needs creatorId from /me
wave 3  GET /creators/42/summary  x 6
          six cards, six useEffects
        GET /creators/42/audience
        GET /creators/42/drops
        GET /creators/42/comments
        GET /creators/42/orders
        GET /creators/42/payouts
wave 4  GET /drops/{id}/stats  x 8
          one per Drop row, after the list arrives
        GET /settings
          the revenue card mounts below the Drops list
wave 5  GET /creators/42/revenue
          waits for /settings to learn the default range
```

**10:09.** Sid (Siddharth Nair, who owns the APIs) posts in the incident channel: `/summary` traffic is **six times** forecast. Tanvi Reddy adds that each summary call is a heavy aggregate on her analytics store, about 350 ms. "Every dashboard open runs the same aggregate six times."

**10:20.** Anushka changes a Drop's price from ₹2,499 to ₹1,999. A green tick says "Saved". The Top Drops card still says ₹2,499, and the revenue forecast doesn't move until she reloads. She messages Ishaan: "Did my price change go live or not?"

**10:31.** On PulseStream Web, Kunal double-taps Like on a video on 4G. The heart fills **900 ms** later. He taps again, thinking it failed, and un-likes it.

**10:40.** Mihir Agarwal switches from Overview to Audience and back. Spinners again: each card's data died with the unmounted component.

The pattern behind all of it, written 40 times by four people:

**SummaryCard.tsx (before)**

```tsx
function SummaryCard({ creatorId }: { creatorId: string }) {
  const [data, setData] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/creators/${creatorId}/summary`)
      .then((r) => r.json())
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false))
  }, [creatorId])
  // ...
}
```

> **Aarav Ghosh (PM):** "Creators say it feels broken. Is the backend slow?"
>
> **Sid:** "The backend's fine. It's being asked the same question six times at once."
>
> **You:** "We've built a cache by accident, in 40 effects, and every one is wrong in a different way. Let's use a real one."

Targets: one request per resource, at most two waves, correct numbers right after an edit, and a heart that fills on the next frame.

> **Aha!** None of these bugs is in React. They're in the **gap between your UI and a remote source of truth**. That gap needs a cache with rules, and a component's `useState` is not one.

## How it works in plain English

### 1. Why `useEffect` plus `useState` fetching is an anti-pattern

**In plain English:** fetching inside an effect works for one component on a good day. Once data is shared, refetched or edited, you need rules that no single component can enforce.

**The everyday analogy:** six colleagues each phone the same supplier for the same price list, copy it onto their own sticky notes, and never hear when it changes. Where the analogy breaks: sticky notes survive when you leave your desk. Component state dies when the component unmounts.

That `SummaryCard` looks fine. It has at least seven problems:

1. **Races.** Switch creators quickly and an older response can land last ([Chapter 5](#react-effects)). There's no abort.
2. **No cache.** Unmount the component and the data is gone; come back and you wait again.
3. **No deduplication.** Six cards asking for the same thing make six requests.
4. **No retries.** One dropped packet on hotel Wi-Fi becomes an error screen.
5. **Waterfalls.** A child can't start fetching until its parent has fetched, rendered and mounted it. That's called **fetch-on-render**.
6. **Loading flashes.** `setLoading(true)` replaces good data with a spinner on every refetch.
7. **No invalidation.** After Anushka's edit, nothing knows which data is now wrong.

Fix all seven by hand and you've written a library. react.dev itself recommends a framework's data fetching or a client-side cache instead of raw effects.

**A real-life worked example: Mihir's tab switch.** Overview, Audience, Overview again. Before: every switch unmounts the cards, so each return costs fresh requests and fresh spinners. After the migration, the second visit to Overview is served from the cache on the same frame.

> **Boundary check:** effects are still right for synchronising with things outside React ([Chapter 5](#react-effects)), and a one-off fetch in a throwaway prototype is fine. The problem is shared, long-lived data.

### 2. Server state is different

| | Client state | Server state |
|---|---|---|
| Who owns it | Your app | A server you don't control |
| Where it lives | Memory in this tab | A database far away; you hold a **copy** |
| Can it be stale? | No | Always, a little |
| Needs | Updates and subscriptions | Caching, dedupe, background refresh, invalidation, retries |
| Tool | `useState`, Context, Zustand ([Chapter 7](#react-context-state)) | TanStack Query (this chapter) |

**In plain English:** API data is a photocopy of a document someone else keeps editing.

**The everyday analogy:** your watch is yours; the station's departure board belongs to the railway, and the times you memorised go stale. Where the analogy breaks: the board updates itself; most APIs don't, so you decide when to look again.

Once you see API data as **a cache of remote state**, the right questions change. Not "where do I store it?" but "**how stale may it be, and what makes it wrong?**"

### 3. The mental model: one cache, keyed by query keys

**In plain English:** one shared cache for the whole app; components subscribe to entries by name.

A `QueryClient` holds a **QueryCache**. Inside it, each **query** is identified by its **query key**, an array like `['creators', '42', 'summary']`. The query holds the data, an error, a status and a timestamp. Every `useQuery` call is an **observer**: a subscription to one query. Six observers of one key share **one** query, **one** request and **one** copy of the data.

```mermaid
flowchart TB
  QC["QueryClient"] --> QCache["QueryCache"]
  QCache --> Q1["Query: creators, 42, summary<br/>data, status, updatedAt"]
  QCache --> Q2["Query: creators, 42, drops"]
  Q1 --> O1["Observer: SummaryCards"]
  Q1 --> O2["Observer: RevenueHeader"]
  Q1 --> O3["Observer: Sidebar badge"]
  Q2 --> O4["Observer: DropsTable"]
  QC --> MC["MutationCache"]
  MC --> M1["Mutation: update Drop price"]
  M1 -.->|"invalidates"| Q1
```

**The everyday analogy:** think of a library: one copy of each book (key) on the shelf, many readers (observers) sharing it, and a librarian who swaps in new editions (refetching) and clears out books nobody has borrowed for a while (garbage collection). Where the analogy breaks: every reader holds the *same* copy at once, so scribble in it (mutate `data` in place) and every reader sees your scribbles.

```tsx
const { data, isPending, isError, error } = useQuery({
  queryKey: ['creators', creatorId, 'summary'],
  queryFn: ({ signal }) => api.get(`/creators/${creatorId}/summary`, { signal, parser: SummarySchema }),
})
```

`queryFn` receives an `AbortSignal`. Pass it to `fetch`, and TanStack Query cancels requests whose results nobody needs any more. That kills the race from [Chapter 5](#react-effects).

**A real-life worked example: the six summary cards.** Six observers, one key, one query, one request. Tanvi's 350 ms aggregate runs once per dashboard open instead of six times.

> **Boundary check:** the cache lives in one tab's memory. Two tabs mean two caches and two sets of requests; surviving a reload needs a persister plugin.

**Edge cases and exceptions:**

- **`fetch` doesn't throw on 404 or 500.** A raw `fetch` in a `queryFn` caches the error page as data. Throw on non-2xx, as the wrapper in the production code does.

### 4. Query keys

**In plain English:** a key is the name of a cache entry. Two requests that can return different data need different names.

- **Keys are arrays**, hashed deterministically; key order inside objects doesn't matter.
- **Everything the `queryFn` uses goes in the key**, like effect dependencies. Otherwise two different requests share one cache entry and you show the wrong data. `@tanstack/eslint-plugin-query` has an `exhaustive-deps` rule for this.
- **Keys are hierarchical.** `['creators', '42']` is a prefix of `['creators', '42', 'summary']`, so invalidating the prefix hits everything under it.

> **Boundary check:** keys are hashed like JSON. A `Map`, a class instance or a function in a key won't hash the way you expect. Keep keys to strings, numbers, plain objects and arrays.

**Edge cases and exceptions:**

- **`'42'` and `42` are different keys.** An id that's a number in the route and a string in the API splits the cache in two. Normalise ids at the boundary.

### 5. Stale-while-revalidate: `staleTime` vs `gcTime`

**In plain English:** two timers. One says when cached data is too old to trust without checking; the other says when to throw away data nobody is looking at.

**The everyday analogy:** milk in the fridge. `staleTime` is the use-by date: before it, pour without thinking; after it, pour, then buy a fresh bottle on the way home. `gcTime` is how long an unopened bottle nobody wants stays before you clear it out. Where the analogy breaks: you'd pour off milk past its date. Stale data is still served, instantly.

Every cached query is in one of these phases:

- **Fresh:** younger than `staleTime`. Served from cache with **no request at all**.
- **Stale:** older than `staleTime`. Served from cache **immediately**, then refetched in the background when a trigger fires. That's **stale-while-revalidate**.
- **Inactive:** no observers left. After `gcTime` (default 5 minutes) it's garbage-collected.

The default `staleTime` is **0**: everything is stale at once, so every mount and window focus refetches. That's safe but chatty. Set it per query.

```mermaid
sequenceDiagram
  participant C as Component
  participant Q as Query cache
  participant API as PulseStream API
  C->>Q: mount, key creators 42 summary
  Q->>API: fetch, nothing cached
  API-->>Q: data at 10:00:00
  Note over Q: fresh for 5 minutes
  C->>Q: remount at 10:02
  Q-->>C: cached data, no request
  C->>Q: remount at 10:07
  Q-->>C: cached data at once, marked stale
  Q->>API: background refetch
  API-->>Q: new data
  Q-->>C: re-render with new numbers
  Note over Q: last observer unmounts, gcTime timer starts
```

> **Aha!** `staleTime` answers "**when should I ask again?**" `gcTime` answers "**how long do I keep data nobody is looking at?**" They're independent. A query can be stale but cached (shown instantly, refreshed quietly), or fresh but about to be collected.

**Two status fields.** `status` asks "do I have data?" (`pending`, `error`, `success`); `fetchStatus` asks "is the `queryFn` running?" (`fetching`, `paused`, `idle`). Show a skeleton only for `isPending`; during a background refetch (`isFetching` with data), keep the numbers and show a small spinner. That fixes Mihir's tab-switch flashes.

**Pick `staleTime` by asking the data's owner how often it changes:**

| Data | `staleTime` | Why |
|---|---|---|
| Creator summary | 5 min | Tanvi's pipeline refreshes aggregates every 5 minutes |
| Drop details | 30 s | Edited occasionally, and edits invalidate it anyway |
| Orders during a live Drop | 0, plus `refetchInterval: 10_000` | Changing constantly |
| Live viewer counts | Not a query | Pushed over a socket into a store ([Chapter 7](#react-context-state)) |

> **Boundary check:** `staleTime` can't make data fresher than its source. With Tanvi's 5-minute pipeline, a 10-second `staleTime` just asks for the same numbers 30 times as often.

**Edge cases and exceptions:**

- **`gcTime` shorter than `staleTime`** throws away data that's still fresh as soon as nobody's looking. Keep `gcTime` at least as long.

### 6. Refetch triggers, deduplication and retries

**In plain English:** the cache decides when to ask again, merges identical requests, and tries again after blips.

**The everyday analogy:** a lift button. Press it six times and one lift comes. Where the analogy breaks: a lift can't fail. A request can, and retrying a request into an outage adds load.

**Triggers.** Stale queries refetch when a new observer mounts (`refetchOnMount`), the window regains focus (`refetchOnWindowFocus`), the network reconnects (`refetchOnReconnect`), or on a timer (`refetchInterval`). Fresh queries ignore all of them. Polling pauses in background tabs unless you set `refetchIntervalInBackground`.

**Deduplication.** If a request for a key is already in flight, new observers join it. Six cards, one request. Strict Mode's development double-mount ([Chapter 5](#react-effects)) is absorbed the same way.

**Retries.** On the client, a failed query retries **3 times** by default with exponential backoff (about 1 s, 2 s, 4 s, capped at 30 s). On the server the default is 0. Mutations don't retry by default, because repeating a write is only safe if the endpoint is idempotent ([System Design: resilience](#sd-resilience)). Override `retry` so 4xx errors (except 408 and 429) fail fast.

**Offline,** queries pause (`fetchStatus: 'paused'`) and resume on reconnect, thanks to the default `networkMode: 'online'`.

**A real-life worked example: hotel Wi-Fi drops a packet.** Anushka's summary request fails at 10:03:01. With the production `retryDelay` (exponential, with jitter between half and full), the first retry goes after 0.5 to 1 s and succeeds. She sees the skeleton for about one second longer, not an error screen.

> **Boundary check:** retries multiply load in an outage: 500 creators times 4 attempts is 2,000 requests against a sick service. That's why the production client fails fast on 4xx and honours `Retry-After` (more on [retry budgets](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)).

### 7. Dependent and parallel queries

**Dependent queries** wait for something: `enabled: Boolean(creatorId)`. For type safety, v5 also offers `skipToken`: `queryFn: creatorId ? () => fetchX(creatorId) : skipToken`. But a dependent query **is a waterfall by definition**. Before you write one, ask whether the API should return both. Sid changed `/me` to include `creatorId`, and the drops list to accept `include=stats`. That deleted two whole waves. (A backend-for-frontend is the general fix; see [gateways and BFFs](#services-gateways).)

**Parallel queries.** Several `useQuery` calls in one component run in parallel automatically. For a dynamic number, use `useQueries({ queries: ids.map(...) })`, with `combine` to merge the results into one value.

> **Boundary check:** `useQueries` over 50 ids is 50 requests. Past a handful, ask for a batch endpoint, as Sid's `include=stats` did.

**Edge cases and exceptions:**

- **A disabled query is `pending`.** With `enabled: false` and no data, `isPending` is true forever, so a skeleton keyed on it never leaves. Use `isLoading` (pending **and** fetching) for spinners.

### 8. Shaping data: `select`, structural sharing, placeholder vs initial data

**In plain English:** take only the slice of cached data a component needs, and keep everything that didn't change exactly as it was.

**`select`** transforms data per observer, like `select: (s) => s.followers`; the component re-renders only when the selected value changes.

**Structural sharing.** After a refetch, TanStack Query keeps the **old object identity** for every part of the data that didn't change. `memo` and selectors keep working without extra effort.

| | `placeholderData` | `initialData` |
|---|---|---|
| Stored in the cache? | No, shown only while pending | Yes, treated as real data |
| Respects `staleTime`? | No; a real fetch always follows | Yes, with `initialDataUpdatedAt` |
| `isPlaceholderData` | `true` | `false` |
| Use for | Previous page while the next loads; a list row as a preview | Data you already hold in full, such as from the server render |

**Edge cases and exceptions:**

- **`initialData` without `initialDataUpdatedAt`** counts as fetched just now, so with a long `staleTime` it may never be fetched for real. Pass the time the data was actually produced.

### 9. Query-key factories and `queryOptions`

Typing keys by hand in 40 files guarantees typos. Instead, use a **key factory**: one object per feature that builds keys hierarchically (`dropKeys.detail(id)`). Then wrap each query's key, function and options in **`queryOptions`**. One definition serves `useQuery`, `useSuspenseQuery`, `prefetchQuery` and `ensureQueryData`. TypeScript then knows that `queryClient.getQueryData(dropQueries.detail(id).queryKey)` returns a `Drop`. The production code builds both.

### 10. Mutations, invalidation and `setQueryData`

**In plain English:** after you change something on the server, tell the cache which copies are now wrong, or hand it the new copy.

**The everyday analogy:** changing your address at the bank. The clerk either hands back your updated record on the spot (`setQueryData`) or says "we'll reprint your statements" (invalidate). Where the analogy breaks: the bank knows every document with your address on it. The cache only knows the keys you name.

A **mutation** is a write: `useMutation({ mutationFn })`. Call `mutate(variables)` from an event handler, or `mutateAsync` if you need to await it. After it succeeds, tell the cache what's now wrong:

- **`setQueryData(key, value)`** writes the server's response straight into the cache. That's read-your-writes, with no refetch.
- **`invalidateQueries({ queryKey })`** marks every query under that prefix stale and refetches the active ones.

Return the invalidation promise from `onSuccess` or `onSettled`, and the mutation stays `isPending` until the fresh numbers arrive. The "Saved" tick and the new numbers then appear together. That's the fix for Anushka's price.

**A real-life worked example: ₹2,499 to ₹1,999.** The `PATCH` returns the updated Drop, which goes straight into the detail entry. Three prefixes are invalidated: Drop lists, the summary and revenue. Because `onSuccess` returns that promise, the "Saved" tick waits for the refetches, so the tick, the Top Drops card and the forecast change together.

> **Boundary check:** invalidation refetches only **active** queries at once. Inactive ones are marked stale and refetch on their next mount, which is usually what you want.

**Edge cases and exceptions:**

- **Eventually consistent read models.** If the summary came from Tanvi's 5-minute pipeline, an immediate refetch would return the old number. Either the API reflects the creator's own edit at once (as Sid's does), or you patch the cache and label the number "updating".

> **Mini-challenge:** Mihir writes `onSuccess: () => { queryClient.invalidateQueries({ queryKey: dropKeys.lists() }) }`, with braces. What does Anushka see after Save?

<details><summary>Answer</summary>

The "Saved" tick appears at once, and the numbers change a moment later. The braces mean nothing is returned, so the mutation stops being pending before the refetch finishes. It's the original complaint in miniature. Return the promise.

</details>

### 11. Optimistic updates, two ways, with rollback

**In plain English:** an **optimistic update** shows the result **before** the server confirms it, and undoes it if the server says no.

**The everyday analogy:** a waiter who writes "paid" on your bill as you hand over the card, and crosses it out if the card is declined. Where the analogy breaks: the waiter sees one card at a time. Rapid taps send several, and their answers can arrive out of order.

**Via variables (simple).** Render the pending value straight from the mutation. Nothing in the cache changes, so there's nothing to roll back.

```tsx
const addNote = useMutation({
  mutationFn: (text: string) => api.post(`/drops/${dropId}/notes`, { text }, { parser: NoteSchema }),
  onSettled: () => queryClient.invalidateQueries({ queryKey: noteKeys.list(dropId) }),
})
// in the JSX, after the saved notes:
{addNote.isPending && <li className="note note--pending">{addNote.variables}</li>}
```

**Via the cache (many places).** A like count appears in the feed, on the post page and in search results, so it must change **in the cache**:

```mermaid
sequenceDiagram
  participant U as Kunal
  participant UI as LikeButton
  participant QC as Query cache
  participant API as Likes API
  U->>UI: tap Like
  UI->>QC: cancel feed refetches, snapshot, set liked
  QC-->>UI: heart filled on the next frame
  UI->>API: PUT like
  alt success
    API-->>UI: liked, count 1,204
    UI->>QC: write the server count
  else failure
    API-->>UI: 503
    UI->>QC: restore the snapshot
    UI-->>U: toast, could not like
  end
```

In `onMutate`: `await cancelQueries` (so an in-flight refetch can't overwrite you), snapshot with `getQueriesData`, write with `setQueriesData`, return the snapshot. `onError` restores it. For quick toggles, only the **last** response may win; see the production code.

> **Legacy vs modern:** React 19's `useOptimistic` ([Chapter 12](#react-server-components)) does a similar job for Actions. When data lives in TanStack Query, optimism belongs in the cache, so every screen agrees.

**A real-life worked example: Kunal's heart.** He taps; on the next frame the heart fills and the count goes from 1,203 to 1,204. About 900 ms later on 4G, the server confirms 1,204 and the cache takes the server's number. He never sees a delay, so he never taps again to "fix" it.

> **Boundary check:** go optimistic only for writes that are idempotent and almost always succeed. Never for payments, stock or anything that must not lie.

**Edge cases and exceptions:**

- **Overlapping failures.** If an early tap fails while a later one is in flight, restoring the early snapshot can undo the later tap's optimistic state. For hammered toggles, consider refetching the affected post instead of restoring.

### 12. Pagination and infinite scroll

**In plain English:** load long lists a page at a time, keep the old page visible while the next loads, and remember where each page starts.

**Paginated tables.** Put the page in the key: `['orders', id, { page }]`. Add `placeholderData: keepPreviousData`, and page 3 stays on screen (dimmed, with `isPlaceholderData` true) while page 4 loads. There's no flash back to a skeleton. Prefetch the next page so "Next" feels instant.

**Infinite scroll.** `useInfiniteQuery` stores `data.pages`, an array of pages, under **one** key.
- v5 requires `initialPageParam`.
- `getNextPageParam` returns the next cursor, or `undefined` or `null` when there are no more pages.
- `fetchNextPage`, `hasNextPage` and `isFetchingNextPage` drive the UI. An IntersectionObserver on a sentinel element at the bottom calls `fetchNextPage`.
- `maxPages` caps memory in long sessions (it needs page params in both directions; check the docs).

Cursors beat page numbers for feeds, because new items don't shift what "page 2" means ([news feed case study](#sd-case-news-feed)).

**A real-life worked example: orders during a live Drop.** Anushka is on page 3 of orders. The table prefetches page 4, so "Next" is instant. But 40 new orders land at the top meanwhile, so page 4 now repeats rows she saw on page 3. That's the page-number problem; a cursor would have said "after order X" instead.

> **Boundary check:** refetching an infinite query refetches **every** loaded page, in order, so a 20-page inbox costs 20 requests on a focus refetch. Give infinite queries a longer `staleTime`, or use `maxPages`.

### 13. Prefetching: on hover and on route

**In plain English:** the fastest request is one that finished before the user asked.

**The everyday analogy:** a waiter who sees you glance at the dessert menu and warms the oven. Where the analogy breaks: on a phone there's no glance. Touch screens have no hover, so prefetch on route or when a row scrolls into view.
- **On intent:** `onMouseEnter` and `onFocus` on a Drop row call `queryClient.prefetchQuery(dropQueries.detail(id))`. It's a no-op while the data is fresh.
- **On route:** a router loader calls `prefetchQuery` (don't wait) or `ensureQueryData` (wait, and return cached data if present) for everything the page needs, **in parallel**, before any component renders. [Chapter 9](#react-routing) wires this into React Router.

### 14. Suspense queries and Error Boundaries

`useSuspenseQuery` **suspends** while loading, so the nearest `<Suspense>` shows its fallback. It **throws** errors to the nearest Error Boundary when there's no cached data to show. In return, `data` is always defined: no `isPending` branches.

- `enabled` and `placeholderData` aren't supported.
- Wrap boundaries in `QueryErrorResetBoundary`, so "Try again" resets the failed query.
- React has no function-component Error Boundary; the `react-error-boundary` package is the common wrapper.

> **Watch out!** Two `useSuspenseQuery` calls in **one component** run **one after the other**. The first suspends before the second is even called. Use `useSuspenseQueries` for both, or prefetch them higher up. Don't rely on render order to start fetches.

**Edge cases and exceptions:**

- **Changing the key re-suspends.** Switching the revenue range swaps the chart for its skeleton. Change the range inside `startTransition` and React keeps the old chart on screen until the new data is ready.

### 15. Killing waterfalls

```mermaid
flowchart LR
  subgraph Before["Before: 5 waves, 23 requests"]
    B1["me"] --> B2["creator"] --> B3["summary x6, audience, drops,<br/>comments, orders, payouts"] --> B4["stats per Drop x8, settings"] --> B5["revenue"]
  end
  subgraph After["After: 2 waves, 9 requests"]
    A1["me, with creatorId"] --> A2["summary, audience, drops with stats,<br/>revenue and 4 more, in parallel"]
  end
```

**In plain English:** start every request you'll need early and all at once.

The recipe, in order: **flatten the API** (don't fetch data an earlier response could have carried); **hoist** fetching to the route; **parallelise** with `useSuspenseQueries` or loader prefetches; **deduplicate** by sharing keys; and **cache**, so the second visit costs nothing while data is fresh.

> **Boundary check:** two waves still cost two round trips. On hotel Wi-Fi with a 300 ms round trip (illustrative), that's 600 ms before the second wave's data, however good the code. Latency sets the floor; a BFF that combines calls lowers it.

> **Mini-challenge:** After the fix, the dashboard makes 9 requests in 2 waves. Name them.

<details><summary>Answer</summary>

Wave 1: `/me`, now including `creatorId`. Wave 2, in parallel: summary, audience, Drops with stats, revenue, comments, orders, payouts and settings. That's 1 + 8 = 9: six summaries became one, and eight stats calls became `include=stats`.

</details>

### 16. Server rendering, hydration and where RSC fits

**In plain English:** the server fetches the data, packs it into the page, and the browser's cache starts full instead of empty.

**The everyday analogy:** a hotel that leaves the newspaper at your door, so you don't go down to fetch it. Where the analogy breaks: the newspaper is the same for every guest. A per-user query must be packed for that user only.

When PulseStream Web moves to Next.js App Router ([Chapter 12](#react-server-components)), Query works across the server/client line. A Server Component prefetches into a **per-request** `QueryClient`, **dehydrates** the cache into serialisable JSON, and wraps the client tree in `HydrationBoundary`. Client components calling `useQuery` with the same key find the data already there.

**app/creators/[handle]/page.tsx (Next.js 16; shape only, check the TanStack advanced SSR guide)**

```tsx
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { creatorQueries } from '@/features/creators/queries'
import { CreatorProfile } from './CreatorProfile' // a 'use client' component using useQuery

export default async function CreatorPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const queryClient = new QueryClient() // per request: never share a server cache between users
  await queryClient.prefetchQuery(creatorQueries.profile(handle))
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CreatorProfile handle={handle} />
    </HydrationBoundary>
  )
}
```

The rules: a **new client per request** on the server and **one** for the browser tab's life; `staleTime` above 0, or the browser refetches what the server just fetched. (Page files use **default** exports because Next.js requires it.)

The whole hand-off, from the server's cache to the browser's:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as CreatorPage Server Component
  participant SQ as Per-request QueryClient
  participant API as PulseStream API
  participant CQ as The tab's QueryClient
  B->>S: request a creator profile
  S->>SQ: new QueryClient for this request only
  S->>SQ: prefetchQuery for the profile
  SQ->>API: fetch the profile
  API-->>SQ: profile data
  S->>S: dehydrate the cache into JSON
  S-->>B: HTML plus the HydrationBoundary state
  B->>CQ: HydrationBoundary puts the data in the tab's cache
  B->>CQ: CreatorProfile calls useQuery with the same key
  CQ-->>B: data already there, fresh within staleTime, so no refetch
```

**Where RSC fits.** Display-only data (a bio, a product description) can be fetched in a Server Component and cached with `"use cache"`, no client cache needed. Query earns its place for **interactive** data: infinite lists, polling, optimistic mutations, refetch on focus.

> **Boundary check:** dehydrated data is in the HTML, readable by anyone who views source. If a CDN caches that HTML, the data is shared too, so dehydrate only what that response's viewer may see.

**Edge cases and exceptions:**

- **Dates arrive as strings.** Dehydration is JSON-shaped, so a `Date` from the server becomes a string in the browser. Keep dates as ISO strings in your schemas, or configure the hydration serialiser (check the TanStack docs).

### 17. Correlation IDs, auth and typed errors in one fetch wrapper

**In plain English:** every request goes out through one function that adds the same labels and turns every failure into the same kind of error.

**The everyday analogy:** a post room that stamps a tracking number on every parcel and logs every return the same way. Where the analogy breaks: a tracking number helps only if every courier on the route scans it. A service that drops `traceparent` breaks the chain.

Every request leaves the browser through **one** function, which:

- adds a **W3C `traceparent`** header (`00-<trace-id>-<parent-id>-01`). The trace ID **is** your correlation ID: ASP.NET Core and Application Insights pick it up, so one ID ties the click to every backend span ([observability](#services-observability)). Add `X-Correlation-ID` only if an older system demands it.
- adds the **access token**. Where tokens should live is [Chapter 15](#react-security)'s question; the wrapper only asks the auth module.
- turns every failure into one typed **`ApiError`**: network, timeout, aborted, HTTP (with the server's RFC 9457 **problem details**) or parse (the response didn't match the Zod schema).
- registers `ApiError` as TanStack Query's default error type, so `error.correlationId` is typed everywhere.

Every request's path through the wrapper, and what the `QueryClient` in the production code does with each kind of error:

```mermaid
flowchart TB
  reqcall["api.get, post, put, patch or delete"] --> hdr["Add traceparent, X-Correlation-ID<br/>and the access token"]
  hdr --> res{"What did fetch do?"}
  res -->|"threw"| net["ApiError<br/>aborted, timeout or network"]
  res -->|"401, refresh the token and retry once"| hdr
  res -->|"another non-2xx status"| http["ApiError · http<br/>with problem details"]
  res -->|"2xx"| parse{"Matches the Zod schema?"}
  parse -->|"yes"| ok["Typed data"]
  parse -->|"no"| perr["ApiError · parse"]
  net --> retry{"Retryable?"}
  http --> retry
  retry -->|"network, timeout, 408, 429 or 5xx"| again["Query retries up to 3 times<br/>Retry-After or backoff with jitter"]
  retry -->|"aborted or another 4xx"| fail["Fails fast<br/>the UI shows the reference"]
  perr --> fail
```

> **Watch out!** Custom headers on cross-origin calls trigger a CORS **preflight**. The API must list `traceparent`, `x-correlation-id` and `authorization` in `Access-Control-Allow-Headers`. If you add the Application Insights browser SDK with distributed tracing, it may add `traceparent` itself; check its current docs so you don't send two.

Show the correlation ID in error UIs ("Reference 4bf92f35") so support can jump straight to the trace.

**A real-life worked example: "Reference 4bf92f35".** Anushka's revenue card shows the reference. Sid searches Application Insights for that trace ID and finds the whole path in one view: the browser request, the API call and a 503 from Tanvi's analytics store. Without the ID, it's "it broke this morning, on hotel Wi-Fi".

### 18. DevTools

`@tanstack/react-query-devtools` shows every key with its status, data and observers, and lets you refetch or invalidate by hand. It's included only in development builds by default. Tejas's first check after the migration: each key appears **once**.

## Trade-offs and anti-patterns

### Data-fetching approaches

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useEffect` plus `useState` | No dependency | A one-off widget, a prototype | Anything shared, refetched or mutated | Simple to read | Races, no cache, no dedupe, waterfalls |
| TanStack Query v5 | A real server-state cache | Client apps with interactive server data | Purely static, display-only data in RSC | Dedupe, SWR, mutations, devtools, framework-agnostic | One more concept; keys need discipline |
| SWR | Lightweight stale-while-revalidate | Simple read-heavy apps | Complex mutations and optimistic flows | Small, simple API | Fewer built-in mutation tools |
| RTK Query | Server cache inside Redux | Apps already on Redux Toolkit; OpenAPI code generation | Apps without Redux | Tag-based invalidation, one store | Couples data fetching to Redux |
| Next.js server data | Fetch in Server Components | Display-only data, SEO pages | Polling, infinite lists, optimistic UI | No client JavaScript for that data | Needs a server; client interactivity still needs a cache |

### Optimistic updates: variables vs cache

| | Via variables | Via the cache |
|---|---|---|
| Where the pending value shows | One component | Every screen reading that key |
| Rollback needed | No | Yes: snapshot and restore |
| Concurrency care | Little | Cancel refetches; last response wins |
| Use for | Adding a note, sending a comment | Likes, follows, toggles shown in many places |

### Suspense vs status flags

| | `useSuspenseQuery` | `useQuery` with `isPending` |
|---|---|---|
| Loading UI | A `<Suspense>` boundary | `if` branches in each component |
| Errors | Nearest Error Boundary | `isError` branches |
| Type of `data` | Always defined | Possibly undefined |
| Watch out for | Serial suspends inside one component | Loading flashes from treating background refetches as loading |

**`fetch` wrapper or Axios?** A typed `fetch` wrapper costs no dependency and gives full control, so prefer it in new code. Axios interceptors are the natural home for the same logic in an existing Axios codebase.

### Legacy vs modern

| Legacy | Modern |
|---|---|
| `componentDidMount` fetch and `this.setState` | `useQuery` |
| redux-thunk with `isLoading` flags in the store | TanStack Query or RTK Query |
| v4 `cacheTime` | v5 `gcTime` |
| v4 `status: 'loading'` and `isInitialLoading` | v5 `status: 'pending'` and `isLoading` |
| v4 `keepPreviousData: true` | v5 `placeholderData: keepPreviousData` |
| v4 `useErrorBoundary` | v5 `throwOnError` |
| v4 `Hydrate` | v5 `HydrationBoundary` |
| `onSuccess` and `onError` on `useQuery` | Removed in v5: use the `QueryCache` callbacks, or derive from state |

In the [Angular track](#ng-story), `HttpClient` interceptors play the fetch wrapper's role, and Angular's newer resource APIs cover simple cases. TanStack Query also has an Angular adapter; check its current stability notes.

### Common mistakes

1. **Copying query data into `useState`.** You now have two sources of truth. Derive from `data`, or use `select`.
2. **Missing variables in the key.** Two different requests share one cache entry.
3. **Creating a `QueryClient` inside a component** without `useState`. It gets recreated on every render, and the cache with it.
4. **`staleTime: 0` everywhere**, then complaining about refetches on focus.
5. **Invalidating everything** after every write, or not awaiting `cancelQueries` before an optimistic one.
6. **Ignoring the `signal`**, so cancelled requests still run.
7. **Using Query for client state.** A modal's open flag is not server state.
8. **One shared `QueryClient` on the server**, leaking one user's data to another.

> **Mini-challenge:** Where does each live? (a) the live viewer count during a Drop, (b) the creator's Drop list, (c) whether the "Edit price" dialog is open, (d) a creator's public bio on PulseStream Web after the Next.js move.

<details><summary>Answer</summary>

(a) A socket feeding a client store: pushed, not polled. (b) TanStack Query, with invalidation after edits. (c) `useState`: it's client state. (d) A Server Component with `"use cache"`: display-only data needs no client cache.

</details>

> **The rule:** If the server owns it, TanStack Query owns the copy. Set `staleTime` from how often the data really changes. Fetch at the route, in parallel. After a write, either `setQueryData` from the response or invalidate the exact prefix. Go optimistic only for idempotent, low-risk writes.

## The production code

TypeScript + TSX, React 19.3, TanStack Query v5, Zod 4, in PulseBoard's Vite app. Components are typed functions, never `React.FC`: it adds nothing a typed parameter doesn't, and it makes generic components awkward.

### 1. Typed errors

**src/api/errors.ts**

```ts
/** RFC 9457 problem details, as ASP.NET Core returns them (traceId and errors are extensions). */
export type ProblemDetails = {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  traceId?: string
  errors?: Record<string, string[]>
}

export type ApiErrorKind = 'network' | 'timeout' | 'aborted' | 'http' | 'parse'

type ApiErrorInit = {
  kind: ApiErrorKind
  message: string
  correlationId: string
  status?: number | undefined
  problem?: ProblemDetails | undefined
  retryAfterMs?: number | undefined
  cause?: unknown
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly correlationId: string
  readonly status: number | undefined
  readonly problem: ProblemDetails | undefined
  readonly retryAfterMs: number | undefined

  constructor(init: ApiErrorInit) {
    super(init.message, { cause: init.cause })
    this.name = 'ApiError'
    this.kind = init.kind
    this.correlationId = init.correlationId
    this.status = init.status
    this.problem = init.problem
    this.retryAfterMs = init.retryAfterMs
  }

  /** Network blips, timeouts, 408, 429 and 5xx are worth retrying. Other 4xx never are. */
  get retryable(): boolean {
    if (this.kind === 'network' || this.kind === 'timeout') return true
    if (this.kind !== 'http' || this.status === undefined) return false
    return this.status === 408 || this.status === 429 || this.status >= 500
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError
```

### 2. The typed fetch client with correlation IDs and auth

**src/api/client.ts**

```ts
import { getAccessToken, refreshAccessToken } from '../auth/tokens' // Chapter 15 decides where tokens live
import { ApiError, type ProblemDetails } from './errors'

export type Parser<T> = { parse: (data: unknown) => T } // a Zod 4 schema fits this shape
export type RequestOptions<T> = { signal?: AbortSignal; parser?: Parser<T>; timeoutMs?: number }
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api'

function randomHex(bytes: number): string {
  let out: string
  do {
    out = Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
  } while (/^0+$/.test(out)) // all-zero IDs are invalid in W3C Trace Context
  return out
}

/** version-traceid-parentid-flags. The trace ID doubles as the correlation ID. */
export function newTraceparent(): { traceId: string; traceparent: string } {
  const traceId = randomHex(16)
  return { traceId, traceparent: `00-${traceId}-${randomHex(8)}-01` }
}

async function toHttpError(res: Response, correlationId: string): Promise<ApiError> {
  const isJson = res.headers.get('content-type')?.includes('json') ?? false
  const problem = isJson ? ((await res.json().catch(() => undefined)) as ProblemDetails | undefined) : undefined
  const retryAfterSeconds = Number(res.headers.get('retry-after'))
  return new ApiError({
    kind: 'http',
    status: res.status,
    message: problem?.title ?? `HTTP ${res.status}`,
    correlationId,
    problem,
    retryAfterMs: retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : undefined,
  })
}

async function request<T>(
  method: Method,
  path: string,
  body: unknown,
  opts: RequestOptions<T> = {},
  isRetryAfterRefresh = false,
): Promise<T> {
  const { traceId, traceparent } = newTraceparent()
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 15_000)
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout

  const headers = new Headers({ Accept: 'application/json', traceparent, 'X-Correlation-ID': traceId })
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  const token = await getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (cause) {
    const kind = opts.signal?.aborted ? 'aborted' : timeout.aborted ? 'timeout' : 'network'
    throw new ApiError({ kind, message: `${method} ${path} failed (${kind})`, correlationId: traceId, cause })
  }

  if (res.status === 401 && !isRetryAfterRefresh && (await refreshAccessToken())) {
    return request(method, path, body, opts, true) // one retry with a fresh token, never a loop
  }
  if (!res.ok) throw await toHttpError(res, traceId)
  if (res.status === 204) return undefined as T // only call 204 endpoints with T = void

  try {
    const json: unknown = await res.json()
    return opts.parser ? opts.parser.parse(json) : (json as T)
  } catch (cause) {
    throw new ApiError({ kind: 'parse', message: `${method} ${path}: unexpected response`, correlationId: traceId, cause })
  }
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions<T>) => request<T>('GET', path, undefined, opts),
  post: <T>(path: string, body: unknown, opts?: RequestOptions<T>) => request<T>('POST', path, body, opts),
  put: <T>(path: string, body: unknown, opts?: RequestOptions<T>) => request<T>('PUT', path, body, opts),
  patch: <T>(path: string, body: unknown, opts?: RequestOptions<T>) => request<T>('PATCH', path, body, opts),
  delete: <T = void>(path: string, opts?: RequestOptions<T>) => request<T>('DELETE', path, undefined, opts),
}
```

`AbortSignal.any` and `AbortSignal.timeout` are in all current major browsers; check MDN's compatibility table against your support matrix.

### 3. The same thing with Axios interceptors

**src/api/axios-client.ts**

```ts
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { getAccessToken, refreshAccessToken } from '../auth/tokens'
import { newTraceparent } from './client'
import { ApiError, type ProblemDetails } from './errors'

export const http = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api', timeout: 15_000 })

http.interceptors.request.use(async (config) => {
  const { traceId, traceparent } = newTraceparent()
  config.headers.set('traceparent', traceparent)
  config.headers.set('X-Correlation-ID', traceId)
  const token = await getAccessToken()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

type RetriableConfig = InternalAxiosRequestConfig & { _retriedAfterRefresh?: boolean }

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error
  const config = error.config as RetriableConfig | undefined
  if (error.response?.status === 401 && config && !config._retriedAfterRefresh && (await refreshAccessToken())) {
    config._retriedAfterRefresh = true
    return http(config) // interceptors run again: new token, new traceparent
  }
  const correlationId = String(config?.headers.get('X-Correlation-ID') ?? 'unknown')
  const base = { correlationId, cause: error }
  if (error.code === 'ERR_CANCELED') throw new ApiError({ ...base, kind: 'aborted', message: 'Request cancelled' })
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    throw new ApiError({ ...base, kind: 'timeout', message: 'Request timed out' })
  }
  if (!error.response) throw new ApiError({ ...base, kind: 'network', message: error.message })
  const problem = error.response.data as ProblemDetails | undefined
  throw new ApiError({
    ...base,
    kind: 'http',
    status: error.response.status,
    message: problem?.title ?? error.message,
    problem,
  })
})
```

Callers then do `schema.parse((await http.get(url, { signal })).data)`, wrapping parse failures in an `ApiError` of kind `parse`, exactly as the `fetch` client does.

### 4. The QueryClient with sensible defaults

**src/query/query-client.ts**

```ts
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import type { ApiError } from '../api/errors'
import { reportError } from '../lib/telemetry' // Application Insights, Chapter 16
import { toast } from '../ui/toast'

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiError // every `error` from Query is typed as ApiError
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      reportError(error, { queryKey: JSON.stringify(query.queryKey), correlationId: error.correlationId })
      // First-load failures show in the UI. Only background refresh failures need a toast.
      if (query.state.data !== undefined) {
        toast.warning(`Couldn't refresh; showing saved data. Reference ${error.correlationId.slice(0, 8)}`)
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => reportError(error, { correlationId: error.correlationId }),
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000, // a dashboard default; important queries override it
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => error.retryable && failureCount < 3,
      retryDelay: (attempt, error) =>
        error.retryAfterMs ?? Math.min(30_000, 1_000 * 2 ** attempt) * (0.5 + Math.random() / 2),
    },
    mutations: { retry: 0 }, // writes retry only where the endpoint is idempotent, case by case
  },
})
```

### 5. Query-key factory and `queryOptions`

**src/features/creators/queries.ts**

```ts
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '../../api/client'

const MoneySchema = z.object({ amountMinor: z.number().int(), currency: z.string().length(3) })
export const SummarySchema = z.object({
  followers: z.number().int(),
  views28d: z.number().int(),
  revenue28d: MoneySchema,
  asOf: z.iso.datetime(),
})
export const AudienceSchema = z.object({
  returningShare: z.number().min(0).max(1),
})
export const RevenueSchema = z.object({
  currency: z.string().length(3),
  points: z.array(z.object({ date: z.iso.date(), amountMinor: z.number().int() })),
})
export const DropSchema = z.object({
  id: z.string(),
  title: z.string(),
  price: MoneySchema,
  status: z.enum(['scheduled', 'live', 'ended']),
  unitsSold: z.number().int(),
})
export type Money = z.infer<typeof MoneySchema>
export type Drop = z.infer<typeof DropSchema>
export type RangePreset = 'last-7-days' | 'last-28-days' | 'last-90-days'

export const creatorKeys = {
  all: ['creators'] as const,
  detail: (id: string) => [...creatorKeys.all, id] as const,
  summary: (id: string) => [...creatorKeys.detail(id), 'summary'] as const,
  audience: (id: string) => [...creatorKeys.detail(id), 'audience'] as const,
  revenueAll: (id: string) => [...creatorKeys.detail(id), 'revenue'] as const,
  revenue: (id: string, range: RangePreset) => [...creatorKeys.revenueAll(id), { range }] as const,
}

export const dropKeys = {
  all: ['drops'] as const,
  lists: () => [...dropKeys.all, 'list'] as const,
  list: (creatorId: string) => [...dropKeys.lists(), { creatorId }] as const,
  detail: (id: string) => [...dropKeys.all, 'detail', id] as const,
}

const FIVE_MIN = 5 * 60_000 // Tanvi's pipeline refreshes aggregates every 5 minutes

export const creatorQueries = {
  summary: (id: string) =>
    queryOptions({
      queryKey: creatorKeys.summary(id),
      queryFn: ({ signal }) => api.get(`/creators/${id}/summary`, { signal, parser: SummarySchema }),
      staleTime: FIVE_MIN,
    }),
  audience: (id: string) =>
    queryOptions({
      queryKey: creatorKeys.audience(id),
      queryFn: ({ signal }) => api.get(`/creators/${id}/audience`, { signal, parser: AudienceSchema }),
      staleTime: FIVE_MIN,
    }),
  revenue: (id: string, range: RangePreset) =>
    queryOptions({
      queryKey: creatorKeys.revenue(id, range),
      queryFn: ({ signal }) => api.get(`/creators/${id}/revenue?range=${range}`, { signal, parser: RevenueSchema }),
      staleTime: FIVE_MIN,
    }),
}

export const dropQueries = {
  // include=stats: Sid's change that deleted the per-row waterfall
  list: (creatorId: string) =>
    queryOptions({
      queryKey: dropKeys.list(creatorId),
      queryFn: ({ signal }) =>
        api.get(`/creators/${creatorId}/drops?include=stats`, { signal, parser: z.array(DropSchema) }),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: dropKeys.detail(id),
      queryFn: ({ signal }) => api.get(`/drops/${id}`, { signal, parser: DropSchema }),
    }),
}
```

The key factory gives you **prefixes** to invalidate. `queryOptions` gives you **one typed definition** to fetch, prefetch and read.

### 6. The dashboard: parallel, Suspense-based, with Error Boundaries

**src/features/dashboard/SectionBoundary.tsx**

```tsx
import { QueryErrorResetBoundary } from '@tanstack/react-query'
import { Suspense, type ReactNode } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { isApiError } from '../../api/errors'

type SectionBoundaryProps = { title: string; fallback: ReactNode; children: ReactNode }

export function SectionBoundary({ title, fallback, children }: SectionBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallbackRender={({ error, resetErrorBoundary }) => (
            <section className="card card--error" role="alert">
              <h2>{title}</h2>
              <p>We couldn't load this section. The rest of your dashboard is fine.</p>
              {isApiError(error) && <p className="muted">Reference: {error.correlationId}</p>}
              <button type="button" onClick={resetErrorBoundary}>Try again</button>
            </section>
          )}
        >
          <Suspense fallback={fallback}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  )
}
```

**src/features/dashboard/DashboardPage.tsx**

```tsx
import { useSuspenseQueries, useSuspenseQuery } from '@tanstack/react-query'
import { creatorQueries, dropQueries } from '../creators/queries'
import { DropRow } from '../drops/DropRow'
import { CardsSkeleton, ChartSkeleton, TableSkeleton } from '../../ui/skeletons'
import { RevenueSparkline } from '../../ui/RevenueSparkline'
import { SectionBoundary } from './SectionBoundary'

const count = new Intl.NumberFormat(undefined, { notation: 'compact' })

export function DashboardPage({ creatorId }: { creatorId: string }) {
  // One boundary per section: a failing chart never blanks the whole page.
  return (
    <main className="dashboard">
      <SectionBoundary title="Overview" fallback={<CardsSkeleton count={3} />}>
        <SummaryCards creatorId={creatorId} />
      </SectionBoundary>
      <SectionBoundary title="Revenue" fallback={<ChartSkeleton />}>
        <RevenueSection creatorId={creatorId} />
      </SectionBoundary>
      <SectionBoundary title="Your Drops" fallback={<TableSkeleton rows={8} />}>
        <DropsTable creatorId={creatorId} />
      </SectionBoundary>
    </main>
  )
}

function SummaryCards({ creatorId }: { creatorId: string }) {
  // Both requests start together: one suspend, not two in a row.
  const [{ data: summary }, { data: audience }] = useSuspenseQueries({
    queries: [creatorQueries.summary(creatorId), creatorQueries.audience(creatorId)],
  })
  return (
    <div className="cards">
      <article className="card"><h2>Followers</h2><p>{count.format(summary.followers)}</p></article>
      <article className="card">
        <h2>Returning viewers</h2>
        <p>{Math.round(audience.returningShare * 100)}%</p>
      </article>
    </div>
  )
}

function RevenueSection({ creatorId }: { creatorId: string }) {
  const { data } = useSuspenseQuery(creatorQueries.revenue(creatorId, 'last-28-days'))
  return <RevenueSparkline points={data.points} currency={data.currency} />
}

function DropsTable({ creatorId }: { creatorId: string }) {
  const { data: drops } = useSuspenseQuery(dropQueries.list(creatorId))
  return (
    <table className="table">
      <thead><tr><th scope="col">Drop</th><th scope="col">Price</th><th scope="col">Sold</th></tr></thead>
      <tbody>{drops.map((d) => <DropRow key={d.id} drop={d} />)}</tbody>
    </table>
  )
}
```

**src/routes/dashboard-loader.ts** (React Router v8 data mode; shape only, check the v8 docs)

```ts
import type { LoaderFunctionArgs } from 'react-router'
import { creatorQueries, dropQueries } from '../features/creators/queries'
import { queryClient } from '../query/query-client'

export async function dashboardLoader({ params }: LoaderFunctionArgs) {
  const creatorId = params.creatorId
  if (!creatorId) throw new Response('Not found', { status: 404 })
  // Start everything at once and don't wait: the page renders and each section streams in.
  void queryClient.prefetchQuery(creatorQueries.summary(creatorId))
  void queryClient.prefetchQuery(creatorQueries.audience(creatorId))
  void queryClient.prefetchQuery(creatorQueries.revenue(creatorId, 'last-28-days'))
  void queryClient.prefetchQuery(dropQueries.list(creatorId))
  return null
}
```

Because the loader starts every request before any component renders, nothing depends on render order. That's the most robust way to kill waterfalls.

### 7. Prefetch on hover, and the price mutation that fixes stale numbers

**src/features/drops/DropRow.tsx**

```tsx
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { dropQueries, type Drop } from '../creators/queries'

const money = (m: Drop['price']) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: m.currency }).format(m.amountMinor / 100)

export function DropRow({ drop }: { drop: Drop }) {
  const queryClient = useQueryClient()
  // A no-op while the detail is fresh; otherwise the page is usually ready before the click lands.
  const prefetch = () => void queryClient.prefetchQuery(dropQueries.detail(drop.id))
  return (
    <tr>
      <th scope="row">
        <Link to={`/drops/${drop.id}`} onMouseEnter={prefetch} onFocus={prefetch}>{drop.title}</Link>
      </th>
      <td>{money(drop.price)}</td>
      <td>{drop.unitsSold.toLocaleString()}</td>
    </tr>
  )
}
```

**src/features/drops/useUpdateDropPrice.ts**

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { creatorKeys, dropKeys, dropQueries, DropSchema, type Money } from '../creators/queries'

type UpdatePriceVars = { dropId: string; price: Money }

export function useUpdateDropPrice(creatorId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ dropId, price }: UpdatePriceVars) =>
      api.patch(`/drops/${dropId}`, { price }, { parser: DropSchema }),
    onSuccess: (drop) => {
      // Read-your-writes: the server's answer goes straight into the cache.
      queryClient.setQueryData(dropQueries.detail(drop.id).queryKey, drop)
      // Return the promise: "Saved" and the fresh numbers appear together.
      // (Sid's summary endpoint reflects a creator's own edits at once; check that yours does.)
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: dropKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: creatorKeys.summary(creatorId) }),
        queryClient.invalidateQueries({ queryKey: creatorKeys.revenueAll(creatorId) }),
      ])
    },
  })
}
```

### 8. The optimistic Like, with rollback

**src/features/feed/useToggleLike.ts**

```ts
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '../../api/client'
import { toast } from '../../ui/toast'

export type FeedPost = { id: string; caption: string; likedByMe: boolean; likeCount: number }
export type FeedPage = { items: FeedPost[]; nextCursor: string | null }
type Feed = InfiniteData<FeedPage, string | null>

const LikeResultSchema = z.object({ liked: z.boolean(), likeCount: z.number().int().nonnegative() })

export const feedKeys = { all: ['feed'] as const }
const likeKey = (postId: string) => ['like', postId] as const

function patchPost(feed: Feed | undefined, postId: string, patch: (p: FeedPost) => FeedPost): Feed | undefined {
  if (!feed) return feed
  return {
    ...feed,
    pages: feed.pages.map((page) => ({ ...page, items: page.items.map((p) => (p.id === postId ? patch(p) : p)) })),
  }
}

export function useToggleLike(postId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: likeKey(postId),
    // PUT and DELETE are idempotent, so a double tap can never double-count.
    mutationFn: (liked: boolean) =>
      liked
        ? api.put(`/posts/${postId}/like`, undefined, { parser: LikeResultSchema })
        : api.delete(`/posts/${postId}/like`, { parser: LikeResultSchema }),

    onMutate: async (liked) => {
      await queryClient.cancelQueries({ queryKey: feedKeys.all }) // an in-flight refetch must not overwrite us
      const snapshot = queryClient.getQueriesData<Feed>({ queryKey: feedKeys.all })
      queryClient.setQueriesData<Feed>({ queryKey: feedKeys.all }, (old) =>
        patchPost(old, postId, (p) => ({ ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) })),
      )
      return { snapshot } // reaches onError as its third argument, onMutateResult
    },

    onError: (_error, _liked, onMutateResult) => {
      onMutateResult?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data))
      toast.error("Couldn't save your like. Please try again.")
    },

    onSuccess: (result) => {
      // Only the newest tap's answer may win. While another tap for this post is in flight, ignore this one.
      if (queryClient.isMutating({ mutationKey: likeKey(postId) }) > 1) return
      queryClient.setQueriesData<Feed>({ queryKey: feedKeys.all }, (old) =>
        patchPost(old, postId, (p) => ({ ...p, likedByMe: result.liked, likeCount: result.likeCount })),
      )
    },
  })
}
```

We reconcile with the server's count rather than refetch a ten-page infinite feed for one heart.

**src/features/feed/LikeButton.tsx**

```tsx
import { useToggleLike, type FeedPost } from './useToggleLike'

export function LikeButton({ post }: { post: FeedPost }) {
  const toggle = useToggleLike(post.id)
  // Never disabled while pending: optimism means the tap always works.
  return (
    <button type="button" className="like" aria-pressed={post.likedByMe} onClick={() => toggle.mutate(!post.likedByMe)}>
      {post.likedByMe ? 'Liked' : 'Like'} · {post.likeCount.toLocaleString()}
    </button>
  )
}
```

### 9. The infinite comments inbox

**src/features/inbox/CommentsInbox.tsx**

```tsx
import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { z } from 'zod'
import { api } from '../../api/client'
import { ListSkeleton } from '../../ui/skeletons'

const CommentPageSchema = z.object({
  items: z.array(z.object({ id: z.string(), author: z.string(), text: z.string() })),
  nextCursor: z.string().nullable(),
})

const inboxQuery = (creatorId: string) =>
  infiniteQueryOptions({
    queryKey: ['inbox', creatorId, 'comments'] as const,
    queryFn: ({ pageParam, signal }) => {
      const qs = new URLSearchParams({ limit: '30' })
      if (pageParam) qs.set('cursor', pageParam)
      return api.get(`/creators/${creatorId}/comments?${qs}`, { signal, parser: CommentPageSchema })
    },
    initialPageParam: null as string | null, // required in v5
    getNextPageParam: (lastPage) => lastPage.nextCursor, // null means "no more pages"
    staleTime: 60_000,
  })

export function CommentsInbox({ creatorId }: { creatorId: string }) {
  const { data, status, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(inboxQuery(creatorId))

  // A React 19 ref callback with a cleanup function: observe the sentinel while it's mounted.
  const sentinelRef = useCallback(
    (node: HTMLLIElement | null) => {
      if (!node || !hasNextPage) return
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
        },
        { rootMargin: '600px 0px' }, // start loading well before the user reaches the end
      )
      observer.observe(node)
      return () => observer.disconnect()
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  )

  if (status === 'pending') return <ListSkeleton rows={10} />
  if (status === 'error') return <p role="alert">Couldn't load comments. Reference {error.correlationId}</p>

  return (
    <ul className="inbox" aria-busy={isFetchingNextPage}>
      {data.pages.flatMap((page) => page.items).map((c) => (
        <li key={c.id}><strong>{c.author}</strong> {c.text}</li>
      ))}
      <li ref={sentinelRef} className="inbox__sentinel">
        {isFetchingNextPage ? 'Loading more…' : hasNextPage ? '' : 'You are all caught up'}
      </li>
    </ul>
  )
}
```

The `useIntersectionObserver` hook from [Chapter 6](#react-custom-hooks) works just as well here. Once the inbox passes a few thousand rows, virtualise it ([Chapter 11](#react-performance)).

### 10. The paginated orders table

**src/features/orders/OrdersTable.tsx**

```tsx
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { z } from 'zod'
import { api } from '../../api/client'
import { TableSkeleton } from '../../ui/skeletons'

const OrderPageSchema = z.object({
  items: z.array(z.object({ id: z.string(), buyer: z.string(), totalMinor: z.number().int(), currency: z.string().length(3) })),
  hasMore: z.boolean(),
})

const ordersQuery = (creatorId: string, page: number) =>
  queryOptions({
    queryKey: ['orders', creatorId, { page }] as const,
    queryFn: ({ signal }) =>
      api.get(`/creators/${creatorId}/orders?page=${page}&size=50`, { signal, parser: OrderPageSchema }),
    placeholderData: keepPreviousData, // keep page 3 on screen while page 4 loads
    staleTime: 15_000,
  })

type OrdersTableProps = { creatorId: string; page: number; onPageChange: (page: number) => void }

export function OrdersTable({ creatorId, page, onPageChange }: OrdersTableProps) {
  const queryClient = useQueryClient()
  const { data, status, error, isPlaceholderData, isFetching } = useQuery(ordersQuery(creatorId, page))

  // Prefetch the next page so "Next" feels instant.
  useEffect(() => {
    if (data?.hasMore && !isPlaceholderData) void queryClient.prefetchQuery(ordersQuery(creatorId, page + 1))
  }, [data, isPlaceholderData, creatorId, page, queryClient])

  if (status === 'pending') return <TableSkeleton rows={10} />
  if (status === 'error') return <p role="alert">Couldn't load orders. Reference {error.correlationId}</p>

  return (
    <section aria-busy={isFetching}>
      <table className={isPlaceholderData ? 'table table--dimmed' : 'table'}>
        <thead><tr><th scope="col">Order</th><th scope="col">Buyer</th><th scope="col">Total</th></tr></thead>
        <tbody>
          {data.items.map((o) => (
            <tr key={o.id}>
              <th scope="row">{o.id}</th>
              <td>{o.buyer}</td>
              <td>{new Intl.NumberFormat(undefined, { style: 'currency', currency: o.currency }).format(o.totalMinor / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <nav aria-label="Order pages">
        <button type="button" disabled={page === 1} onClick={() => onPageChange(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button type="button" disabled={isPlaceholderData || !data.hasMore} onClick={() => onPageChange(page + 1)}>
          Next
        </button>
      </nav>
    </section>
  )
}
```

`page` arrives as a prop because it lives in the URL ([Chapter 9](#react-routing)), so Back and shared links keep it.

### 11. Wiring it up

**src/main.tsx**

```tsx
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { queryClient } from './query/query-client'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element in index.html')

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  </StrictMode>,
)
```

**The results** (Anushka-sized test account, same hotel Wi-Fi profile):

| Metric | Before | After |
|---|---|---|
| Requests on dashboard open | 23 | 9 |
| Sequential waves | 5 | 2 |
| `/summary` calls per open | 6 | 1 |
| Time to complete dashboard | 6.2 s | 1.6 s |
| Returning to a tab | Spinner and refetch | Instant from cache; quiet refresh if stale |
| Like feedback | 900 ms | Next frame |

> **Mini-challenge:** A teammate adds a 7-day range picker and writes `queryKey: creatorKeys.revenueAll(id)` with `queryFn` fetching `?range=${range}`. Anushka switches from 7 to 28 days. What does she see?

<details><summary>Answer</summary>

The 7-day chart, labelled as 28 days. The range isn't in the key, so both ranges share one entry, and fresh data isn't refetched until it goes stale. Use `creatorKeys.revenue(id, range)`; the ESLint `exhaustive-deps` rule flags this.

</details>

### Production guardrails

- [ ] All server data goes through TanStack Query; no `fetch` inside `useEffect` for shared data.
- [ ] Keys come from factories; every variable the `queryFn` uses is in the key; `@tanstack/eslint-plugin-query` is on.
- [ ] Every query sets a deliberate `staleTime`; nothing is fetched more often than it changes.
- [ ] Every `queryFn` passes `signal` to the fetch layer.
- [ ] Every request carries `traceparent` (and `X-Correlation-ID` only if required); CORS allows them; error UIs show the reference.
- [ ] Every failure is an `ApiError`, registered as the default error type; 4xx errors don't retry.
- [ ] Mutations either `setQueryData` from the response or invalidate the **narrowest** prefix, and return the promise.
- [ ] Optimistic updates only for idempotent, low-risk writes, with cancel, snapshot, rollback and last-response-wins.
- [ ] Route loaders prefetch in parallel; one Suspense and Error Boundary per section.
- [ ] Server rendering: a new `QueryClient` per request, `staleTime` above 0, `HydrationBoundary` around client trees.
- [ ] Critical responses are validated with Zod at the boundary; DevTools ship in development only.

## War stories

> **Production war story: the focus storm.** Right after launch, PulseBoard's `staleTime` was still 0, and creators kept a dozen tabs open. Every switch back to the browser refetched every query in every tab, and analytics load spiked each lunchtime. A per-query `staleTime` matching the data's real cadence turned focus refetches into no-ops.

> **Production war story: the shared server cache.** A well-known pattern when teams adopt server rendering: one module-level `QueryClient` on the server, reused across requests. A `['me']` query fetched for one user is dehydrated into another user's HTML. The fix: a new `QueryClient` per request, and never user data in a shared cache.

> **Production war story: the like that came back.** Before the "last response wins" check, Kunal-style rapid taps sometimes ended with the heart filled although the last tap was "unlike". The first response landed after the second tap and overwrote it. The `isMutating` check fixed it; thanks to idempotent PUT and DELETE, the server was never wrong, only the screen.

## Interview corner

**Q: What's the difference between `staleTime` and `gcTime`?**
`staleTime` is how long data counts as fresh: no refetch on mount, focus or reconnect. `gcTime` is how long **unused** data stays in memory after its last observer unmounts. Stale data is still shown instantly, then refreshed in the background. More in [Tier 2](#react-interview-tier2).

**Q: Walk me through an optimistic update and its rollback.**
`onMutate`: cancel in-flight queries, snapshot, write the optimistic value, return the snapshot. `onError`: restore it. Then reconcile with the response or invalidate. For rapid toggles, let only the newest response win, and keep the endpoint idempotent.

**Q: A dashboard makes 23 requests in five waves. How do you fix it?**
Flatten the API, hoist fetching to the route and prefetch in parallel, share keys so duplicates collapse, avoid serial suspends, and cache with a sensible `staleTime`. Practise it in the [live coding and system design bank](#react-interview-practical).

**Q: Would you put API data in Redux or Zustand?**
Generally no. It's a cache of server state, which needs staleness, deduplication and invalidation. Use TanStack Query, or RTK Query in a Redux codebase. Keep client stores for client state. Architecture follow-ups are in [Tier 3](#react-interview-tier3).

## Check your understanding

1. Data is 6 minutes old and `staleTime` is 5 minutes. A component mounts. What does the user see?

<details><summary>Answer</summary>

The cached data, immediately, while a background refetch runs. When it returns, the component re-renders with new numbers. No skeleton.

</details>

2. Six components call `useQuery` with the same key at once. How many requests?

<details><summary>Answer</summary>

One. They're six observers of one query, and the in-flight request is shared.

</details>

3. After a successful edit, when would you use `setQueryData` instead of invalidating?

<details><summary>Answer</summary>

When the response already contains the new state of that entry, as the price `PATCH` does for the Drop detail. Invalidate the derived data (lists, summary, revenue) the response doesn't cover.

</details>

4. Two `useSuspenseQuery` calls sit in one component. What goes wrong?

<details><summary>Answer</summary>

They run one after the other: the first suspends before the second starts. Use `useSuspenseQueries`, or prefetch both in a route loader.

</details>

5. Why must a server-rendered app create a new `QueryClient` per request?

<details><summary>Answer</summary>

A shared one keeps every user's data in one cache, so one viewer's `['me']` can be dehydrated into another viewer's HTML.

</details>

6. Kunal taps Like twice fast. What stops the first response from overwriting the second?

<details><summary>Answer</summary>

The `isMutating` check in `onSuccess`: while another mutation for that post is in flight, the older answer is ignored. Idempotent `PUT` and `DELETE` keep the server correct either way.

</details>

## Key takeaways

1. **Server state is a cache of someone else's truth.** Treat it as one, with rules for staleness and invalidation.
2. **One cache, keyed by query keys:** many observers, one request, one copy.
3. **`staleTime` decides when to ask again; `gcTime` decides how long to keep unused data.** Set `staleTime` from how often the data really changes.
4. **Waterfalls are an architecture problem.** Flatten the API, hoist, parallelise, prefetch.
5. **After a write, `setQueryData` from the response or invalidate the narrowest prefix.**
6. **Optimistic UI needs cancel, snapshot, rollback and last-response-wins**, and idempotent endpoints.
7. **One fetch wrapper** adds `traceparent`, auth and typed `ApiError`s, so every failure has a reference.

## Sources

- TanStack Query v5 documentation, overview: https://tanstack.com/query/latest/docs/framework/react/overview
- TanStack Query guides (important defaults, query keys, optimistic updates, infinite queries, prefetching, request waterfalls, Suspense, advanced SSR, migrating to v5): https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
- TanStack Query TypeScript guide (registering a global error type): https://tanstack.com/query/latest/docs/framework/react/typescript
- TanStack Query ESLint plugin: https://tanstack.com/query/latest/docs/eslint/eslint-plugin-query
- Dominik Dorfmeister, "Practical React Query" series: https://tkdodo.eu/blog/practical-react-query
- react.dev, "You Might Not Need an Effect": https://react.dev/learn/you-might-not-need-an-effect
- react-error-boundary: https://github.com/bvaughn/react-error-boundary
- SWR documentation: https://swr.vercel.app/
- Redux Toolkit, RTK Query overview: https://redux-toolkit.js.org/rtk-query/overview
- Next.js documentation, data fetching and caching: https://nextjs.org/docs
- W3C Trace Context: https://www.w3.org/TR/trace-context/
- RFC 9457, Problem Details for HTTP APIs: https://www.rfc-editor.org/rfc/rfc9457
- MDN: `AbortSignal`, Intersection Observer API, CORS: https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal
- Axios documentation, interceptors: https://axios-http.com/docs/interceptors
- Zod 4 documentation: https://zod.dev/
- Microsoft Learn, Application Insights JavaScript SDK and distributed tracing (check the current package): https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk
- Microsoft Learn, handling errors in ASP.NET Core web APIs (problem details): https://learn.microsoft.com/aspnet/core/web-api/handle-errors
