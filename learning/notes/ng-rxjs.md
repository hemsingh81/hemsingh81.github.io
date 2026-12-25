---
title: Chapter 6 · RxJS mastery and signal interop
track: Angular
date: 2026-12-01
summary: How a search race, a six-hour memory leak and a double refund taught QuickCart to think in time and lifetime, with the four flattening operators, error and retry placement, leak hunting, takeUntilDestroyed, toSignal and toObservable, the stable resource APIs in Angular 22, and a clear rule for when to use signals and when to use observables.
---

What do a headboard, a crashed browser tab and a refund that came twice have in common? On Monday morning, nobody at QuickCart can say. Read the three stories and try to find the question that nobody asked. Afterwards you can choose the right RxJS operator, put retries in the right place and find a memory leak. You can also say when a signal is enough.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an observable is and what subscribing means
- Choose between `switchMap`, `mergeMap`, `concatMap` and `exhaustMap`
- Place error handling and retries correctly
- Find and fix a memory leak caused by a subscription
- Choose between signals and observables for a job

## In short

Signals answer "what is the value **now**?". RxJS answers "what happens **over time**?". For example: what should happen when a new key press arrives while the last search is still running? When a WebSocket (a live connection) drops? When a nervous support agent double-clicks **Refund**?

This chapter:

- fixes three real QuickCart problems with the four flattening operators (`switchMap`, `mergeMap`, `concatMap`, `exhaustMap`);
- shows where errors and retries belong;
- finds a memory leak with Chrome DevTools;
- draws a clear line between RxJS and signals, with `toSignal`, `toObservable` and the stable resource APIs.

## Words you need

| Word | Simple meaning |
|---|---|
| Observable | A source of values that arrive over time |
| Subscribe | Start receiving those values |
| Unsubscribe | Stop receiving them |
| Operator | A step that changes a stream |
| Stream | Values arriving one after another |
| Flattening operator | Decides how to run a new job while an old one still runs |
| Subject | An observable that you can also send values into |
| Race | The result depends on which answer arrives first |
| In flight | Sent, but no answer yet |
| Memory leak | Memory that is never freed |
| Retry | Try the same request again |
| Backoff | Wait longer before each new try |
| Jitter | A random part added to the waiting time |
| Idempotency key | An ID that lets the server spot a repeated request |
| Teardown | The cleanup that runs when you unsubscribe |

## The crisis

Three messages reach the team on one morning. Don't solve them one by one. Look for what they share.

It is Monday, 09:12, one week later. Seema's reconciliation spreadsheet (the sheet that checks money records match) arrives in the engineering channel with one red row. **QC-20417** was refunded twice: €498 paid out for a €249 pair of headphones.

By 09:30, the incident channel has more. There is a search ticket about headboards. There is also a photo of Pankaj's warehouse PC. It shows "Aw, Snap!" (Chrome's crash page) for the third time this month. Meera reads all three and asks for one post-mortem, not three.

One week in year 2. Three problems and three teams. Can you find the link before Meera asks for it?

### Monday, 10:14: "head" after "headphones"

A shopper types **headphones** into the search box of the Storefront (the customer shop). Rohan built the box, and it sends a request on every key press.

- **10:14:02.000** The shopper has typed "head". A request for "head" is sent. It matches **4,812 products** (head torches, headboards, head massagers) and will take **1.9 seconds**.
- **10:14:02.600** They finish typing "headphones". That request matches **212 products** and takes **0.4 seconds**.
- **10:14:03.000** Headphones appear. The shopper moves to click one.
- **10:14:03.900** The slow "head" answer arrives and **replaces** the list. The shopper is now pointing at a headboard.

A support ticket arrives: *"Your search thinks I want a headboard."* Analytics show that about **7% of searches** show results for a *shorter* start of what was typed. And Vivek, who owns the APIs, sees **ten requests for each search**.

```ts
// product-search.component.ts — as it was
onInput(term: string): void {
  this.http.get<SearchHit[]>(`/api/search?q=${term}`)   // no encoding either: try "cases & covers"
    .subscribe((hits) => (this.hits = hits));           // last response to ARRIVE wins
}
```

### Wednesday, 12:52: Pankaj's tab dies

Pankaj opened QuickCart Admin at 06:40. At **12:52**, the warehouse PC shows Chrome's "Aw, Snap!" page with *Out of Memory*. It is the third time this month.

Rohan repeats the problem with Chrome's Performance monitor. He switches between the Picking, Packing and Carriers screens, the way Pankaj does all morning:

| After | JS heap | DOM nodes |
|---|---|---|
| Start | 180 MB | 9,000 |
| 1 hour | 520 MB | 85,000 |
| 6 hours | **1.9 GB** | **410,000** |

A heap snapshot (a picture of everything in memory) shows **91 instances** of `CarrierPanel`. There is one on screen.

"And the other 90?" Pooja asks.

"Closed," Rohan says. "I closed them myself."

"On the screen, yes. But did anybody tell the live feed?"

```ts
// carrier-panel.component.ts — as it was (not yet moved to the Chapter 5 store)
ngOnInit(): void {
  this.feed.orders$.subscribe((order) => this.track(order));   // never unsubscribed
}
```

Every time Pankaj switches screens, about 100 widgets are destroyed and created again. The old ones leave the screen, but their subscriptions to the live order feed stay. By noon there are about **9,000 zombie subscriptions** (subscriptions nobody needs, still running).

Each one handles four feed messages a second. Each one also keeps a destroyed component and its removed DOM in memory.

### Friday, 14:02: the double refund

A support agent is refunding Geeta's order **QC-20417**: a pair of headphones, €249. The warehouse Wi-Fi is slow, and the **Refund** button shows no loading spinner.

- **14:02:11.204** Click. `POST /api/refunds`.
- **14:02:11.391** Nothing seems to happen, so the agent clicks again. A second `POST /api/refunds`.

Both reach PayGate. Geeta is refunded **€498**. Seema's finance team finds it on Monday while checking the accounts.

```ts
// refund-button.component.ts — as it was
refund(): void {
  this.http.post('/api/refunds', { orderId: this.orderId, amountMinor: this.amountMinor }).subscribe();
}
```

Anjali, the payments lead, is not happy. "After a double refund, we must email a loyal customer to ask for money back. That is the worst email we ever send. It must be **impossible**, not just unlikely."

