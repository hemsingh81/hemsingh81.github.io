---
title: Chapter 8 · Server state with TanStack Query
track: React
date: 2026-12-01
summary: Why PulseBoard's launch fired 23 waterfall requests, fetched one endpoint six times, showed stale numbers and slow likes, and how TanStack Query v5 fixes it with query keys, staleTime and gcTime, deduplication, invalidation, optimistic updates, pagination, infinite scroll, prefetching, Suspense and a typed fetch wrapper with correlation IDs.
---

A hotel room, three minutes past ten. Priya's laptop stands on a suitcase, and a brand will call her in twenty minutes. She needs one number, and the page shows her a spinner. After this chapter, you can fetch data from a server, share one copy of it, and decide when that copy is too old.

## Learning objectives

After reading this page, you'll be able to:

- Explain why API data is a cache and not your own state.
- Design query keys and set how long data counts as fresh.
- Update the screen safely after a change, including optimistic updates.
- Find and remove request waterfalls.
- Send every request through one fetch wrapper with typed errors.

## In short

Data from your API is not **your** state. It is a **saved copy of someone else's** data, and it gets old (stale). If you fetch it with `useEffect` and `useState`, you build a cache by hand, badly, in every component.

**TanStack Query v5** replaces PulseBoard's 40 hand-written fetch effects. It is one cache, organised by **query keys** (names for saved data). It gives:

- stale-while-revalidate (show old data while getting new);
- removal of duplicate requests, retries and invalidation (marking data as old);
- optimistic updates, pagination, infinite scroll, prefetching and Suspense.

Every request also carries a **correlation ID** (a tracking number) through a typed fetch wrapper.

## Words you need

| Word | Simple meaning |
|---|---|
| Server state | Data owned by the server. You only hold a copy. |
| Cache | A saved copy, so you do not ask again |
| Query | One cached request and its result |
| Query key | The name of a cache entry |
| Stale | Old enough that it should be checked |
| Invalidate | Mark cached data as wrong or old |
| Mutation | A change you send to the server |
| Optimistic update | Show the result before the server confirms it |
| Deduplication | Join identical requests into one |
| Waterfall | Requests that run one after another |
| Prefetch | Fetch before the user asks |
| Hydration | The browser takes over HTML built on the server |
| Idempotent | Safe to repeat with the same result |

## The crisis

**Year 2, autumn. 9 million users.** PulseBoard, the creator analytics dashboard, opens to the top 500 creators.

**Tuesday, 10:00.** Rajesh (CEO) announces it: "Every number about your channel, live."

Priya is in a hotel room between two photo shoots. Her laptop is on a suitcase, and she has a call with a brand in twenty minutes. She wants one number: what last week's Drop earned.

**10:03.** Priya opens PulseBoard on hotel Wi-Fi. A spinner, then cards appear one at a time. The layout jumps four times. The dashboard is complete after **6.2 seconds**.

**10:06.** Karan repeats the problem with a test creator of similar size. The Network panel shows **23 requests in five waves** (groups that wait for each other):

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

**10:09.** Amit (who owns the APIs) posts in the incident channel: `/summary` traffic is **six times** the expected amount. Nisha adds that each summary call is a heavy total calculation on her analytics database, about 350 ms. "Every dashboard open runs the same calculation six times."

**10:20.** Priya changes a Drop's price from ₹2,499 to ₹1,999. A green tick says "Saved". The Top Drops card still says ₹2,499. The revenue forecast does not change until she reloads. She messages Rajesh: "Did my price change go live or not?"

**10:31.** On PulseStream Web, Raju taps Like on a video twice on 4G. The heart fills **900 ms** later. He taps again, thinking it failed, and removes his like.

**10:40.** Rohan moves from Overview to Audience and back. Spinners again: each card's data was lost when the component was removed.

The same pattern caused all of it. Four people had written it 40 times:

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

> **Mohan (PM):** "Creators say it feels broken. Is the backend slow?"
>
> **Amit:** "The backend's fine. It's being asked the same question six times at once."
>
> **You:** "We built a cache by accident, in 40 effects, and each one is wrong in a different way. Let us use a real one."

The targets are one request for each piece of data and at most two waves. Also correct numbers right after an edit, and a heart that fills on the next screen frame.

> **Aha!** None of these bugs is in React. They are in the **gap between your screen and the server that holds the truth**. That gap needs a cache with rules. A component's `useState` is not one.

## How it works in plain English

Start with one question: who owns the data? The rest follows from it. How do you share one copy, when do you ask again, and what do you do after a change?

> [!IMPORTANT]
> Server data is a copy of someone else's data. Always decide when it is too old.

### 1. Why `useEffect` plus `useState` fetching is an anti-pattern

**In plain English:** fetching inside an effect works for one component on a good day. When data is shared, fetched again or edited, you need rules that one component cannot control.

**The everyday analogy:** six colleagues each phone the same shop for the same price list. Each writes it on their own sticky note, and nobody hears when prices change. But a sticky note stays when you leave your desk. Component state is lost when the component is removed.

That `SummaryCard` looks fine. It has at least seven problems:

