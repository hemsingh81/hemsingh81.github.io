---
title: Chapter 6 · RxJS mastery and signal interop
track: Angular
date: 2026-12-01
summary: How a search race, a six-hour memory leak and a double refund taught QuickCart to think in time and lifetime, with the four flattening operators, error and retry placement, leak hunting, takeUntilDestroyed, toSignal and toObservable, the stable resource APIs in Angular 22, and a clear rule for when to use signals and when to use observables.
---

## In short

Signals answer "what is the value **now**?". RxJS answers "what happens **over time**?": what to do when a new keystroke arrives while the last search is still running, when a WebSocket drops, or when a nervous support agent double-clicks **Refund**. This chapter fixes three real QuickCart incidents with the four flattening operators (`switchMap`, `mergeMap`, `concatMap`, `exhaustMap`), shows where errors and retries belong, hunts down a memory leak in Chrome DevTools, and draws a clean border between RxJS and signals with `toSignal`, `toObservable` and the stable resource APIs.

## The crisis

Monday, 09:12, the week after. Hema's reconciliation spreadsheet arrives in the engineering channel with one row in red: **QC-20417**, refunded twice, €498 out for a €249 pair of headphones. By 09:30 it has company in the incident channel: a search ticket about headboards, and a photo of Gopal's warehouse PC showing "Aw, Snap!" for the third time this month. Naina reads all three and asks for one post-mortem, not three.

One week in year 2. Three incidents, three teams, one root cause.

### Monday, 10:14: "head" after "headphones"

A shopper types **headphones** into the Storefront search box. Yash built the box, and it fires a request on every keystroke.

- **10:14:02.000** The shopper has typed "head". A request for "head" goes out. It matches **4,812 products** (head torches, headboards, head massagers) and will take **1.9 seconds**.
- **10:14:02.600** They finish typing "headphones". That request matches **212 products** and takes **0.4 seconds**.
- **10:14:03.000** Headphones appear. The shopper reaches for one.
- **10:14:03.900** The slow "head" response lands and **replaces** the list. The shopper is now hovering over a headboard.

A support ticket arrives: *"Your search thinks I want a headboard."* Analytics say about **7% of searches** show results for a *shorter* prefix of what was typed. And Vivek Chauhan, who owns the APIs, sees **ten requests per search**.

```ts
// product-search.component.ts — as it was
onInput(term: string): void {
  this.http.get<SearchHit[]>(`/api/search?q=${term}`)   // no encoding either: try "cases & covers"
    .subscribe((hits) => (this.hits = hits));           // last response to ARRIVE wins
}
```

### Wednesday, 12:52: Gopal's tab dies

Gopal opened QuickCart Admin at 06:40. At **12:52** the warehouse PC shows Chrome's "Aw, Snap!" page with *Out of Memory*. It's the third time this month.

Yash reproduces it with Chrome's Performance monitor, switching between the Picking, Packing and Carriers views the way Gopal does all morning:

| After | JS heap | DOM nodes |
|---|---|---|
| Start | 180 MB | 9,000 |
| 1 hour | 520 MB | 85,000 |
| 6 hours | **1.9 GB** | **410,000** |

A heap snapshot shows **91 instances** of `CarrierPanel`. There is one on screen.

```ts
// carrier-panel.component.ts — as it was (not yet moved to the Chapter 5 store)
ngOnInit(): void {
  this.feed.orders$.subscribe((order) => this.track(order));   // never unsubscribed
}
```

Every time Gopal switches views, about 100 widgets are destroyed and recreated. The destroyed ones are gone from the screen, but their subscriptions to the live order feed are not. By noon there are roughly **9,000 zombie subscriptions**, each handling four feed messages a second, and each holding on to a destroyed component and its detached DOM.

### Friday, 14:02: the double refund

A support agent is refunding Ishita's order **QC-20417**: a pair of headphones, €249. The warehouse Wi-Fi is slow, and the **Refund** button shows no spinner.

- **14:02:11.204** Click. `POST /api/refunds`.
- **14:02:11.391** Nothing seems to happen, so: click. A second `POST /api/refunds`.

Both reach PayGate. Ishita is refunded **€498**. Hema Wadhwa's finance team finds it on Monday during reconciliation.

```ts
// refund-button.component.ts — as it was
refund(): void {
  this.http.post('/api/refunds', { orderId: this.orderId, amountMinor: this.amountMinor }).subscribe();
}
```

Pallavi Shah, the payments lead, is not amused. "A double refund means emailing a loyal customer to ask for money back. That's the worst email we ever send. It must be **impossible**, not unlikely."

### The post-mortem

Naina Oberoi looks at the three write-ups. "Three teams, three bugs. Same cause?"

"Same missing question," you say. "Every one of them is about **time** or **lifetime**:

1. What should happen when a **new search starts while the old one is still running**?
2. What should happen to a subscription when **nobody is listening any more**?
3. What should happen when a **second click arrives while the first refund is in flight**?

The code never answered those questions, so JavaScript answered them by accident. RxJS lets us answer them on purpose, in one word each. And Angular's signal interop tells us where RxJS should stop."

## How it works in plain English

### Observables: a conveyor belt

**In plain English:** an observable is a source of values that arrive over time, like keystrokes, server messages or ticks of a clock. You subscribe to start receiving them and unsubscribe to stop. Operators let you reshape the stream on the way.

Picture the conveyor belt in Gopal's fulfilment centre: parcels arrive **one at a time, over time**, and you take each as it comes. An **observable** is that belt:

- It delivers values over time through **`next`**.
- It can finish normally with **`complete`** (the shift ends).
- It can break with **`error`** (the motor burns out).
- After `complete` or `error`, **nothing else ever arrives**. This matters for error handling.
- You start by **subscribing** and leave by **unsubscribing**, which runs the belt's **teardown** (closing a socket, aborting a request, clearing a timer).

Here's one subscription's whole life:

```mermaid
stateDiagram-v2
  state "Defined, nothing runs yet" as Defined
  state "Running, next delivers values" as Running
  state "Completed, nothing more arrives" as Completed
  state "Errored, nothing more arrives" as Errored
  state "Unsubscribed" as Unsubscribed
  [*] --> Defined: the observable is created
  Defined --> Running: subscribe starts the producer
  Running --> Completed: complete
  Running --> Errored: error
  Running --> Unsubscribed: unsubscribe
  Completed --> [*]: teardown runs
  Errored --> [*]: teardown runs
  Unsubscribed --> [*]: teardown runs
```

**Operators** are stations along the belt. `filter` is a quality inspector that drops some parcels; `map` relabels each one; `debounceTime` is a gate that waits for a quiet gap before letting the last parcel through. You chain them with `pipe()`, and the result is a new belt.

```ts
import { Observable } from 'rxjs';

const ticks$ = new Observable<number>((subscriber) => {
  let n = 0;
  const id = setInterval(() => subscriber.next(n++), 1000);
  return () => clearInterval(id);       // teardown: runs on unsubscribe, error or complete
});

const sub = ticks$.subscribe((n) => console.log(n));
sub.unsubscribe();                       // the interval is cleared
```

Where the analogy breaks: a real belt runs whether or not anyone is standing at the end. An observable's belt is built **per subscriber**, and only when someone subscribes (unless you share it, below).

Observables are **lazy**: nothing runs until someone subscribes. That's why `this.http.get(...)` on its own sends no request.

> **Boundary check:** "observable" doesn't mean "asynchronous". `of(1, 2, 3)` delivers all three values synchronously, inside the `subscribe()` call, before the next line of your code runs. And an observable promises nothing about how many values arrive: zero, one or infinitely many. Code that assumes "exactly one, later" is where the bugs in this chapter start.

**Edge cases and exceptions:**

- **An error thrown inside your `subscribe` callback** isn't sent to the observable's `error` handler; RxJS reports it asynchronously as an unhandled error. Handle failures in the pipe, not by throwing from the callback.
- **Subscribing inside `subscribe`** creates a second, unmanaged subscription each time. That's the shape of all three crises; a flattening operator replaces it.

### Cold vs hot

| | Cold | Hot |
|---|---|---|
| Who runs the producer? | Each subscriber gets **its own** run | One producer is **shared** by everyone |
| Late subscribers... | Start from the beginning | Only see what happens from now on |
| QuickCart examples | `HttpClient` calls, `timer`, `of`, `from` | DOM events, a shared WebSocket, a `Subject` |
| Classic surprise | Two `async` pipes on one HTTP observable send **two requests** | You subscribe late and miss the value you wanted |

> **Mini-challenge:** Gopal's order-detail page has `@if (order$ | async; as o)` in the header and `{{ (order$ | async)?.total }}` in the footer, where `order$` is a plain `HttpClient` call. How many `GET`s does each page view send, and what's the cleanest fix?

<details><summary>Answer</summary>

Two: `HttpClient` observables are cold, and each `async` pipe is its own subscriber. The cleanest fix in modern Angular is to read it once, with `toSignal(order$)` or an `httpResource`, and use the signal in both places. Adding `share()` also works, but it's easier to break later.

</details>

### Subjects: belts you can put things on

A **`Subject`** is both an observable and something you can push values into with `next()`. It's how you turn imperative events (a button click, a method call) into a stream.

| Type | A late subscriber gets... | Use it for |
|---|---|---|
| `Subject` | Nothing from the past, only new values | Clicks, commands, "something happened" |
| `BehaviorSubject` | The **current** value (it needs an initial one) | Legacy state holders; in modern Angular, a `signal` is usually better ([Chapter 10](#ng-state)) |
| `ReplaySubject(n)` | The **last n** values | A short history, such as the last 20 feed events |

**Edge cases and exceptions:**

- **A public `Subject` is a public write API.** Anyone who can see it can call `next()`. Keep the `Subject` private and expose `subject.asObservable()`.
- **After `complete()` or `error()`, a subject is closed.** Later `next()` calls are silently ignored, and new subscribers get only the completion or error. A "reset" means a new subject.

### Sharing: `share` and `shareReplay`

To turn a cold observable into a hot, shared one, use a **multicasting** operator.

- **`share()`** shares one source subscription among all current subscribers. When the last one leaves, it unsubscribes; the next subscriber starts it again.
- **`shareReplay({ bufferSize: 1, refCount: true })`** also **replays the latest value** to late subscribers, and `refCount: true` unsubscribes from the source when the count drops to zero.

> **Watch out!** `shareReplay(1)` (the short form) keeps `refCount` **off**. The source subscription then stays alive **forever**, even after every subscriber has gone. On an HTTP call that completes, that's harmless. On a WebSocket or a `timer`, it's a leak that keeps running for the life of the tab. Write the object form, every time.

**A worked example: three ways to share Gopal's live feed**, with two widgets subscribing at 09:00 and both leaving at 09:05:

| Operator | A widget joining at 09:01 gets | After 09:05 |
|---|---|---|
| `share()` | Only messages from 09:01 on | Socket closed |
| `shareReplay({ bufferSize: 1, refCount: true })` | The latest message at once, then new ones | Socket closed |
| `shareReplay(1)` | The latest message at once, then new ones | **Socket still open**, forever |

**Edge cases and exceptions:**

- **`shareReplay` on an HTTP call is a cache with no expiry.** The call completes, so the replayed response is served to every later subscriber for the life of the observable, even with `refCount: true`. Fine for reference data; wrong for stock levels.
- **Errors aren't cached.** If the shared source errors, the next subscriber starts it again. That's usually what you want, but it can turn a failing endpoint into a request per subscriber.

### The four flattening operators

Most real streams are **streams of jobs**: each keystroke starts a search, each file starts an upload, each click starts a refund. Mapping a value to an observable gives you an observable *of observables*, and a **flattening operator** decides how to run those inner jobs.

They all answer one question:

> **A new value arrives while the previous inner job is still running. What should happen?**

```mermaid
flowchart TB
  NEW["A new value arrives while the<br/>previous inner job is still running"] --> Q1["Is the old result now useless,<br/>and is the job a read"]
  Q1 -->|"yes"| SW["switchMap<br/>cancel the old, start the new<br/>search, typeahead"]
  Q1 -->|"no"| Q2["Must jobs finish in the<br/>order they started"]
  Q2 -->|"yes"| CO["concatMap<br/>queue them, one at a time<br/>autosave, ordered writes"]
  Q2 -->|"no"| Q3["Should repeats be ignored<br/>while one is running"]
  Q3 -->|"yes"| EX["exhaustMap<br/>ignore until done<br/>refund, login, submit"]
  Q3 -->|"no"| ME["mergeMap<br/>run in parallel, with a limit<br/>uploads, independent jobs"]
```

Everyday versions: `switchMap` is changing the TV channel (you stop caring about the old one). `concatMap` is a single checkout lane. `mergeMap` is opening more lanes. `exhaustMap` is a lift door: while it's moving, pressing the button again does nothing.

#### `switchMap`: search

When a new term arrives, `switchMap` **unsubscribes from the previous inner observable** and subscribes to the new one. With `HttpClient`, unsubscribing **aborts the request** (the v22 default fetch backend uses an `AbortController` under the hood). A stale response can never land after a fresh one.

```text
              0.0s      0.5s      1.0s      1.5s      2.0s
              |---------|---------|---------|---------|
"head"        A=====================================a
"headphones"              B=======b
subscribe     --------------------b-----------------a--
switchMap     ------------X-------b--------------------

A  "head": 1.9 s, 4,812 matches
B  "headphones": 0.4 s, 212 matches
subscribe each: the list ends on "head"
switchMap: A is cancelled when B starts
```

```ts
terms$.pipe(switchMap((q) => this.#api.search(q)));
```

#### `mergeMap`: parallel uploads with a limit

A seller drops 30 product photos onto the Admin uploader. Uploading one at a time is slow; uploading all 30 at once saturates the seller's connection and trips the API's rate limit. `mergeMap` runs inner jobs **in parallel**, and its second argument caps how many run at once.

```text
slot 1            111111111555555555555
slot 2            2222224444446666
slot 3            3333333333333
finished          ------2--1--43--6----5

results arrive in completion order
```

```ts
from(files).pipe(mergeMap((file) => this.#upload(file), 3));   // at most 3 in flight
```

Results arrive in **completion order**, not start order. That's fine for uploads, and wrong for anything where order matters.

#### `concatMap`: ordered saves

Radhika is editing a product: price, then description, then stock. Each edit is saved with a `PATCH`. They must reach the server **in order**, and none may be dropped. `concatMap` **queues** inner jobs and runs them one at a time.

```text
edits             --1--2-3--------------
concatMap saves     111111222222333333

1, 2, 3: in order, none lost
```

```ts
edits$.pipe(concatMap((patch) => this.#http.patch(url(patch), patch.changes)));
```

The cost: if saves are slow and edits are fast, the queue grows. Save on blur rather than on every keystroke, or merge pending patches before queueing them.

> **Mini-challenge:** The cart's quantity stepper sends a `PATCH` on every tap of **+**. A shopper taps five times fast. Which flattening operator, and what should each `PATCH` contain?

<details><summary>Answer</summary>

`concatMap`, so the writes arrive in order and none is cancelled. Each `PATCH` should carry the **absolute** quantity (`{ quantity: 4 }`), never a delta (`+1`), so a retried or duplicated request can't double-count. Better still, wait for a pause in tapping and send one absolute `PATCH`.

</details>

#### `exhaustMap`: Refund, login and submit

While an inner job is running, `exhaustMap` **ignores** new values entirely. It's the operator for "do this once, and ignore the panicked extra clicks".

```text
clicks            --c-c-c---------------c---------
exhaustMap          RRRRRRRRRR          RRRRRRRRRR
                      ^ ^  ignored: a refund is in flight
```

```ts
clicks$.pipe(exhaustMap(() => this.#api.refund(request, idempotencyKey)));
```

Look at the last click: it arrives *after* the first refund finished, so it starts a second one. `exhaustMap` protects against double-clicks, not against a second click a minute later. That's why the production version also disables the button once the refund is done, and sends an **idempotency key** so the server can recognise a repeat. The frontend makes double refunds *unlikely*; only the server can make them *impossible*. (The backend side of this story is in [Messaging Chapter 2](#messaging-delivery).)

> **Boundary check:** a flattening operator coordinates jobs inside **one subscription**. Two tabs, two components, or two subscribers to the same unshared pipeline each get their own `exhaustMap`, and each will happily send its own refund. That's why the production code `share()`s the refund pipeline.

**Edge cases and exceptions:**

- **`concatMap` with an inner job that never completes** blocks the queue forever: every later job waits behind it. Give inner jobs a `timeout`, or use `take(1)` when only one value matters.
- **`mergeMap` without a limit** on a burst of 500 items opens 500 requests at once. Always pass the concurrency argument for anything user-sized.
- **`exhaustMap` drops values for good.** If the ignored click carried different data (a different amount), it's lost, not deferred. Use it only for genuine repeats.

### When `switchMap` loses data

`switchMap` is so pleasant for search that people use it everywhere. On **writes** it's dangerous, because **cancelling is a client-side idea**; HTTP has no "undo". When it cancels an in-flight `POST`, `PUT` or `PATCH`, one of two things has happened:

| When the cancel lands | On the server | In the UI |
|---|---|---|
| Before the request left the browser | Nothing happened | The edit is silently **lost** |
| After the server received it | The write **happened** | No response, so the UI may think it failed |

You can't tell which. Here's autosave with `switchMap`:

**The everyday analogy:** posting a letter and then phoning the sorting office to cancel it. Maybe they catch it, maybe it's already on the van. Either way, you no longer know whether it arrives, and neither does anyone waiting for a reply.

```text
edits             --1--2-3--------------
switchMap save 1    111X                  (a)
switchMap save 2       22X                (b)
switchMap save 3         333333           (c)

(a), (b) cancelled: did it reach the server?
(c) the only save you know finished
```

If each `PATCH` carries different fields, the price change may simply vanish. With `POST`, you may get a duplicate *or* a missing record. Even a full-document `PUT` isn't safe: a "cancelled" request can still be processed **after** the newer one.

> **Aha!** The rule is short: **`switchMap` for reads, never for writes.** Writes get `concatMap` (order matters), `exhaustMap` (ignore repeats) or `mergeMap` (independent and parallel).

> **Boundary check:** "never for writes" includes writes that hide inside reads. A `GET` that marks a notification as read, or reserves stock for ten minutes, has side effects, and cancelling it has the same problem. Judge by what the server does, not by the HTTP verb.

### Where to catch errors

Remember the belt rule: after `error`, nothing else ever arrives. If the error reaches the **outer** stream, the stream is **dead**. That's the classic "search works until the first 500, then never again" bug.

```text
outer catchError  --a--b--X|
                  one 500 and the stream completes

inner catchError  --a--b--e--c--d--
                  the failure becomes a result
```

```ts
// ❌ catchError on the outer stream: one failure completes the whole search box
terms$.pipe(
  switchMap((q) => this.#api.search(q)),
  catchError(() => of([])),
);

// ✅ catchError inside the inner observable: one search fails, the box lives on
terms$.pipe(
  switchMap((q) =>
    this.#api.search(q).pipe(catchError(() => of<SearchState>({ kind: 'failed', q }))),
  ),
);
```

**The everyday analogy:** a fuse box. With one main fuse, a faulty kettle plunges the whole house into darkness. With a fuse per circuit, only the kitchen sockets go off and the lights stay on. `catchError` inside the inner observable is a fuse per search.

Put recovery **as close to the failing job as possible**, and turn the failure into a **value** (an error state) that the UI can render.

**Edge cases and exceptions:**

- **`catchError(() => EMPTY)` after a `startWith('loading')`** leaves the UI on "loading" forever: the loading state went out, and nothing ever replaces it. Map the failure to a "failed" value instead.
- **Errors thrown in `map`** are errors too. A response that fails validation in `parseSearchResponse` lands in the same `catchError`, which is what you want, as long as the catch is inside.

> **Mini-challenge:** after a refactor, the search box sometimes shows "Searching…" forever after a server hiccup. The inner pipe is `search(q).pipe(map(toDone), catchError(() => EMPTY), startWith(loading(q)))`. What's wrong?

<details><summary>Answer</summary>

`startWith` emits "loading" first. When the request fails, `catchError(() => EMPTY)` completes the inner observable without emitting anything else, so "loading" is the last state the UI ever sees for that term. Return `of({ kind: 'failed', q })` instead of `EMPTY`.

</details>

### Retry with exponential backoff and jitter

Some failures are worth a second try: a dropped connection (status 0), "too many requests" (429), or a gateway hiccup (502, 503, 504). RxJS's `retry` takes a config object:

```ts
retry({
  count: 3,                                   // give up after 3 retries
  delay: (error, attempt) =>
    isRetryable(error) ? backoff(attempt) : throwError(() => error),
  resetOnSuccess: true,                       // a success resets the attempt counter
});
```

Two ideas make retries safe:

- **Exponential backoff.** Wait longer after each failure (0.5 s, 1 s, 2 s, 4 s...) so a struggling server can recover.
- **Jitter.** Pick a *random* delay up to that ceiling. Otherwise 5,000 browsers that failed together retry together, in waves that knock the server over again.

And two rules make them correct:

- **Retry only idempotent requests** (GETs, or writes with an idempotency key). Retrying a plain `POST /api/refunds` is how you build a double refund on purpose.
- **Retry in one layer only.** If the interceptor, the service and the component each retry three times, one click becomes 64 requests. [Chapter 9](#ng-http) puts the shared retry policy in an interceptor; [System Design: Resilience](#sd-resilience) covers the maths.

`retry` goes **inside** the inner observable, **before** `catchError`, so it retries one request, not the whole outer stream.

**A worked example: why jitter matters.** At 14:00 the search API blips, and 5,000 open Storefront tabs see a 503 in the same second. Without jitter, all 5,000 retry exactly 0.5 s later, then all again at 1 s: three synchronised waves that hit the recovering API like the original spike. With full jitter, the first retry is spread randomly over 0 to 500 ms, about 10 requests per millisecond instead of 5,000 at once, and the waves blur into a trickle. (Illustrative numbers; [System Design](#sd-resilience/h-how-bad-is-a-retry-storm) does the full maths.)

> **Boundary check:** retries rescue blips, not outages. During a real outage they multiply load by the retry count, which is why the count is small, the delays grow, and the policy lives in one layer ([Chapter 9](#ng-http)).

**Edge cases and exceptions:**

- **429 with `Retry-After`.** The server is telling you exactly when to come back. `backoff` ignores the header; a production policy should wait at least that long.
- **Retrying a failed request also replays its body.** That's fine for JSON. For a `FormData` upload built from a stream, check that the body can be sent twice.

### The everyday operators

| Operator | What it does | QuickCart use |
|---|---|---|
| `debounceTime(300)` | Waits for 300 ms of quiet, then emits the latest value | Search: one request per pause, not per key |
| `distinctUntilChanged()` | Drops a value equal to the previous one | "headphones " (trailing space) after trimming |
| `filter(fn)` | Drops values that fail a test | Ignore terms shorter than two letters |
| `combineLatest([a$, b$])` | Emits the latest of each whenever **any** emits | Legacy filter plus list streams; today a `computed` |
| `withLatestFrom(b$)` | On each value from the source, attaches the latest from `b$` | On **Export** click, take the current filters |
| `forkJoin([a$, b$])` | Waits for **all** to complete, then emits once | Load order, customer and refunds in parallel |
| `scan(fn, seed)` | A running accumulator, like `reduce` that emits as it goes | The last 50 feed events for a ticker |
| `takeUntil(notifier$)` | Completes when the notifier emits | Stop a drag stream on `mouseup` |

```ts
// withLatestFrom: export with the filters as they are at click time; filter changes don't export.
exportClicks$.pipe(withLatestFrom(filters$), exhaustMap(([, f]) => this.#api.exportCsv(f)));

// forkJoin: three parallel requests, one result. One failure fails the join, so catch per request.
forkJoin({ order: getOrder(id), customer: getCustomer(id), refunds: getRefunds(id) });

// scan: a rolling window of the last 50 events
feed$.pipe(scan((last, e) => [e, ...last].slice(0, 50), [] as readonly FeedEvent[]));
```

> **Watch out!** `combineLatest` over two streams derived from the same source emits **twice** for one change, and the first emission mixes a new value with an old one. That's the "glitch" from [Chapter 5](#ng-signals). For derived *state*, `computed` is glitch-free; keep `combineLatest` for genuinely independent streams.

**Edge cases and exceptions:**

- **`forkJoin` with a source that completes empty** completes without emitting anything: no result, no error, just silence.
- **`combineLatest` waits for every source to emit once.** One source that hasn't emitted yet holds back every combination.
- **`withLatestFrom` drops source values** that arrive before the other stream has emitted at least once.

> **Mini-challenge:** the Admin order page loads with `forkJoin({ order, customer, refunds })`. Someone "optimises" `getRefunds` with `filter((list) => list.length > 0)`. Now some order pages never finish loading. Which ones, and why?

<details><summary>Answer</summary>

Orders with no refunds. `filter` drops the empty list, so `getRefunds` completes without emitting, and `forkJoin` completes without ever emitting a result. The page waits forever. Keep the empty list; "no refunds" is a valid answer.

</details>

### Memory leaks: how a subscription keeps a dead component alive

Why did 91 `CarrierPanel`s survive? Because a subscription is a **reference chain**:

```mermaid
flowchart LR
  FEED["LiveOrderFeed<br/>lives for the whole session"] --> SUBS["Its list of subscribers"]
  SUBS --> CB["Your subscribe callback"]
  CB --> COMP["Destroyed CarrierPanel<br/>reached through this"]
  COMP --> DOM["Its detached DOM nodes"]
  COMP --> DATA["Its arrays of orders"]
  TUD["takeUntilDestroyed"] -.->|"unsubscribes on destroy<br/>and breaks the chain"| SUBS
```

**The everyday analogy:** a library card that never expires. Every time a former employee's card is still on file, the library keeps their shelf of reserved books too. The employee left months ago; the books stay reserved. Unsubscribing is handing the card back.

The feed service lives as long as the tab and holds its subscribers. Each subscriber holds your callback; the callback uses `this`, so it holds the component, which holds its DOM and data. Angular removed the component from the page, but the garbage collector can't free anything still reachable. A **detached DOM node** is exactly that: off the page, but still referenced from JavaScript.

`HttpClient` calls complete after one response, so they release themselves. **Infinite** sources (WebSockets, `interval`, router events, `Subject`s in long-lived services, DOM events via `fromEvent`) never complete, so they leak unless you unsubscribe.

**A worked example: what 9,000 zombies cost.** Each zombie handled four feed messages a second, so by noon Gopal's tab was running about 36,000 callbacks a second for components nobody could see, while holding on to 91 copies of `CarrierPanel` and their detached DOM: 410,000 DOM nodes by the end. The fix was one line per subscription.

> **Boundary check:** an un-cleaned subscription is only a leak if the source outlives the subscriber. An HTTP call that completes, or a stream from a component's own `Subject` that dies with the component, releases itself. Focus your hunt on long-lived sources: services in root, WebSockets, timers and global DOM events.

#### Finding leaks in Chrome DevTools

Panel names move a little between Chrome versions, but the method doesn't:

1. **Watch the trend.** In the **Performance monitor**, watch *JS heap size*, *DOM nodes* and *JS event listeners* while repeating one action 20 times. A staircase that never comes down means a leak.
2. **Take two heap snapshots.** In the **Memory** panel, take a snapshot, repeat the action 10 times, force garbage collection (the bin icon), and take a second one.
3. **Compare.** Pick the **Comparison** view, sort by the count delta, and look for your component classes (use a development build; production builds shorten class names).
4. **Look for detached nodes.** Type `Detached` into the class filter to list DOM nodes that are off the page but still alive.
5. **Read the retainers.** Select a leaked instance; the **Retainers** pane shows what keeps it alive. For Gopal's bug it read, roughly: `CarrierPanel`, a subscriber's callback, the subject's observer list, `LiveOrderFeed`. That chain is your proof, and your fix.

> **Try this yourself:** Add `fromEvent(window, 'resize').subscribe(...)` without cleanup to a component you can open and close. Toggle it 20 times, compare two snapshots, and find the leaked instances. Then add `takeUntilDestroyed()` and watch them vanish.

### Cleaning up: `takeUntilDestroyed`, `DestroyRef` and the `async` pipe

**`takeUntilDestroyed()`** (from `@angular/core/rxjs-interop`) completes the stream when the surrounding component, directive, service or injector is destroyed.

```ts
export class CarrierPanel {
  constructor() {
    inject(LiveOrderFeed).messages$
      .pipe(takeUntilDestroyed())               // in an injection context: no argument needed
      .subscribe((msg) => this.track(msg));
  }

  readonly #destroyRef = inject(DestroyRef);

  protected exportNow(): void {
    this.#exports$
      .pipe(takeUntilDestroyed(this.#destroyRef))   // NOT in an injection context: pass DestroyRef
      .subscribe();
  }
}
```

- In a constructor or field initializer, call it with no argument.
- Anywhere else (a click handler, `ngOnInit`), **pass a `DestroyRef`**. Without one, it throws an injection-context error.
- **Put it last** in the `pipe`. If a `switchMap` comes *after* it, the inner subscription that `switchMap` creates isn't covered, and can keep running after destroy.

**`DestroyRef`** is the general "tell me when this is destroyed" hook: inject it and call `onDestroy(callback)` for timers, third-party widgets or any other teardown.

**The `async` pipe** subscribes with the view, unsubscribes on destroy, and calls `markForCheck` on each value (which also schedules change detection in zoneless apps). It's still fine, but `toSignal` usually reads better in new code, because the value becomes a signal you can use in `computed`.

> **Legacy vs modern:** The old pattern was a `destroy$ = new Subject<void>()`, `takeUntil(this.destroy$)` on every stream, and an `ngOnDestroy` calling `next()` and `complete()`. Forget a step and you leaked. `takeUntilDestroyed()` is one line.

**Edge cases and exceptions:**

- **In a root service, `takeUntilDestroyed()` fires only when the whole app is destroyed**, which in a browser is never. Scope long-lived streams to a route provider, as `LiveOrderFeed` does, or unsubscribe explicitly.
- **Streams that complete anyway** don't need it, but it's harmless, and a uniform rule is easier to lint than a judgement call.

> **Mini-challenge:** Yash moves the feed subscription from the constructor into `ngOnInit` and keeps `.pipe(takeUntilDestroyed())` with no argument. What happens?

<details><summary>Answer</summary>

It throws `NG0203` the moment the component initialises: `ngOnInit` isn't an injection context, so `takeUntilDestroyed()` can't find a `DestroyRef` on its own. Either move the subscription back to the constructor or a field initialiser, or inject `DestroyRef` in a field and pass it in.

</details>

### Interop, part 1: `toSignal`

`toSignal(obs$)` subscribes to an observable and exposes its latest value as a signal. It's how RxJS results reach templates and `computed`s.

```ts
protected readonly lastMessage = toSignal(this.#feed.messages$, { initialValue: null });
```

What you need to know:

- **It subscribes immediately**, when `toSignal` is called, not when the signal is first read. A signal must always be able to answer "what's your value?" synchronously, so it can't wait. Consequence: `toSignal(this.http.get(...))` sends the request as soon as the component is created, even if the template never reads it.
- **It needs an injection context** (or an `injector` option) because it unsubscribes automatically when that context is destroyed. Pass `manualCleanup: true` only if the observable completes on its own.
- **Without `initialValue`, the type includes `undefined`**, because there's no value until the first emission: `Signal<Order | undefined>`.
- **`requireSync: true`** tells Angular the observable emits synchronously on subscribe (a `BehaviorSubject`, say). The type drops `undefined`, and Angular throws if it doesn't emit synchronously.
- **One call, one subscription.** Two `toSignal` calls on a cold HTTP observable send two requests. Never call `toSignal` inside a method, getter or `computed`; it creates a new subscription every time.
- **Errors are rethrown when the signal is read.** Catch them inside the pipe and turn them into values first.

> **Boundary check:** `toSignal` keeps only the **latest** value. It's the right bridge for state ("the last message", "the current results"), and the wrong one for events where every value matters: two feed messages in one tick may reach the template as one. Handle those in the stream, then expose the result.

### Interop, part 2: `toObservable` and `outputFromObservable`

`toObservable(signal)` goes the other way: it gives you an observable of a signal's values, so you can use time-based operators on it. It's built on an `effect`, which has two consequences:

```text
// three writes in one task
query.set('h'); query.set('he'); query.set('hea');

// toObservable(query) emits once, when its effect runs
'hea'
```

- Values are emitted **asynchronously**, when the effect runs, not at the moment of `set()`.
- Several synchronous writes collapse into **one emission** of the latest value. That's exactly what you want for search input. It's exactly what you *don't* want if every intermediate value matters; use a `Subject` for those.

`outputFromObservable(obs$)` declares a component **output** backed by an observable, so a stream becomes an event the parent handles with `(refunded)="..."`; Angular manages the subscription. `outputToObservable()` does the reverse. Both live in `@angular/core/rxjs-interop`.

### Async signals: `resource`, `httpResource` and `rxResource`

Search is a **read that depends on state**. Signal, then observable, then `switchMap`, then signal again works, but it's plumbing. Angular's **asynchronous signals**, stable in v22, say it directly: a signal whose value is loaded, and reloaded when its parameters change.

**The everyday analogy:** a parcel-tracking page. You enter the parcel number (the parameters), and the page shows "in transit", "delivered" or "problem with delivery". Type a different number and it forgets the old parcel and starts tracking the new one. Where the analogy breaks: a tracking page can't change the parcel. A resource only reads; changing data goes through a method on a service.

**`resource`** is the general form:

```ts
readonly order = resource({
  params: () => ({ id: this.orderId() }),           // tracked: a change starts a new load
  loader: async ({ params, abortSignal, previous }) => {
    const res = await fetch(`/api/orders/${encodeURIComponent(params.id)}`, { signal: abortSignal });
    if (!res.ok) throw new Error(`Order ${params.id}: HTTP ${res.status}`);
    return (await res.json()) as OrderDetail;
  },
});
```

- `params` is like a `computed`. When it changes, the previous load is **aborted** through `abortSignal` and a new one starts. That's `switchMap` behaviour, built in.
- If `params` returns `undefined`, the resource stays **idle** and doesn't load.
- `previous` tells the loader the previous status, handy for "keep showing old data while reloading".
- There's also a **`stream`** option for loaders that produce several values over time. Treat it as shape only and check the resource guide for your version.

You read it with signals: `value()`, `hasValue()`, `error()`, `isLoading()` and `status()`, plus `reload()`. You can also `set()` or `update()` the value locally.

```mermaid
flowchart LR
  IDLE["idle<br/>params is undefined"] -->|"params defined"| LOADING["loading"]
  LOADING -->|"loader resolves"| RESOLVED["resolved"]
  LOADING -->|"loader throws"| ERR["error<br/>reading value throws"]
  RESOLVED -->|"params change"| LOADING
  RESOLVED -->|"reload called"| RELOADING["reloading<br/>old value still shown"]
  RELOADING --> RESOLVED
  RESOLVED -->|"set or update"| LOCAL["local"]
```

> **Watch out!** In the **error** state, reading `value()` **throws**. Guard templates with `@if (order.hasValue())` before touching `order.value()`.

**`httpResource`** is the one you'll use most. Its loader is `HttpClient`, so requests go through your **interceptors** (auth, correlation IDs, retries from [Chapter 9](#ng-http)). The hand-written `fetch` above skips them all, so prefer `httpResource` for your own API.

```ts
readonly product = httpResource(() => `/api/products/${this.slug()}`);
readonly hits = httpResource(
  () => (this.q().length < 2 ? undefined : { url: '/api/search', params: { q: this.q() } }),
  { parse: parseSearchResponse },          // validate the JSON; Zod or Valibot work here too
);
```

`httpResource.text()`, `.blob()` and `.arrayBuffer()` handle non-JSON responses. Use it for **reads (GET)**, never mutations: a resource re-runs whenever its parameters change, and you don't want a refund to fire because a signal moved.

**`rxResource`** (from `@angular/core/rxjs-interop`) is the same idea with an observable-returning `stream`. Shape only; check the docs for your version:

> **Boundary check:** a resource aborts the **request**, not the server's work, and it always reloads when its parameters change. That's ideal for "show the data for this slug" and dangerous for anything with side effects. It also holds one value at a time: it isn't a cache shared across components ([Chapter 10](#ng-state) covers server-state caching).

**Edge cases and exceptions:**

- **Parameters that change on every keystroke** start and abort a load per keystroke. Debounce the signal first, as `ProductSearchResource` does.
- **A local `set()`** puts the resource in the `local` state; the next parameter change or `reload()` replaces it with server data. Don't use it as a long-lived edit buffer.

```ts
readonly refunds = rxResource({
  params: () => this.orderId(),
  stream: ({ params: id }) => this.#refundApi.listFor(id),
});
```

### The rule: signals for state, observables for events over time

| It's... | Use | QuickCart example |
|---|---|---|
| A value with a "current" state | `signal`, `computed`, `linkedSignal` | Cart count, filters, selected order |
| Server data for the current parameters | `httpResource`, `resource`, `rxResource` | Product page, order details, search results |
| Events where **timing** matters | RxJS | Debounced keystrokes, WebSocket messages, retries, drags |
| A command that **writes** | A method returning an observable, plus `exhaustMap` or `concatMap` | Refund, autosave, bulk upload |

Cross the border **deliberately**: `toObservable` when a signal needs a time-based operator, `toSignal` when a stream's result becomes state. Code that zigzags signal, observable, signal, observable is fighting itself.

> **Mini-challenge:** sort these four into signal, resource, RxJS or command: the cart count in the header; the live order feed; the **Refund** button; the product details for the slug in the URL.

<details><summary>Answer</summary>

Cart count: a `signal` (state). Live order feed: RxJS (events over time, with reconnects), with `toSignal` for whatever the template shows. Refund: a command, a method returning an observable behind `exhaustMap`, plus an idempotency key. Product details: `httpResource` keyed on the slug.

</details>

## Modern vs legacy, and the trade-offs

### The flattening operators

| Operator | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `switchMap` | Only the latest matters | Search, typeahead, route-driven reads | **Any write** | Cancels stale work; no races | Silently drops in-flight work |
| `mergeMap` | Independent jobs in parallel | Uploads, fan-out reads | Order-sensitive work | Fast; concurrency limit | Completion order; unbounded without a limit |
| `concatMap` | Order matters | Autosave, ordered writes | Long jobs with fast input | Ordered, nothing lost | Queue can grow; one slow job blocks the rest |
| `exhaustMap` | Ignore repeats while busy | Refund, login, submit | When the latest input matters | Kills double-submits | Ignored inputs are gone for good |

### Cleanup, interop and async data

| Tool | Why | When NOT to use | Pros | Cons |
|---|---|---|---|---|
| `takeUntilDestroyed` | Ties a subscription to a lifetime | Streams that complete anyway (still harmless) | One line, no bookkeeping | Must be last; needs a `DestroyRef` outside injection contexts |
| `async` pipe | Template-only subscription | When you need the value in TypeScript | Automatic cleanup and `markForCheck` | Values live only in the template |
| `toSignal` | Stream result becomes state | Inside methods or `computed` | Works with `computed`, templates and OnPush | Subscribes eagerly; errors rethrown on read |
| `toObservable` | Time operators on a signal | When every intermediate value matters | Bridges cleanly to RxJS | Asynchronous; coalesces values |
| `httpResource` | Declarative reads | POST, PUT, PATCH, DELETE | Cancels stale loads; status signals; interceptors | Reads only; less control than raw RxJS |

### Legacy Angular vs modern Angular

| Job | Legacy | Modern |
|---|---|---|
| Unsubscribe on destroy | `destroy$` subject plus `takeUntil` plus `ngOnDestroy` | `takeUntilDestroyed()` |
| Show a stream in a template | `async` pipe, often several on one observable | `toSignal` once, read it anywhere |
| State in a service | `BehaviorSubject` plus `.next()` | `signal` plus `asReadonly()` |
| Load data when an input changes | `ngOnChanges` plus `switchMap` plus manual subscribe | `httpResource(() => url(this.id()))` |
| Nested requests | `subscribe` inside `subscribe` | One stream with a flattening operator |

### Other frameworks

React has no built-in streams: races are handled with an `AbortController` in `useEffect`, or by a server-state library such as TanStack Query, which plays a role like `httpResource`. Vue's `watch` offers an `onCleanup` callback for stale work. Solid's `createResource` is a cousin of `resource`, and Svelte's store contract deliberately accepts RxJS-style observables.

### How to choose

1. **Is it state?** Signals. **Is it server data for the current state?** `httpResource`.
2. **Does timing matter?** RxJS, and pick the flattening operator with the flowchart above.
3. **Is it a write?** Never `switchMap`. Add an idempotency key if a repeat would hurt.
4. **Does it never complete?** It needs `takeUntilDestroyed`, or a `toSignal` that cleans up for you.

## The production code

Strictly typed Angular 22. File names follow the v20+ CLI style (`product-search.ts`); older projects use `product-search.component.ts`. HTTP uses the default fetch backend, so there's no `withFetch()` in `app.config.ts`.

**src/app/core/backoff.ts**

```ts
import { HttpErrorResponse } from '@angular/common/http';
import { MonoTypeOperatorFunction, Observable, retry, throwError, timer } from 'rxjs';

/** Exponential backoff with full jitter: a random wait between 0 and min(maxMs, baseMs × 2^(attempt-1)). */
export function backoff(attempt: number, baseMs = 500, maxMs = 30_000): Observable<0> {
  const ceiling = Math.min(maxMs, baseMs * 2 ** (attempt - 1));
  return timer(Math.round(Math.random() * ceiling));
}

/** Network drop, rate limit or gateway trouble: worth another try. */
export function isRetryable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 429, 502, 503, 504].includes(error.status);
}

/** Retries transient failures only. Use on idempotent requests. */
export function retryTransient<T>(count = 3): MonoTypeOperatorFunction<T> {
  return retry<T>({
    count,
    delay: (error: unknown, attempt: number) =>
      isRetryable(error) ? backoff(attempt) : throwError(() => error),
  });
}
```

**src/app/storefront/search/search-api.ts**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface SearchHit {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
}

function isSearchHit(v: unknown): v is SearchHit {
  const h = v as Partial<SearchHit> | null;
  return typeof h?.id === 'string' && typeof h.slug === 'string' && typeof h.name === 'string';
}

/** Never trust the wire: validate before the data becomes state. */
export function parseSearchResponse(raw: unknown): readonly SearchHit[] {
  const hits = (raw as { hits?: unknown } | null)?.hits;
  if (!Array.isArray(hits)) throw new Error('Unexpected search response');
  return hits.filter(isSearchHit);
}

@Injectable({ providedIn: 'root' })
export class SearchApi {
  readonly #http = inject(HttpClient);

  search(q: string): Observable<readonly SearchHit[]> {
    // `params` encodes the term, so "cases & covers" is safe.
    return this.#http
      .get<unknown>('/api/search', { params: { q, limit: 8 } })
      .pipe(map(parseSearchResponse));
  }
}
```

**src/app/storefront/search/product-search.ts** (RxJS pipeline between two signals)

```ts
import { Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { retryTransient } from '../../core/backoff';
import { SearchApi, SearchHit } from './search-api';

type SearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading'; readonly q: string }
  | { readonly kind: 'done'; readonly q: string; readonly hits: readonly SearchHit[] }
  | { readonly kind: 'failed'; readonly q: string };

const IDLE: SearchState = { kind: 'idle' };

@Component({
  selector: 'app-product-search',
  imports: [RouterLink],
  templateUrl: './product-search.html',
})
export class ProductSearch {
  readonly #api = inject(SearchApi);

  protected readonly query = signal('');

  protected readonly state = toSignal(
    toObservable(this.query).pipe(
      map((q) => q.trim()),
      debounceTime(300),                 // one request per pause in typing
      distinctUntilChanged(),            // "head" then "head " is one search
      switchMap((q): Observable<SearchState> =>
        q.length < 2
          ? of(IDLE)
          : this.#api.search(q).pipe(
              retryTransient(2),         // inner: retry this request only
              map((hits): SearchState => ({ kind: 'done', q, hits })),
              catchError(() => of<SearchState>({ kind: 'failed', q })), // inner: the box survives
              startWith<SearchState>({ kind: 'loading', q }),
            ),
      ),
    ),
    { initialValue: IDLE },
  );

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
```

**src/app/storefront/search/product-search.html**

```html
<label for="product-search">Search products</label>
<input id="product-search" type="search" autocomplete="off"
       [value]="query()" (input)="onInput($event)" />

@let s = state();
@if (s.kind === 'loading') {
  <p role="status">Searching for “{{ s.q }}”…</p>
} @else if (s.kind === 'failed') {
  <p role="alert">Search is having a moment. Please try again.</p>
} @else if (s.kind === 'done') {
  @if (s.hits.length === 0) {
    <p role="status">No matches for “{{ s.q }}”.</p>
  }
  <ul>
    @for (hit of s.hits; track hit.id) {
      <li><a [routerLink]="['/p', hit.slug]">{{ hit.name }}</a></li>
    }
  </ul>
}
```

**src/app/storefront/search/product-search-resource.ts** (the same box with `httpResource`)

Debouncing is about *time*, so it stays in RxJS. Loading is about *state*, so it moves to `httpResource`, which aborts the stale request for us.

```ts
import { Component, signal } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { parseSearchResponse } from './search-api';

@Component({
  selector: 'app-product-search-resource',
  imports: [RouterLink],
  template: `
    <label for="q">Search products</label>
    <input id="q" type="search" autocomplete="off" [value]="query()" (input)="onInput($event)" />

    @if (results.isLoading()) {
      <p role="status">Searching…</p>
    }
    @if (results.error()) {
      <p role="alert">Search is having a moment. Please try again.</p>
    }
    @if (results.hasValue()) {
      <ul>
        @for (hit of results.value(); track hit.id) {
          <li><a [routerLink]="['/p', hit.slug]">{{ hit.name }}</a></li>
        }
      </ul>
    }
  `,
})
export class ProductSearchResource {
  protected readonly query = signal('');

  readonly #term = toSignal(
    toObservable(this.query).pipe(map((q) => q.trim()), debounceTime(300), distinctUntilChanged()),
    { initialValue: '' },
  );

  /** idle below two letters; a new term aborts the in-flight request. */
  protected readonly results = httpResource(
    () => {
      const q = this.#term();
      return q.length < 2 ? undefined : { url: '/api/search', params: { q, limit: 8 } };
    },
    { parse: parseSearchResponse },
  );

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
```

**src/app/admin/refunds/refund-api.ts**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface RefundRequest {
  readonly orderId: string;
  readonly amountMinor: number;
  readonly reason: string;
}

export interface RefundResult {
  readonly refundId: string;
}

@Injectable({ providedIn: 'root' })
export class RefundApi {
  readonly #http = inject(HttpClient);

  /** The BFF stores the key and returns the original result for any repeat. */
  refund(request: RefundRequest, idempotencyKey: string): Observable<RefundResult> {
    return this.#http.post<RefundResult>('/api/refunds', request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }
}
```

**src/app/admin/refunds/refund-button.ts**

```ts
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input } from '@angular/core';
import { outputFromObservable, toSignal } from '@angular/core/rxjs-interop';
import { Subject, catchError, exhaustMap, filter, map, of, share, startWith } from 'rxjs';
import { RefundApi } from './refund-api';

type RefundState =
  | { readonly kind: 'ready' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'done'; readonly refundId: string }
  | { readonly kind: 'failed'; readonly message: string };

type Done = Extract<RefundState, { kind: 'done' }>;
const isDone = (s: RefundState): s is Done => s.kind === 'done';
const READY: RefundState = { kind: 'ready' };

function refundErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    return 'This order has already been refunded.';
  }
  return 'The refund did not go through. It is safe to try again.';
}

@Component({
  selector: 'app-refund-button',
  imports: [CurrencyPipe],
  template: `
    @let s = state();
    <button type="button" (click)="clicks.next()"
            [disabled]="s.kind === 'pending' || s.kind === 'done'"
            [attr.aria-busy]="s.kind === 'pending'">
      @switch (s.kind) {
        @case ('pending') { Refunding… }
        @case ('done') { Refunded }
        @default { Refund {{ amountMinor() / 100 | currency: 'EUR' }} }
      }
    </button>
    @if (s.kind === 'failed') {
      <p role="alert">{{ s.message }}</p>
    }
  `,
})
export class RefundButton {
  readonly orderId = input.required<string>();
  readonly amountMinor = input.required<number>();
  readonly reason = input.required<string>();

  readonly #api = inject(RefundApi);
  /** One key per refund intent: retries after a failure reuse it, so a repeat can't refund twice. */
  readonly #idempotencyKey = crypto.randomUUID();
  protected readonly clicks = new Subject<void>();

  readonly #results$ = this.clicks.pipe(
    exhaustMap(() =>
      this.#api
        .refund(
          { orderId: this.orderId(), amountMinor: this.amountMinor(), reason: this.reason() },
          this.#idempotencyKey,
        )
        .pipe(
          map((r): RefundState => ({ kind: 'done', refundId: r.refundId })),
          catchError((e: unknown) => of<RefundState>({ kind: 'failed', message: refundErrorMessage(e) })),
          startWith<RefundState>({ kind: 'pending' }),
        ),
    ),
    share(), // ONE pipeline for both subscribers below; without it, every click refunds twice
  );

  protected readonly state = toSignal(this.#results$, { initialValue: READY });
  readonly refunded = outputFromObservable(this.#results$.pipe(filter(isDone), map((s) => s.refundId)));
}
```

> **Watch out!** Look at that `share()`. `toSignal` subscribes to `#results$`, and so does the parent's `(refunded)` listener. Without `share()`, each subscriber gets its **own** `exhaustMap` pipeline, and one click sends **two** refunds: the original bug, reintroduced by a tidy refactor.

Here's Friday's refund replayed against the new button, slow Wi-Fi and all:

```mermaid
sequenceDiagram
  participant A as Support agent
  participant B as RefundButton
  participant X as exhaustMap
  participant API as RefundApi and the BFF
  A->>B: clicks Refund
  B->>X: clicks.next
  X->>API: POST /api/refunds with the idempotency key
  Note over B,X: pending, so the button is disabled and exhaustMap ignores any extra click
  API--xX: the response is lost on the slow Wi-Fi
  X-->>B: failed, it is safe to try again
  A->>B: clicks Refund again
  B->>X: clicks.next
  X->>API: POST again with the same key
  API-->>X: the original result if the first one landed, else a new refund
  X-->>B: done, the button stays disabled
  Note over A,API: one refund either way
```

**src/app/admin/live/live-order-feed.ts**

```ts
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, defer, retry, share, timeout } from 'rxjs';
import { webSocket } from 'rxjs/webSocket';
import { backoff } from '../../core/backoff';
import { Order } from '../dashboard/order';

export type FeedMessage =
  | { readonly type: 'snapshot'; readonly orders: readonly Order[] }
  | { readonly type: 'upsert'; readonly orders: readonly Order[] }
  | { readonly type: 'heartbeat' };

export type FeedStatus = 'connecting' | 'live' | 'down';

/** Provided on the admin routes, so the socket closes when the user leaves Admin. */
@Injectable()
export class LiveOrderFeed {
  readonly #location = inject(DOCUMENT).location;
  readonly #status = signal<FeedStatus>('connecting');
  readonly status = this.#status.asReadonly();

  /** One shared socket. Cookie auth via the BFF: never put a token in the URL. */
  readonly messages$: Observable<FeedMessage> = defer(() => {
    this.#status.set('connecting');
    return webSocket<FeedMessage>({
      url: `${this.#location.protocol === 'https:' ? 'wss' : 'ws'}://${this.#location.host}/api/admin/orders/live`,
      openObserver: { next: () => this.#status.set('live') },
      closeObserver: { next: () => this.#status.set('down') },
    });
  }).pipe(
    timeout({ each: 30_000 }),                      // no message, not even a heartbeat: assume dead
    retry({ delay: (_err, attempt) => backoff(attempt, 1_000, 30_000), resetOnSuccess: true }),
    takeUntilDestroyed(inject(DestroyRef)),         // the Admin injector is gone: close for everyone
    share(),                                        // the last subscriber leaving closes the socket
  );
}
```

On reconnect, the server sends a fresh `snapshot` first, so nothing missed during the outage stays missing. `retry` has no `count`: a live feed should keep trying, with the delay capped at 30 seconds.

**src/app/admin/dashboard/order-dashboard.ts** (the Chapter 5 dashboard, now connected)

```ts
// ...imports as in Chapter 5, plus:
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LiveOrderFeed } from '../live/live-order-feed';

// @Component metadata as in Chapter 5
export class OrderDashboard {
  protected readonly store = inject(OrderDashboardStore);
  protected readonly feedStatus = inject(LiveOrderFeed).status; // the template shows a "reconnecting" badge

  constructor() {
    inject(LiveOrderFeed)
      .messages$.pipe(takeUntilDestroyed())         // the fix for Gopal's six-hour crash
      .subscribe((msg) => {
        if (msg.type === 'snapshot') this.store.loadSnapshot(msg.orders);
        else if (msg.type === 'upsert') this.store.upsertMany(msg.orders);
      });
  }
  // ...the rest as in Chapter 5
}
```

**src/app/admin/products/bulk-image-upload.ts**

```ts
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, defer, from, map, mergeMap, tap } from 'rxjs';
import { retryTransient } from '../../core/backoff';

type UploadStatus = 'queued' | 'uploading' | 'done' | 'failed';

interface UploadItem {
  readonly id: number;
  readonly name: string;
  readonly status: UploadStatus;
}

const MAX_PARALLEL = 3;

@Component({
  selector: 'app-bulk-image-upload',
  template: `
    <label>Product images <input type="file" accept="image/*" multiple (change)="onFiles($event)" /></label>
    <p role="status">{{ doneCount() }} of {{ items().length }} uploaded</p>
    <ul>
      @for (item of items(); track item.id) {
        <li [attr.data-status]="item.status">{{ item.name }}: {{ item.status }}</li>
      }
    </ul>
  `,
})
export class BulkImageUpload {
  readonly productId = input.required<string>();

  readonly #http = inject(HttpClient);
  readonly #destroyRef = inject(DestroyRef);
  #nextId = 0;

  protected readonly items = signal<readonly UploadItem[]>([]);
  protected readonly doneCount = computed(() => this.items().filter((i) => i.status === 'done').length);

  protected onFiles(event: Event): void {
    const picker = event.target as HTMLInputElement;
    const jobs = Array.from(picker.files ?? [], (file) => ({ id: this.#nextId++, file }));
    picker.value = ''; // allow picking the same files again
    this.items.update((list) => [...list, ...jobs.map(({ id, file }) => ({ id, name: file.name, status: 'queued' as const }))]);

    from(jobs)
      .pipe(
        mergeMap(({ id, file }) => this.#upload(id, file), MAX_PARALLEL), // at most 3 in flight
        takeUntilDestroyed(this.#destroyRef), // a click handler is not an injection context
      )
      .subscribe();
  }

  #upload(id: number, file: File): Observable<void> {
    const body = new FormData();
    body.append('image', file, file.name);
    // defer: mark "uploading" when mergeMap actually starts this job, not when it's queued.
    return defer(() => {
      this.#setStatus(id, 'uploading');
      return this.#http.post<unknown>(`/api/products/${encodeURIComponent(this.productId())}/images`, body);
    }).pipe(
      retryTransient(2),
      tap(() => this.#setStatus(id, 'done')),
      map(() => undefined),
      catchError(() => {
        this.#setStatus(id, 'failed');
        return EMPTY; // one failed photo must not cancel the other 29
      }),
    );
  }

  #setStatus(id: number, status: UploadStatus): void {
    this.items.update((list) => list.map((i) => (i.id === id ? { ...i, status } : i)));
  }
}
```

Retrying an image `POST` is acceptable here because the API stores images by content hash, so a repeat is a no-op. Check that's true of *your* API before copying the line. Byte-level upload progress needs the XHR backend, which v22 lets you opt into with `withXhr()` (shape only; check the HTTP guide).

**src/app/admin/products/product-autosave.ts**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, concatMap, finalize, map, of, startWith, tap } from 'rxjs';
import { retryTransient } from '../../core/backoff';

export interface ProductPatch {
  readonly productId: string;
  readonly changes: Readonly<Record<string, unknown>>; // absolute values only: { priceMinor: 129900 }
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Provided by the product editor route. Saves happen on blur, in order, none dropped. */
@Injectable()
export class ProductAutosave {
  readonly #http = inject(HttpClient);
  readonly #edits = new Subject<ProductPatch>();
  readonly #status = signal<SaveStatus>('idle');
  readonly #pending = signal(0);

  readonly status = this.#status.asReadonly();
  readonly pending = this.#pending.asReadonly(); // the canDeactivate guard in Chapter 7 reads this

  constructor() {
    this.#edits
      .pipe(
        tap(() => this.#pending.update((n) => n + 1)),
        concatMap((patch) =>
          this.#http.patch<void>(`/api/products/${encodeURIComponent(patch.productId)}`, patch.changes).pipe(
            retryTransient(3), // safe: the patch sets absolute values, so a repeat changes nothing
            map((): SaveStatus => 'saved'),
            catchError(() => of<SaveStatus>('error')),
            startWith<SaveStatus>('saving'),
            finalize(() => this.#pending.update((n) => n - 1)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((status) => this.#status.set(status));
  }

  save(patch: ProductPatch): void {
    this.#edits.next(patch);
  }
}
```

### Production guardrails

- [ ] **Reads** use `switchMap` or `httpResource`; **writes** never use `switchMap`.
- [ ] Every write that would hurt if repeated (refunds, payments, orders) sends an **idempotency key**, and its button is disabled while pending and after success.
- [ ] Multi-subscriber pipelines with side effects are **`share()`d**; `shareReplay` always uses `{ bufferSize: 1, refCount: true }`.
- [ ] `catchError` and `retry` live **inside** the inner observable; failures become **values** the UI renders.
- [ ] Retries are for **idempotent** requests and **transient** statuses only, with backoff and jitter, in **one layer**.
- [ ] Every never-completing subscription has **`takeUntilDestroyed`** (last in the pipe, with a `DestroyRef` outside injection contexts), or is a `toSignal` or `async` pipe.
- [ ] `toSignal` is called once, in a field or constructor, never in methods, getters or `computed`s.
- [ ] `httpResource` is used for GETs only; values are read behind **`hasValue()`**; responses are validated with `parse`.
- [ ] Query parameters go through `params`, never string concatenation.
- [ ] Parallel work has a **concurrency limit** (`mergeMap(fn, 3)`).
- [ ] WebSockets use cookie auth via the BFF (no token in the URL), heartbeats, and a snapshot resync on reconnect.
- [ ] A soak test (switch views 200 times, compare heap snapshots) runs before each Admin release.

## War stories

> **Production war story:** *The socket that outlived Admin.* After the leak fix, Chetan noticed the live-feed servers holding about twice as many connections as there were Admin users. Someone had added `shareReplay(1)` to the feed "so new widgets get the last message". The short form keeps `refCount` off, so the socket stayed open after every widget unsubscribed, even after the user had left Admin for the Storefront preview. Switching to `share()` (the feed sends a fresh snapshot anyway) halved the connection count overnight.

> **Production war story:** *`takeUntil` in the wrong place.* An older Admin screen had `takeUntil(this.destroy$)` *before* a `switchMap` to a polling `interval`. Destroying the component completed the outer stream, but the inner interval, created after the `takeUntil`, kept polling the stock API every 5 seconds for the rest of the session. A lint rule now enforces "`takeUntil` and `takeUntilDestroyed` go last".

## Interview corner

**Q: Explain the difference between `switchMap`, `mergeMap`, `concatMap` and `exhaustMap`.**
They differ in what happens when a new value arrives while the previous inner observable is running. `switchMap` cancels it (search), `mergeMap` runs both, with an optional limit (uploads), `concatMap` queues (autosave), and `exhaustMap` ignores the newcomer (refund, login). Full drill in [Interview bank · Tier 2](#ng-interview-tier2).

**Q: Why is `switchMap` dangerous for a `PUT` request?**
Cancelling only stops the *browser* listening. The server may never have received the request, or may already have processed it, and you can't tell which. Use `concatMap` for ordered writes and `exhaustMap` for submits, with idempotency keys on the server.

**Q: Your search box stops working after the first server error. Why, and how do you fix it?**
The `catchError` is on the outer stream, so the error completes the whole stream. Move `catchError` (and `retry`) inside the inner observable, and map the failure to an error *state* the template can show. See [Tier 1](#ng-interview-tier1).

**Q: How do you find and fix a memory leak in an Angular app?**
Watch heap size and DOM nodes in the Performance monitor while repeating an action; compare two heap snapshots; filter for detached nodes and leaked component classes; read the retainer chain. The usual culprit is a never-completing subscription. Fix with `takeUntilDestroyed` (last in the pipe), `toSignal` or the `async` pipe. Practise it in [Live coding, debugging and frontend system design](#ng-interview-practical).

**Q: When would you use `httpResource` instead of `HttpClient` with RxJS?**
For reads that depend on signal state (a product by slug, results for a query): stale loads are cancelled and you get status signals and interceptors with no plumbing. Keep `HttpClient` with RxJS for writes, orchestration (polling, `forkJoin`, custom retries) and event-driven work. The architecture angle is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. A new search term arrives while the previous search is still running. Which operator, and what happens to the old request?

<details><summary>Answer</summary>

`switchMap`. It unsubscribes from the old inner observable, and `HttpClient` aborts that request, so a stale response can never replace a fresh one.

</details>

2. Why is `switchMap` wrong for autosave?

<details><summary>Answer</summary>

Cancelling a write doesn't undo it. A cancelled `PATCH` may or may not have reached the server, so edits can vanish or land out of order. Use `concatMap`.

</details>

3. The search box dies after the first 500 error. Where is the `catchError`, and where should it be?

<details><summary>Answer</summary>

On the outer stream, where one error completes everything. Move it (and `retry`) inside the inner observable and map the failure to a "failed" state.

</details>

4. What does `shareReplay(1)` do differently from `shareReplay({ bufferSize: 1, refCount: true })`?

<details><summary>Answer</summary>

The short form keeps `refCount` off, so the source subscription stays alive after every subscriber leaves. On a WebSocket or timer, that's a leak for the life of the tab.

</details>

5. `exhaustMap` is on the **Refund** button. Why does Pallavi still insist on an idempotency key?

<details><summary>Answer</summary>

`exhaustMap` only ignores clicks while a refund is in flight in this one component. A click after a lost response, a second tab or a retry at the network layer can still send the request again. Only the server, recognising the key, can make a second refund impossible.

</details>

6. Gopal's tab grows by hundreds of megabytes an hour. Which sources do you suspect first, and what's the one-line fix?

<details><summary>Answer</summary>

Never-completing, long-lived sources: the WebSocket feed, timers, router events and global DOM events, subscribed from components that come and go. Add `takeUntilDestroyed()` as the last operator, or read the stream through `toSignal` or the `async` pipe.

</details>

## Key takeaways

1. **Observables are about time; signals are about now.** Signals for state, observables for events over time, resources for server data that depends on state.
2. **The four flattening operators answer one question**: a new value arrives while the old job runs. Cancel (`switchMap`), parallel (`mergeMap`), queue (`concatMap`) or ignore (`exhaustMap`)?
3. **`switchMap` is for reads only.** Cancelling a write doesn't undo it.
4. **Catch and retry inside the inner observable**, turn failures into values, and retry only idempotent requests, with backoff and jitter, in one layer.
5. **Never-completing streams leak** unless you unsubscribe. `takeUntilDestroyed` goes last; outside an injection context, pass a `DestroyRef`.
6. **`toSignal` subscribes immediately**, once per call; `toObservable` is asynchronous and coalesces values.
7. **`resource`, `httpResource` and `rxResource` are stable in v22.** Guard `value()` with `hasValue()`, and keep `httpResource` for GETs.
8. **The frontend makes double submits unlikely; only an idempotency key makes them impossible.**

Next: the Admin and Storefront still ship as one 4.8 MB bundle, a curious shopper can open `/admin/refunds` by typing the URL, and Radhika is about to lose 40 minutes of edits to the Back button. On to [Chapter 7: Routing, guards and lazy loading](#ng-routing).

## Sources

- angular.dev: [RxJS interop with Angular signals](https://angular.dev/ecosystem/rxjs-interop) (`toSignal`, `toObservable`, `takeUntilDestroyed`)
- angular.dev: [RxJS interop with component and directive outputs](https://angular.dev/ecosystem/rxjs-interop/output-interop) (`outputFromObservable`, `outputToObservable`)
- angular.dev, Signals guide: [Async reactivity with resources](https://angular.dev/guide/signals/resource)
- angular.dev: [HTTP client guide](https://angular.dev/guide/http) (including `httpResource` and interceptors)
- angular.dev, API reference: [DestroyRef](https://angular.dev/api/core/DestroyRef)
- The Angular blog: [blog.angular.dev](https://blog.angular.dev)
- RxJS docs: [Observable](https://rxjs.dev/guide/observable), [Subject](https://rxjs.dev/guide/subject), [Operators](https://rxjs.dev/guide/operators) and the [API reference](https://rxjs.dev/api)
- MDN: [WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) and [AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal)
- Chrome for Developers: [Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems) and [Record heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots)
- AWS Architecture Blog: [Exponential Backoff And Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
- IETF HTTPAPI working group: [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) (an Internet-Draft)
- TanStack Query docs: [tanstack.com/query](https://tanstack.com/query)