### The post-mortem

Meera reads the three reports. "Three teams, three bugs. Do they have the same cause?"

"They all miss the same question," you say. "Each one is about **time** or **lifetime** (how long something lives):

1. What should happen when a **new search starts while the old one is still running**?
2. What should happen to a subscription when **nobody is listening any more**?
3. What should happen when a **second click arrives while the first refund is in flight**?

The code never answered these questions, so JavaScript answered them by accident. RxJS lets us answer them on purpose, with one word each. And Angular's signal interop (the link between signals and RxJS) shows where RxJS should stop."

## How it works in plain English

We begin at a moving belt in Pankaj's warehouse, and we end where RxJS should stop.

> [!CAUTION]
> Don't use `switchMap` for writes. Cancelling happens only in the browser, so the server may still do the work.

### Observables: a conveyor belt

**In plain English:** an observable is a source of values that arrive over time, like key presses, server messages or ticks of a clock. You subscribe to start receiving them, and unsubscribe to stop. Operators let you change the stream on the way.

Think of the conveyor belt (moving belt) in Pankaj's fulfilment centre. Parcels arrive **one at a time, over time**, and you take each one as it comes. An **observable** is that belt:

- It delivers values over time through **`next`**.
- It can end normally with **`complete`** (the work shift ends).
- It can break with **`error`** (the motor burns out).
- After `complete` or `error`, **nothing else ever arrives**. This matters for error handling.
- You start by **subscribing** and leave by **unsubscribing**. Unsubscribing runs the belt's **teardown** (closing a socket, cancelling a request, clearing a timer).

This is the whole life of one subscription:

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

**Operators** are work stations along the belt. `filter` is a quality checker that removes some parcels. `map` puts a new label on each one. `debounceTime` is a gate that waits for a quiet pause before it lets the last parcel through. You join them with `pipe()`, and the result is a new belt.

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

But a real belt runs even if nobody stands at the end. An observable's belt is built **for each subscriber**, and only when someone subscribes (unless you share it, see below).

Observables are **lazy**: nothing runs until someone subscribes. That is why `this.http.get(...)` alone sends no request.

> **Limits:** "observable" does not mean "asynchronous" (running later). `of(1, 2, 3)` gives all three values at once, inside the `subscribe()` call, before your next line of code runs. An observable also does not promise how many values arrive: zero, one or endless. Code that assumes "exactly one, later" is where this chapter's bugs start.

**Special cases:**

- **An error thrown inside your `subscribe` callback** is not sent to the observable's `error` handler. RxJS reports it later as an unhandled error. Handle failures in the pipe, and do not throw from the callback.
- **Subscribing inside `subscribe`** creates another subscription each time, and nobody manages it. All three problems have this shape. A flattening operator replaces it.

### Cold vs hot

For example, two widgets ask for the same product with `HttpClient`: that's two requests. The same two widgets listen to one shared live feed: that's one connection.

| | Cold | Hot |
|---|---|---|
| Who runs the producer? | Each subscriber gets **its own** run | One producer is **shared** by everyone |
| Late subscribers... | Start from the beginning | Only see what happens from now on |
| QuickCart examples | `HttpClient` calls, `timer`, `of`, `from` | DOM events, a shared WebSocket, a `Subject` |
| Common surprise | Two `async` pipes on one HTTP observable send **two requests** | You subscribe late and miss the value you wanted |

> **Small test:** Pankaj's order detail page has `@if (order$ | async; as o)` at the top and `{{ (order$ | async)?.total }}` at the bottom. `order$` is a normal `HttpClient` call. How many `GET`s does each page view send, and what is the cleanest fix?

<details><summary>Answer</summary>

Two. `HttpClient` observables are cold, and each `async` pipe is a separate subscriber. The cleanest fix in modern Angular is to read it once, with `toSignal(order$)` or an `httpResource`, and use the signal in both places. Adding `share()` also works, but it is easier to break later.

</details>

### Subjects: belts you can put things on

A **`Subject`** is an observable, and you can also push values into it with `next()`. It turns actions (a button click, a method call) into a stream.

| Type | A late subscriber gets... | Use it for |
|---|---|---|
| `Subject` | Nothing from the past, only new values | Clicks, commands, "something happened" |
| `BehaviorSubject` | The **current** value (it needs an initial one) | Legacy state holders; in modern Angular, a `signal` is usually better ([Chapter 10](#ng-state)) |
| `ReplaySubject(n)` | The **last n** values | A short history, such as the last 20 feed events |

**Special cases:**

- **A public `Subject` lets anyone write to it.** Anyone who can see it can call `next()`. Keep the `Subject` private and share `subject.asObservable()`.
- **After `complete()` or `error()`, a subject is closed.** Later `next()` calls are ignored silently, and new subscribers get only the completion or error. To "reset", you need a new subject.

### Sharing: `share` and `shareReplay`

To turn a cold observable into a hot, shared one, use a **multicasting** operator (one that sends to many).

- **`share()`** lets all current subscribers share one subscription to the source. When the last one leaves, it unsubscribes. The next subscriber starts it again.
- **`shareReplay({ bufferSize: 1, refCount: true })`** also **repeats the latest value** to late subscribers. `refCount: true` unsubscribes from the source when the number of subscribers reaches zero.

> **Watch out!** `shareReplay(1)` (the short form) keeps `refCount` **off**. Then the source subscription stays alive **for ever**, even after every subscriber has gone. On an HTTP call that finishes, that does no harm. On a WebSocket or a `timer`, it is a leak that runs as long as the browser tab is open. Always write the object form.

"But a new widget needs the last message at once," Rohan says. "So I took the short form."

"You need the last message *and* somebody who turns off the light when the last one leaves," Pooja says. "That's `refCount: true`."

**A worked example: three ways to share Pankaj's live feed.** Two widgets subscribe at 09:00 and both leave at 09:05:

| Operator | A widget joining at 09:01 gets | After 09:05 |
|---|---|---|
| `share()` | Only messages from 09:01 on | Socket closed |
| `shareReplay({ bufferSize: 1, refCount: true })` | The latest message at once, then new ones | Socket closed |
| `shareReplay(1)` | The latest message at once, then new ones | **Socket still open**, for ever |

**Special cases:**

- **`shareReplay` on an HTTP call is a cache that never expires.** The call finishes. So every later subscriber gets the saved answer for as long as the observable exists, even with `refCount: true`. That is fine for data that rarely changes. It is wrong for stock levels.
- **Errors are not saved.** If the shared source fails, the next subscriber starts it again. Usually you want this. But with a failing endpoint, it can send one request for each subscriber.

### The four flattening operators

Most real streams are **streams of jobs**: each key press starts a search, each file starts an upload, each click starts a refund. When each value becomes an observable, you have an observable *of observables*. A **flattening operator** decides how to run those inner jobs.

All four answer one question:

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

Everyday examples:

- `switchMap` is changing the TV channel. You stop caring about the old one.
- `concatMap` is a shop with one checkout line.
- `mergeMap` is opening more checkout lines.
- `exhaustMap` is a lift door: while the lift moves, pressing the button again does nothing.

#### `switchMap`: search

When a new search term arrives, `switchMap` **unsubscribes from the previous inner observable** and subscribes to the new one. With `HttpClient`, unsubscribing **cancels the request** (the default fetch backend in v22 uses an `AbortController` inside). So an old answer can never arrive after a new one.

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

A seller drops 30 product photos onto the Admin upload box. Uploading one at a time is slow. Uploading all 30 at once fills the seller's internet connection and hits the API's rate limit (maximum requests allowed).

`mergeMap` runs inner jobs **in parallel** (at the same time), and its second argument sets the maximum number at once.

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

Results arrive in the order the jobs **finish**, not the order they started. That is fine for uploads, and wrong for anything where order matters.

#### `concatMap`: ordered saves

Divya is editing a product: price, then description, then stock. Each edit is saved with a `PATCH`. The saves must reach the server **in order**, and none may be lost. `concatMap` puts the inner jobs in a **queue** and runs them one at a time.

```text
edits             --1--2-3--------------
concatMap saves     111111222222333333

1, 2, 3: in order, none lost
```

```ts
edits$.pipe(concatMap((patch) => this.#http.patch(url(patch), patch.changes)));
```

The cost: if saves are slow and edits are fast, the queue grows. Save when the user leaves the field, not on every key press. Or combine waiting changes before you add them to the queue.

> **Small test:** The cart's quantity buttons send a `PATCH` on every tap of **+**. A shopper taps five times quickly. Which flattening operator should you use, and what should each `PATCH` contain?

<details><summary>Answer</summary>

`concatMap`, so the writes arrive in order and none is cancelled. Each `PATCH` should send the **full** quantity (`{ quantity: 4 }`), never a change (`+1`). Then a retried or repeated request cannot count twice. It is even better to wait for a pause in tapping and send one `PATCH` with the full quantity.

</details>

#### `exhaustMap`: Refund, login and submit

While an inner job is running, `exhaustMap` **ignores** new values completely. Use it for "do this once, and ignore the extra worried clicks".

```text
clicks            --c-c-c---------------c---------
exhaustMap          RRRRRRRRRR          RRRRRRRRRR
                      ^ ^  ignored: a refund is in flight
```

```ts
clicks$.pipe(exhaustMap(() => this.#api.refund(request, idempotencyKey)));
```

Look at the last click. It arrives *after* the first refund finished, so it starts a second one. `exhaustMap` protects against double-clicks, not against a second click a minute later.

So the production version also disables the button after the refund is done. It also sends an **idempotency key**, so the server can recognise a repeat. The frontend makes double refunds *unlikely*.

Only the server can make them *impossible*. (The backend side of this story is in [Messaging Chapter 2](#messaging-delivery).)

> **Limits:** a flattening operator manages jobs inside **one subscription**. Two browser tabs, two components, or two subscribers to the same unshared pipeline each get their own `exhaustMap`. Each one will send its own refund. That is why the production code uses `share()` on the refund pipeline.

**Special cases:**

- **A `concatMap` inner job that never finishes** blocks the queue for ever. Every later job waits behind it. Give inner jobs a `timeout`, or use `take(1)` when only one value matters.
- **`mergeMap` with no limit** and 500 items at once opens 500 requests at once. Always pass the limit argument when a user controls the number of items.
- **`exhaustMap` drops values permanently.** If the ignored click had different data (a different amount), that data is lost, not saved for later. Use it only for real repeats.

### When `switchMap` loses data

`switchMap` is so nice for search that people use it everywhere. For **writes** it is dangerous, because **cancelling only happens in the browser**. HTTP has no "undo". When `switchMap` cancels a `POST`, `PUT` or `PATCH` that is in flight, one of two things has happened:

| When the cancel lands | On the server | In the UI |
|---|---|---|
| Before the request left the browser | Nothing happened | The edit is silently **lost** |
| After the server received it | The write **happened** | No response, so the UI may think it failed |

You cannot know which. This is autosave with `switchMap`:

**The everyday example:** you post a letter, then phone the post office to cancel it. Maybe they catch it, or maybe it is already in the delivery van. Either way, you no longer know if it will arrive, and neither does the person waiting for a reply.

```text
edits             --1--2-3--------------
switchMap save 1    111X                  (a)
switchMap save 2       22X                (b)
switchMap save 3         333333           (c)

(a), (b) cancelled: did it reach the server?
(c) the only save you know finished
```

If each `PATCH` changes different fields, the price change may simply disappear. For example, Divya changes a price and then a description. The next day, the new description is there. So is the old price. With `POST`, you may get a duplicate *or* a missing record. Even a `PUT` with the full document is not safe: a "cancelled" request can still be processed **after** the newer one.

> **Key idea:** The rule is short: **use `switchMap` for reads, never for writes.** For writes, use `concatMap` when order matters. Use `exhaustMap` to ignore repeats. Use `mergeMap` for separate jobs in parallel.

> **Limits:** "never for writes" includes writes hidden inside reads. A `GET` that marks a notification as read, or reserves stock for ten minutes, changes something on the server. Cancelling it causes the same problem. Decide by what the server does, not by the HTTP method name.

### Where to catch errors

Remember the belt rule: after `error`, nothing else ever arrives. If the error reaches the **outer** stream, that stream is **dead**. This is the common bug "search works until the first 500 error, then never again". For example, one search for "lamp" fails. Then the shopper types "kettle", and nothing happens at all.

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

**The everyday example:** electrical fuses in a house. With one main fuse, a broken kettle leaves the whole house dark. With one fuse for each circuit, only the kitchen power goes off and the lights stay on. `catchError` inside the inner observable is like a fuse for each search.

Put error handling **as close to the failing job as possible**. Turn the failure into a **value** (an error state) that the screen can show.

**Special cases:**

- **`catchError(() => EMPTY)` after a `startWith('loading')`** leaves the screen on "loading" for ever. The loading state was sent, and nothing replaces it. Turn the failure into a "failed" value instead.
- **Errors thrown in `map`** are errors too. A response that fails the check in `parseSearchResponse` reaches the same `catchError`. That is what you want, as long as the catch is inside.

> **Small test:** after a code change, the search box sometimes shows "Searching…" for ever after a short server problem. The inner pipe is `search(q).pipe(map(toDone), catchError(() => EMPTY), startWith(loading(q)))`. What is wrong?

<details><summary>Answer</summary>

`startWith` sends "loading" first. When the request fails, `catchError(() => EMPTY)` ends the inner observable without sending anything else. So "loading" is the last state the screen ever gets for that term. Return `of({ kind: 'failed', q })` instead of `EMPTY`.

</details>

### Retry with exponential backoff and jitter

Some failures are worth a second try: a lost connection (status 0), "too many requests" (429), or a short gateway problem (502, 503, 504). For example, Radha's phone loses its connection for a second, and the next try works. RxJS's `retry` accepts a settings object:

```ts
retry({
  count: 3,                                   // give up after 3 retries
  delay: (error, attempt) =>
    isRetryable(error) ? backoff(attempt) : throwError(() => error),
  resetOnSuccess: true,                       // a success resets the attempt counter
});
```

Two ideas make retries safe:

- **Exponential backoff.** Wait longer after each failure (0.5 s, 1 s, 2 s, 4 s...), so a server under pressure can recover.
- **Jitter.** Choose a *random* delay up to that limit. If not, 5,000 browsers that failed together try again together. These waves of requests bring the server down again.

And two rules make them correct:

- **Retry only idempotent requests** (safe to repeat: GETs, or writes with an idempotency key). Retrying a plain `POST /api/refunds` creates a double refund.
- **Retry in only one layer.** If the interceptor, the service and the component each retry three times, one click becomes 64 requests. [Chapter 9](#ng-http) puts the shared retry rule in an interceptor. [System Design: Resilience](#sd-resilience) explains the maths.

`retry` goes **inside** the inner observable, **before** `catchError`. Then it retries one request, not the whole outer stream.

**A worked example: why jitter matters.** At 14:00 the search API has a short failure. 5,000 open Storefront tabs get a 503 in the same second.

- Without jitter, all 5,000 retry exactly 0.5 s later, then all again at 1 s. These are three waves at the same moment, which hit the recovering API like the first failure.
- With full jitter, the first retry is spread randomly over 0 to 500 ms. That is about 10 requests each millisecond instead of 5,000 at once. The waves become a small, steady flow.

(Illustrative numbers; [System Design](#sd-resilience/h-how-bad-is-a-retry-storm) does the full maths.)

> **Limits:** retries help with short failures, not long outages. During a real outage, they multiply the load by the number of retries. That is why the number is small, the waits grow, and the rule lives in one layer ([Chapter 9](#ng-http)).

**Special cases:**

- **429 with `Retry-After`.** The server is telling you exactly when to come back. `backoff` ignores this header. A production rule should wait at least that long.
- **Retrying a failed request also sends its body again.** That is fine for JSON. For a `FormData` upload built from a stream, check that the body can be sent twice.

### The everyday operators

"Do I have to know all of these by heart?" Rohan asks.

"No," Pooja says. "Know the question. Do I want to wait, to drop, to combine or to collect? Then look up the name."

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

> **Watch out!** `combineLatest` over two streams made from the same source sends **twice** for one change. The first one mixes a new value with an old one. That is the "glitch" from [Chapter 5](#ng-signals). For calculated *state*, `computed` has no glitches. Use `combineLatest` only for streams that are really separate.

**Special cases:**

- **`forkJoin` with a source that ends with no value** ends without sending anything: no result, no error, nothing.
- **`combineLatest` waits for every source to send once.** One source that has not sent yet stops every combination.
- **`withLatestFrom` drops source values** that arrive before the other stream has sent at least one value.

> **Small test:** the Admin order page loads with `forkJoin({ order, customer, refunds })`. Someone "improves" `getRefunds` with `filter((list) => list.length > 0)`. Now some order pages never finish loading. Which ones, and why?

<details><summary>Answer</summary>

Orders with no refunds. `filter` removes the empty list, so `getRefunds` ends without sending a value. Then `forkJoin` ends without ever sending a result, and the page waits for ever. Keep the empty list. "No refunds" is a valid answer.

</details>

### Memory leaks: how a subscription keeps a dead component alive

Why did 91 `CarrierPanel`s stay in memory? Because a subscription is a **chain of references** (one object holding another):

```mermaid
flowchart LR
  FEED["LiveOrderFeed<br/>lives for the whole session"] --> SUBS["Its list of subscribers"]
  SUBS --> CB["Your subscribe callback"]
  CB --> COMP["Destroyed CarrierPanel<br/>reached through this"]
  COMP --> DOM["Its detached DOM nodes"]
  COMP --> DATA["Its arrays of orders"]
  TUD["takeUntilDestroyed"] -.->|"unsubscribes on destroy<br/>and breaks the chain"| SUBS
```

**The everyday example:** a library card that never expires. While a former employee's card is still on file, the library keeps their reserved books on a shelf. The employee left months ago, and the books are still reserved. Unsubscribing is giving the card back.

"Angular removed the panel," Rohan says. "So who still wants it?"

"Follow the chain," Pooja says. "The feed service lives as long as the browser tab, and it holds its subscribers. Each subscriber holds your callback. The callback uses `this`, so it holds the component. And the component holds its DOM and data."

The garbage collector (the automatic memory cleaner) cannot free anything that something still points to. A **detached DOM node** is exactly that: not on the page, but JavaScript still points to it.

`HttpClient` calls finish after one answer, so they free themselves. **Endless** sources never finish, so they leak unless you unsubscribe: WebSockets, `interval`, router events, `Subject`s in long-living services, and DOM events through `fromEvent`.

**A worked example: what 9,000 zombies cost.** Each zombie handled four feed messages a second. So by noon, Pankaj's tab ran about 36,000 callbacks a second for components that nobody could see. It also held 91 copies of `CarrierPanel` and their detached DOM: 410,000 DOM nodes at the end. The fix was one line for each subscription.

> **Limits:** a subscription without cleanup is only a leak if the source lives longer than the subscriber. An HTTP call that finishes frees itself. So does a stream from a component's own `Subject` that is destroyed with the component. Search for leaks among sources that live long: root services, WebSockets, timers and global DOM events.

#### Finding leaks in Chrome DevTools

The names of the panels change a little between Chrome versions, but the method stays the same:

1. **Watch the trend.** In the **Performance monitor**, watch *JS heap size*, *DOM nodes* and *JS event listeners* while you repeat one action 20 times. If the numbers go up like stairs and never come down, you have a leak.
2. **Take two heap snapshots.** In the **Memory** panel, take a snapshot. Repeat the action 10 times, force garbage collection (the bin icon), and take a second one.
3. **Compare.** Choose the **Comparison** view and sort by the change in count. Look for your component classes (use a development build, because production builds shorten class names).
4. **Look for detached nodes.** Type `Detached` in the class filter to list DOM nodes that are off the page but still alive.
5. **Read the retainers.** Select a leaked instance. The **Retainers** panel shows what keeps it alive. For Pankaj's bug it showed, roughly: `CarrierPanel`, a subscriber's callback, the subject's list of observers, `LiveOrderFeed`. That chain is your proof, and your fix.

> **Try this yourself:** Add `fromEvent(window, 'resize').subscribe(...)` with no cleanup to a component that you can open and close. Open and close it 20 times, compare two snapshots, and find the leaked instances. Then add `takeUntilDestroyed()` and watch them disappear.

### Cleaning up: `takeUntilDestroyed`, `DestroyRef` and the `async` pipe

**`takeUntilDestroyed()`** (from `@angular/core/rxjs-interop`) ends the stream when the component, directive, service or injector around it is destroyed.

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

- In a constructor or field starting value, call it with no argument.
- Anywhere else (a click handler, `ngOnInit`), **pass a `DestroyRef`**. Without one, it throws an injection context error.
- **Put it last** in the `pipe`. If a `switchMap` comes *after* it, the inner subscription that `switchMap` creates is not covered. It can keep running after destroy.

**`DestroyRef`** is the general "tell me when this is destroyed" tool. Inject it and call `onDestroy(callback)` to clean up timers, third-party widgets or anything else.

**The `async` pipe** subscribes with the view and unsubscribes when the view is destroyed. It also calls `markForCheck` on each value (which also starts change detection in zoneless apps). It is still fine to use.

But `toSignal` is usually easier to read in new code, because the value becomes a signal that you can use in `computed`.

> **Old vs new:** The old pattern was a `destroy$ = new Subject<void>()`, `takeUntil(this.destroy$)` on every stream, and an `ngOnDestroy` that calls `next()` and `complete()`. If you forgot one step, you had a leak. `takeUntilDestroyed()` is one line.

**Special cases:**

- **In a root service, `takeUntilDestroyed()` only runs when the whole app is destroyed.** In a browser, that never happens. Limit long-running streams to a route provider, as `LiveOrderFeed` does, or unsubscribe yourself.
- **Streams that finish by themselves** do not need it, but it does no harm. One rule for all streams is easier to check automatically than a decision each time.

> **Small test:** Rohan moves the feed subscription from the constructor into `ngOnInit` and keeps `.pipe(takeUntilDestroyed())` with no argument. What happens?

<details><summary>Answer</summary>

It throws `NG0203` as soon as the component starts. `ngOnInit` is not an injection context, so `takeUntilDestroyed()` cannot find a `DestroyRef` by itself. Move the subscription back to the constructor or a field starting value. Or inject `DestroyRef` in a field and pass it in.

</details>

### Interop, part 1: `toSignal`

`toSignal(obs$)` subscribes to an observable and gives its latest value as a signal. This is how RxJS results reach templates and `computed`s.

```ts
protected readonly lastMessage = toSignal(this.#feed.messages$, { initialValue: null });
```

What you need to know:

- **It subscribes immediately**, when `toSignal` is called, not when the signal is first read. A signal must always be able to answer "what is your value?" at once, so it cannot wait. So `toSignal(this.http.get(...))` sends the request as soon as the component is created, even if the template never reads it.
- **It needs an injection context** (or an `injector` option), because it unsubscribes automatically when that context is destroyed. Pass `manualCleanup: true` only if the observable finishes by itself.
- **Without `initialValue`, the type includes `undefined`**, because there is no value until the first one arrives: `Signal<Order | undefined>`.
- **`requireSync: true`** tells Angular that the observable sends a value at once on subscribe (a `BehaviorSubject`, for example). The type no longer includes `undefined`, and Angular throws an error if no value comes at once.
- **One call, one subscription.** Two `toSignal` calls on a cold HTTP observable send two requests. Never call `toSignal` inside a method, getter or `computed`, because it creates a new subscription every time.
- **Errors are thrown again when the signal is read.** Catch them inside the pipe first and turn them into values.

> **Limits:** `toSignal` keeps only the **latest** value. It is right for state ("the last message", "the current results"). It is wrong for events where every value matters: two feed messages in the same moment may reach the template as one. Handle those in the stream, then share the result.

### Interop, part 2: `toObservable` and `outputFromObservable`

`toObservable(signal)` goes the other way. It gives you an observable of a signal's values, so you can use time-based operators on it. It is built on an `effect`, which has two results:

```text
// three writes in one task
query.set('h'); query.set('he'); query.set('hea');

// toObservable(query) emits once, when its effect runs
'hea'
```

- Values are sent **later**, when the effect runs, not at the moment of `set()`.
- Several writes at the same moment become **one value**, the latest one. That is exactly what you want for search input. It is *not* what you want if every value in between matters. Use a `Subject` for those.

`outputFromObservable(obs$)` declares a component **output** that comes from an observable. So a stream becomes an event that the parent handles with `(refunded)="..."`, and Angular manages the subscription. `outputToObservable()` does the reverse. Both are in `@angular/core/rxjs-interop`.

### Async signals: `resource`, `httpResource` and `rxResource`

Search is a **read that depends on state**. You could go signal, then observable, then `switchMap`, then signal again. It works, but it is a lot of connecting code. Angular's **asynchronous signals** (stable in v22) say it directly: a signal whose value is loaded, and loaded again when its parameters change.

**The everyday example:** a parcel tracking page. You type the parcel number (the parameters), and the page shows "in transit", "delivered" or "problem with delivery". Type a different number, and it forgets the old parcel and tracks the new one.

And like that page, a resource only reads. You can't move a parcel by looking at it. You change data through a method on a service.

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

- `params` works like a `computed`. When it changes, the previous load is **cancelled** through `abortSignal` and a new one starts. This is the `switchMap` behaviour, built in.
- If `params` returns `undefined`, the resource stays **idle** (waiting) and does not load.
- `previous` tells the loader the previous status. This is useful to "keep showing old data while loading new data".
- There is also a **`stream`** option for loaders that give several values over time. Treat it as shape only, and check the resource guide for your version.

You read it with signals: `value()`, `hasValue()`, `error()`, `isLoading()` and `status()`, plus `reload()`. You can also `set()` or `update()` the value in the browser.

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

> **Watch out!** In the **error** state, reading `value()` **throws an error**. In templates, check `@if (order.hasValue())` before you use `order.value()`.

You will use **`httpResource`** most often. It loads with `HttpClient`, so requests go through your **interceptors** (login, correlation IDs, retries from [Chapter 9](#ng-http)). The hand-written `fetch` above skips all of them, so use `httpResource` for your own API.

```ts
readonly product = httpResource(() => `/api/products/${this.slug()}`);
readonly hits = httpResource(
  () => (this.q().length < 2 ? undefined : { url: '/api/search', params: { q: this.q() } }),
  { parse: parseSearchResponse },          // validate the JSON; Zod or Valibot work here too
);
```

`httpResource.text()`, `.blob()` and `.arrayBuffer()` handle answers that are not JSON. Use it for **reads (GET)**, never for changes. A resource runs again when its parameters change, and you do not want a refund to be sent because a signal changed.

**`rxResource`** (from `@angular/core/rxjs-interop`) is the same idea, with a `stream` that returns an observable. Shape only; check the docs for your version:

> **Limits:** a resource cancels the **request**, not the server's work. It always loads again when its parameters change. That is ideal for "show the data for this product name in the URL", and dangerous for anything that changes data. It also holds only one value at a time. It is not a cache shared between components ([Chapter 10](#ng-state) covers caching of server data).

**Special cases:**

- **Parameters that change on every key press** start and cancel a load for every key press. Debounce the signal first, as `ProductSearchResource` does.
- **A local `set()`** puts the resource in the `local` state. The next parameter change or `reload()` replaces it with server data. Do not use it to hold edits for a long time.

```ts
readonly refunds = rxResource({
  params: () => this.orderId(),
  stream: ({ params: id }) => this.#refundApi.listFor(id),
});
```

### Streaming an answer word by word

An AI helper can take several seconds to write a full answer. If the page waits for the whole text, it looks broken. So the server sends the answer in small pieces, and the page shows each piece as it arrives. This is **streaming**.

**An everyday example:** a friend reading you a long letter on the phone reads it sentence by sentence. You don't wait in silence until they've finished reading it to themselves.

This is how it works:

1. The browser sends one request.
2. The server keeps the response open and writes pieces of text into it.
3. The page reads the pieces from `response.body`, which is a **stream** (data that arrives over time).
4. A signal holds the text so far. Each new piece updates the signal, and only the text on screen changes.

`resource()` has a `stream` option for this. It takes the place of `loader` when one request gives many values. Imagine QuickCart adds a helper that answers questions about a product.

```ts
// Shape only: check the current docs. The server sends plain text in pieces.
readonly question = signal<string | undefined>(undefined);

readonly answer = resource({
  params: () => this.question(),
  stream: async ({ params, abortSignal }) => {
    const text = signal<{ value: string } | { error: Error }>({ value: '' });
    const res = await fetch('/api/ask', {
      method: 'POST', body: params, signal: abortSignal,
    });
    if (!res.ok || !res.body) throw new Error(`Ask failed: ${res.status}`);

    (async () => {
      let soFar = '';
      for await (const piece of res.body!.pipeThrough(new TextDecoderStream())) {
        text.set({ value: (soFar += piece) });
      }
    })().catch((error) => text.set({ error }));

    return text;
  },
});
```

The loop runs on its own, so the function can return the signal at once. A new question cancels the old request through `abortSignal`. So a late answer can't overwrite a newer one. Check that your target browsers can loop over a stream with `for await`; if not, use `getReader()`.

A raw `fetch` skips your `HttpClient` interceptors. So add the sign-in header and correlation id yourself, or send the request through a BFF with a cookie.

**Use streaming** for long text that people read as it grows. For one product or one price, use `httpResource`. For many messages in both directions, use a WebSocket.

**The mistakes people make** are three. They put the model's text into `innerHTML`, although it's untrusted input. They forget a "Stop" button. And they test only on localhost, so they miss a proxy that **buffers** (holds back) the pieces until the end. A screen reader also needs care: announce the finished answer, not every piece.

### The rule: signals for state, observables for events over time

"Pankaj's filters change all the time," Rohan says. "So they're a stream?"

"Ask if there's a value *right now*," Pooja says. "The filters have one. A key press doesn't. It happens, and it's gone."

| It's... | Use | QuickCart example |
|---|---|---|
| A value with a "current" state | `signal`, `computed`, `linkedSignal` | Cart count, filters, selected order |
| Server data for the current parameters | `httpResource`, `resource`, `rxResource` | Product page, order details, search results |
| Events where **timing** matters | RxJS | Debounced keystrokes, WebSocket messages, retries, drags |
| A command that **writes** | A method returning an observable, plus `exhaustMap` or `concatMap` | Refund, autosave, bulk upload |

Cross between the two **on purpose**: use `toObservable` when a signal needs a time-based operator, and `toSignal` when the result of a stream becomes state. For example, the search term is a signal. It becomes a stream for the pause of 300 ms, and then a signal again. Code that goes signal, observable, signal, observable works against itself.

> **Small test:** put each of these four in one group (signal, resource, RxJS or command). The four are: the cart count in the header; the live order feed; the **Refund** button; the product details for the name in the URL.

<details><summary>Answer</summary>

- Cart count: a `signal` (state).
- Live order feed: RxJS (events over time, with reconnects), with `toSignal` for what the template shows.
- Refund: a command, which is a method that returns an observable behind `exhaustMap`, plus an idempotency key.
- Product details: `httpResource` that uses the name from the URL.

</details>

## Modern vs legacy, and the trade-offs

In each table, read the column "When NOT to use" first. That's where data gets lost.

### The flattening operators

| Operator | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `switchMap` | Only the latest matters | Search, suggestions while typing, reads based on the URL | **Any write** | Cancels old work; no races | Silently drops work in progress |
| `mergeMap` | Separate jobs in parallel | Uploads, many reads at once | Work where order matters | Fast; can set a maximum | Results in finish order; no limit unless you set one |
| `concatMap` | Order matters | Autosave, ordered writes | Long jobs with fast input | Ordered, nothing lost | The queue can grow; one slow job blocks the rest |
| `exhaustMap` | Ignore repeats while busy | Refund, login, submit | When the latest input matters | Stops double submits | Ignored inputs are lost for good |

### Cleanup, interop and async data

| Tool | Why | When NOT to use | Pros | Cons |
|---|---|---|---|---|
| `takeUntilDestroyed` | Ends a subscription with a lifetime | Streams that finish anyway (it still does no harm) | One line, nothing to track | Must be last; needs a `DestroyRef` outside injection contexts |
| `async` pipe | Template-only subscription | When you need the value in TypeScript | Automatic cleanup and `markForCheck` | Values live only in the template |
| `toSignal` | Stream result becomes state | Inside methods or `computed` | Works with `computed`, templates and OnPush | Subscribes eagerly; errors rethrown on read |
| `toObservable` | Time operators on a signal | When every value in between matters | Connects cleanly to RxJS | Asynchronous; combines values |
| `httpResource` | Reads that you describe once | POST, PUT, PATCH, DELETE | Cancels old loads; status signals; interceptors | Reads only; less control than plain RxJS |

### Legacy Angular vs modern Angular

| Job | Legacy | Modern |
|---|---|---|
| Unsubscribe on destroy | `destroy$` subject plus `takeUntil` plus `ngOnDestroy` | `takeUntilDestroyed()` |
| Show a stream in a template | `async` pipe, often several on one observable | `toSignal` once, read it anywhere |
| State in a service | `BehaviorSubject` plus `.next()` | `signal` plus `asReadonly()` |
| Load data when an input changes | `ngOnChanges` plus `switchMap` plus manual subscribe | `httpResource(() => url(this.id()))` |
| Nested requests | `subscribe` inside `subscribe` | One stream with a flattening operator |

### Other frameworks

React has no built-in streams. It handles races with an `AbortController` in `useEffect`, or with a library for server data such as TanStack Query, which does a similar job to `httpResource`. Vue's `watch` gives an `onCleanup` callback to stop old work. Solid's `createResource` is similar to `resource`. Svelte's store rules accept RxJS-style observables on purpose.

### How to choose

1. **Is it state?** Signals. **Is it server data for the current state?** `httpResource`.
2. **Does timing matter?** Use RxJS, and choose the flattening operator with the flowchart above.
3. **Is it a write?** Never `switchMap`. Add an idempotency key if a repeat would hurt.
4. **Does it never finish?** It needs `takeUntilDestroyed`, or a `toSignal` that cleans up for you.

## The production code

Here are the three fixes in complete files: search, refunds and the helpers around them.

> [!IMPORTANT]
> A write that causes harm when repeated, such as a refund, needs protection against a second click.

The code is Angular 22 with strict types. File names follow the CLI's style from v20 (`product-search.ts`); older projects use `product-search.component.ts`. HTTP uses the default fetch backend, so `app.config.ts` has no `withFetch()`.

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

Debouncing (waiting for a pause) is about *time*, so it stays in RxJS. Loading is about *state*, so it moves to `httpResource`, which cancels the old request for us.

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

> **Watch out!** Look at that `share()`. `toSignal` subscribes to `#results$`, and so does the parent's `(refunded)` listener. Without `share()`, each subscriber gets its **own** `exhaustMap` pipeline, and one click sends **two** refunds. A tidy code change would bring back the first bug.

This is Friday's refund again, with the new button and the slow Wi-Fi:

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

After a reconnect, the server first sends a fresh `snapshot` (the full current data), so nothing from the gap is lost. `retry` has no `count`: a live feed should keep trying, with the wait limited to 30 seconds.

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
      .messages$.pipe(takeUntilDestroyed())         // the fix for Pankaj's six-hour crash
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

Retrying an image `POST` is acceptable here, because the API stores images by a hash of their content (a fingerprint), so a repeat changes nothing. Check that this is true for *your* API before you copy the line.

To show upload progress in bytes, you need the XHR backend, which v22 lets you choose with `withXhr()` (shape only; check the HTTP guide).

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

"Which line is for my double refund?" Anjali asks.

"The second one," you say. "The sixth is for Pankaj, and the first is for the headboard."

- [ ] **Reads** use `switchMap` or `httpResource`. **Writes** never use `switchMap`.
- [ ] Every write that would cause harm if repeated (refunds, payments, orders) sends an **idempotency key**. Its button is disabled while waiting and after success.
- [ ] Pipelines with several subscribers and side effects use **`share()`**. `shareReplay` always uses `{ bufferSize: 1, refCount: true }`.
- [ ] `catchError` and `retry` are **inside** the inner observable. Failures become **values** that the screen shows.
- [ ] Retry only **idempotent** requests and only **temporary** error statuses, with backoff and jitter, in **one layer**.
- [ ] Every subscription that never finishes has **`takeUntilDestroyed`** (last in the pipe, with a `DestroyRef` outside injection contexts), or is a `toSignal` or `async` pipe.
- [ ] `toSignal` is called once, in a field or constructor, never in methods, getters or `computed`s.
- [ ] `httpResource` is used for GETs only. Values are read after checking **`hasValue()`**, and answers are checked with `parse`.
- [ ] Query parameters are passed in `params`, never joined as strings.
- [ ] Parallel work has a **maximum number** (`mergeMap(fn, 3)`).
- [ ] WebSockets use cookie login through the BFF (no token in the URL), heartbeats (regular "still alive" messages), and a new snapshot after reconnecting.
- [ ] A long-run test (switch screens 200 times, compare heap snapshots) runs before each Admin release.

## War stories

In both stories, everybody has already left the room, and something keeps running.

> **Production war story:** *The socket that lived longer than Admin.* After the leak fix, Suresh saw a problem with the live feed servers. They held about twice as many connections as there were Admin users. Someone had added `shareReplay(1)` to the feed "so new widgets get the last message". The short form keeps `refCount` off. So the socket stayed open after every widget unsubscribed. It stayed open even after the user had left Admin for the Storefront preview. The fix was to change to `share()` (the feed sends a fresh snapshot anyway). This halved the number of connections in one night.

> **Production war story:** *`takeUntil` in the wrong place.* An older Admin screen had `takeUntil(this.destroy$)` *before* a `switchMap` to a polling `interval` (asking again every few seconds). Destroying the component ended the outer stream. But the inner interval, created after the `takeUntil`, kept asking the stock API every 5 seconds for the rest of the session. A lint rule (automatic code check) now enforces "`takeUntil` and `takeUntilDestroyed` go last".

## Interview corner

Practise explaining each operator with one example. That is what interviewers listen for.

**Q: Explain the difference between `switchMap`, `mergeMap`, `concatMap` and `exhaustMap`.**
The difference is what happens when a new value arrives while the previous inner observable is running. `switchMap` cancels it (search). `mergeMap` runs both, with an optional limit (uploads). `concatMap` puts the new one in a queue (autosave). `exhaustMap` ignores the new one (refund, login). Practise more in [Interview bank · Tier 2](#ng-interview-tier2).

**Q: Why is `switchMap` dangerous for a `PUT` request?**
Cancelling only stops the *browser* from listening. The server may never have received the request, or may have already processed it, and you cannot know which. Use `concatMap` for ordered writes and `exhaustMap` for submit buttons, with idempotency keys on the server.

**Q: Your search box stops working after the first server error. Why, and how do you fix it?**
The `catchError` is on the outer stream, so one error ends the whole stream. Move `catchError` (and `retry`) inside the inner observable. Turn the failure into an error *state* that the template can show. See [Tier 1](#ng-interview-tier1).

**Q: How do you find and fix a memory leak in an Angular app?**
Repeat an action and watch heap size and DOM nodes in the Performance monitor. Compare two heap snapshots. Filter for detached nodes and leaked component classes, and read the retainer chain. The usual cause is a subscription that never finishes. Fix it with `takeUntilDestroyed` (last in the pipe), `toSignal` or the `async` pipe. Practise it in [Live coding, debugging and frontend system design](#ng-interview-practical).

**Q: When would you use `httpResource` instead of `HttpClient` with RxJS?**
Use it for reads that depend on signal state (a product by its URL name, results for a search). It cancels old loads. You get status signals and interceptors with no extra code. Keep `HttpClient` with RxJS for writes. Keep it for combining steps (polling, `forkJoin`, your own retries) and for work driven by events. The architecture side is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. A new search term arrives while the previous search is still running. Which operator, and what happens to the old request?

<details><summary>Answer</summary>

`switchMap`. It unsubscribes from the old inner observable, and `HttpClient` cancels that request. So an old answer can never replace a new one.

</details>

2. Why is `switchMap` wrong for autosave?

<details><summary>Answer</summary>

Cancelling a write does not undo it. A cancelled `PATCH` may or may not have reached the server, so edits can disappear or arrive in the wrong order. Use `concatMap`.

</details>

3. The search box dies after the first 500 error. Where is the `catchError`, and where should it be?

<details><summary>Answer</summary>

It is on the outer stream, where one error ends everything. Move it (and `retry`) inside the inner observable, and turn the failure into a "failed" state.

</details>

4. What does `shareReplay(1)` do differently from `shareReplay({ bufferSize: 1, refCount: true })`?

<details><summary>Answer</summary>

The short form keeps `refCount` off, so the source subscription stays alive after every subscriber leaves. On a WebSocket or timer, that is a leak for as long as the tab is open.

</details>

5. `exhaustMap` is on the **Refund** button. Why does Anjali still insist on an idempotency key?

<details><summary>Answer</summary>

`exhaustMap` only ignores clicks while a refund is in flight in this one component. The request can still be sent again: by a click after a lost answer, from a second tab, or by a retry in the network layer. Only the server, which recognises the key, can make a second refund impossible.

</details>

6. Pankaj's tab grows by hundreds of megabytes an hour. Which sources do you suspect first, and what is the one-line fix?

<details><summary>Answer</summary>

Long-living sources that never finish: the WebSocket feed, timers, router events and global DOM events, subscribed from components that come and go. Add `takeUntilDestroyed()` as the last operator, or read the stream through `toSignal` or the `async` pipe.

</details>

## Key takeaways

1. **Observables are about time; signals are about now.** Use signals for state, observables for events over time, and resources for server data that depends on state.
2. **The four flattening operators answer one question**: a new value arrives while the old job is running. Cancel (`switchMap`), run in parallel (`mergeMap`), queue (`concatMap`) or ignore (`exhaustMap`)?
3. **`switchMap` is for reads only.** Cancelling a write does not undo it.
4. **Catch and retry inside the inner observable.** Turn failures into values. Retry only idempotent requests, with backoff and jitter, in one layer.
5. **Streams that never finish leak** unless you unsubscribe. `takeUntilDestroyed` goes last. Outside an injection context, pass a `DestroyRef`.
6. **`toSignal` subscribes immediately**, once for each call. `toObservable` is asynchronous and combines values.
7. **`resource`, `httpResource` and `rxResource` are stable in v22.** Check `hasValue()` before `value()`, and use `httpResource` only for GETs.
8. **The frontend makes double submits unlikely. Only an idempotency key makes them impossible.**

Next: the Admin and Storefront are still shipped as one bundle of 4.8 MB. A curious shopper can open `/admin/refunds` by typing the URL. And Divya is about to lose 40 minutes of edits to the Back button. Go to [Chapter 7: Routing, guards and lazy loading](#ng-routing).

## Next steps

- [Chapter 7 · Routing, guards and lazy loading](#ng-routing)
- [Chapter 9 · HTTP, interceptors and security](#ng-http)
- [Chapter 10 · State management architecture](#ng-state)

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
- MDN: [Using readable streams](https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams)