1. **Races.** Switch creators fast, and an older answer can arrive last ([Chapter 5](#react-effects)). Nothing cancels it.
2. **No cache.** Remove the component and the data is gone. Come back and you wait again.
3. **No removal of duplicates.** Six cards that ask for the same thing make six requests.
4. **No retries.** One lost packet on hotel Wi-Fi becomes an error screen.
5. **Waterfalls.** A child cannot start fetching until its parent has fetched, rendered and shown it. This is called **fetch-on-render**.
6. **Loading flashes.** `setLoading(true)` replaces good data with a spinner on every new fetch.
7. **No invalidation.** After Priya's edit, nothing knows which data is now wrong.

> **Rohan:** "I can fix all seven by hand."
>
> **Karan:** "I believe you. Then you've written a library, and you have to look after it, too."

react.dev itself advises using a framework's data fetching or a browser cache library instead of plain effects.

**A real-life worked example: Rohan's tab switch.** Overview, Audience, Overview again. Before: every switch removes the cards, so each return means new requests and new spinners. After the change, the second visit to Overview comes from the cache at once.

> **Boundary check:** effects are still right for keeping outside things in step with React ([Chapter 5](#react-effects)). A single fetch in a test prototype is fine. The problem is data that is shared and lives a long time.

### 2. Server state is different

| | Client state | Server state |
|---|---|---|
| Who owns it | Your app | A server you do not control |
| Where it lives | Memory in this tab | A database far away; you hold a **copy** |
| Can it be stale? | No | Always, a little |
| Needs | Updates and subscriptions | Caching, removing duplicates, background refresh, invalidation, retries |
| Tool | `useState`, Context, Zustand ([Chapter 7](#react-context-state)) | TanStack Query (this chapter) |

**In plain English:** API data is a photocopy of a document that someone else keeps editing.

**The everyday analogy:** your watch is yours. The station's train board belongs to the railway, and the times you remembered get old. But the board updates itself. Most APIs do not, so you decide when to look again.

When you see API data as **a cache of data that lives elsewhere**, you ask different questions. Not "where do I store it?" but "**how old may it be, and what makes it wrong?**" For example, Priya's revenue may be five minutes old. The price that she has just changed may not.

### 3. The mental model: one cache, keyed by query keys

**In plain English:** there is one shared cache for the whole app. Components watch entries by name.

A `QueryClient` holds a **QueryCache**. Inside it, each **query** has a **query key**, an array like `['creators', '42', 'summary']`. The query holds the data, an error, a status and a time.

Every `useQuery` call is an **observer** (a watcher of one query). Six observers of one key share **one** query, **one** request and **one** copy of the data.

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

**The everyday analogy:** a library. There is one copy of each book (key) and many readers (observers) who share it. A librarian brings in new editions (refetching) and removes books nobody has borrowed for a while (garbage collection). But here, every reader holds the *same* copy at once. If one writes in it (changes `data` directly), every reader sees the writing.

```tsx
const { data, isPending, isError, error } = useQuery({
  queryKey: ['creators', creatorId, 'summary'],
  queryFn: ({ signal }) => api.get(`/creators/${creatorId}/summary`, { signal, parser: SummarySchema }),
})
```

`queryFn` (the function that fetches) receives an `AbortSignal`. Pass it to `fetch`, and TanStack Query cancels requests whose results nobody needs any more. That removes the race from [Chapter 5](#react-effects).

**A real-life worked example: the six summary cards.** Six observers, one key, one query, one request.

> **Nisha:** "Six cards on the screen, and my database calculates only once?"
>
> **Karan:** "Once per dashboard. The first card asks. The other five wait for the same answer."


> **Boundary check:** the cache lives in the memory of one tab. Two tabs mean two caches and two sets of requests. To keep data after a reload you need a persister plugin.

**Edge cases and exceptions:**

- **`fetch` does not throw on 404 or 500.** A plain `fetch` in a `queryFn` saves the error page as data. Throw on non-2xx responses, as the wrapper in the production code does.

### 4. Query keys

**In plain English:** a key is the name of a cache entry. Two requests that can return different data need different names. For example, page 3 and page 4 of Priya's orders are two answers, so they need two names.

- **Keys are arrays.** They are turned into a fixed text form, so the order of fields inside objects does not matter.
- **Put everything the `queryFn` uses in the key**, like effect dependencies. If not, two different requests share one cache entry and you show wrong data. `@tanstack/eslint-plugin-query` has an `exhaustive-deps` rule for this.
- **Keys form levels.** `['creators', '42']` is the start (prefix) of `['creators', '42', 'summary']`. So invalidating the prefix affects everything under it.

> **Boundary check:** keys are compared like JSON. A `Map`, a class instance or a function in a key will not behave as you expect. Keep keys to strings, numbers, plain objects and arrays.

**Edge cases and exceptions:**

- **`'42'` and `42` are different keys.** If an id is a number in the route and text in the API, you get two cache entries. Make ids one type where data enters the app.

### 5. Stale-while-revalidate: `staleTime` vs `gcTime`

**In plain English:** there are two timers. One says when cached data is too old to trust without checking. The other says when to delete data nobody is looking at.

**The everyday analogy:** milk in the fridge. `staleTime` is the use-by date. Before it, pour without thinking. After it, pour, then buy a new bottle on the way home. `gcTime` is how long a bottle nobody wants stays before you throw it out. But you would not drink old milk. Stale data is still shown, at once.

Every cached query is in one of these states:

- **Fresh:** younger than `staleTime`. It comes from the cache with **no request at all**.
- **Stale:** older than `staleTime`. It is shown from the cache **at once**, then fetched again in the background when something triggers it. That is **stale-while-revalidate**.
- **Inactive:** nobody is watching. After `gcTime` (default 5 minutes) it is deleted (garbage collected).

The default `staleTime` is **0**. So data is stale at once, and every mount and window focus fetches again. That is safe but makes many requests. Set it for each query.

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

> **Aha!** `staleTime` answers "**when should I ask again?**" `gcTime` answers "**how long do I keep data nobody is looking at?**" The two are separate. A query can be stale but still cached (shown at once, updated quietly), or fresh but about to be deleted.

**Two status fields.**

- `status` asks "do I have data?" (`pending`, `error`, `success`).
- `fetchStatus` asks "is the `queryFn` running?" (`fetching`, `paused`, `idle`).

Show a skeleton (grey placeholder) only for `isPending`. During a background fetch (`isFetching` with data), keep the numbers and show a small spinner. That fixes the flashes on Rohan's tab switch.

**Choose `staleTime` by asking the owner of the data how often it changes:**

| Data | `staleTime` | Why |
|---|---|---|
| Creator summary | 5 min | Nisha's pipeline updates the totals every 5 minutes |
| Drop details | 30 s | Edited sometimes, and edits invalidate it anyway |
| Orders during a live Drop | 0, plus `refetchInterval: 10_000` | Changes all the time |
| Live viewer counts | Not a query | Sent over a socket into a store ([Chapter 7](#react-context-state)) |

> **Boundary check:** `staleTime` cannot make data newer than its source. With Nisha's 5-minute pipeline, a 10-second `staleTime` just asks for the same numbers 30 times as often.

**Edge cases and exceptions:**

- **`gcTime` shorter than `staleTime`** throws away data that is still fresh as soon as nobody is looking. Keep `gcTime` at least as long.

### 6. Refetch triggers, deduplication and retries

**In plain English:** the cache decides when to ask again, joins identical requests, and tries again after short failures.

**The everyday analogy:** a lift button. Press it six times and one lift comes. But a request can fail, and retrying during an outage adds load.

**Triggers.** Stale queries fetch again when:

- a new observer mounts (`refetchOnMount`);
- the window gets focus again (`refetchOnWindowFocus`);
- the network reconnects (`refetchOnReconnect`);
- a timer fires (`refetchInterval`).

Fresh queries ignore all of these. Polling (asking repeatedly) pauses in background tabs unless you set `refetchIntervalInBackground`.

**Removing duplicates.** If a request for a key is already running, new observers join it. Six cards, one request. The double mount of Strict Mode in development ([Chapter 5](#react-effects)) is handled the same way.

**Retries.** In the browser, a failed query is tried again **3 times** by default. It waits longer each time (about 1 s, 2 s, 4 s, at most 30 s). On the server the default is 0.

Mutations are not retried by default. Repeating a write is only safe if the API is idempotent ([System Design: resilience](#sd-resilience)). Change `retry` so that 4xx errors (except 408 and 429) fail at once.

**Offline,** queries pause (`fetchStatus: 'paused'`) and continue on reconnect, because of the default `networkMode: 'online'`.

**A real-life worked example: hotel Wi-Fi loses a packet.** Priya's summary request fails at 10:03:01. The production `retryDelay` waits longer each time, with some randomness (between half and full). So the first retry goes after 0.5 to 1 s and succeeds. She sees the placeholder about one second longer, not an error screen.

> **Boundary check:** retries add load during an outage. 500 creators times 4 attempts is 2,000 requests to a service that is already in trouble. So the production client fails at once on 4xx and respects `Retry-After` (more on [retry budgets](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)).

### 7. Dependent and parallel queries

**Dependent queries** wait for something: `enabled: Boolean(creatorId)`. For type safety, v5 also offers `skipToken`: `queryFn: creatorId ? () => fetchX(creatorId) : skipToken`.

But a dependent query **is always a waterfall**.

> **Rohan:** "First I load the Drops. Then I load the numbers for each Drop. That's eight more requests."
>
> **Amit:** "Why do you ask me eight times? I can put the numbers into the list."

So before you write one, ask if the API should return both. Amit changed `/me` to include `creatorId`, and the drops list to accept `include=stats`. That removed two whole waves. (A backend-for-frontend, a server made for one screen app, is the general fix; see [gateways and BFFs](#services-gateways).)

**Parallel queries.** Several `useQuery` calls in one component run at the same time by default. For a changing number of queries, use `useQueries({ queries: ids.map(...) })`, with `combine` to join the results into one value.

> **Boundary check:** `useQueries` over 50 ids is 50 requests. Beyond a few, ask for a batch API (many items in one call), as Amit's `include=stats` did.

**Edge cases and exceptions:**

- **A disabled query is `pending`.** With `enabled: false` and no data, `isPending` is true forever. A placeholder based on it never goes away. Use `isLoading` (pending **and** fetching) for spinners.

### 8. Shaping data: `select`, structural sharing, placeholder vs initial data

**In plain English:** take only the part of the cached data a component needs. Keep everything that did not change exactly as it was.

**`select`** changes the shape of data for one observer, like `select: (s) => s.followers`. The component renders again only when the selected value changes. For example, a header shows the number of followers. New revenue numbers don't draw it again.

**Structural sharing.** After a new fetch, TanStack Query keeps the **same old object** for every part of the data that did not change. So `memo` and selectors keep working with no extra work.

| | `placeholderData` | `initialData` |
|---|---|---|
| Stored in the cache? | No, shown only while pending | Yes, treated as real data |
| Follows `staleTime`? | No; a real fetch always follows | Yes, with `initialDataUpdatedAt` |
| `isPlaceholderData` | `true` | `false` |
| Use for | Previous page while the next one loads; a list row as a preview | Data you already hold fully, such as from the server render |

**Edge cases and exceptions:**

- **`initialData` without `initialDataUpdatedAt`** counts as fetched just now. With a long `staleTime`, it may never be really fetched. Pass the time the data was really made.

### 9. Query-key factories and `queryOptions`

If you type keys by hand in 40 files, you will make typing mistakes. For example, one file says `drop`, another says `drops`, and the cache keeps two copies. Use a **key factory** instead: one object per feature that builds keys in levels (`dropKeys.detail(id)`). Then wrap each query's key, function and options in **`queryOptions`**.

One definition works for `useQuery`, `useSuspenseQuery`, `prefetchQuery` and `ensureQueryData`. TypeScript then knows that `queryClient.getQueryData(dropQueries.detail(id).queryKey)` returns a `Drop`. The production code builds both.

### 10. Mutations, invalidation and `setQueryData`

**In plain English:** after you change something on the server, tell the cache which copies are now wrong, or give it the new copy.

**The everyday analogy:** changing your address at the bank. The clerk either gives you your updated record at once (`setQueryData`) or says "we will print your statements again" (invalidate). But the bank knows every document with your address. The cache only knows the keys you name.

A **mutation** is a write: `useMutation({ mutationFn })`. Call `mutate(variables)` from an event handler, or `mutateAsync` if you need to wait for it. After it succeeds, tell the cache what is now wrong:

- **`setQueryData(key, value)`** writes the server's answer straight into the cache. You see your own change at once, with no new fetch.
- **`invalidateQueries({ queryKey })`** marks every query under that prefix as stale and fetches the active ones again.

Return the invalidation promise from `onSuccess` or `onSettled`. Then the mutation stays `isPending` until the new numbers arrive. So the "Saved" tick and the new numbers appear together. That fixes Priya's price problem.

**A real-life worked example: ₹2,499 to ₹1,999.** The `PATCH` returns the updated Drop, which goes straight into the detail entry. Three prefixes are invalidated: Drop lists, the summary and revenue. Because `onSuccess` returns that promise, the "Saved" tick waits for the new fetches. So the tick, the Top Drops card and the forecast change together.

> **Boundary check:** invalidation fetches again at once only for **active** queries. Inactive ones are marked stale and fetch on their next mount, which is usually what you want.

**Edge cases and exceptions:**

- **Data that updates late.** If the summary came from Nisha's 5-minute pipeline, a fetch right away would return the old number. Either the API shows the creator's own edit at once (as Amit's does), or you update the cache yourself and label the number "updating".

> **Mini-challenge:** Rohan writes `onSuccess: () => { queryClient.invalidateQueries({ queryKey: dropKeys.lists() }) }`, with braces. What does Priya see after Save?

<details><summary>Answer</summary>

The "Saved" tick appears at once, and the numbers change a moment later. Because of the braces, nothing is returned. So the mutation stops being pending before the fetch finishes. It is the first complaint again, in a small form. Return the promise.

</details>

### 11. Optimistic updates, two ways, with rollback

**In plain English:** an **optimistic update** shows the result **before** the server confirms it. It undoes it if the server says no.

**The everyday analogy:** a waiter writes "paid" on your bill as you give your card, and crosses it out if the card is refused. But the waiter handles one card at a time. Fast taps send several requests, and the answers can arrive in the wrong order.

**Via variables (simple).** Show the waiting value straight from the mutation. Nothing in the cache changes, so there is nothing to undo.

```tsx
const addNote = useMutation({
  mutationFn: (text: string) => api.post(`/drops/${dropId}/notes`, { text }, { parser: NoteSchema }),
  onSettled: () => queryClient.invalidateQueries({ queryKey: noteKeys.list(dropId) }),
})
// in the JSX, after the saved notes:
{addNote.isPending && <li className="note note--pending">{addNote.variables}</li>}
```

**Via the cache (many places).** A like count appears in the feed, on the post page and in search results. So it must change **in the cache**:

```mermaid
sequenceDiagram
  participant U as Raju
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

In `onMutate`:

1. `await cancelQueries`, so a running fetch cannot write over your change;
2. save a copy (snapshot) with `getQueriesData`;
3. write with `setQueriesData`;
4. return the snapshot.

`onError` puts the snapshot back. For fast on/off taps, only the **last** answer may win; see the production code.

> **Legacy vs modern:** React 19's `useOptimistic` ([Chapter 12](#react-server-components)) does a similar job for Actions. When data lives in TanStack Query, do the optimistic change in the cache, so every screen agrees.

**A real-life worked example: Raju's heart.** He taps. On the next frame the heart fills and the count goes from 1,203 to 1,204. About 900 ms later on 4G, the server confirms 1,204 and the cache takes the server's number. He never sees a delay, so he never taps again to "fix" it.

> **Mohan:** "The heart is so quick now! Can the Buy button do the same?"
>
> **You:** "No. If a heart is wrong for a second, nobody loses anything. If we say 'bought' and it isn't true, Raju has no shoes."


> **Boundary check:** use optimistic updates only for writes that are idempotent and almost always succeed. Never for payments, stock or anything that must not show false information.

**Edge cases and exceptions:**

- **Failures that overlap.** An early tap may fail while a later one is still running. Putting back the early snapshot can undo the later tap's change. For buttons that are tapped a lot, think about fetching that post again instead.

### 12. Pagination and infinite scroll

**In plain English:** load long lists one page at a time. Keep the old page on screen while the next loads. Remember where each page starts.

**Page tables.** Put the page in the key: `['orders', id, { page }]`. Add `placeholderData: keepPreviousData`. Then page 3 stays on screen (greyed, with `isPlaceholderData` true) while page 4 loads. No jump back to a placeholder. Prefetch the next page so "Next" feels instant.

**Infinite scroll.** `useInfiniteQuery` stores `data.pages`, a list of pages, under **one** key.
- v5 requires `initialPageParam`.
- `getNextPageParam` returns the next cursor (a marker for where to continue), or `undefined` or `null` when there are no more pages.
- `fetchNextPage`, `hasNextPage` and `isFetchingNextPage` control the screen. An IntersectionObserver on a hidden marker element at the bottom calls `fetchNextPage`.
- `maxPages` limits memory in long sessions (it needs page params in both directions; check the docs).

For feeds, cursors are better than page numbers, because new items do not change what "page 2" means ([news feed case study](#sd-case-news-feed)).

**A real-life worked example: orders during a live Drop.** Priya is on page 3 of orders. The table prefetches page 4, so "Next" is instant. But 40 new orders arrive at the top in the meantime. So page 4 now repeats rows she saw on page 3. This is the page number problem. A cursor would say "after order X".

> **Boundary check:** fetching an infinite query again fetches **every** loaded page, in order. So a 20-page inbox costs 20 requests on a focus refetch. Give infinite queries a longer `staleTime`, or use `maxPages`.

### 13. Prefetching: on hover and on route

**In plain English:** the fastest request is one that finished before the user asked.

**The everyday analogy:** a waiter sees you look at the dessert menu and warms the oven. But on a phone there is no "look". Touch screens have no hover, so prefetch on a page change or when a row comes into view.
- **When the user shows interest:** `onMouseEnter` and `onFocus` on a Drop row call `queryClient.prefetchQuery(dropQueries.detail(id))`. It does nothing while the data is fresh.
- **On a page change:** a router loader calls `prefetchQuery` (do not wait) or `ensureQueryData` (wait, and return cached data if there is some). It does this for everything the page needs. This happens **all at once**, before any component renders. [Chapter 9](#react-routing) connects this to React Router.

### 14. Suspense queries and Error Boundaries

`useSuspenseQuery` **suspends** (pauses rendering) while loading, so the nearest `<Suspense>` shows its backup screen. It **throws** errors to the nearest Error Boundary when there is no cached data to show.

> **Rohan:** "So who shows the placeholder now?"
>
> **Karan:** "Not the card. The frame around it. When the card draws, its `data` is always there, so it needs no `isPending` checks."

Three limits:

- `enabled` and `placeholderData` are not supported.
- Wrap boundaries in `QueryErrorResetBoundary`, so "Try again" resets the failed query.
- React has no Error Boundary written as a function component. People commonly use the `react-error-boundary` package.

> **Watch out!** Two `useSuspenseQuery` calls in **one component** run **one after the other**. The first pauses before the second is even called. Use `useSuspenseQueries` for both, or prefetch them higher up. Do not depend on render order to start fetches.

**Edge cases and exceptions:**

- **Changing the key pauses again.** Changing the revenue date range replaces the chart with its placeholder. Change the range inside `startTransition`, and React keeps the old chart on screen until the new data is ready.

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

**In plain English:** start every request you will need early, and all at once.

The steps, in order:

1. **Flatten the API** (do not fetch data that an earlier answer could have included).
2. **Move fetching up** to the route.
3. **Run requests in parallel** with `useSuspenseQueries` or loader prefetches.
4. **Remove duplicates** by sharing keys.
5. **Cache**, so the second visit costs nothing while data is fresh.

> **Boundary check:** two waves still cost two trips to the server. On hotel Wi-Fi with a 300 ms round trip (illustrative), that is 600 ms before the data of the second wave, however good the code. Network delay sets the minimum. A BFF that joins calls lowers it.

> **Mini-challenge:** After the fix, the dashboard makes 9 requests in 2 waves. Name them.

<details><summary>Answer</summary>

Wave 1: `/me`, now including `creatorId`. Wave 2, at the same time: summary, audience, Drops with stats, revenue, comments, orders, payouts and settings. That is 1 + 8 = 9. Six summaries became one, and eight stats calls became `include=stats`.

</details>

### 16. Server rendering, hydration and where RSC fits

**In plain English:** the server fetches the data and puts it into the page. So the browser's cache starts full, not empty.

**The everyday analogy:** a hotel leaves the newspaper at your door, so you do not go down to get it. But every guest gets the same newspaper. Data for one user must be packed for that user only.

When PulseStream Web moves to Next.js App Router ([Chapter 12](#react-server-components)), Query works across the server and browser:

1. A Server Component prefetches into a `QueryClient` made **for that request**.
2. It **dehydrates** the cache (turns it into plain JSON).
3. It wraps the browser components in `HydrationBoundary`.

Browser components that call `useQuery` with the same key find the data already there.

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

The rules: a **new client for each request** on the server, and **one** client for the whole life of a browser tab. Set `staleTime` above 0, or the browser fetches again what the server just fetched. (Page files use **default** exports because Next.js requires it.)

The whole hand-over, from the server's cache to the browser's:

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

**Where RSC (React Server Components) fit.** Data that is only shown (a bio, a product description) can be fetched in a Server Component and cached with `"use cache"`. No browser cache is needed. Query is worth it for **interactive** data: infinite lists, polling, optimistic mutations, fetching again on focus.

> **Boundary check:** dehydrated data is inside the HTML. Anyone can read it with "view source". If a CDN caches that HTML, the data is shared too. So include only what the viewer of that page may see. For example, Priya's bio may stand there, but not her revenue.

**Edge cases and exceptions:**

- **Dates arrive as text.** Dehydrated data has a JSON shape, so a `Date` from the server becomes text in the browser. Keep dates as ISO text in your schemas, or set up the hydration serialiser (check the TanStack docs).

### 17. Correlation IDs, auth and typed errors in one fetch wrapper

**In plain English:** every request goes out through one function. It adds the same labels and turns every failure into the same kind of error.

**The everyday analogy:** a post room puts a tracking number on every parcel and records every return the same way. But a tracking number only helps if every courier on the way scans it. A service that drops `traceparent` breaks the chain.

Every request leaves the browser through **one** function, which:

- adds a **W3C `traceparent`** header (`00-<trace-id>-<parent-id>-01`). The trace ID **is** your correlation ID. ASP.NET Core and Application Insights pick it up, so one ID links the click to every step on the server ([observability](#services-observability)). Add `X-Correlation-ID` only if an older system needs it.
- adds the **access token** (proof of sign-in). Where tokens should be kept is a question for [Chapter 15](#react-security). The wrapper only asks the sign-in module.
- turns every failure into one typed **`ApiError`**. The kinds are network, timeout, cancelled, HTTP (with the server's RFC 9457 **problem details**, a standard error format) or parse (the answer did not match the Zod schema).
- sets `ApiError` as TanStack Query's default error type, so `error.correlationId` is typed everywhere.

The path of every request through the wrapper, and what the `QueryClient` in the production code does with each kind of error:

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

> **Watch out!** Custom headers on calls to another domain cause a CORS **preflight** (the browser asks permission first). The API must list `traceparent`, `x-correlation-id` and `authorization` in `Access-Control-Allow-Headers`. The Application Insights browser SDK with distributed tracing may add `traceparent` itself. Check its current docs so you do not send two.

Show the correlation ID in error messages ("Reference 4bf92f35"), so support can go straight to the trace.

**A real-life worked example: "Reference 4bf92f35".** Priya's revenue card shows the reference. Amit searches Application Insights for that trace ID and sees the whole path in one view. It shows the browser request, the API call and a 503 from Nisha's analytics database. Without the ID, all you know is "it broke this morning, on hotel Wi-Fi".

### Showing a model's answer as it arrives

An AI helper may need several seconds to finish an answer. Waiting for all of it feels broken. So the server **streams** it: it sends small pieces, and the page shows each piece as it comes. A normal query doesn't fit well here, because its function returns one finished result.

**An everyday example:** a waiter brings each dish when it's ready. Your soup doesn't stay in the kitchen until the dessert is cooked.

This is how it works:

1. The browser sends one request.
2. Your server calls the model, and passes each piece of text on.
3. The page reads `response.body`, a **stream** (data that arrives over time).
4. Each piece is added to state, and React draws the longer text.
5. A "Stop" button, or leaving the page, cancels the request.

Imagine PulseStream adds a helper that drafts a reply to a viewer's question. This small hook does the reading.

```tsx
export function useStreamedAnswer() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  async function ask(question: string) {
    current.current?.abort();
    const { signal } = (current.current = new AbortController());
    setText("");
    setStatus("busy");
    try {
      const res = await fetch("/api/ask", { method: "POST", body: question, signal });
      if (!res.ok || !res.body) throw new Error(`Ask failed: ${res.status}`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        const piece = r.value;
        setText((t) => t + piece);
      }
      setStatus("idle");
    } catch {
      if (!signal.aborted) setStatus("failed");
    }
  }
  return { text, status, ask, stop: () => { current.current?.abort(); setStatus("idle"); } };
}
```

The code expects plain text. If your server sends **server-sent events** (lines that start with `data:`), you must split them first, or use your SDK's helper.

**Use streaming** for long text that people read while it grows. For short data, use a query. After the answer is complete, you can save it in the query cache.

**The mistakes people make:** they put the model's text into `dangerouslySetInnerHTML`, although it's untrusted input. They let an old request keep writing after a new question. They announce every piece to screen readers, instead of the finished answer. And they forget that a proxy may **buffer** (hold back) the pieces, so test behind the real gateway, not only on your laptop.

### 18. DevTools

`@tanstack/react-query-devtools` shows every key with its status, data and observers. You can fetch again or invalidate by hand. By default it is only in development builds. Karan's first check after the change: each key appears **once**.

## Trade-offs and anti-patterns

Two questions help you choose: how many parts of the screen need the data, and does it change while somebody looks at it?

### Data-fetching approaches

> **Mohan:** "Which of these is the fastest?"
>
> **You:** "The request that we don't send. So look for the words 'removes duplicates' first."

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useEffect` plus `useState` | No library needed | A single widget, a prototype | Anything shared, fetched again or changed | Simple to read | Races, no cache, duplicate requests, waterfalls |
| TanStack Query v5 | A real cache for server state | Browser apps with interactive server data | Fully static, show-only data in RSC | Removes duplicates, SWR, mutations, devtools, works with any framework | One more idea to learn; keys need care |
| SWR | A small stale-while-revalidate library | Simple apps that mostly read | Complex mutations and optimistic flows | Small, simple API | Fewer built-in tools for mutations |
| RTK Query | A server cache inside Redux | Apps already on Redux Toolkit; code generated from OpenAPI | Apps without Redux | Invalidation by tags, one store | Ties data fetching to Redux |
| Next.js server data | Fetch in Server Components | Show-only data, search engine pages | Polling, infinite lists, optimistic screens | No browser JavaScript for that data | Needs a server; interaction still needs a cache |

### Optimistic updates: variables vs cache

| | Via variables | Via the cache |
|---|---|---|
| Where the waiting value shows | One component | Every screen that reads that key |
| Undo needed | No | Yes: save a copy and restore |
| Care with overlaps | Little | Cancel running fetches; last answer wins |
| Use for | Adding a note, sending a comment | Likes, follows, toggles shown in many places |

### Suspense vs status flags

| | `useSuspenseQuery` | `useQuery` with `isPending` |
|---|---|---|
| Loading UI | A `<Suspense>` boundary | `if` branches in each component |
| Errors | Nearest Error Boundary | `isError` checks |
| Type of `data` | Always defined | Possibly undefined |
| Watch out for | One pause after another inside one component | Flashes from treating background fetches as loading |

**`fetch` wrapper or Axios?** A typed `fetch` wrapper needs no library and gives full control, so prefer it in new code. In a project that already uses Axios, its interceptors (hooks on every request) are the natural place for the same logic.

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

In the [Angular track](#ng-story), `HttpClient` interceptors do the job of the fetch wrapper. Angular's newer resource APIs cover simple cases. TanStack Query also has an Angular version; check its current stability notes.

### Common mistakes

1. **Copying query data into `useState`.** Now you have two sources of truth. Calculate from `data`, or use `select`.
2. **Variables missing from the key.** Two different requests share one cache entry.
3. **Creating a `QueryClient` inside a component** without `useState`. It is created again on every render, and the cache is lost.
4. **`staleTime: 0` everywhere**, then complaining about fetches on focus.
5. **Invalidating everything** after every write, or not awaiting `cancelQueries` before an optimistic one.
6. **Ignoring the `signal`**, so cancelled requests still run.
7. **Using Query for browser-only state.** Whether a pop-up is open is not server state.
8. **One shared `QueryClient` on the server**, which shows one user's data to another.

> **Mini-challenge:** Where does each live? (a) The live viewer count during a Drop. (b) The creator's Drop list. (c) Whether the "Edit price" dialog is open. (d) A creator's public bio on PulseStream Web after the Next.js move.

<details><summary>Answer</summary>

(a) A socket feeding a browser store: the server pushes it; you do not poll. (b) TanStack Query, with invalidation after edits. (c) `useState`: it is browser-only state. (d) A Server Component with `"use cache"`: show-only data needs no browser cache.

</details>

> **The rule:** If the server owns it, TanStack Query holds the copy.
>
> - Set `staleTime` from how often the data really changes.
> - Fetch at the route, all at once.
> - After a write, use `setQueryData` with the answer, or invalidate the exact prefix.
> - Use optimistic updates only for idempotent, low-risk writes.

## The production code

The errors and the one fetch client come first. The full screens come last, because they stand on everything before them.

> [!CAUTION]
> When you render on a server, create a new query cache for each request. A shared cache can show one user's data to another.

TypeScript + TSX, React 19.3, TanStack Query v5, Zod 4, in PulseBoard's Vite app. Components are typed functions, never `React.FC`: it adds nothing that a typed parameter does not, and it makes generic components awkward.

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

`AbortSignal.any` and `AbortSignal.timeout` work in all current major browsers. Check MDN's support table against the browsers you must support.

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

Callers then do `schema.parse((await http.get(url, { signal })).data)`. They turn parse failures into an `ApiError` of kind `parse`, exactly like the `fetch` client.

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

const FIVE_MIN = 5 * 60_000 // Nisha's pipeline refreshes aggregates every 5 minutes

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
  // include=stats: Amit's change that deleted the per-row waterfall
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

The loader starts every request before any component renders. So nothing depends on render order. This is the most reliable way to remove waterfalls.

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
      // (Amit's summary endpoint reflects a creator's own edits at once; check that yours does.)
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

We take the server's count instead of fetching a ten-page infinite feed again for one heart.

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

The `useIntersectionObserver` hook from [Chapter 6](#react-custom-hooks) works just as well here. When the inbox has more than a few thousand rows, virtualise it (draw only visible rows, [Chapter 11](#react-performance)).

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

`page` comes in as a prop because it lives in the URL ([Chapter 9](#react-routing)). So the Back button and shared links keep it.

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

**The results** (Priya-sized test account, same hotel Wi-Fi profile):

| Metric | Before | After |
|---|---|---|
| Requests on dashboard open | 23 | 9 |
| Sequential waves | 5 | 2 |
| `/summary` calls per open | 6 | 1 |
| Time to complete dashboard | 6.2 s | 1.6 s |
| Returning to a tab | Spinner and new fetch | Instant from cache; quiet update if stale |
| Like feedback | 900 ms | Next frame |

> **Nisha:** "My database is so quiet. Is the dashboard switched off?"
>
> **Karan:** "No. It only asks you once now."

> **Mini-challenge:** A teammate adds a 7-day range picker. They write `queryKey: creatorKeys.revenueAll(id)`, with a `queryFn` that fetches `?range=${range}`. Priya changes from 7 to 28 days. What does she see?

<details><summary>Answer</summary>

The 7-day chart, labelled as 28 days. The range is not in the key, so both ranges share one entry. Fresh data is not fetched again until it becomes stale. Use `creatorKeys.revenue(id, range)`. The ESLint `exhaustive-deps` rule warns about this.

</details>

### Production guardrails

- [ ] All server data goes through TanStack Query; no `fetch` inside `useEffect` for shared data.
- [ ] Keys come from factories; every variable the `queryFn` uses is in the key; `@tanstack/eslint-plugin-query` is on.
- [ ] Every query sets a `staleTime` on purpose; nothing is fetched more often than it changes.
- [ ] Every `queryFn` passes `signal` to the fetch code.
- [ ] Every request carries `traceparent` (and `X-Correlation-ID` only if required); CORS allows them; error messages show the reference.
- [ ] Every failure is an `ApiError`, set as the default error type; 4xx errors are not retried.
- [ ] Mutations either use `setQueryData` with the answer or invalidate the **smallest** prefix, and return the promise.
- [ ] Optimistic updates only for idempotent, low-risk writes, with cancel, snapshot, undo and last-answer-wins.
- [ ] Route loaders prefetch at the same time; one Suspense and Error Boundary for each section.
- [ ] Server rendering: a new `QueryClient` for each request, `staleTime` above 0, `HydrationBoundary` around browser components.
- [ ] Important answers are checked with Zod where they enter the app; DevTools ship in development only.

## War stories

None of these three needed a new library. Each needed one more rule.

> **Production war story: the focus storm.** Just after launch, PulseBoard's `staleTime` was still 0, and creators kept a dozen tabs open. Each time they came back to the browser, every query in every tab fetched again. Analytics load jumped every lunchtime. A `staleTime` for each query, matching how often the data changes, made those focus fetches do nothing.

> **Production war story: the shared server cache.** A well-known pattern when teams start server rendering: one module-level `QueryClient` on the server, reused for every request. A `['me']` query fetched for one user ends up in another user's HTML. The fix: a new `QueryClient` for each request, and never user data in a shared cache.

> **Production war story: the like that came back.** This was before the "last answer wins" check. Fast taps like Raju's sometimes left the heart filled, although the last tap was "unlike". The first answer arrived after the second tap and wrote over it. The `isMutating` check fixed it. The server was never wrong, only the screen, because PUT and DELETE are idempotent.

## Interview corner

Try each one before you read the answer. An everyday thing helps. For example, think of the milk in the fridge when somebody asks about `staleTime`.

**Q: What's the difference between `staleTime` and `gcTime`?**
`staleTime` is how long data counts as fresh: no new fetch on mount, focus or reconnect. `gcTime` is how long **unused** data stays in memory after its last observer is removed. Stale data is still shown at once, then updated in the background. More in [Tier 2](#react-interview-tier2).

**Q: Walk me through an optimistic update and its rollback.**
`onMutate`: cancel running queries, save a copy, write the expected value, return the copy. `onError`: put it back. Then match the server's answer, or invalidate. For fast on/off taps, let only the newest answer win, and keep the API idempotent.

**Q: A dashboard makes 23 requests in five waves. How do you fix it?**
Flatten the API, move fetching up to the route and prefetch at the same time. Share keys so duplicates join, avoid pauses one after another, and cache with a sensible `staleTime`. Practise it in the [live coding and system design bank](#react-interview-practical).

**Q: Would you put API data in Redux or Zustand?**
Generally no. It is a cache of server state, which needs staleness rules, removal of duplicates and invalidation. Use TanStack Query, or RTK Query in a Redux project. Keep browser stores for browser state. Design follow-up questions are in [Tier 3](#react-interview-tier3).

## Check your understanding

1. Data is 6 minutes old and `staleTime` is 5 minutes. A component mounts. What does the user see?

<details><summary>Answer</summary>

The cached data, at once, while a fetch runs in the background. When it returns, the component renders again with new numbers. No placeholder.

</details>

2. Six components call `useQuery` with the same key at once. How many requests?

<details><summary>Answer</summary>

One. They are six observers of one query, and they share the running request.

</details>

3. After a successful edit, when would you use `setQueryData` instead of invalidating?

<details><summary>Answer</summary>

When the answer already contains the new state of that entry, as the price `PATCH` does for the Drop detail. Invalidate the related data (lists, summary, revenue) that the answer does not include.

</details>

4. Two `useSuspenseQuery` calls sit in one component. What goes wrong?

<details><summary>Answer</summary>

They run one after the other: the first pauses before the second starts. Use `useSuspenseQueries`, or prefetch both in a route loader.

</details>

5. Why must a server-rendered app create a new `QueryClient` per request?

<details><summary>Answer</summary>

A shared one keeps every user's data in one cache. So one viewer's `['me']` can end up in another viewer's HTML.

</details>

6. Raju taps Like twice fast. What stops the first response from overwriting the second?

<details><summary>Answer</summary>

The `isMutating` check in `onSuccess`: while another mutation for that post is running, the older answer is ignored. Idempotent `PUT` and `DELETE` keep the server correct in both cases.

</details>

## Key takeaways

1. **Server state is a cache of someone else's data.** Treat it like that, with rules for old data and invalidation.
2. **One cache, organised by query keys:** many observers, one request, one copy.
3. **`staleTime` decides when to ask again; `gcTime` decides how long to keep unused data.** Set `staleTime` from how often the data really changes.
4. **Waterfalls are a design problem.** Flatten the API, move fetching up, run it in parallel, prefetch.
5. **After a write, use `setQueryData` with the answer or invalidate the smallest prefix.**
6. **Optimistic screens need cancel, snapshot, undo and last-answer-wins**, and idempotent APIs.
7. **One fetch wrapper** adds `traceparent`, sign-in and typed `ApiError`s, so every failure has a reference.

## Next steps

- [Chapter 9 · Routing and the URL as state](#react-routing)
- [Chapter 10 · Forms and validation](#react-forms)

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
- MDN, "Using readable streams": https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams
