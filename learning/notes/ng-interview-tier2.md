---
title: Interview bank · Tier 2, signals, RxJS, forms and performance
track: Angular
date: 2026-12-01
summary: Twenty-two intermediate-to-senior Angular questions on signals, RxJS, async resources, enterprise forms, interceptors, rendering and performance, each with a QuickCart answer, red flags and the hard follow-ups interviewers use to find the edges of your knowledge.
---

## In short

This is part 2 of the Angular interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "do you know where they **break**?" Every question here hides a well-known production failure: the search box that shows results for "head" after you typed "headphones", the admin tab that crashes after six hours, the refund sent twice, the 14 parallel token refreshes, the carousel that froze after an upgrade. Interviewers love these because a memorised definition never survives the second follow-up.

> **Aha!** A mid-level answer names the API. A senior answer names the API, **the way it fails**, the fix, and what the fix costs. Practise saying all four.

## How to use this tier

The scoring and the five-beat answer framework (clarify, mechanism, modern vs legacy, trade-offs and failure modes, proof) are explained in [Tier 1](#ng-interview-tier1). In this tier, interviewers lean harder on two of them:

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism under stress** | "When the second keystroke arrives, `switchMap` unsubscribes from the first inner observable, which aborts the HTTP request." |
| **Failure thinking** | You raise the edge case (the cancelled POST, the late 401, the unhydrated click) before they do. |

| Page | Questions | Level |
|---|---|---|
| [Tier 1](#ng-interview-tier1) | Q1–Q18 | Core Angular and TypeScript |
| **Tier 2 (this page)** | Q19–Q40 | Signals, RxJS, forms and performance |
| [Tier 3](#ng-interview-tier3) | Q41 onward | Principal and architect |
| [Practical](#ng-interview-practical) | Exercises | Live coding, debugging and frontend system design |

> **Try this yourself:** answer each follow-up out loud **before** reading its answer. Most of the follow-ups on this page come from real incidents in QuickCart's story, so if you can't answer one, the linked chapter tells you exactly how it happened.

---

## Signals in depth

### Q19. Signals or observables: what's the difference, and when do you use each?

**Short answer:** A **signal** is a value that changes over time: it always has a current value, you read it synchronously, and Angular tracks who reads it so it can update exactly those places. An **observable** is a stream of events over time: it may have no current value, it can be asynchronous and cancellable, and it has operators for time and concurrency (`debounceTime`, `switchMap`, `retry`). Use signals for **state** the UI renders, observables for **events and async workflows**, and the interop functions to cross between them.

**Full answer:**

In year 2, Gopal's live order dashboard in QuickCart Admin had 300 widgets, and every total lived in a getter that re-ran thousands of times. Moving that state to signals fixed rendering ([Chapter 5](#ng-signals)). But the live order **feed** stayed an observable, because it's a stream of events that needs batching and cancellation ([Chapter 6](#ng-rxjs)).

```ts
// order-board-store.ts
@Injectable({ providedIn: 'root' })
export class OrderBoardStore {
  private readonly feed = inject(OrderFeed); // Observable-based WebSocket client
  private readonly orders = signal<readonly Order[]>([]);

  readonly pendingCount = computed(() => this.orders().filter((o) => o.status === 'pending').length);

  constructor() {
    this.feed.events$
      .pipe(
        bufferTime(250),
        filter((batch) => batch.length > 0),
        takeUntilDestroyed(),
      )
      .subscribe((batch) => this.orders.update((list) => applyOrderEvents(list, batch)));
  }
}
```

RxJS handles time (batch the feed every 250 ms); the signal holds the result; `computed` derives from it.

| | Signal | Observable |
|---|---|---|
| Current value | Always | Only some (`BehaviorSubject`) |
| Read | Synchronous: `count()` | Subscribe |
| Evaluation | Lazy, memoised `computed` | Cold or hot, per subscriber |
| Same value twice | Ignored (`Object.is` equality) | Emitted twice |
| Time and concurrency | No | Rich operators |
| Cleanup | Automatic | You manage subscriptions |
| Glitch-free derived state | Yes | Not guaranteed (`combineLatest`) |

**What great candidates add:**
- Signals replace `BehaviorSubject`-as-state, not RxJS as a whole.
- Signals push "I'm dirty" notifications and **pull** values lazily, so an unread `computed` costs nothing.
- The bridge lives in `@angular/core/rxjs-interop`: `toSignal`, `toObservable`, `takeUntilDestroyed`, `rxResource`.

**Red flags:**
- "Signals replace RxJS."
- Wrapping every HTTP call in `toSignal` without thinking about when it subscribes (Q25).

**Follow-up:** *Why is a signal a poor fit for click events?*

**Answer:** A signal holds a value, not occurrences. If Ishita clicks "Add to cart" twice for the same product and you `set` the same payload twice, the second set is ignored by equality. And several synchronous sets collapse into the latest value before anyone reads. Events belong in outputs, event handlers or observables, where every occurrence counts.

**Follow-up:** *What does "glitch-free" mean, with an example?*

**Answer:** Say `subtotal` and `shipping` are both `computed` from `cart`, and `total` is `computed` from both. When `cart` changes, no reader ever sees a `total` made from the new subtotal and the old shipping. With two RxJS streams combined by `combineLatest`, an update to their common source can produce an intermediate emission with one new and one old value, which can briefly flash a wrong total.

**Follow-up:** *Are signals push or pull?*

**Answer:** Both. Writing a signal **pushes** a dirty notification to its dependents, but no values are recomputed. Values are **pulled** when someone reads them, and a `computed` recomputes only if one of its dependencies actually changed. That's why 300 widgets reading cheap signals cost far less than 300 getters.

---

### Q20. `computed`, `effect` or `linkedSignal`: how do you choose?

**Short answer:** `computed` derives **read-only** state from other signals; it's lazy and memoised. `linkedSignal` derives a **writable** value that **resets** when its source changes, for "a default the user can override". `effect` runs **side effects** against the outside world (storage, logging, a canvas, a third-party widget). The docs call effects "the last API you reach for": if you're copying one signal into another inside an effect, you wanted `computed` or `linkedSignal`.

**Full answer:**

Gopal's order board has a region filter and a selected order. When the filter changes, the selection should stay if the order is still visible and otherwise jump to the first visible order, but Gopal can still click a different one. That's derived **and** writable:

```ts
// order-board-selection.ts (QuickCart Admin is a client-only SPA)
@Injectable({ providedIn: 'root' })
export class OrderBoardSelection {
  private readonly store = inject(OrderBoardStore);
  readonly region = signal<Region>('eu');

  readonly visibleOrders = computed(() =>
    this.store.orders().filter((o) => o.region === this.region()),
  );

  readonly selectedOrderId = linkedSignal<readonly Order[], string | null>({
    source: this.visibleOrders,
    computation: (visible, previous) => {
      if (previous && visible.some((o) => o.id === previous.value)) {
        return previous.value;
      }
      return visible[0]?.id ?? null;
    },
  });

  constructor() {
    effect(() => localStorage.setItem('qc-admin-region', this.region()));
  }
}
```

`selectedOrderId.set('QC-20417')` works when Gopal clicks a row; a filter change recomputes it. The effect syncs to `localStorage`, a non-signal API, which is exactly its job.

Here's why the selection is a `linkedSignal` and not an effect, traced through one region change:

```mermaid
sequenceDiagram
  participant G as Gopal
  participant R as region signal
  participant V as Order board view
  participant S as Selection
  G->>R: Picks another region
  R->>V: Mark the view for refresh
  alt Selection reset by an effect
    V->>S: Read selectedOrderId
    S-->>V: The old order, no longer visible
    Note over V: One render with inconsistent state
    S->>S: The effect runs later and resets it
    S->>V: A second refresh
  else Selection is a linkedSignal
    V->>S: Read selectedOrderId
    S->>S: Source changed, recompute on read
    S-->>V: The kept order if still visible, else the first visible one
  end
```

| | `computed` | `linkedSignal` | `effect` |
|---|---|---|---|
| Returns | Read-only signal | Writable signal | `EffectRef` |
| Runs | Lazily when read | Lazily when read | Scheduled by Angular after changes |
| Purpose | Derived state | Derived default, user can override | Sync to the outside world |
| Anti-pattern | Side effects inside | Using it for plain derived state | Propagating state between signals |

**What great candidates add:**
- Effects run **asynchronously**, scheduled by Angular, not synchronously on `set`. Code that sets a signal and immediately expects the effect to have run is wrong.
- `afterRenderEffect` exists for effects that must read or write the DOM after rendering.
- Since v19 you may write signals inside effects without a special flag, but "may" is not "should".

**Red flags:**
- `effect(() => this.total.set(this.a() + this.b()))`.
- HTTP calls inside `computed`.

**Follow-up:** *Why not reset `selectedOrderId` with an effect when the filter changes?*

**Answer:** Between the filter changing and the effect running, there's a moment where the selection points at an order that isn't visible, and anything rendered in between sees inconsistent state. You also create ordering puzzles and possible loops. `linkedSignal` recomputes synchronously and glitch-free whenever someone reads it, so there's no in-between state.

**Follow-up:** *Can a `computed` write to another signal?*

**Answer:** No. Angular throws (NG0600) if you write to a signal inside a `computed`, because derivations must be pure. If you feel the need, you're describing a side effect (use an `effect` sparingly), or a writable derived value (use `linkedSignal`).

**Follow-up:** *Give three legitimate uses of `effect` in QuickCart.*

**Answer:** Persisting Gopal's filter to `localStorage`; sending a "cart changed" analytics event (with `untracked` around the call, Q21); and pushing new data into a third-party chart library on the Admin dashboard. All three move data **out** of Angular's signal graph into something that doesn't understand signals.

---

### Q21. What are the common `effect` pitfalls, and what does `untracked` do?

**Short answer:** An effect tracks **every** signal it reads during its run, including signals read deep inside functions it calls. `untracked(() => …)` runs code without tracking what it reads. The classic pitfalls are hidden dependencies, infinite loops (writing a signal the effect reads), conditional reads that silently drop dependencies, reads after `await` that aren't tracked, creating effects outside an injection context, and expecting effects to run synchronously.

**Full answer:**

In year 2, QuickCart Admin sent duplicate "cart changed" analytics events every time a session refreshed. The effect only meant to react to the cart count, but `analytics.track()` internally read the session's user signal and a consent signal, so the effect re-ran when either changed.

```ts
// cart-analytics.ts
constructor() {
  effect(() => {
    const count = this.cart.count(); // the only intended dependency
    untracked(() => this.analytics.track('cart_count_changed', { count }));
  });
}
```

The other pitfalls, with their fixes:

```ts
// 1. Conditional reads: while liveMode is false, ticker() is NOT a dependency.
effect(() => {
  if (!this.liveMode()) return;
  this.chart.push(this.ticker());
});
// Correct behaviour (it re-runs when liveMode flips), but surprising if you expected ticker to be tracked.

// 2. Reads after await are not tracked.
effect(async () => {
  const id = this.orderId(); // tracked
  const order = await this.api.fetchOrder(id);
  this.render(order, this.currency()); // NOT tracked: read after the await
});
// Fix: read every signal before the first await, or better, use a resource (Q26).

// 3. Cleanup for timers and subscriptions created inside the effect.
effect((onCleanup) => {
  const id = setInterval(() => this.poll(this.orderId()), 5000);
  onCleanup(() => clearInterval(id));
});
```

An effect that reads and writes the same signal re-triggers itself and can loop. Effects created in a constructor or field initializer are tied to that component's lifetime; elsewhere, pass `{ injector }` or keep the returned `EffectRef` and call `destroy()`. See [Chapter 5](#ng-signals).

**What great candidates add:**
- `untracked` is a deliberate statement ("I read this but don't depend on it"), so reviewers should see it as intent, not a hack.
- An effect's dependency set is **re-discovered on every run**, which is why conditional reads behave this way.
- Async work with cancellation belongs in `resource` or RxJS, not `async` effects.

**Red flags:**
- `async` effects that fetch data.
- Not knowing why an effect "runs too often".

**Follow-up:** *Is heavy use of `untracked` a code smell?*

**Answer:** A few uses are normal, typically around logging, analytics or calling services you don't own. If every effect needs it, the effects are probably doing work that belongs in event handlers or `computed`, and the code is fighting the reactive model rather than using it.

**Follow-up:** *Yash's test sets a signal and immediately asserts that `localStorage` was written. It fails. Why?*

**Answer:** Effects are scheduled, not run synchronously on `set`. In tests, flush them with `TestBed.tick()` (older code uses `TestBed.flushEffects()`, now deprecated), then assert. In app code, design so nothing depends on the exact moment an effect runs.

**Follow-up:** *What happens if an effect writes to a signal that a parent template has already rendered?*

**Answer:** Angular has to refresh that view again in the same cycle. Recent versions handle this by re-running the refresh for views marked by signals, rather than throwing, but each loop is wasted work, and a write chain that never settles ends in an error. It's another sign the value should be a `computed` or `linkedSignal`.

---

## RxJS that survives production

### Q22. Explain `switchMap`, `mergeMap`, `concatMap` and `exhaustMap`.

**Short answer:** All four map each outer value to an inner observable (usually an HTTP call) and flatten the results. They differ in what happens when a new value arrives **while the previous inner observable is still running**. `switchMap` cancels the old one. `mergeMap` runs them in parallel. `concatMap` queues the new one until the old one finishes. `exhaustMap` ignores the new one until the old one finishes.

**Full answer:**

Two QuickCart incidents from year 2 ([Chapter 6](#ng-rxjs)):

- **The search race.** The Storefront search used `mergeMap`. A shopper typed "head", paused, then typed "headphones". Both requests ran; the "head" query was slower and arrived **last**, so the results for "head" replaced the results for "headphones".
- **The double refund.** A support agent double-clicked **Refund** on Ishita's order QC-20417. Each click sent a POST. Pallavi was not amused.

```mermaid
flowchart TB
  Q["A new value arrives while<br/>the previous inner request is still running"]
  L["Only the latest answer matters?<br/>search, typeahead, route params"]
  O["Every request must finish, in order?<br/>autosave queue, sequential writes"]
  P["Every request must finish, any order?<br/>independent row actions"]
  I["Ignore new triggers until done?<br/>submit, pay, refund"]
  SW["switchMap<br/>cancel the old one"]
  CM["concatMap<br/>queue the new one"]
  MM["mergeMap<br/>run in parallel, cap concurrency"]
  EM["exhaustMap<br/>drop the new one"]
  Q --> L --> SW
  Q --> O --> CM
  Q --> P --> MM
  Q --> I --> EM
```

```ts
// product-search.ts
protected readonly query = signal('');

protected readonly results = toSignal(
  toObservable(this.query).pipe(
    debounceTime(250),
    map((q) => q.trim()),
    distinctUntilChanged(),
    filter((q) => q.length >= 2),
    switchMap((q) => this.catalog.search(q).pipe(catchError(() => of([])))),
  ),
  { initialValue: [] as readonly ProductHit[] },
);
```

```ts
// refund-button.ts
private readonly clicks = new Subject<void>();

constructor() {
  this.clicks
    .pipe(
      exhaustMap(() => this.payments.refund(this.orderId(), this.idempotencyKey)),
      takeUntilDestroyed(),
    )
    .subscribe((result) => this.done.emit(result));
}
```

Note the `catchError` **inside** the `switchMap`: if it were outside, one failed search would complete the whole stream and the search box would silently stop working.

| Operator | New value while busy | Use for | Danger |
|---|---|---|---|
| `switchMap` | Cancel the old inner | Search, route params, "latest wins" reads | Cancelling writes |
| `mergeMap` | Run both | Independent parallel work | Races, unbounded concurrency |
| `concatMap` | Queue | Ordered writes, autosave | Queues grow if the source is fast |
| `exhaustMap` | Ignore | Submit, login, pay, refund | Silently drops input |

**What great candidates add:**
- `mergeMap(fn, 4)` caps concurrency, so 500 bulk deletes don't open 500 connections.
- Client-side operators are UX; correctness for money needs **server-side idempotency keys**.
- Where the inner `catchError` goes decides whether one error kills the stream.

**Red flags:**
- `switchMap` for everything.
- Nested `subscribe` calls instead of a flattening operator.

**Follow-up:** *You switched a search autocomplete from mergeMap to switchMap. Why did that fix the race condition, and when would switchMap actually cause data loss in a save/POST request?*

**Answer:** With `mergeMap`, every inner request stayed alive, and whichever response arrived **last** won, regardless of which query was **newest**. `switchMap` unsubscribes from the previous inner observable the moment a new query arrives. For `HttpClient`, unsubscribing aborts the request, and even if the server answers anyway, that response is never delivered. So only the newest query can update the results: order of arrival no longer matters.

That same cancellation is dangerous for writes. Unsubscribing only stops the **browser listening**; it doesn't undo anything on the server. Imagine a cart-line editor that sends `POST /cart/lines` with `switchMap` for each "add" action. Ishita adds item A, then quickly item B. The add-A request is cancelled, and one of two bad things has happened:
1. The abort reached the server first, so item A was **never saved**, but the UI already showed it. That's data loss.
2. The server processed A anyway, but the client never saw the response. The UI and server now disagree.

`switchMap` is only safe for writes when each request carries the **complete** latest state and the server treats it as "replace with this" (an idempotent PUT of the full draft), so a cancelled earlier save is fully superseded. For deltas (add this, charge this, refund this), use `concatMap` to keep every write in order, or `exhaustMap` for submit-style buttons, plus an idempotency key on the server.

**Follow-up:** *Pallavi asks: "Does `exhaustMap` mean we can never refund twice?"*

**Answer:** No. It only protects one stream in one tab. Two tabs, a browser retry, a flaky proxy that replays the request, or two agents on the same order all bypass it. The guarantee must live on the server: Vivek's refund API accepts an **idempotency key** and returns the original result for a repeated key. The client generates the key once per refund intent and sends it on every attempt. `exhaustMap` plus a disabled button is good UX on top.

**Follow-up:** *Your autosave uses `concatMap`, and Radhika types fast on a slow network. What goes wrong, and what would you change?*

**Answer:** Every keystroke-triggered save queues behind the previous one, so the queue grows and saves land seconds late, all of them sending nearly identical data. Debounce first (`debounceTime(800)`), and since each save sends the **full** draft as an idempotent PUT, it's then reasonable to drop intermediate saves: an "in flight plus latest pending" pattern, or `switchMap` on that idempotent PUT. Show a "Saving…" and "Saved" status so Radhika trusts it.

---

### Q23. When do you use the different subjects, and how does `shareReplay` work?

**Short answer:** A `Subject` multicasts events to current subscribers and remembers nothing. A `BehaviorSubject` holds a current value and needs an initial one. A `ReplaySubject(n)` replays the last `n` values to late subscribers. An `AsyncSubject` emits only the last value, on completion. `shareReplay` shares **one** subscription to a source among many subscribers and replays recent values; use `shareReplay({ bufferSize: 1, refCount: true })` for anything long-lived.

**Full answer:**

In year 3, QuickCart's "god service" held 40 `BehaviorSubject`s, each with a public `next`, and any component could change any state ([Chapter 10](#ng-state)). The modern split is: **state in signals, events in subjects**, and subjects stay private.

```ts
// category-api.ts
@Injectable({ providedIn: 'root' })
export class CategoryApi {
  private readonly http = inject(HttpClient);

  // One HTTP call for the whole app session. It completes, so keeping it is intentional caching.
  readonly categories$ = this.http
    .get<readonly Category[]>('/api/categories')
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));
}
```

```ts
// order-feed.ts
@Injectable({ providedIn: 'root' })
export class OrderFeed {
  private readonly socket = inject(OrderSocket);

  // Infinite source: close the WebSocket when nobody listens any more.
  readonly events$ = this.socket.connect().pipe(share());

  private readonly manualRefresh = new Subject<void>();
  readonly refreshRequested$ = this.manualRefresh.asObservable();

  requestRefresh(): void {
    this.manualRefresh.next();
  }
}
```

| Type | Initial value | Late subscriber gets | Typical use |
|---|---|---|---|
| `Subject` | No | Nothing old | Events, triggers |
| `BehaviorSubject` | Required | Current value | Legacy state; observable-first APIs |
| `ReplaySubject(n)` | No | Last n values | Small histories |
| `AsyncSubject` | No | Last value after complete | Rare |

**What great candidates add:**
- `shareReplay` does **not** cache errors: it resets, so the next subscriber triggers a fresh request.
- Expose `asObservable()`, never the subject, so only the owner can emit.
- A per-key cache (a `Map` of shared observables) needs eviction, or it becomes a leak.

**Red flags:**
- `subject.value` read everywhere, as a global variable.
- `shareReplay(1)` on an infinite stream in a component.

**Follow-up:** *What's the difference between `shareReplay(1)` and `shareReplay({ bufferSize: 1, refCount: true })`?*

**Answer:** With the default, `refCount` is false: once subscribed, the source subscription is kept **even when every subscriber has gone**. For an HTTP call that completes, that's a harmless cache. For Gopal's WebSocket feed, it keeps the connection and its buffers alive forever. With `refCount: true`, the source is unsubscribed when the last subscriber leaves, and the next subscriber starts a fresh one.

**Follow-up:** *The cached categories request failed once. Does every later subscriber get the error?*

**Answer:** No. Subscribers active at the time of the failure get the error, but `shareReplay` resets on error, so the next subscriber triggers a new request. That's usually what you want; add `retry` with backoff before `shareReplay` if transient failures are common.

**Follow-up:** *When would you still choose a `BehaviorSubject` in v22?*

**Answer:** In code whose consumers are RxJS pipelines (time-based operators, combining with other streams), in libraries that expose observable APIs, or in existing code that works. For new component or service state that templates render, a signal is simpler and has no subscription to manage. You can always convert at the edge with `toObservable`.

---

### Q24. How do memory leaks happen in Angular apps, and how does `takeUntilDestroyed` help?

**Short answer:** A leak happens when something long-lived holds a reference to something that should have died: a subscription to an infinite stream, a global event listener, a timer, a third-party widget that's never destroyed, or a root service that stores components or DOM nodes. `takeUntilDestroyed()` completes a stream when the owning component, directive or service is destroyed. Put it **last** in the pipe. Prove a fix with heap snapshots.

**Full answer:**

**Gopal's crash (year 2).** Gopal keeps QuickCart Admin open 10 hours a day on a shared warehouse PC. Every time he opened an order detail, the component subscribed to the live order feed and never unsubscribed. At about 40 opens an hour, after six hours there were around 240 zombie subscriptions, each updating a destroyed component and keeping its DOM in memory. The tab crashed. See [Chapter 6](#ng-rxjs).

```ts
// order-detail.ts
@Component({
  selector: 'qc-order-detail',
  template: `
    @if (order(); as o) {
      <h2>Order {{ o.id }}</h2>
      <qc-order-timeline [events]="o.events" />
    }
  `,
})
export class OrderDetail {
  readonly orderId = input.required<string>();
  protected readonly order = signal<Order | null>(null);
  private readonly feed = inject(OrderFeed);

  constructor() {
    toObservable(this.orderId)
      .pipe(
        switchMap((id) => this.feed.watchOrder(id)),
        takeUntilDestroyed(), // last: it ends the inner subscription too
      )
      .subscribe((order) => this.order.set(order));
  }
}
```

Where `takeUntilDestroyed` sits decides what the destroy actually stops:

```mermaid
flowchart LR
  subgraph good["takeUntilDestroyed last"]
    a1["toObservable orderId"] --> a2["switchMap to watchOrder"] --> a3["takeUntilDestroyed"] --> a4["subscribe"]
    d1["Component destroyed"] -->|"unsubscribes everything upstream"| a3
  end
  subgraph bad["takeUntilDestroyed before switchMap"]
    b1["toObservable orderId"] --> b2["takeUntilDestroyed"] --> b3["switchMap to watchOrder"] --> b4["subscribe"]
    d2["Component destroyed"] -->|"completes the outer stream only"| b2
    b3 -.->|"the live feed never completes"| z["Zombie subscription<br/>keeps the dead component in memory"]
  end
```

**Diagnosing a leak** in Chrome DevTools: take a heap snapshot, open and close the order detail 20 times, force garbage collection, take another, and compare. Look for growing counts of the component class and for **detached** DOM elements. The Performance monitor's "DOM nodes" and "JS heap size" lines should go up and back down, not climb forever.

**What great candidates add:**
- `AsyncPipe`, `toSignal`, `rxResource` and `httpResource` clean up automatically.
- `takeUntilDestroyed` doesn't fix listeners added with `addEventListener`, timers, or third-party widgets. Use `DestroyRef.onDestroy` for those.
- Root services and their subscriptions live as long as the app; that's fine, as long as they don't collect references to short-lived things.

**Red flags:**
- "Angular garbage-collects subscriptions."
- Manual `unsubscribe` in `ngOnDestroy` for ten fields, one of which is always forgotten.

**Follow-up:** *Does it matter where `takeUntilDestroyed()` sits in the pipe?*

**Answer:** Yes. If it sits **before** `switchMap`, destroying the component completes the outer stream, but `switchMap` keeps its current inner subscription alive until that inner completes, and a live feed never completes. So the leak survives. Put it last so it unsubscribes from everything upstream. The same rule applies to `shareReplay` and other operators that keep their own subscriptions.

**Follow-up:** *Yash calls `takeUntilDestroyed()` inside `ngOnInit` and gets NG0203. Why, and what's the fix?*

**Answer:** Without an argument, it calls `inject(DestroyRef)`, which only works in an injection context, and `ngOnInit` isn't one. Either subscribe in the constructor (as above) or inject the `DestroyRef` in a field (`private readonly destroyRef = inject(DestroyRef)`) and pass it: `takeUntilDestroyed(this.destroyRef)`.

**Follow-up:** *You fixed the subscriptions, but the heap still grows. Where next?*

**Answer:** Check for event listeners on `window` or `document` added without removal, `setInterval`s, chart or map widgets that need an explicit `destroy()`, a root-level cache keyed by order ID with no eviction, and closures in a logger that capture component instances. Detached DOM nodes in the heap snapshot show you the retaining path, which usually names the culprit.

---

### Q25. What are the pitfalls of `toSignal` and `toObservable`?

**Short answer:** `toSignal` subscribes **immediately** when it's created and stays subscribed until its injection context is destroyed. Its value is `undefined` until the first emission unless you pass `initialValue` (or `requireSync: true` for sources that emit synchronously). An error from the observable is **rethrown when you read** the signal. It must be created in an injection context, once, not per call. `toObservable` emits through an effect, so it's asynchronous and only delivers the **latest** value after a burst of synchronous changes.

**Full answer:**

```ts
// DON'T: called from the template, outside an injection context. It throws NG0203,
// and even if it didn't, it would create a new subscription (and request) per call.
protected productFor(id: string) {
  return toSignal(this.api.getProduct(id));
}

// DO: create once, in a field initializer, driven by the input.
readonly id = input.required<string>();
protected readonly product = toSignal(
  toObservable(this.id).pipe(
    switchMap((id) => this.api.getProduct(id)),
    catchError(() => of(null)), // otherwise reading product() throws on error
  ),
);
// Type: Signal<Product | null | undefined>
```

For this particular case, `httpResource` (Q26) is simpler. And `toObservable` coalesces:

```ts
const step = signal(1);
toObservable(step).subscribe((v) => console.log(v));
step.set(2);
step.set(3);
// Logs 3 once the effect runs, not 1, 2, 3.
```

| Pitfall | Symptom | Fix |
|---|---|---|
| Created outside an injection context | NG0203 | Create in a field or constructor, or pass `{ injector }` |
| No initial value | `undefined` in the type and first render | `initialValue`, or `requireSync` for synchronous sources |
| Source errors | Template throws on read | `catchError` inside the pipe |
| Eager subscription | Requests for data nobody shows | `httpResource`, or create it where it's used |
| Mutated object re-emitted | No update (`Object.is`) | Emit new objects |
| `toObservable` bursts | Missing intermediate values | Keep true event streams as observables |

**What great candidates add:**
- `toSignal` in a root service lives for the whole app; in a component, until the component dies.
- `manualCleanup` exists for rare cases where you manage the lifetime yourself.
- `toObservable` needs an injection context too, because it creates an effect.

**Red flags:**
- `toSignal` inside `computed`.
- Using `toObservable(signal)` as an event bus.

**Follow-up:** *A `toSignal` over an HTTP call fires a request on every page load, even though the panel that shows it is collapsed. Why?*

**Answer:** `toSignal` subscribes when it's **created** (the component's construction), not when the signal is first read. Options: move the panel into its own component that's only created when expanded (`@if` or `@defer`), or use `httpResource` with params that return `undefined` until the panel opens, which leaves it `idle`.

**Follow-up:** *Why does `toObservable(query)` "miss" keystrokes in a unit test that sets the signal three times in a row?*

**Answer:** Because it isn't a stream of every set. It emits from an effect, and by the time the effect runs, only the latest value is visible. In the app this is usually fine for search (you debounce anyway), but if every value matters, keep the original events as an observable, for example by pushing `(input)` events into a `Subject`.

**Follow-up:** *When would you use `requireSync: true`?*

**Answer:** When the source is guaranteed to emit synchronously on subscribe, such as a `BehaviorSubject` or a stream with `startWith`. The signal's type then excludes `undefined`. If the guarantee is broken, Angular throws immediately, which is better than a silent `undefined`.

---

### Q26. Explain `resource`, `httpResource` and `rxResource`.

**Short answer:** They turn async data into **signals**, and they're stable in v22. `resource({ params, loader })` runs an async loader whenever `params` changes, aborts the previous load through an `abortSignal`, and exposes `value()`, `hasValue()`, `error()`, `isLoading()`, `status()` and `reload()`. `httpResource` is the `HttpClient`-based version for GET reads, so interceptors apply. `rxResource` uses an observable `stream` instead of a promise. Use them for **reads**; use `HttpClient` methods for mutations.

**Full answer:**

```ts
// product-page.ts
@Component({
  selector: 'qc-product-page',
  imports: [ProductDetail, ProductSkeleton, ErrorBanner, RecentlyViewed],
  templateUrl: './product-page.html',
})
export class ProductPage {
  readonly slug = input.required<string>();
  private readonly history = inject(RecentlyViewedDb); // IndexedDB wrapper, promise-based
  private readonly session = inject(Session);

  protected readonly product = httpResource<Product>(() => `/api/products/${this.slug()}`);

  protected readonly recent = resource({
    params: () => this.session.userId() ?? undefined, // undefined keeps it idle
    loader: ({ params: userId }) => this.history.load(userId),
  });
}
```

```html
<!-- product-page.html -->
@if (product.hasValue()) {
  <qc-product-detail [product]="product.value()" />
} @else if (product.error()) {
  <qc-error-banner message="We couldn't load this product." (retry)="product.reload()" />
} @else {
  <qc-product-skeleton />
}
```

`httpResource` goes through `HttpClient`, so the correlation-ID and auth interceptors run. A raw `fetch` inside `resource` would skip them, so use `resource` for non-HTTP async sources (IndexedDB, a Web Worker) and `httpResource` for HTTP. `rxResource({ params, stream })` from `@angular/core/rxjs-interop` fits when the source is already an observable, such as a live stock feed (shape only):

```ts
protected readonly stock = rxResource({
  params: () => this.sku(),
  stream: ({ params: sku }) => this.stockFeed.watch(sku),
});
```

Statuses are `'idle' | 'error' | 'loading' | 'reloading' | 'resolved' | 'local'`. Reading `value()` in the error state throws, so guard with `hasValue()`. See [Chapter 6](#ng-rxjs).

How a resource moves between those statuses:

```mermaid
stateDiagram-v2
  state "idle" as Idle
  state "loading" as Loading
  state "resolved" as Resolved
  state "error" as Failed
  state "reloading" as Reloading
  state "local" as Local
  [*] --> Idle: params return undefined
  [*] --> Loading: params return a value
  Idle --> Loading: params get a value
  Loading --> Loading: params change, the old load is aborted
  Loading --> Resolved: loader succeeds
  Loading --> Failed: loader fails
  Resolved --> Loading: params change
  Resolved --> Reloading: reload with the same params
  Failed --> Reloading: reload
  Reloading --> Resolved: loader succeeds
  Reloading --> Failed: loader fails
  Resolved --> Local: value set locally
  Local --> Reloading: reload
```

**What great candidates add:**
- `httpResource` takes a `parse` option (for example a Zod schema) to validate the response, and has `.text()`, `.blob()` and `.arrayBuffer()` variants.
- Setting `value` locally moves the status to `'local'`, which is handy for optimistic updates before a `reload()`.
- The loader gets `previous`, so it can decide how to behave based on the last status.

**Red flags:**
- `httpResource` for POSTs.
- Reading `value()` with no `hasValue()` or error handling.

**Follow-up:** *Why not use `httpResource` for "Place order"?*

**Answer:** A resource is **reactive**: it re-runs whenever its params change, and it cancels the in-flight request when they do. A POST that fires because a signal changed, and can be aborted because another signal changed, is the opposite of what a payment needs. Mutations are commands triggered by user intent: call `HttpClient.post` from the handler, guard with `exhaustMap` or a pending flag, and send an idempotency key.

**Follow-up:** *The slug changes while the product is still loading. What happens?*

**Answer:** The resource aborts the previous request through its abort signal (for `httpResource`, the HTTP request is cancelled), sets the status to `'loading'`, and runs the loader for the new slug. A stale response can't overwrite the new product, which is the search race from Q22 solved by design. `'reloading'` is different: that's an explicit `reload()` with the same params.

**Follow-up:** *How do you stop a resource from loading until the user picks a country?*

**Answer:** Return `undefined` from `params` until a country exists: `params: () => this.country() ?? undefined`. The resource stays `'idle'`, no request is sent, and it starts as soon as the country is set.

---

## Forms at scale

### Q27. How do typed reactive forms and async validators work?

**Short answer:** Typed reactive forms (since v14) infer each control's value type, so `form.getRawValue()` matches your model and mistakes like sending a price as a string become compile errors. Use `NonNullableFormBuilder` so `reset()` returns to the initial value instead of `null`. Async validators return an observable or promise of errors; they run only after sync validators pass, set the control to `PENDING`, are cancelled when the value changes again, and **must complete**.

**Full answer:**

Year 3: EU seller onboarding, 60 fields, and an async "store name taken" check. The untyped version sent the price as the string "1,299.00". See [Chapter 8](#ng-forms).

```ts
// store-name-available.ts
export function storeNameAvailable(api: SellerApi): AsyncValidatorFn {
  return (control: AbstractControl<string>) =>
    timer(300).pipe(
      switchMap(() => api.isStoreNameTaken(control.value)),
      map((taken) => (taken ? { storeNameTaken: true } : null)),
      catchError(() => of({ storeNameCheckFailed: true })),
    );
}
```

```ts
// seller-onboarding.ts (excerpt)
export class SellerOnboarding {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly sellers = inject(SellerApi);

  protected readonly form = this.fb.group({
    storeName: this.fb.control('', {
      validators: [Validators.required, Validators.maxLength(60)],
      asyncValidators: [storeNameAvailable(this.sellers)],
      updateOn: 'blur',
    }),
    vatNumber: this.fb.control(''),
    listPriceMinor: this.fb.control(0, [Validators.min(1)]), // integer minor units
    addresses: this.fb.array([this.newAddress()]),
  });

  private newAddress() {
    return this.fb.group({
      line1: ['', Validators.required],
      city: ['', Validators.required],
      postcode: ['', Validators.required],
      country: this.fb.control<CountryCode>('DE'),
    });
  }
}
```

The `timer(300)` debounce works because Angular unsubscribes from the previous async validation when the value changes. `catchError` decides policy: here the check **fails closed** with a visible "couldn't check" error; failing open (`of(null)`) is also defensible because the server re-checks on submit anyway.

**What great candidates add:**
- The server is the final authority. Two sellers can pass the async check for the same name at the same second; the API returns 409 and the client maps it onto the control with `setErrors({ storeNameTaken: true })`.
- `updateOn: 'blur'` cuts the number of async checks dramatically.
- Money as integer minor units avoids floating-point errors.

**Red flags:**
- An async validator over a stream that never completes.
- No plan for submit while the form is `PENDING`.

**Follow-up:** *The seller clicks Submit while the name check is still running. What should happen?*

**Answer:** `form.valid` is false while any control is `PENDING`, but `form.invalid` is also false, so `[disabled]="form.invalid"` lets the click through. Either disable on `form.pending` too, or on submit wait for the status to settle: `form.statusChanges.pipe(startWith(form.status), filter((s) => s !== 'PENDING'), take(1))`, then submit only if valid. Mark everything touched first so errors appear.

**Follow-up:** *Why is the async validator never called for an empty store name?*

**Answer:** Async validators only run when all sync validators pass. `Validators.required` fails on the empty string, so the async check is skipped, which is the point: don't hit the API for values that are already invalid. Disabled controls skip validation entirely too.

**Follow-up:** *Why is `new FormControl('')` typed `FormControl<string | null>`?*

**Answer:** Because `reset()` sets a plain control back to `null`. Pass `{ nonNullable: true }`, or use `NonNullableFormBuilder`, and the type becomes `FormControl<string>` with `reset()` restoring the initial value.

---

### Q28. What is `ControlValueAccessor`, and how do you build one properly?

**Short answer:** `ControlValueAccessor` (CVA) is the adapter between Angular forms and a custom control. `writeValue` pushes the model value into the view, `registerOnChange` gives you the function to call when the user changes the value, `registerOnTouched` gives you the function to call on blur, and `setDisabledState` handles disabling. You register it with `NG_VALUE_ACCESSOR`. With Signal Forms, the modern equivalent is `FormValueControl<T>` with a `value` model, which also works with reactive and template-driven forms in v22. Don't implement both on one component.

**Full answer:**

QuickCart's money input shows "1,299.00" (or "1.299,00" in German) but stores **integer minor units** (129900), which is how the "price as a string" bug was killed for good.

```ts
// money-input.ts
@Component({
  selector: 'qc-money-input',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInput), multi: true }],
  template: `
    <span class="currency" aria-hidden="true">{{ currencySymbol() }}</span>
    <input
      type="text"
      inputmode="decimal"
      [attr.aria-label]="label()"
      [value]="display()"
      [disabled]="disabled()"
      (input)="onInput($event)"
      (blur)="onTouched()" />
  `,
})
export class MoneyInput implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly currencySymbol = input('€');
  private readonly money = inject(MoneyFormat); // locale-aware parse and format, using LOCALE_ID

  protected readonly display = signal('');
  protected readonly disabled = signal(false);
  private onChange: (minor: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(minor: number | null): void {
    this.display.set(minor === null ? '' : this.money.format(minor));
  }
  registerOnChange(fn: (minor: number | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.display.set(text);
    this.onChange(this.money.parse(text)); // null when it can't be parsed
  }
}
```

The internal state lives in **signals**. That matters in v22: OnPush is the default and reactive forms' `setValue` doesn't schedule change detection by itself, so a CVA that stored the display value in a plain field could show stale text. A signal marks the view for refresh.

Which way each callback carries data between the form and the money input:

```mermaid
sequenceDiagram
  participant F as Form control
  participant C as MoneyInput CVA
  participant U as Seller
  F->>C: registerOnChange and registerOnTouched, once
  F->>C: writeValue 129900
  C->>C: Show 1,299.00, never call onChange here
  U->>C: Edits the price
  C->>F: onChange with the parsed minor units, or null
  U->>C: Leaves the field
  C->>F: onTouched, so errors can show
  F->>C: setDisabledState when the form disables it
```

The Signal Forms shape is much smaller (shape only; check the Signal Forms guide):

```ts
export class MoneyInput implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
}
```

**What great candidates add:**
- Parsing errors belong to the control (implement `Validator` with `NG_VALIDATORS`, returning `{ moneyFormat: true }`); business rules like a maximum price stay in the parent form.
- Use `useExisting` with `forwardRef`, and `multi: true`, or you replace every other value accessor.
- Accessibility: a real `<input>` with a label, not a `div` with key handlers ([Chapter 13](#ng-a11y-i18n)).

**Red flags:**
- Calling `onChange` inside `writeValue`.
- Never calling the touched callback.

**Follow-up:** *The price field never shows its "required" error until Submit. Why?*

**Answer:** Error messages usually show when the control is touched, and the control only becomes touched when the CVA calls the registered touched callback. If you never call it on blur, `touched` stays false until submit marks everything touched. Wire `(blur)` to it.

**Follow-up:** *Radhika's product form is dirty as soon as it loads. Why?*

**Answer:** The CVA calls `onChange` inside `writeValue` (for example after reformatting the value). That reports a **user** change during a **model** write, which marks the control dirty and can bounce values back and forth. `writeValue` must only update the view.

**Follow-up:** *Can one component implement both `ControlValueAccessor` and `FormValueControl`?*

**Answer:** It shouldn't. The guidance is to pick one. In v22, a `FormValueControl` also works with reactive and template-driven forms, so a design system that's moving to Signal Forms can ship `FormValueControl` controls and still serve older screens.

---

### Q29. Signal Forms vs reactive forms: what's different, and which would you choose?

**Short answer:** Signal Forms (stable in v22, in `@angular/forms/signals`, needs v21+) build a form **from a signal model**: `form(model, schemaFn)` returns a field tree whose state (`value`, `valid`, `errors`, `touched`, `pending`, `disabled`) is all signals, and validation is declared in a schema function. Reactive forms build a separate tree of `FormControl` objects with observable `valueChanges`. For new forms in a signal-first codebase, Signal Forms are a good default; existing reactive forms stay, and interop helpers let you migrate gradually.

**Full answer:**

Shape only; check the Signal Forms guide for your exact version:

```ts
// seller-basics.ts
import { Component, inject, signal } from '@angular/core';
import { FormField, email, form, maxLength, required, submit } from '@angular/forms/signals';

interface SellerBasics {
  storeName: string;
  email: string;
}

@Component({
  selector: 'qc-seller-basics',
  imports: [FormField],
  template: `
    <form (submit)="save($event)" novalidate>
      <label for="store">Store name</label>
      <input id="store" [formField]="sellerForm.storeName" />
      @if (sellerForm.storeName().touched()) {
        @for (err of sellerForm.storeName().errors(); track err.kind) {
          <p class="error">{{ err.message }}</p>
        }
      }

      <label for="email">Email</label>
      <input id="email" type="email" [formField]="sellerForm.email" />

      <button type="submit" [disabled]="sellerForm().submitting()">Continue</button>
    </form>
  `,
})
export class SellerBasicsForm {
  private readonly sellers = inject(SellerApi);
  protected readonly model = signal<SellerBasics>({ storeName: '', email: '' });

  protected readonly sellerForm = form(this.model, (p) => {
    required(p.storeName, { message: 'Choose a store name' });
    maxLength(p.storeName, 60, { message: 'Keep it under 60 characters' });
    required(p.email, { message: 'Email is required' });
    email(p.email, { message: 'Enter a valid email address' });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.sellerForm, {
      action: async () => this.sellers.saveBasics(this.model()),
    });
  }
}
```

`submit` marks fields touched, skips the action when the form is invalid, and routes server errors back to fields. The `FormRoot` directive (`[formRoot]`) can take over the `novalidate` and submit wiring.

| | Reactive forms | Signal Forms |
|---|---|---|
| Source of truth | The `FormGroup` tree | Your signal model |
| Typing | Inferred from controls | Inferred from the model |
| Field state | Properties plus observables | Signals: `f.email().valid()` |
| Validation | Validator arrays per control | Schema: `required`, `validate`, `applyWhen` … |
| Async validation | `AsyncValidatorFn` | `validateHttp`, `debounce` rules |
| Arrays | `FormArray` | `applyEach` over array fields |
| Custom controls | `ControlValueAccessor` | `FormValueControl`, `FormCheckboxControl` |
| Maturity | Years of ecosystem | Stable since v22 |

**What great candidates add:**
- Migration helpers live in `@angular/forms/signals/compat`: `compatForm`, and `SignalFormControl` (a signal form exposed as a `FormControl`).
- Conditional rules (`applyWhen`, `hidden`, `disabled`) live in the schema, not scattered across `valueChanges` subscriptions.
- `validateStandardSchema` lets a Zod or Valibot schema shared with the API drive validation.

**Red flags:**
- "Reactive forms are deprecated." They're fully supported.
- A big-bang rewrite of every form because the API is new.

**Follow-up:** *Where does the data live, and what's the equivalent of `getRawValue()`?*

**Answer:** In your model signal. The form reads and writes it, so `this.model()` is always the current value, including fields that are disabled or hidden. There's no separate "raw value" concept to forget, which removes the disabled-field bug from Tier 1 Q15.

**Follow-up:** *How would you do the async "store name taken" check?*

**Answer:** Declare it in the schema with `validateHttp`, which builds a request from the field's value and maps the response to an error, combined with a `debounce` rule so it doesn't fire on every keystroke. The field's `pending()` signal shows a spinner. Check the Signal Forms guide for the exact options in your version, and keep the server-side check, because the race between two sellers still exists.

**Follow-up:** *Would you migrate the 60-field reactive onboarding form now?*

**Answer:** Not as a project of its own. New screens use Signal Forms. The onboarding form migrates section by section when it's next changed for a business reason, using the compat helpers so both styles coexist, with tests that pin the behaviour first. A rewrite that delivers no user value is the kind of thing [Chapter 17](#ng-migration) warns against.

---

## HTTP and routing

### Q30. How do functional interceptors work, and how do you build a single-flight token refresh?

**Short answer:** A functional interceptor is a function `(req, next) => Observable<HttpEvent>` registered with `provideHttpClient(withInterceptors([...]))`. It can `inject()`, it runs in array order for requests and in reverse for responses, and requests are immutable, so you `clone()` to change them. Single-flight refresh means: when many requests get 401 at once, **only the first** starts a token refresh; the others wait on the **same** in-flight refresh and retry with the new token. The refresh call itself bypasses the interceptor, and if it fails, the user is signed out once.

**Full answer:**

Year 3: an access token expired while QuickCart Admin's dashboard loaded, and **14 parallel requests** each got a 401 and each started its own refresh. The refresh endpoint rotated the refresh token on every call, so 13 of the 14 refreshes used an already-rotated token and failed, and the user was signed out. See [Chapter 9](#ng-http).

```mermaid
sequenceDiagram
  participant W as 14 Admin widgets
  participant I as Auth interceptor
  participant T as AuthTokens service
  participant B as BFF and API
  W->>I: 14 requests with an expired token
  I->>B: Send all 14
  B-->>I: 401 for each
  I->>T: refreshOnce, called 14 times
  T->>B: ONE refresh call that skips the interceptor
  Note over T: 13 callers share the in-flight refresh
  B-->>T: New access token
  T-->>I: The same token for all 14 callers
  I->>B: Retry each request once with the new token
  B-->>W: 200 OK
```

```ts
// auth-interceptor.ts
export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_AUTH)) {
    return next(req);
  }
  const tokens = inject(AuthTokens);
  const sentWith = tokens.accessToken();

  return next(withToken(req, sentWith)).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) {
        return throwError(() => err);
      }
      // Someone already refreshed while this request was in flight: just retry.
      const current = tokens.accessToken();
      const fresh$ = current && current !== sentWith ? of(current) : tokens.refreshOnce();
      return fresh$.pipe(switchMap((token) => next(withToken(req, token))));
    }),
  );
};

function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}
```

```ts
// auth-tokens.ts
@Injectable({ providedIn: 'root' })
export class AuthTokens {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly accessToken = signal<string | null>(null);
  private refreshInFlight: Observable<string> | null = null;

  refreshOnce(): Observable<string> {
    this.refreshInFlight ??= this.http
      .post<{ accessToken: string }>('/auth/refresh', null, {
        context: new HttpContext().set(SKIP_AUTH, true),
        withCredentials: true,
      })
      .pipe(
        map((res) => res.accessToken),
        tap((token) => this.accessToken.set(token)),
        catchError((err: unknown) => {
          this.accessToken.set(null);
          void this.router.navigate(['/sign-in']);
          return throwError(() => err);
        }),
        finalize(() => (this.refreshInFlight = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshInFlight;
  }
}
```

**What great candidates add:**
- The stronger architecture is the **BFF pattern**: the browser holds only an HTTP-only session cookie, and the BFF holds and refreshes tokens server-side, so none of this code runs in the browser ([Chapter 9](#ng-http), and the [gateways and BFF](#services-gateways) page).
- Register order matters: `withInterceptors([correlationId, auth, retry])` puts the correlation ID on every attempt, so Vivek and Chetan can trace a request through retries.
- `HttpContextToken` is the clean way to pass per-request flags, rather than magic headers.

**Red flags:**
- A refresh per 401.
- No escape hatch for the refresh request, which causes recursion.

**Follow-up:** *Why must the refresh request skip the interceptor?*

**Answer:** If the refresh call itself returns 401 (the refresh token expired), the interceptor would catch it and call `refreshOnce()` again, which returns the same failing in-flight observable or starts another refresh: a loop or a deadlock. The `SKIP_AUTH` context flag makes the refresh call a plain request whose failure means "sign out".

**Follow-up:** *A request sent with the old token returns 401 just after the refresh finished. What does your code do?*

**Answer:** It compares the token the request was **sent with** against the current token. They differ, so it retries immediately with the current token instead of starting a second refresh. Without that check, a slow request could trigger a needless second refresh, and with refresh-token rotation that second refresh can fail and sign the user out.

**Follow-up:** *Should the interceptor retry on 401 more than once?*

**Answer:** No. One refresh, one retry. If the retried request still gets 401, the problem isn't an expired token (it might be a revoked session or a missing role), and retrying again just hammers the API. Let the error through and handle it as "not authorised".

---

### Q31. How do guards and resolvers work, and what are their limits?

**Short answer:** Functional guards decide whether navigation may proceed. `canMatch` decides whether a route can match at all (it can stop a lazy chunk from loading and lets another route with the same path match instead). `canActivate` and `canActivateChild` decide entry. `canDeactivate` decides whether you may leave, for unsaved changes. Guards return a boolean, a `UrlTree` or a `RedirectCommand`. Resolvers (`ResolveFn`) load data before activation. Guards are UX, not security, and resolvers delay navigation, so use them sparingly.

**Full answer:**

Two year-2 incidents ([Chapter 7](#ng-routing)): a curious shopper reached `/admin/refunds` by URL (the API refused, but the UI rendered), and Radhika lost 40 minutes of product edits to an accidental Back.

```ts
// admin-guards.ts
export const isAdmin: CanMatchFn = () => {
  const session = inject(Session);
  const router = inject(Router);
  return session.hasRole('admin') || new RedirectCommand(router.parseUrl('/sign-in'));
};

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const confirmLeave: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.hasUnsavedChanges() || inject(ConfirmDialog).ask('Discard your unsaved product edits?');

export const orderResolver: ResolveFn<Order> = (route) =>
  inject(OrdersApi).get(route.paramMap.get('id') ?? '');
```

```ts
// admin.routes.ts
export default [
  {
    path: 'products/:id/edit',
    canDeactivate: [confirmLeave],
    loadComponent: () => import('./product-editor').then((m) => m.ProductEditor),
  },
  {
    path: 'orders/:id',
    resolve: { order: orderResolver },
    loadComponent: () => import('./order-page').then((m) => m.OrderPage),
  },
] satisfies Routes;
```

With `withComponentInputBinding()`, the resolved `order` arrives as `readonly order = input.required<Order>()`. In v22, `paramsInheritanceStrategy` defaults to `'always'`, so child routes see their parents' params and resolved data.

Where each guard and resolver runs during one navigation:

```mermaid
flowchart TB
  n1["Navigation starts"] --> n2{"canMatch<br/>while routes are matched"}
  n2 -->|"false"| n3["Try the next route<br/>with the same path"]
  n2 -->|"true"| n4["Route matched<br/>loadChildren code downloads"]
  n4 --> n5{"canDeactivate<br/>on the page being left"}
  n5 -->|"false"| n6["Navigation cancelled<br/>stay on the page"]
  n5 -->|"true"| n7{"canActivateChild<br/>and canActivate"}
  n7 -->|"false or a redirect"| n8["Cancel or redirect"]
  n7 -->|"true"| n9["Resolvers run<br/>navigation waits for them"]
  n9 --> n10["Component activates<br/>resolved data arrives as inputs"]
```

**What great candidates add:**
- A guard runs in the browser, where the user controls everything. The API checks roles on every request; that's the boundary.
- Prefer loading data **in the component** with `httpResource` and a skeleton; use a resolver only when the page is meaningless without the data, and keep it fast.
- `RedirectCommand` lets a guard redirect with navigation options (such as `skipLocationChange`).

**Red flags:**
- "The guard protects the admin data."
- Resolvers for everything, making every navigation wait for the slowest API.

**Follow-up:** *`canMatch` or `canActivate` for the admin area?*

**Answer:** `canMatch`. It runs before the route is chosen, so a non-admin never downloads the admin chunk, and the router can fall through to another route with the same path (for example, a seller dashboard at `/dashboard`). `canActivate` runs after matching, by which point a `loadChildren` route's lazy code has already been fetched (a `loadComponent` route downloads later, after its guards pass, so `canMatch` is the guard that reliably keeps both away from non-admins). Either way, the API is the real protection.

**Follow-up:** *`canDeactivate` doesn't fire when Radhika closes the tab. Why, and what do you add?*

**Answer:** The router only sees **in-app** navigation. Closing the tab, reloading, or typing a new URL leaves the app without the router being asked. Add a `beforeunload` listener while the form is dirty (a host listener on `window:beforeunload` that calls `preventDefault()`), and, more importantly, **autosave drafts**, because `beforeunload` is unreliable on mobile and gives users a generic browser prompt.

**Follow-up:** *A resolver's API call fails. What does the user see?*

**Answer:** By default the navigation fails and the user stays on the previous page, often with no feedback. That feels like a dead link. Catch the error in the resolver and return a `RedirectCommand` to an error page, or return a fallback value and let the component show an error state. Better still, move the load into the component.

---

## Rendering and performance

### Q32. How do `@defer` triggers work, and how does `@defer` behave with SSR?

**Short answer:** `@defer` moves a block's standalone dependencies into a lazy chunk and renders them when a trigger fires: `on idle` (the default), `on viewport`, `on interaction`, `on hover`, `on immediate`, `on timer(…)`, or `when` a condition is true, with separate `prefetch on …` triggers. On the server, a plain `@defer` block renders its **`@placeholder`**, not its content. With incremental hydration (on by default in v22), `hydrate on …` triggers let the server render the **real content**, and the client hydrates it later, with event replay catching early clicks.

**Full answer:**

```html
<!-- product-page.html -->
<qc-product-hero [product]="product" />

@defer (on viewport; prefetch on idle) {
  <qc-reviews [productId]="product.id" />
} @placeholder (minimum 300ms) {
  <div class="reviews-skeleton"></div>
} @loading (after 150ms; minimum 400ms) {
  <qc-spinner label="Loading reviews" />
} @error {
  <p>Reviews are unavailable right now.</p>
}

@defer (on idle; hydrate on interaction) {
  <qc-size-guide [product]="product" />
}

@defer (hydrate never) {
  <qc-legal-footer />
}
```

- **Reviews**: the code downloads when the browser is idle (`prefetch on idle`) and renders when the placeholder scrolls into view. The `.reviews-skeleton` has a fixed `min-height` in CSS, so nothing jumps (CLS).
- **Size guide**: the server renders it fully; the client hydrates it when someone interacts with it.
- **Legal footer**: server-rendered HTML that never hydrates, so its component code isn't downloaded on a server-rendered page load.

`@loading (after 150ms; minimum 400ms)` means "only show the spinner if loading takes over 150 ms, and then keep it for at least 400 ms", which prevents a flash of spinner. See [Chapter 7](#ng-routing) and [Chapter 12](#ng-ssr).

The two kinds of block in that template have different lives, shown here in one state diagram:

```mermaid
stateDiagram-v2
  state "Placeholder shown" as Placeholder
  state "Loading block" as Loading
  state "Content rendered" as Content
  state "Error block shown" as Failed
  state "Server HTML, not hydrated" as Dehydrated
  state "Hydrated" as Hydrated
  [*] --> Placeholder: plain defer, server too
  Placeholder --> Placeholder: prefetch on idle
  Placeholder --> Loading: on viewport
  Loading --> Content: code ready
  Loading --> Failed: code fails
  [*] --> Dehydrated: hydrate trigger
  Dehydrated --> Hydrated: interaction, event replayed
  note right of Dehydrated: hydrate never stays here
```

**What great candidates add:**
- The deferred components must be **standalone** and not referenced anywhere else in the file, or they're bundled eagerly.
- Implicit `on viewport`, `on interaction` and `on hover` watch the placeholder, so the placeholder needs a single root element.
- 22.3 added a `scrollMargin` option for the viewport trigger, so content can start loading slightly before it's visible.

**Red flags:**
- Deferring above-the-fold content, which makes LCP worse.
- Placeholders with no reserved height.

**Follow-up:** *Reviews matter for SEO, and you wrapped them in `@defer (on viewport)`. What did the crawler see?*

**Answer:** The placeholder: an empty skeleton, because plain `@defer` renders the placeholder on the server. If the content must be in the server HTML, render it on the server and defer only its **hydration**: `@defer (hydrate on viewport)`. Crawlers and link previews get real reviews; the browser downloads the reviews' JavaScript only when they scroll into view.

**Follow-up:** *Asha taps "Size guide" before that block has hydrated. Is the tap lost?*

**Answer:** No. With incremental hydration, **event replay** is automatic: Angular captures the early event, hydrates the block (the interaction is its trigger), and replays the event to the now-hydrated component. On a slow phone, there's a short delay, but no lost click.

**Follow-up:** *The reviews chunk doesn't appear in the build output; the code is still in the main bundle. Why?*

**Answer:** Something outside the `@defer` block references the component: it's used elsewhere in the same template, queried with `viewChild(Reviews)`, or referenced in the component's TypeScript. Any eager reference pulls it into the main chunk. Move all references inside the block, and check the build output's lazy chunk list to confirm.

---

### Q33. What are the OnPush rules, and what changed in v22?

**Short answer:** An OnPush component is checked only when it's **marked dirty**: an input changes by reference (from a template binding or `ComponentRef.setInput`), an event fires from its template or host, a signal its template reads changes, or something calls `markForCheck` (as `AsyncPipe` does). In-place mutation and plain fields changed in timers don't mark it. In **v22, OnPush is the default** for components that don't set `changeDetection`; the old behaviour is `ChangeDetectionStrategy.Eager`, and `ng update` adds `Eager` to existing components so nothing changes silently.

**Full answer:**

| What happens | Does it refresh an OnPush component? |
|---|---|
| Parent passes a new object or array to an input | Yes |
| Parent mutates the object it passed | No |
| Click or other event in the component's template | Yes |
| Signal read in its template changes | Yes, and only the views that read it |
| `AsyncPipe` gets a new value | Yes (it calls `markForCheck`) |
| `setTimeout` writes a plain field | No |
| `this.form.setValue(...)` on its own | No |

```ts
// DON'T: same array reference, so the OnPush child never refreshes
this.lines.push(newLine);

// DO: a signal update with a new array
this.lines.update((lines) => [...lines, newLine]);
```

**The CarouselKit story (Black Friday year 3).** After the v22 upgrade, QuickCart's own components were fine, because `ng update` had added `ChangeDetectionStrategy.Eager` to each of them. But the hero carousel, from the third-party **CarouselKit** library, stopped auto-advancing. Its compiled component had relied on the old default and updated a plain field in a `setInterval`; under the new default nothing marked it dirty, and `ng update` doesn't migrate compiled library code. See [Chapter 11](#ng-change-detection).

**What great candidates add:**
- Signal changes trigger **targeted** refreshes: the views that read the signal, not the whole tree.
- Removing `Eager` is a gradual clean-up: convert a component to signals and immutable updates, test it, then delete the line.
- The Angular CLI's MCP server has an `onpush_zoneless_migration` tool that helps plan this work.

**Red flags:**
- "OnPush means the component never updates unless inputs change."
- Fixing stale views with `detectChanges()` everywhere.

**Follow-up:** *What were the options for CarouselKit?*

**Answer:** In order: upgrade to a CarouselKit release built for v22, which declares its strategy explicitly or uses signals; ask the vendor for a fix if none exists; and, for Black Friday, replace the carousel with a small in-house component built on signals, because waiting on a vendor during a code freeze is not a plan. The lesson was to run the upgrade on a branch against a list of third-party components with visual tests, so this is found in week 1, not on Black Friday.

**Follow-up:** *An `Eager` child sits inside an OnPush parent. Is the child checked on every change detection pass?*

**Answer:** Only when its parent is checked. If the OnPush parent isn't dirty, Angular skips its whole subtree, including the `Eager` child. That's why wrapping a library component in an OnPush host can make it look frozen, even though the library component itself is "eager".

**Follow-up:** *Why does `ng update` add `Eager` instead of letting everything become OnPush?*

**Answer:** Because flipping a large app to OnPush in one release would break any component that relied on mutation or plain-field updates, silently, at runtime. Adding `Eager` keeps behaviour identical and turns the switch into a deliberate, per-component decision. New components get the better default automatically.

---

### Q34. How do you render very large lists efficiently?

**Short answer:** In three layers. First, make each row cheap: `track` by id, OnPush rows with signal inputs, no method calls in bindings, values precomputed. Second, render fewer rows: pagination, CDK virtual scrolling, or CSS `content-visibility: auto`. Third, defer heavy parts of each row. Measure with the Angular DevTools profiler and the browser's performance panel before and after.

**Full answer:**

QuickCart Admin's order table can hold 50,000 orders, and Gopal scrolls through it all day. Rendering 50,000 rows would create hundreds of thousands of DOM nodes. The CDK's virtual scroll keeps only the visible rows (plus a buffer) in the DOM:

```ts
// order-table.ts
import { Component, input } from '@angular/core';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { OrderRow } from './order-row';
import { Order } from '../models/order';

@Component({
  selector: 'qc-order-table',
  imports: [ScrollingModule, OrderRow],
  styles: `.viewport { height: 70vh; }`,
  template: `
    <cdk-virtual-scroll-viewport itemSize="48" class="viewport">
      <qc-order-row *cdkVirtualFor="let order of orders(); trackBy: trackById" [order]="order" />
    </cdk-virtual-scroll-viewport>
  `,
})
export class OrderTable {
  readonly orders = input.required<readonly Order[]>();
  protected readonly trackById = (_: number, order: Order): string => order.id;
}
```

The Storefront's 2,000-product category page uses a different tool: pagination with URLs (good for SEO and sharing) plus `content-visibility: auto` with a `contain-intrinsic-size` on each card, so the browser skips layout and paint for off-screen cards while keeping them in the DOM.

| Technique | Best for | Cost |
|---|---|---|
| Pagination | Storefront, SEO, shareable pages | More clicks |
| Infinite scroll | Feeds | Footer unreachable, memory grows |
| Virtual scroll | Huge admin tables | Ctrl+F and screen readers see only rendered rows |
| `content-visibility: auto` | Long pages of similar items | Needs size hints, browser support varies |

**What great candidates add:**
- The row component is the hot path: a 1 ms saving per row is 2 seconds on 2,000 rows.
- Virtual scrolling needs a fixed height on the viewport and, for the fixed-size strategy, rows of a known height.
- Sorting and filtering 50,000 items can move to a Web Worker if it blocks input.

**Red flags:**
- Reaching for virtual scroll before fixing `track` and per-row cost.
- Infinite scroll on the Storefront with no URLs.

**Follow-up:** *Virtual scroll breaks Ctrl+F and confuses screen readers. What do you do?*

**Answer:** Provide a real search and filter in the UI, since browser find can only see rendered rows. For assistive technology, expose the full size and position (`aria-rowcount` and `aria-rowindex` on a grid, or `aria-setsize` and `aria-posinset` on a list), and test with Shreya on a real screen reader. For the Storefront, use pagination instead. See [Chapter 13](#ng-a11y-i18n).

**Follow-up:** *Rows have variable heights. Can you still virtualise?*

**Answer:** The CDK's built-in strategy assumes a fixed `itemSize`. Options: design rows to a fixed height with truncation and a details panel; use an experimental auto-size strategy (check the CDK docs for its status); or switch to pagination or `content-visibility`. Guessing heights badly causes scroll jumps, which is worse than no virtualisation.

**Follow-up:** *The 50,000-row table gets 200 live updates a second from the order feed. How do you keep it smooth?*

**Answer:** Batch the feed (`bufferTime(250)`), apply each batch as **one** state update that replaces only the changed row objects and keeps the rest by reference, and track by id, so only changed visible rows refresh. Don't re-sort the full list every tick; re-sort on a slower cadence or only when the sort key changed. Four updates a second is plenty for a human.

---

### Q35. What causes NG0100 (`ExpressionChangedAfterItHasBeenChecked`), and how do you fix it properly?

**Short answer:** In development mode, after a change detection pass Angular runs a second, verifying pass to check that no binding changed. If one did, it throws NG0100. That means data flowed **backwards** during rendering: typically a child changed parent state in a lifecycle hook, or a getter returned a new value on every call. Fix the data flow, not the symptom: compute the value earlier or derive it with `computed`. `setTimeout` just hides it.

**Full answer:**

In year 2, Yash's order page set the page header's title in `ngAfterViewInit`. The header, higher in the tree, had already been checked with the old title, so the verifying pass saw a different value and threw NG0100.

```ts
// DON'T: the child writes state the parent already rendered
ngAfterViewInit(): void {
  this.pageHeader.title = `Order ${this.orderId()}`;
}
```

The order of events that made the verifying pass throw:

```mermaid
sequenceDiagram
  participant CD as Change detection
  participant H as Page header
  participant P as Order page
  CD->>H: Check the header, render the old title
  CD->>P: Check the order page and its view
  P->>H: ngAfterViewInit sets a new title
  Note over CD,P: Development mode only
  CD->>H: Verifying pass, check the header again
  H-->>CD: The title differs from what was rendered
  CD->>CD: Throw NG0100
```

The fix was to stop the child pushing state **up** during rendering. The page title now comes from the route (`title` and `data` in the route config, read by the header through the router state), so it's known before anything renders. The other common causes:

| Cause | Example | Fix |
|---|---|---|
| Child writes parent state in a hook | `ngAfterViewInit` sets a shared field | Set it earlier, or let the owner derive it |
| New value on every read | `get now() { return new Date(); }` | A signal updated by a timer |
| New reference on every read | A getter that returns `items.filter(...)` | `computed` |
| A service updates during rendering | A loader flag flipped by a child's `ngOnInit` | Update in response to events, not rendering |

With signals, recent Angular versions can re-refresh views that a signal marked during change detection instead of throwing, so you see NG0100 less in signal-based code. Don't rely on that: writing state during rendering is still wasted work and a design smell. See [Chapter 11](#ng-change-detection).

**What great candidates add:**
- It only throws in development because the verifying pass only runs there. In production, the UI silently shows the stale value, which is worse.
- Unidirectional data flow is the principle: data flows down during rendering; events flow up afterwards.

**Red flags:**
- `setTimeout(() => this.x = y)` as "the fix".
- Turning off dev mode to make the error go away.

**Follow-up:** *Why is `setTimeout` or `cdr.detectChanges()` the wrong fix?*

**Answer:** Both let the backwards write happen and then render a **second** time, so the user briefly sees the wrong value (a flicker), you double the rendering work, and you can create loops. The error was telling you the design has two owners for one piece of state; these "fixes" keep both.

**Follow-up:** *A getter `get visibleLines()` returning a filtered array causes NG0100 on a child input. Why, when the contents are identical?*

**Answer:** Every call returns a **new array**, and the binding compares by reference, so the verifying pass sees a "different" value. Replace the getter with `computed(() => this.lines().filter(...))`, which returns the same reference until a dependency changes.

**Follow-up:** *Can NG0100 happen in a zoneless app?*

**Answer:** Yes. It comes from the dev-mode verification of bindings, not from zone.js. Zoneless changes **when** change detection runs, not whether bindings are verified.

---

### Q36. How do you reduce bundle size in an Angular app?

**Short answer:** Measure first, with build stats and CLI budgets, then attack the biggest items: split apps and lazy-load routes, `@defer` heavy widgets, replace heavy or CommonJS dependencies, import only what you use, drop zone.js by going zoneless, trim polyfills, and build per locale with `@angular/localize`. Enforce budgets in CI so the size doesn't creep back.

**Full answer:**

QuickCart's main bundle hit 4.8 MB in year 2 ([Chapter 7](#ng-routing)). The biggest wins, in order: splitting Admin and Storefront into separate apps, lazy-loading every feature route, deferring the reviews and recommendations widgets, replacing a heavy date library with `Intl` and a small date-functions library, and removing zone.js. Then Manav made budgets fail the build:

```json
{
  "budgets": [
    { "type": "initial", "maximumWarning": "350kB", "maximumError": "500kB" },
    { "type": "anyComponentStyle", "maximumWarning": "6kB", "maximumError": "10kB" }
  ]
}
```

To see what's inside a bundle, build with `ng build --stats-json` and load the generated stats file into an esbuild bundle analyser (check the CLI build docs for the output location in your version). Look for duplicated libraries, whole icon sets, locale data you don't use, and "small" utilities that pulled in a big dependency.

| Technique | What it removes from the initial load |
|---|---|
| Separate apps, lazy routes | Every feature the first page doesn't need |
| `@defer` | Heavy below-the-fold widgets |
| Replace CommonJS and heavy libraries | Code the optimiser can't tree-shake |
| Zoneless | zone.js and its patches |
| Per-locale builds | Unused translations |
| Fewer polyfills | Code modern browsers don't need |

**What great candidates add:**
- Compression (Brotli at Azure Front Door) changes transfer size, not parse and execution cost, which is what hurts Asha's phone.
- Budgets measure **initial** size; check lazy chunks too, because a 2 MB lazy chunk still hurts on first navigation.
- A bundle-size diff on every pull request makes growth visible to the person causing it.

**Red flags:**
- "We enabled gzip, so size doesn't matter."
- Optimising without measuring.

**Follow-up:** *The CLI warns that a dependency is CommonJS. Why should you care?*

**Answer:** The optimiser can't reliably tree-shake or scope-hoist CommonJS modules, so you tend to ship the whole library. Prefer an ES module alternative or a native API. Adding the package to `allowedCommonJsDependencies` only silences the warning; it doesn't shrink anything.

**Follow-up:** *The initial bundle is small now, but INP is still poor. How?*

**Answer:** Bundle size and runtime cost are different problems. Poor INP comes from long tasks when the user interacts: heavy event handlers, big change detection passes, third-party scripts, hydration work on the main thread. Profile an interaction in the performance panel and look at what runs. See Q37 and [Chapter 11](#ng-change-detection).

**Follow-up:** *How do you stop the bundle growing back?*

**Answer:** Budgets that **fail** CI, not just warn; a per-PR size report; lint rules or Nx module boundaries that stop Storefront code importing Admin libraries ([Chapter 15](#ng-micro-frontends)); and a review checklist question: "what does this add to the initial load?"

---

### Q37. How does `NgOptimizedImage` help Core Web Vitals?

**Short answer:** Core Web Vitals are **LCP** (largest contentful paint, good at 2.5 s or less), **INP** (interaction to next paint, good at 200 ms or less) and **CLS** (cumulative layout shift, good at 0.1 or less), measured at the 75th percentile of real users. `NgOptimizedImage` (`ngSrc`) enforces good image habits: it requires `width` and `height` (or `fill`), which prevents layout shift; lazy-loads by default; lets you mark the LCP image as `priority` so it loads eagerly with high fetch priority; generates `srcset` through image loaders; and warns in development about common mistakes.

**Full answer:**

When QuickCart launched in APAC (year 3), LCP on Asha's budget phone was **5.8 s**. The hero image was a 2,400-pixel JPEG, lazy-loaded (so the browser discovered it late), with no dimensions, so the page jumped when it arrived. See [Chapter 12](#ng-ssr).

```html
<!-- product-hero.html -->
<img
  [ngSrc]="product().heroImage"
  width="800"
  height="800"
  priority
  sizes="(max-width: 768px) 100vw, 50vw"
  [alt]="product().name" />
```

```ts
// app.config.ts (excerpt)
{
  provide: IMAGE_LOADER,
  useValue: (config: ImageLoaderConfig) =>
    `https://img.quickcart.example/${config.src}?w=${config.width ?? 800}&format=auto`,
},
```

- `width` and `height` reserve the box, so CLS drops.
- `priority` loads the hero eagerly with high fetch priority, and with SSR adds a preload hint.
- `sizes` plus a loader produce a responsive `srcset`, so Asha's phone downloads a small image, not the 2,400-pixel one.
- Every other product image lazy-loads by default.

**What great candidates add:**
- In development, the directive warns if the LCP image isn't marked `priority`, if the rendered size distorts the aspect ratio, and if images are much larger than needed.
- Built-in loaders exist for common image CDNs; a custom `IMAGE_LOADER` is a few lines.
- Lab tools (Lighthouse) are for debugging; the truth is field data from real users (RUM).

**Red flags:**
- `priority` on 20 images (then nothing is a priority).
- Lazy-loading the LCP image.

**Follow-up:** *LCP is still 4 s after adding `priority`. What do you check next?*

**Answer:** Break LCP into its parts. **TTFB**: is the SSR response slow, and is HTML cached at Azure Front Door where it can be? **Resource load delay**: is the image discovered late, or on another origin without a preconnect? **Load time**: is the image too big or in an old format? **Render delay**: is render-blocking CSS, a web font, or hydration work holding back paint? Also confirm what the LCP element actually is; sometimes it's a heading waiting on a font.

**Follow-up:** *What else causes CLS in an Angular app?*

**Answer:** `@defer` placeholders without reserved space, banners or consent bars inserted above content, web fonts swapping with different metrics, skeletons that are a different size from the real content, and late-loading third-party widgets. Reserve space for everything that loads later.

**Follow-up:** *What's Angular-specific about improving INP?*

**Answer:** Keep the work after an interaction small: signals and OnPush so only affected views refresh, no app-wide checks on every event (zoneless helps), debounced search, heavy computation moved to a Web Worker, and non-urgent work deferred. Incremental hydration also helps, because less JavaScript is hydrating on the main thread when Asha first taps. See [Chapter 11](#ng-change-detection).

---

## Architecture, testing and zoneless

### Q38. How do you choose a state-management approach?

**Short answer:** Use the least machinery that keeps **one source of truth**. Local signals for state one component owns. A service with private signals and public `computed` values for state a feature shares. NgRx SignalStore when many features need the same patterns (entities, methods, hooks) with less hand-written code. Classic NgRx Store and Effects when many teams need strict, event-driven flow and the tooling that comes with it. Keep **server state** (cached API data) separate from **client state** (UI), and put shareable state in the URL.

**Full answer:**

Year 3's bug: the cart badge showed 2, the cart page 3 and the mini-cart 1, because each kept its own copy of the cart ([Chapter 10](#ng-state)). The fix was one owner:

```ts
// cart-store.ts
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CartApi);
  private readonly linesState = signal<readonly CartLine[]>([]);

  readonly lines = this.linesState.asReadonly();
  readonly count = computed(() => this.linesState().reduce((n, l) => n + l.qty, 0));
  readonly subtotal = computed(() =>
    this.linesState().reduce((sum, l) => sum + l.qty * l.unitPriceMinor, 0),
  );

  add(productId: string, qty: number): void {
    this.api.add(productId, qty).subscribe((lines) => this.linesState.set(lines));
  }
}
```

The same store with NgRx SignalStore (shape; check the NgRx docs for your version):

```ts
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<{ lines: readonly CartLine[] }>({ lines: [] }),
  withComputed(({ lines }) => ({
    count: computed(() => lines().reduce((n, l) => n + l.qty, 0)),
  })),
  withMethods((store, api = inject(CartApi)) => ({
    add(productId: string, qty: number): void {
      api.add(productId, qty).subscribe((lines) => patchState(store, { lines }));
    },
  })),
);
```

| Need | Choice |
|---|---|
| One component's UI state | Local `signal` |
| A feature's shared state | Service with signals |
| Many features, consistent patterns, entities | NgRx SignalStore |
| Many teams, strict event flow, devtools history | Classic NgRx Store and Effects |
| Data owned by the backend | Resources or a server-state cache |
| Filters, sort, page, selected tab | The URL |

**What great candidates add:**
- Unidirectional flow: state goes down, events go up, and only the owner writes.
- Immutability is what makes `computed`, OnPush and pure pipes work.
- NgRx 22 requires Angular 22, so library versions move with the framework.

**Red flags:**
- Choosing NgRx Store for a three-screen app.
- Public writable signals on a store.

**Follow-up:** *When is classic NgRx Store worth its ceremony?*

**Answer:** When many teams change shared state and you need every change to be an explicit, named action that can be logged, replayed and inspected in devtools; when cross-feature side effects are complex; and when consistency across a big organisation matters more than brevity. The cost is boilerplate and indirection, so new developers like Yash need longer to follow a feature.

**Follow-up:** *Where should the category page's filters and sort order live?*

**Answer:** In the URL query parameters. They're shareable, bookmarkable, survive a refresh, work with Back and Forward, and render on the server. With `withComponentInputBinding()`, they arrive as inputs, and the page derives everything with `computed`. A store copy of the same state creates two sources of truth.

**Follow-up:** *Why separate server state from client state?*

**Answer:** They have different problems. Server state is a **cache** of data someone else owns: it goes stale, needs refetching and invalidation, and has loading and error states. Client state (an open panel, a draft) is owned by the UI and is always current. Mixing them in one store leads to stale product prices sitting next to fresh UI flags, with nobody responsible for refreshing them.

---

### Q39. How do you test components that use signals and HTTP?

**Short answer:** Use `TestBed` (zoneless by default) with Vitest (the default runner for new CLI projects). Set signal inputs with `fixture.componentRef.setInput()`. Provide `provideHttpClient()` and then `provideHttpClientTesting()`, and use `HttpTestingController` to expect and flush requests. Run change detection and effects with `TestBed.tick()` and wait with `await fixture.whenStable()`. Assert on the **DOM**, not private fields, and call `verify()` to catch unexpected requests.

**Full answer:**

```ts
// product-page.spec.ts
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductPage } from './product-page';

describe('ProductPage', () => {
  it('shows the product once the request resolves', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ProductPage);
    const http = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('slug', 'noise-cancelling-headphones');
    TestBed.tick(); // runs change detection and effects, so the resource sends its request

    http.expectOne('/api/products/noise-cancelling-headphones').flush({
      id: 'p-1',
      slug: 'noise-cancelling-headphones',
      name: 'Noise-cancelling headphones',
      price: 19900,
    });
    await fixture.whenStable();

    const heading: HTMLElement | null = fixture.nativeElement.querySelector('h1');
    expect(heading?.textContent).toContain('Noise-cancelling headphones');
    http.verify();
  });
});
```

The test drives the component in this order:

```mermaid
sequenceDiagram
  participant T as Test
  participant P as ProductPage
  participant H as HttpTestingController
  T->>P: setInput slug, as a parent binding would
  T->>P: TestBed.tick runs change detection and effects
  P->>H: httpResource sends GET /api/products/noise-cancelling-headphones
  T->>H: expectOne the URL, then flush a product
  H-->>P: Response delivered
  T->>P: await fixture.whenStable
  T->>P: Query the h1 and assert the product name
  T->>H: verify, so no unexpected requests remain
```

The exact calls to flush effects and resources have shifted between versions, so check the testing guide for yours. The principles don't change: drive the component through its public surface (inputs, DOM events), stub only the **network boundary**, and assert what a user would see. See [Chapter 14](#ng-testing).

**What great candidates add:**
- Services with signals often need no `TestBed` at all: construct, call methods, read signals. Use `TestBed.runInInjectionContext` for code that calls `inject()`.
- Angular Testing Library queries by role and label, which tests accessibility for free; component harnesses give stable APIs for Angular Material components.
- Order matters: `provideHttpClient()` before `provideHttpClientTesting()`.

**Red flags:**
- Asserting on `component['privateSignal']()`.
- Mocking every child component and service, so the test proves nothing.

**Follow-up:** *Why `setInput('slug', …)` instead of `component.slug = …`?*

**Answer:** A signal input is a read-only `InputSignal`; you can't assign to it. `setInput` goes through Angular, exactly as a parent binding would, so it updates the signal and marks the OnPush view dirty. It also works for decorator inputs, so tests don't care which kind the component uses.

**Follow-up:** *2,400 unit tests passed, but a release broke the checkout coupon field. How did that happen?*

**Answer:** The tests mocked everything: the coupon component was tested with a fake store, the store with a fake API, and nothing tested them **together** against a realistic response. A change to the API's error shape broke the real path. The fix: integration-style component tests with real children and `HttpTestingController` at the edge, contract tests with Vivek's API, and a handful of Playwright tests for the money paths. That's the testing-trophy argument in [Chapter 14](#ng-testing).

**Follow-up:** *How do you test the search box's 250 ms debounce without waiting?*

**Answer:** Use fake timers. With Vitest, `vi.useFakeTimers()`, type into the input, `vi.advanceTimersByTime(250)`, then `TestBed.tick()` and expect exactly one request with `expectOne`. Type twice within 250 ms and assert that only the latest query was requested, which also proves the `switchMap` behaviour from Q22.

---

### Q40. What does zoneless change detection mean, and what breaks when you adopt it?

**Short answer:** Zone.js patched browser async APIs so Angular could guess when "something might have changed" and check the app. Zoneless removes zone.js, and Angular schedules change detection only when it's told something changed: a signal read in a template changes, a template or host listener fires, `markForCheck` is called (including by `AsyncPipe`), `ComponentRef.setInput` is called, or a dirty view is attached. Zoneless has been the default for new apps since v21; `provideZonelessChangeDetection()` has been stable since v20. Code that mutates plain fields in timers or promises, or waits for `NgZone.onStable`, must change.

**Full answer:**

**Black Friday year 3.** QuickCart trialled zoneless on the Storefront. A countdown timer and live stock counters had been refreshing the **whole** storefront every second under zone.js. Under zoneless, with signals, only the countdown's own view refreshes. But two things broke: a component that updated a plain field in a `setTimeout` stopped updating, and a scroll-restoration helper that waited for `NgZone.onStable` never ran, because `onStable` doesn't emit without zone.js. See [Chapter 11](#ng-change-detection).

```ts
// countdown.ts
@Component({
  selector: 'qc-countdown',
  template: `<span class="countdown">{{ remaining() }}</span>`,
})
export class Countdown {
  readonly endsAt = input.required<number>();
  private readonly now = signal(Date.now());
  protected readonly remaining = computed(() => formatRemaining(this.endsAt() - this.now()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const id = setInterval(() => this.now.set(Date.now()), 1000);
      destroyRef.onDestroy(() => clearInterval(id));
    });
  }
}
```

The timer starts only in the browser, writes a **signal**, and the signal marks just this view.

| Works without changes | Needs changing |
|---|---|
| Signals read in templates | Plain fields set in `setTimeout` or `.then()` |
| Template and host event listeners | `NgZone.onStable` and `onMicrotaskEmpty` waiters |
| `AsyncPipe` | Third-party callbacks that set plain fields |
| `ComponentRef.setInput` | Reactive forms `setValue` with nothing else marking the view |

For SSR, zone.js used to tell Angular when the app was "done". Zoneless apps use `PendingTasks` (HttpClient already registers its requests) and the `pendingUntilEvent()` operator for custom async work.

**What great candidates add:**
- Benefits: no zone.js in the bundle, fewer and smaller change detection passes, clearer stack traces, and no surprises from third-party code running "inside the zone".
- In tests, `TestBed` is zoneless by default; prefer `await fixture.whenStable()` over `fakeAsync`-era habits.
- Opting back in is possible with `provideZoneChangeDetection()` for an app that isn't ready.

**Red flags:**
- "Zoneless means change detection is manual."
- Sprinkling `detectChanges()` instead of moving state into signals.

**Follow-up:** *The scroll-restoration helper waited for `ngZone.onStable` before measuring. What replaces it?*

**Answer:** `afterNextRender` with a `read` phase: it runs once, after the next render, in the browser, which is exactly "the DOM is ready to measure". For repeated measurements after every render, `afterEveryRender`, used sparingly.

**Follow-up:** *A third-party map library updates a value in its own callback, and the UI doesn't refresh. Fix?*

**Answer:** Write the value into a **signal** inside the callback; the signal schedules the refresh. If the library mutates its own objects that a template reads, call `markForCheck` from a `ChangeDetectorRef` you injected. If a whole legacy area depends on zone behaviour, keep `provideZoneChangeDetection()` for that app while you migrate, rather than patching each component.

**Follow-up:** *How does SSR know a zoneless app is ready to serialise?*

**Answer:** Angular waits until there are no pending tasks. `HttpClient` requests count automatically. For other async work, such as reading from a cache before rendering, register it with `PendingTasks`, or pipe an observable through `pendingUntilEvent()`, so the server doesn't send HTML before the data is in it. Forgetting this gives you server HTML with empty sections and a hydration mismatch risk.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Signal or observable for "the current cart"? | Signal |
| Signal or observable for "every keystroke"? | Observable or events |
| Derived but user-overridable value? | `linkedSignal` |
| Which operator for a search box? | `switchMap` |
| Which operator for a Refund button? | `exhaustMap`, plus a server idempotency key |
| `shareReplay` on an infinite stream? | `{ bufferSize: 1, refCount: true }` |
| Where does `takeUntilDestroyed` go in the pipe? | Last |
| `httpResource` for a POST? | No; reads only |
| Async validator that never completes? | The control stays `PENDING` forever |
| What does plain `@defer` render on the server? | The `@placeholder` |
| Default change detection in v22? | OnPush; old behaviour is `Eager` |
| Good LCP, INP, CLS? | 2.5 s or less, 200 ms or less, 0.1 or less |
| Is a route guard security? | No; the API is |
| Zoneless default since? | v21 for new apps |

## Sources

- angular.dev, *Signals* guide (including `linkedSignal`, effects and `untracked`): https://angular.dev/guide/signals
- angular.dev, *Async reactivity with resources* and *httpResource* guides: https://angular.dev
- angular.dev, *RxJS interop* guide (`toSignal`, `toObservable`, `takeUntilDestroyed`, `rxResource`): https://angular.dev
- angular.dev, *Reactive forms*, *Typed forms*, *Custom form controls* and *Signal Forms* guides: https://angular.dev
- angular.dev, *HTTP client* guide (interceptors, `HttpContextToken`, testing): https://angular.dev
- angular.dev, *Routing* guides (guards, resolvers, `RedirectCommand`): https://angular.dev
- angular.dev, *Deferred loading with @defer*, *Incremental hydration* and *Server-side rendering* guides: https://angular.dev
- angular.dev, *Zoneless* and *Skipping component subtrees* (OnPush) guides: https://angular.dev
- angular.dev, *Image optimization* (`NgOptimizedImage`) guide: https://angular.dev
- angular.dev, *Testing* guides (component testing, `HttpTestingController`): https://angular.dev
- Angular CDK, *Scrolling* (virtual scroll) docs: https://material.angular.dev
- RxJS documentation (operators, `share`, `shareReplay`, subjects): https://rxjs.dev
- NgRx documentation (SignalStore, Store, Effects): https://ngrx.io
- web.dev, *Web Vitals* (LCP, INP, CLS and thresholds): https://web.dev/articles/vitals
- MDN Web Docs (`AbortController`, `beforeunload`, `content-visibility`): https://developer.mozilla.org

**Next:** [Interview bank · Tier 3, principal and architect](#ng-interview-tier3).
