---
title: Interview bank · Tier 2, signals, RxJS, forms and performance
track: Angular
date: 2026-12-01
summary: Twenty-two intermediate-to-senior Angular questions on signals, RxJS, async resources, enterprise forms, interceptors, rendering and performance, each with a QuickCart answer, red flags and the hard follow-ups interviewers use to find the edges of your knowledge.
---

Pankaj has opened one order after another since six in the morning. Around noon, the tab with QuickCart Admin crashes, just like yesterday. "What did you do?" asks the helpdesk. "My job," says Pankaj. After these 22 questions, you can say what goes wrong in a case like this, how you repair it, and what the repair costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain when to use signals and when to use observables
- Describe how common production failures happen and how to fix them
- Answer questions on forms, interceptors and routing
- Explain how to make a large Angular app faster

## In short

This is part 2 of the Angular interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?". Tier 2 asks "do you know where they **break**?". Every question here includes a well-known production failure:

- the search box that shows results for "head" after you typed "headphones";
- the admin tab that crashes after six hours;
- the refund sent twice;
- the 14 token refreshes at the same time;
- the carousel (sliding banner) that stopped after an upgrade.

Interviewers love these, because a memorised definition does not survive the second follow-up.

> **Aha!** A mid-level answer names the API. A senior answer names the API, **how it fails**, the fix, and what the fix costs. Practise saying all four.

## How to use this tier

At this level, the name of the right function is only the beginning of an answer.

[Tier 1](#ng-interview-tier1) explains the scoring and the five-step answer method (clarify, mechanism, modern vs legacy, trade-offs and failures, proof). In this tier, interviewers focus more on two of them:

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

> **Try this yourself:** answer each follow-up out loud **before** you read its answer. Most follow-ups on this page come from real incidents in QuickCart's story. If you cannot answer one, the linked chapter shows exactly how it happened.

---

## Signals in depth

### Q19. Signals or observables: what's the difference, and when do you use each?

> **The idea:** A signal holds a value you can read now. An observable delivers values as time passes.

**Short answer:**

- A **signal** is a value that changes over time. It always has a current value. You read it directly (synchronously). Angular tracks who reads it, so it updates only those places.
- An **observable** is a stream of events over time. It may have no current value. It can be async and cancellable. It has operators for timing and overlapping work (`debounceTime`, `switchMap`, `retry`).

Use signals for **state** that the screen shows. Use observables for **events and async workflows**. Use the interop functions to move between them.

**Full answer:**

In year 2, Pankaj's live order dashboard in QuickCart Admin had 300 widgets. Every total was in a getter that ran thousands of times. Moving that state to signals fixed the slow rendering ([Chapter 5](#ng-signals)).

But the live order **feed** stayed an observable. It is a stream of events that needs grouping and cancelling ([Chapter 6](#ng-rxjs)).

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

RxJS handles time (group the feed every 250 ms). The signal keeps the result. `computed` builds new values from it.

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
- Signals replace `BehaviorSubject` used as state. They do not replace all of RxJS.
- Signals send "I have changed" messages and calculate values only when someone reads them. So a `computed` that nobody reads costs nothing.
- The link between them is `@angular/core/rxjs-interop`: `toSignal`, `toObservable`, `takeUntilDestroyed`, `rxResource`.

**Red flags:**
- "Signals replace RxJS."
- Wrapping every HTTP call in `toSignal` without thinking about when it subscribes (Q25).

**Follow-up:** *Why is a signal a poor fit for click events?*

**Answer:** A signal holds a value, not events. Suppose Geeta clicks "Add to cart" twice for the same product and you `set` the same data twice. The second set is ignored, because it is equal.

Also, several sets in a row become only the latest value before anyone reads. Events belong in outputs, event handlers or observables, where every event counts.

**Follow-up:** *What does "glitch-free" mean, with an example?*

**Answer:** Say `subtotal` and `shipping` are both `computed` from `cart`, and `total` is `computed` from both. When `cart` changes, nobody ever sees a `total` made from the new subtotal and the old shipping. With two RxJS streams joined by `combineLatest`, a change in their common source can send a middle value with one new and one old part.

This can show a wrong total for a moment. "Glitch-free" means this cannot happen.

**Follow-up:** *Are signals push or pull?*

**Answer:** Both. Writing a signal **pushes** a "changed" message to the things that depend on it, but nothing is calculated yet. Values are **pulled** when someone reads them. A `computed` calculates again only if one of its inputs really changed. That is why 300 widgets reading cheap signals cost much less than 300 getters.

---

### Q20. `computed`, `effect` or `linkedSignal`: how do you choose?

> **The idea:** Ask what you need: a calculated value, a calculated value the user can change, or an action in the outside world.

**Short answer:**

- `computed` builds **read-only** state from other signals. It is lazy (calculated when read) and remembers its result.
- `linkedSignal` gives a **writable** value that **resets** when its source changes. Use it for "a default that the user can change". For example, the shop suggests normal delivery, and the shopper takes express. With a new address, the suggestion starts again.
- `effect` runs **side effects** (actions on the outside world): storage, logging, a canvas, a third-party widget.

The docs call effects "the last API you reach for". If you copy one signal into another inside an effect, you really wanted `computed` or `linkedSignal`.

**Full answer:**

Pankaj's order board has a region filter and a selected order. When the filter changes, the selection stays if the order is still visible. If not, it jumps to the first visible order. But Pankaj can still click a different one. So the value is built from other data **and** is writable:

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

`selectedOrderId.set('QC-20417')` works when Pankaj clicks a row. A filter change calculates it again. The effect saves to `localStorage`, a non-signal API, which is exactly its job.

This is why the selection is a `linkedSignal` and not an effect, followed through one region change:

```mermaid
sequenceDiagram
  participant G as Pankaj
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
- Effects run **later**, when Angular schedules them, not at the moment of `set`. Code that sets a signal and expects the effect to have run already is wrong.
- `afterRenderEffect` exists for effects that must read or write the DOM after drawing.
- Since v19 you may write signals inside effects without a special flag. But "may" does not mean "should".

**Red flags:**
- `effect(() => this.total.set(this.a() + this.b()))`.
- HTTP calls inside `computed`.

**Follow-up:** *Why not reset `selectedOrderId` with an effect when the filter changes?*

**Answer:** Between the filter change and the effect run, there is a moment when the selection points to an order that is not visible. Anything drawn in that moment shows mixed-up state. You also get hard ordering problems and possible loops. `linkedSignal` calculates directly whenever someone reads it, so there is no middle state.

**Follow-up:** *Can a `computed` write to another signal?*

**Answer:** No. Angular throws an error (NG0600) if you write to a signal inside a `computed`, because it must be pure (no side effects). If you feel you need this, you want a side effect (use an `effect` rarely) or a writable built value (use `linkedSignal`).

**Follow-up:** *Give three legitimate uses of `effect` in QuickCart.*

**Answer:**

- Saving Pankaj's filter to `localStorage`.
- Sending a "cart changed" analytics event (with `untracked` around the call, Q21).
- Sending new data into a third-party chart library on the Admin dashboard.

All three move data **out** of Angular's signals into something that does not understand signals.

---

### Q21. What are the common `effect` pitfalls, and what does `untracked` do?

> **The idea:** An effect watches everything it reads, even in places you don't notice. `untracked` lets you read without being watched.

**Short answer:** An effect tracks **every** signal that it reads during a run, also signals read deep inside functions that it calls. `untracked(() => …)` runs code without tracking what it reads. The classic problems are:

- hidden dependencies;
- endless loops (writing a signal that the effect reads);
- reads inside an `if` that silently drop dependencies;
- reads after `await`, which are not tracked;
- effects created outside an injection context;
- expecting effects to run immediately.

**Full answer:**

In year 2, QuickCart Admin sent duplicate "cart changed" analytics events every time a session refreshed. The effect should only react to the cart count. But `analytics.track()` also read the session's user signal and a consent signal inside. So the effect ran again when either changed.

```ts
// cart-analytics.ts
constructor() {
  effect(() => {
    const count = this.cart.count(); // the only intended dependency
    untracked(() => this.analytics.track('cart_count_changed', { count }));
  });
}
```

The other problems, with their fixes:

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

An effect that reads and writes the same signal starts itself again and can loop. An effect created in a constructor or field initializer lives as long as that component. Elsewhere, pass `{ injector }`, or keep the returned `EffectRef` and call `destroy()`. See [Chapter 5](#ng-signals).

**What great candidates add:**
- `untracked` is a clear statement: "I read this but do not depend on it". So reviewers should see it as intent, not a hack.
- An effect's list of dependencies is **found again on every run**. That is why reads inside an `if` behave this way.
- Async work that needs cancelling belongs in `resource` or RxJS, not in `async` effects.

**Red flags:**
- `async` effects that fetch data.
- Not knowing why an effect "runs too often".

**Follow-up:** *Is heavy use of `untracked` a code smell?*

**Answer:** A few uses are normal, mostly for logging, analytics or calling services that you do not own. If every effect needs it, the effects probably do work that belongs in event handlers or `computed`. Then the code fights the reactive model instead of using it.

**Follow-up:** *Rohan's test sets a signal and immediately asserts that `localStorage` was written. It fails. Why?*

**Answer:** Effects are scheduled. They do not run at the moment of `set`. In tests, run them with `TestBed.tick()` (older code uses `TestBed.flushEffects()`, now deprecated), then check. In app code, do not depend on the exact moment an effect runs.

**Follow-up:** *What happens if an effect writes to a signal that a parent template has already rendered?*

**Answer:** Angular has to refresh that view again in the same cycle. Recent versions run the refresh again for views marked by signals instead of throwing. But each loop is wasted work, and a chain of writes that never stops ends in an error.

It is another sign that the value should be a `computed` or `linkedSignal`.

---

## RxJS that survives production

### Q22. Explain `switchMap`, `mergeMap`, `concatMap` and `exhaustMap`.

> **The idea:** All four run a new job for each new value. They differ in what happens if the earlier job is still running.

**Short answer:** All four take each value from the outer stream, turn it into an inner observable (usually an HTTP call) and join the results. They differ when a new value arrives **while the old inner observable still runs**:

- `switchMap` cancels the old one.
- `mergeMap` runs both at the same time.
- `concatMap` puts the new one in a queue until the old one finishes.
- `exhaustMap` ignores the new one until the old one finishes.

**Full answer:**

Two QuickCart incidents from year 2 ([Chapter 6](#ng-rxjs)):

- **The search race.** The Storefront search used `mergeMap`. A shopper typed "head", waited, then typed "headphones". Both requests ran. The "head" query was slower and arrived **last**, so its results replaced the "headphones" results.
- **The double refund.** A support agent double-clicked **Refund** on Geeta's order QC-20417. Each click sent a POST. Anjali was not happy.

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

Note the `catchError` **inside** the `switchMap`. If it were outside, one failed search would end the whole stream. The search box would then stop working without any message.

| Operator | New value while busy | Use for | Danger |
|---|---|---|---|
| `switchMap` | Cancel the old inner | Search, route params, "latest wins" reads | Cancelling writes |
| `mergeMap` | Run both | Independent parallel work | Races, unbounded concurrency |
| `concatMap` | Queue | Ordered writes, autosave | Queues grow if the source is fast |
| `exhaustMap` | Ignore | Submit, login, pay, refund | Silently drops input |

**What great candidates add:**
- `mergeMap(fn, 4)` limits how many run at once, so 500 bulk deletes do not open 500 connections.
- Operators in the browser improve the user experience. To be correct with money, you need **idempotency keys on the server** (keys that stop doing the same action twice).
- Where you put the inner `catchError` decides if one error ends the stream.

**Red flags:**
- `switchMap` for everything.
- Nested `subscribe` calls instead of a flattening operator.

**Follow-up:** *You switched a search autocomplete from mergeMap to switchMap. Why did that fix the race condition, and when would switchMap actually cause data loss in a save/POST request?*

**Answer:** With `mergeMap`, every request stayed alive. The response that arrived **last** won, even if it was not for the **newest** query. `switchMap` unsubscribes from the old request as soon as a new query arrives.

For `HttpClient`, unsubscribing cancels the request. Even if the server answers, the response is not delivered. So only the newest query can update the results, and arrival order no longer matters.

The same cancelling is dangerous for writes. Unsubscribing only stops the **browser from listening**. It does not undo anything on the server. Imagine a cart editor that sends `POST /cart/lines` with `switchMap` for each "add". Geeta adds item A, then quickly item B. The add-A request is cancelled, and one of two bad things happens:
1. The cancel reached the server first, so item A was **never saved**, but the screen already showed it. That is data loss.
2. The server processed A anyway, but the browser never saw the response. The screen and server now disagree.

`switchMap` is safe for writes only in one case. Each request has the **complete** latest state, and the server treats it as "replace with this" (an idempotent PUT of the full draft). Then a later save fully replaces a cancelled one.

Some changes are small (add this, charge this, refund this). For these, use `concatMap` to keep all writes in order, or `exhaustMap` for submit buttons. Also add an idempotency key on the server.

**Follow-up:** *Anjali asks: "Does `exhaustMap` mean we can never refund twice?"*

**Answer:** No. It only protects one stream in one browser tab. These all get around it: two tabs, a browser retry, a bad proxy that repeats the request, or two agents on the same order.

The guarantee must be on the server. Vivek's refund API accepts an **idempotency key**. For a repeated key, it returns the first result.

The client creates the key once for each refund and sends it on every try. `exhaustMap` and a disabled button are a good user experience on top.

**Follow-up:** *Your autosave uses `concatMap`, and Divya types fast on a slow network. What goes wrong, and what would you change?*

**Answer:** Every keystroke starts a save that waits behind the earlier one. The queue grows, saves arrive seconds late, and all of them send nearly the same data. First wait for a pause (`debounceTime(800)`).

Each save sends the **full** draft as an idempotent PUT, so it is then fine to skip middle saves. Use an "one in progress plus the latest waiting" pattern, or `switchMap` on that idempotent PUT. Show "Saving…" and "Saved", so Divya trusts it.

---

### Q23. When do you use the different subjects, and how does `shareReplay` work?

> **The idea:** Subjects differ in what a late subscriber receives. `shareReplay` lets many subscribers share one source.

**Short answer:**

- A `Subject` sends events to current subscribers and remembers nothing.
- A `BehaviorSubject` holds a current value and needs a first value.
- A `ReplaySubject(n)` replays the last `n` values to late subscribers.
- An `AsyncSubject` sends only the last value, when it completes.
- `shareReplay` shares **one** subscription to a source among many subscribers and replays recent values. For anything that lives long, use `shareReplay({ bufferSize: 1, refCount: true })`.

For example, somebody joins a group chat late. With a `Subject`, they see only new messages. With a `BehaviorSubject`, they also see the last one, and with a `ReplaySubject(3)` the last three.

**Full answer:**

In year 3, QuickCart's "god service" (one service that does everything) held 40 `BehaviorSubject`s. Each had a public `next`, so any component could change any state ([Chapter 10](#ng-state)). The modern split is: **state in signals, events in subjects**, and subjects stay private.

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
- `shareReplay` does **not** cache errors. It resets, so the next subscriber starts a new request.
- Show `asObservable()`, never the subject, so only the owner can send values.
- A cache with one entry per key (a `Map` of shared observables) needs a way to remove old entries, or it leaks memory.

**Red flags:**
- `subject.value` read everywhere, as a global variable.
- `shareReplay(1)` on an infinite stream in a component.

"I always write `shareReplay(1)`," says the candidate. "It's shorter."

"Pankaj closes the last screen with the live feed," says the interviewer. "Who tells the feed to stop?"

**Follow-up:** *What's the difference between `shareReplay(1)` and `shareReplay({ bufferSize: 1, refCount: true })`?*

**Answer:** By default, `refCount` is false. After the first subscribe, the source subscription stays **even when every subscriber has gone**. For an HTTP call that completes, this is a harmless cache.

For Pankaj's WebSocket feed, it keeps the connection and its buffers alive forever. With `refCount: true`, the source is unsubscribed when the last subscriber leaves. The next subscriber starts a new one.

**Follow-up:** *The cached categories request failed once. Does every later subscriber get the error?*

**Answer:** No. Subscribers that are active when it fails get the error. But `shareReplay` resets on error, so the next subscriber starts a new request. That is usually what you want. If short failures are common, add `retry` with backoff before `shareReplay`.

**Follow-up:** *When would you still choose a `BehaviorSubject` in v22?*

**Answer:** When the users of the value are RxJS pipelines (time operators, joining with other streams), in libraries that offer observable APIs, or in existing code that works. For new state that templates show, a signal is simpler and needs no subscription. You can always convert at the edge with `toObservable`.

---

### Q24. How do memory leaks happen in Angular apps, and how does `takeUntilDestroyed` help?

> **The idea:** A leak means something that should be gone is still being held. A subscription that is never ended is a common cause.

**Short answer:** A leak happens when something long-lived keeps a reference to something that should be gone. Examples: a subscription to an endless stream, a global event listener, a timer, a third-party widget never destroyed, or a root service that stores components or DOM nodes.

`takeUntilDestroyed()` completes a stream when its component, directive or service is destroyed. Put it **last** in the pipe. Prove the fix with heap snapshots (memory pictures).

**Full answer:**

**Pankaj's crash (year 2).** Pankaj keeps QuickCart Admin open 10 hours a day on a shared warehouse PC. Every time he opened an order, the component subscribed to the live order feed and never unsubscribed.

At about 40 opens an hour, after six hours there were about 240 "zombie" subscriptions. Each updated a destroyed component and kept its DOM in memory. The tab crashed. See [Chapter 6](#ng-rxjs).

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

Where you put `takeUntilDestroyed` decides what the destroy really stops:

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

**Finding a leak** in Chrome DevTools:

1. Take a heap snapshot.
2. Open and close the order detail 20 times.
3. Force garbage collection (memory cleanup).
4. Take another snapshot and compare.

Look for growing counts of the component class and for **detached** DOM elements (removed from the page but still in memory). The "DOM nodes" and "JS heap size" lines in the Performance monitor should go up and come back down, not rise forever.

**What great candidates add:**
- `AsyncPipe`, `toSignal`, `rxResource` and `httpResource` clean up automatically.
- `takeUntilDestroyed` does not remove listeners added with `addEventListener`, timers or third-party widgets. Use `DestroyRef.onDestroy` for those.
- Root services and their subscriptions live as long as the app. That is fine, if they do not collect references to short-lived things.

**Red flags:**
- "Angular garbage-collects subscriptions."
- Manual `unsubscribe` in `ngOnDestroy` for ten fields, one of which is always forgotten.

**Follow-up:** *Does it matter where `takeUntilDestroyed()` sits in the pipe?*

**Answer:** Yes. If it is **before** `switchMap`, destroying the component completes the outer stream. But `switchMap` keeps its current inner subscription alive until that inner one completes, and a live feed never completes.

So the leak stays. Put it last, so it unsubscribes from everything above it. The same rule applies to `shareReplay` and other operators that keep their own subscriptions.

**Follow-up:** *Rohan calls `takeUntilDestroyed()` inside `ngOnInit` and gets NG0203. Why, and what's the fix?*

**Answer:** With no argument, it calls `inject(DestroyRef)`. That only works in an injection context, and `ngOnInit` is not one. Either subscribe in the constructor (as above), or inject `DestroyRef` in a field (`private readonly destroyRef = inject(DestroyRef)`) and pass it: `takeUntilDestroyed(this.destroyRef)`.

**Follow-up:** *You fixed the subscriptions, but the heap still grows. Where next?*

**Answer:** Check for event listeners on `window` or `document` that are never removed, and `setInterval` timers. Check chart or map widgets that need an explicit `destroy()`. Check for a root cache keyed by order ID that never removes entries. Check for functions in a logger that keep component instances.

Detached DOM nodes in the heap snapshot show what keeps them, which usually names the cause.

---

### Q25. What are the pitfalls of `toSignal` and `toObservable`?

> **The idea:** These two functions join signals and observables. Their timing and first values can surprise you.

**Short answer:**

- `toSignal` subscribes **immediately** when created and stays subscribed until its injection context is destroyed.
- Its value is `undefined` until the first value arrives, unless you pass `initialValue` (or `requireSync: true` for sources that send at once).
- An error from the observable is **thrown again when you read** the signal.
- Create it once, in an injection context, not on every call.
- `toObservable` sends through an effect, so it is async. After many fast changes, it delivers only the **latest** value.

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

For this case, `httpResource` (Q26) is simpler. And `toObservable` joins fast changes into one. For example, a test sets "h", "he" and "hea" in a row, and only "hea" comes out:

```ts
const step = signal(1);
toObservable(step).subscribe((v) => console.log(v));
step.set(2);
step.set(3);
// Logs 3 once the effect runs, not 1, 2, 3.
```

"The list comes in a moment, so I don't need a first value," says the candidate.

"And what does the template get in that moment?" asks the interviewer.

It gets `undefined`, the second line here:

| Pitfall | Symptom | Fix |
|---|---|---|
| Created outside an injection context | NG0203 | Create in a field or constructor, or pass `{ injector }` |
| No initial value | `undefined` in the type and first render | `initialValue`, or `requireSync` for synchronous sources |
| Source errors | Template throws on read | `catchError` inside the pipe |
| Eager subscription | Requests for data nobody shows | `httpResource`, or create it where it's used |
| Mutated object re-emitted | No update (`Object.is`) | Emit new objects |
| `toObservable` bursts | Missing intermediate values | Keep true event streams as observables |

**What great candidates add:**
- A `toSignal` in a root service lives as long as the app. In a component, it lives until the component dies.
- `manualCleanup` exists for rare cases where you control the lifetime yourself.
- `toObservable` also needs an injection context, because it creates an effect.

**Red flags:**
- `toSignal` inside `computed`.
- Using `toObservable(signal)` as an event bus (a channel for events).

**Follow-up:** *A `toSignal` over an HTTP call fires a request on every page load, even though the panel that shows it is collapsed. Why?*

**Answer:** `toSignal` subscribes when it is **created** (when the component is built), not when the signal is first read. You can:

- move the panel into its own component that is only created when opened (`@if` or `@defer`);
- use `httpResource` with params that return `undefined` until the panel opens, so it stays `idle`.

**Follow-up:** *Why does `toObservable(query)` "miss" keystrokes in a unit test that sets the signal three times in a row?*

**Answer:** It is not a stream of every `set`. It sends from an effect, and when the effect runs, only the latest value is visible. For search this is usually fine (you wait for a pause anyway).

If every value matters, keep the original events as an observable, for example by pushing `(input)` events into a `Subject`.

**Follow-up:** *When would you use `requireSync: true`?*

**Answer:** Use it when the source always sends a value immediately on subscribe, such as a `BehaviorSubject` or a stream with `startWith`. Then the signal's type does not include `undefined`. If the promise is broken, Angular throws an error at once. That is better than a silent `undefined`.

---

### Q26. Explain `resource`, `httpResource` and `rxResource`.

> **The idea:** These tools load async data and hand it to you as signals. They are for reading data, not for changing it.

**Short answer:** They turn async data into **signals**, and they are stable in v22.

- `resource({ params, loader })` runs an async loader when `params` changes. It cancels the old load with an `abortSignal`. It offers `value()`, `hasValue()`, `error()`, `isLoading()`, `status()` and `reload()`.
- `httpResource` is the `HttpClient` version for GET reads, so interceptors apply.
- `rxResource` uses an observable `stream` instead of a promise.

Use them for **reads**. Use `HttpClient` methods for changes.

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

`httpResource` uses `HttpClient`, so the correlation-ID and sign-in interceptors run. A plain `fetch` inside `resource` would skip them. So use `resource` for non-HTTP async sources (IndexedDB, a Web Worker) and `httpResource` for HTTP. `rxResource({ params, stream })` from `@angular/core/rxjs-interop` fits when the source is already an observable, such as a live stock feed (shape only):

```ts
protected readonly stock = rxResource({
  params: () => this.sku(),
  stream: ({ params: sku }) => this.stockFeed.watch(sku),
});
```

Statuses are `'idle' | 'error' | 'loading' | 'reloading' | 'resolved' | 'local'`. Reading `value()` in the error state throws an error, so check with `hasValue()`. See [Chapter 6](#ng-rxjs).

How a resource moves between these statuses:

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
- `httpResource` has a `parse` option (for example a Zod schema) to check the response. It also has `.text()`, `.blob()` and `.arrayBuffer()` versions.
- Setting `value` yourself moves the status to `'local'`. This is useful for optimistic updates (show the result before the server confirms) before a `reload()`.
- The loader gets `previous`, so it can decide what to do based on the last status.

**Red flags:**
- `httpResource` for POSTs.
- Reading `value()` with no `hasValue()` or error handling.

"It's so short, I'd use it for the order too," says the candidate.

"The shopper changes the address while it runs," says the interviewer. "What happens to the order?"

**Follow-up:** *Why not use `httpResource` for "Place order"?*

**Answer:** A resource is **reactive**: it runs again when its params change, and it cancels the running request. A payment POST must not fire because a signal changed, or be cancelled because another signal changed.

Changes are commands from the user. Call `HttpClient.post` from the handler, protect it with `exhaustMap` or a "pending" flag, and send an idempotency key.

**Follow-up:** *The slug changes while the product is still loading. What happens?*

**Answer:** The resource cancels the old request with its abort signal (for `httpResource`, the HTTP request is cancelled). It sets the status to `'loading'` and runs the loader for the new slug. An old response cannot overwrite the new product, so the search race from Q22 cannot happen.

`'reloading'` is different: it is a `reload()` that you call with the same params.

**Follow-up:** *How do you stop a resource from loading until the user picks a country?*

**Answer:** Return `undefined` from `params` until there is a country: `params: () => this.country() ?? undefined`. The resource stays `'idle'`, no request is sent, and it starts as soon as the country is set.

---

## Forms at scale

### Q27. How do typed reactive forms and async validators work?

> **The idea:** Typed forms let the compiler check each field's value. Async validators are slower checks that must finish.

**Short answer:** Typed reactive forms (since v14) work out each field's value type. So `form.getRawValue()` matches your model, and mistakes such as sending a price as text become compile errors. Use `NonNullableFormBuilder`, so `reset()` goes back to the first value instead of `null`.

Async validators (checks that take time) return an observable or promise of errors. They run only after the sync validators pass, set the field to `PENDING`, are cancelled when the value changes again, and **must complete**.

**Full answer:**

Year 3: EU seller sign-up, 60 fields, and an async "store name taken" check. The version with no types sent the price as the text "1,299.00". See [Chapter 8](#ng-forms).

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

The `timer(300)` wait works because Angular unsubscribes from the old async check when the value changes. `catchError` decides what happens when the check itself fails. Here the check **fails closed** (blocks, with a visible "couldn't check" error). Failing open (`of(null)`, lets it pass) is also reasonable, because the server checks again on submit.

**What great candidates add:**
- The server has the last word. Two sellers can both pass the check for the same name in the same second. The API returns 409 (conflict), and the client puts it on the field with `setErrors({ storeNameTaken: true })`.
- `updateOn: 'blur'` (check when the user leaves the field) greatly reduces the number of async checks.
- Store money as whole cents (integer minor units) to avoid decimal errors.

**Red flags:**
- An async validator over a stream that never completes.
- No plan for a submit while the form is `PENDING`.

**Follow-up:** *The seller clicks Submit while the name check is still running. What should happen?*

**Answer:** While any field is `PENDING`, `form.valid` is false, but `form.invalid` is also false. So `[disabled]="form.invalid"` lets the click through. Either also disable on `form.pending`, or on submit wait until the status settles: `form.statusChanges.pipe(startWith(form.status), filter((s) => s !== 'PENDING'), take(1))`. Then submit only if valid. Mark all fields as touched first, so errors show.

**Follow-up:** *Why is the async validator never called for an empty store name?*

**Answer:** Async validators run only when all sync validators pass. `Validators.required` fails on empty text, so the async check is skipped. That is the point: do not call the API for values that are already wrong. Disabled fields skip validation completely.

**Follow-up:** *Why is `new FormControl('')` typed `FormControl<string | null>`?*

**Answer:** Because `reset()` sets a normal field back to `null`. Pass `{ nonNullable: true }`, or use `NonNullableFormBuilder`. Then the type is `FormControl<string>` and `reset()` brings back the first value.

---

### Q28. What is `ControlValueAccessor`, and how do you build one properly?

> **The idea:** Angular forms don't know your custom input. This adapter passes values and events between them.

**Short answer:** `ControlValueAccessor` (CVA) is the adapter (connector) between Angular forms and your own input component.

- `writeValue` puts the model value into the view.
- `registerOnChange` gives you the function to call when the user changes the value.
- `registerOnTouched` gives you the function to call on blur (leaving the field).
- `setDisabledState` handles disabling.

You register it with `NG_VALUE_ACCESSOR`. With Signal Forms, the modern version is `FormValueControl<T>` with a `value` model. In v22 it also works with reactive and template-driven forms. Do not build both into one component.

**Full answer:**

QuickCart's money input shows "1,299.00" (or "1.299,00" in German) but stores **integer minor units** (129900, whole cents). This ended the "price as text" bug for good.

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

The internal state is in **signals**. This matters in v22: OnPush is the default, and reactive forms' `setValue` does not start change detection by itself. A CVA that kept the shown value in a plain field could show old text. A signal marks the view for refresh.

How each callback moves data between the form and the money input:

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

The Signal Forms version is much smaller (shape only; check the Signal Forms guide):

```ts
export class MoneyInput implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
}
```

**What great candidates add:**
- Errors from reading the text belong to the component (implement `Validator` with `NG_VALIDATORS`, returning `{ moneyFormat: true }`). Business rules such as a maximum price stay in the parent form.
- Use `useExisting` with `forwardRef`, and `multi: true`. If not, you replace every other value accessor.
- Accessibility: use a real `<input>` with a label, not a `div` with key handlers ([Chapter 13](#ng-a11y-i18n)).

**Red flags:**
- Calling `onChange` inside `writeValue`.
- Never calling the touched callback.

**Follow-up:** *The price field never shows its "required" error until Submit. Why?*

**Answer:** Error messages usually show when the field is "touched". It becomes touched only when the CVA calls the touched function that was registered. If you never call it on blur, `touched` stays false until submit marks everything. Connect `(blur)` to it.

**Follow-up:** *Divya's product form is dirty as soon as it loads. Why?*

**Answer:** The CVA calls `onChange` inside `writeValue` (for example after it reformats the value). That reports a **user** change while the **model** is writing. The field becomes dirty (changed), and values can bounce back and forth. `writeValue` must only update the view.

**Follow-up:** *Can one component implement both `ControlValueAccessor` and `FormValueControl`?*

**Answer:** It should not. The advice is to choose one. In v22, a `FormValueControl` also works with reactive and template-driven forms. So a design system that moves to Signal Forms can ship `FormValueControl` components and still serve older screens.

---

### Q29. Signal Forms vs reactive forms: what's different, and which would you choose?

> **The idea:** The main difference is the source of the data. Signal Forms start from your signal model, while reactive forms build control objects.

**Short answer:** Signal Forms (stable in v22, in `@angular/forms/signals`, needs v21+) build a form **from a signal model**. `form(model, schemaFn)` returns a tree of fields. Each field's state (`value`, `valid`, `errors`, `touched`, `pending`, `disabled`) is a signal.

You declare the validation rules in a schema function. Reactive forms build a separate tree of `FormControl` objects with observable `valueChanges`. For new forms in a signal-first codebase, Signal Forms are a good default.

Existing reactive forms stay, and helper tools let you move step by step.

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

`submit` marks fields as touched, skips the action when the form is invalid, and sends server errors back to the fields. The `FormRoot` directive (`[formRoot]`) can handle the `novalidate` and submit setup for you.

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
- Migration helpers are in `@angular/forms/signals/compat`: `compatForm`, and `SignalFormControl` (a signal form shown as a `FormControl`).
- Conditional rules (`applyWhen`, `hidden`, `disabled`) are in the schema, not spread over `valueChanges` subscriptions.
- `validateStandardSchema` lets a Zod or Valibot schema, shared with the API, do the validation.

**Red flags:**
- "Reactive forms are deprecated." They're fully supported.
- A full rewrite of every form only because the API is new.

**Follow-up:** *Where does the data live, and what's the equivalent of `getRawValue()`?*

**Answer:** In your model signal. The form reads and writes it, so `this.model()` always has the current value, also for disabled or hidden fields. There is no separate "raw value" to remember. That removes the disabled-field bug from Tier 1 Q15.

**Follow-up:** *How would you do the async "store name taken" check?*

**Answer:** Declare it in the schema with `validateHttp`. It builds a request from the field's value and turns the response into an error. Add a `debounce` rule so it does not run on every keystroke.

The field's `pending()` signal can show a spinner. Check the Signal Forms guide for the exact options in your version. Keep the server check too, because two sellers can still race.

**Follow-up:** *Would you migrate the 60-field reactive onboarding form now?*

**Answer:** Not as a separate project. New screens use Signal Forms. The old form moves section by section, when a section changes for a business reason.

Use the compat helpers so both styles work together, and write tests that fix the behaviour first. A rewrite that gives users nothing new is what [Chapter 17](#ng-migration) warns against.

---

## HTTP and routing

### Q30. How do functional interceptors work, and how do you build a single-flight token refresh?

> **The idea:** An interceptor is one checkpoint for every request. Single-flight means many failed requests share one token refresh.

**Short answer:** A functional interceptor is a function `(req, next) => Observable<HttpEvent>` that you register with `provideHttpClient(withInterceptors([...]))`. It can use `inject()`. It runs in list order for requests and in reverse for responses. Requests cannot change, so you `clone()` them to change them.

Single-flight refresh means: when many requests get 401 (not signed in) at once, **only the first** starts a token refresh. The others wait for the **same** refresh and retry with the new token. The refresh call itself skips the interceptor. If it fails, the user is signed out once.

**Full answer:**

Year 3: an access token expired while QuickCart Admin's dashboard loaded. **14 requests at once** each got a 401, and each started its own refresh. The refresh endpoint gave a new refresh token on every call (rotation).

So 13 of the 14 refreshes used an old token and failed, and the user was signed out. See [Chapter 9](#ng-http).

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
- The stronger design is the **BFF pattern** (a backend for the frontend). The browser holds only an HTTP-only session cookie. The BFF holds and refreshes tokens on the server, so none of this code runs in the browser ([Chapter 9](#ng-http), and the [gateways and BFF](#services-gateways) page).
- The order of registration matters: `withInterceptors([correlationId, auth, retry])` puts the correlation ID on every try, so Vivek and Suresh can follow a request through retries.
- `HttpContextToken` is the clean way to pass flags for one request, not special headers.

**Red flags:**
- A refresh per 401.
- No way for the refresh request to skip, which causes endless calls.

**Follow-up:** *Why must the refresh request skip the interceptor?*

**Answer:** If the refresh call itself returns 401 (the refresh token expired), the interceptor would catch it and call `refreshOnce()` again. That returns the same failing request or starts another one: a loop or a deadlock. The `SKIP_AUTH` flag makes the refresh call a normal request. If it fails, that means "sign out".

**Follow-up:** *A request sent with the old token returns 401 just after the refresh finished. What does your code do?*

**Answer:** It compares the token the request was **sent with** to the current token. They are different, so it retries at once with the current token. It does not start a second refresh.

Without this check, a slow request could start an unneeded second refresh. With token rotation, that can fail and sign the user out.

**Follow-up:** *Should the interceptor retry on 401 more than once?*

**Answer:** No. One refresh, one retry. If the retried request still gets 401, the problem is not an old token (maybe a cancelled session or a missing role). More retries only load the API. Let the error pass and treat it as "not authorised".

---

### Q31. How do guards and resolvers work, and what are their limits?

> **The idea:** A guard answers "may this navigation happen?". A resolver fetches data first, and neither one protects your data.

**Short answer:** Functional guards decide if navigation may continue.

- `canMatch` decides if a route can match at all. It can stop a lazy chunk from loading and let another route with the same path match.
- `canActivate` and `canActivateChild` decide who can enter.
- `canDeactivate` decides if you may leave (for unsaved changes).

Guards return a boolean, a `UrlTree` or a `RedirectCommand`. Resolvers (`ResolveFn`) load data before the page opens. Guards are for user experience, not security. Resolvers delay navigation, so use them rarely.

**Full answer:**

Two incidents from year 2 ([Chapter 7](#ng-routing)): a curious shopper reached `/admin/refunds` by URL (the API refused, but the screen showed). And Divya lost 40 minutes of product edits by pressing Back by mistake.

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

With `withComponentInputBinding()`, the loaded `order` arrives as `readonly order = input.required<Order>()`. In v22, `paramsInheritanceStrategy` defaults to `'always'`, so child routes see their parents' params and loaded data.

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
- A guard runs in the browser, where the user controls everything. The API checks roles on every request. That is the real boundary.
- Prefer to load data **in the component** with `httpResource` and a skeleton (grey placeholder). Use a resolver only when the page means nothing without the data, and keep it fast.
- `RedirectCommand` lets a guard redirect with navigation options (such as `skipLocationChange`).

**Red flags:**
- "The guard protects the admin data."
- Resolvers for everything, making every navigation wait for the slowest API.

**Follow-up:** *`canMatch` or `canActivate` for the admin area?*

**Answer:** `canMatch`. It runs before the route is chosen. So a non-admin never downloads the admin chunk, and the router can use another route with the same path (for example, a seller dashboard at `/dashboard`).

`canActivate` runs after matching. By then, the lazy code of a `loadChildren` route is already downloaded. (A `loadComponent` route downloads later, after its guards pass. So `canMatch` is the guard that reliably keeps both away from non-admins.) In both cases, the API is the real protection.

**Follow-up:** *`canDeactivate` doesn't fire when Divya closes the tab. Why, and what do you add?*

**Answer:** The router only sees navigation **inside the app**. Closing the tab, reloading or typing a new URL leaves the app without asking the router. Add a `beforeunload` listener while the form has changes (a host listener on `window:beforeunload` that calls `preventDefault()`).

More important, **save drafts automatically**, because `beforeunload` is not reliable on phones and shows only a general browser message.

**Follow-up:** *A resolver's API call fails. What does the user see?*

**Answer:** By default the navigation fails and the user stays on the old page, often with no message. It feels like a broken link. Catch the error in the resolver and return a `RedirectCommand` to an error page.

Or return a default value and let the component show an error. Even better, move the loading into the component.

---

## Rendering and performance

### Q32. How do `@defer` triggers work, and how does `@defer` behave with SSR?

> **The idea:** `@defer` delays code until it is needed. On the server, you need to know what the user sees before that.

**Short answer:** `@defer` puts the standalone parts used in a block into a lazy chunk. It draws them when a trigger fires: `on idle` (the default), `on viewport`, `on interaction`, `on hover`, `on immediate`, `on timer(…)`, or `when` a condition is true.

There are separate `prefetch on …` triggers to download early. On the server, a plain `@defer` block renders its **`@placeholder`**, not its content. With incremental hydration (on by default in v22), `hydrate on …` triggers let the server render the **real content**.

The browser hydrates it (makes it interactive) later, and event replay keeps early clicks.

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

- **Reviews**: the code downloads when the browser is idle (`prefetch on idle`). It is drawn when the placeholder scrolls into view. The `.reviews-skeleton` has a fixed `min-height` in CSS, so nothing jumps (CLS).
- **Size guide**: the server renders it fully. The browser hydrates it when someone uses it.
- **Legal footer**: HTML from the server that is never hydrated, so its component code is not downloaded on a server-rendered page load.

`@loading (after 150ms; minimum 400ms)` means: show the spinner only if loading takes more than 150 ms, then keep it at least 400 ms. This stops a spinner that flashes. See [Chapter 7](#ng-routing) and [Chapter 12](#ng-ssr).

The two kinds of block in that template live differently, shown here in one state diagram:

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
- The deferred components must be **standalone** and not used anywhere else in the file. If not, they go into the main bundle.
- `on viewport`, `on interaction` and `on hover` with no target watch the placeholder. So the placeholder needs one single root element.
- 22.3 added a `scrollMargin` option for the viewport trigger, so content can start to load a little before it is visible.

**Red flags:**
- Deferring above-the-fold content, which makes LCP worse.
- Placeholders with no saved height.

"I'd also defer the big photo at the top," says a candidate. "Then the start is lighter."

"And what does Radha look at until it comes?" asks the interviewer.

**Follow-up:** *Reviews matter for SEO, and you wrapped them in `@defer (on viewport)`. What did the crawler see?*

**Answer:** The placeholder: an empty skeleton, because plain `@defer` renders the placeholder on the server. If the content must be in the server HTML, render it on the server and delay only its **hydration**: `@defer (hydrate on viewport)`.

Search robots and link previews get real reviews. The browser downloads the reviews' JavaScript only when they scroll into view.

**Follow-up:** *Radha taps "Size guide" before that block has hydrated. Is the tap lost?*

**Answer:** No. With incremental hydration, **event replay** is automatic. Angular records the early event, hydrates the block (the tap is its trigger), and plays the event again on the now active component. On a slow phone there is a short delay, but no lost tap.

**Follow-up:** *The reviews chunk doesn't appear in the build output; the code is still in the main bundle. Why?*

**Answer:** Something outside the `@defer` block uses the component: elsewhere in the same template, with `viewChild(Reviews)`, or in the component's TypeScript. Any direct reference puts it into the main chunk. Move all uses inside the block, and check the list of lazy chunks in the build output to confirm.

---

### Q33. What are the OnPush rules, and what changed in v22?

> **The idea:** An OnPush component is checked only when Angular has a reason. Changing data in place gives it no reason.

**Short answer:** Angular checks an OnPush component only when it is **marked dirty** (needs a refresh):

- an input gets a new reference (from a template binding or `ComponentRef.setInput`);
- an event fires from its template or host;
- a signal that its template reads changes;
- something calls `markForCheck` (as `AsyncPipe` does).

Changing data in place, or plain fields in timers, does not mark it. In **v22, OnPush is the default** for components that do not set `changeDetection`. The old behaviour is `ChangeDetectionStrategy.Eager`. `ng update` adds `Eager` to existing components, so nothing changes without you knowing.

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

**The CarouselKit story (Black Friday year 3).** After the v22 upgrade, QuickCart's own components were fine, because `ng update` added `ChangeDetectionStrategy.Eager` to each one. But the main carousel, from the third-party **CarouselKit** library, stopped moving on its own.

Its compiled component relied on the old default and updated a plain field in a `setInterval`. With the new default, nothing marked it dirty. And `ng update` does not change compiled library code. See [Chapter 11](#ng-change-detection).

**What great candidates add:**
- Signal changes refresh **only the targets**: the views that read the signal, not the whole tree.
- Removing `Eager` is a step-by-step cleanup: move a component to signals and new-object updates, test it, then delete the line.
- The Angular CLI's MCP server has an `onpush_zoneless_migration` tool that helps to plan this work.

**Red flags:**
- "OnPush means the component never updates unless inputs change."
- Fixing old views with `detectChanges()` everywhere.

**Follow-up:** *What were the options for CarouselKit?*

**Answer:** In this order:

1. Upgrade to a CarouselKit version built for v22, which sets its strategy or uses signals.
2. If there is none, ask the vendor (maker) for a fix.
3. For Black Friday, replace the carousel with a small in-house component built on signals. Waiting for a vendor during a code freeze is not a plan.

The lesson: run the upgrade on a branch, with a list of third-party components and visual tests. Then you find this in week 1, not on Black Friday.

**Follow-up:** *An `Eager` child sits inside an OnPush parent. Is the child checked on every change detection pass?*

**Answer:** Only when its parent is checked. If the OnPush parent is not dirty, Angular skips its whole part of the tree, including the `Eager` child. So a library component inside an OnPush wrapper can look frozen, even though it is "eager".

**Follow-up:** *Why does `ng update` add `Eager` instead of letting everything become OnPush?*

**Answer:** Switching a large app to OnPush in one release would break every component that relied on changing data in place or on plain fields, silently, at runtime. Adding `Eager` keeps the behaviour the same. Then you change each component on purpose. New components get the better default automatically.

---

### Q34. How do you render very large lists efficiently?

> **The idea:** A long list is slow because of too many elements and too much work per row. Reduce both.

**Short answer:** Work in three layers:

1. Make each row cheap: `track` by id, OnPush rows with signal inputs, no method calls in bindings, values calculated early.
2. Draw fewer rows: pagination (pages), CDK virtual scrolling, or CSS `content-visibility: auto`.
3. Delay the heavy parts of each row.

Measure with the Angular DevTools profiler and the browser's performance panel before and after.

"Virtual scrolling," says the candidate at once.

"Every row still calls a slow method," says the interviewer. "What does scrolling feel like now?"

That's why cheap rows come first in the list.

**Full answer:**

QuickCart Admin's order table can hold 50,000 orders, and Pankaj scrolls through it all day. Drawing 50,000 rows would create hundreds of thousands of DOM nodes. The CDK's virtual scroll keeps only the visible rows (and a few extra) in the DOM:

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

The Storefront's 2,000-product category page uses other tools. It uses pages with URLs (good for SEO and sharing). It also uses `content-visibility: auto` with a `contain-intrinsic-size` on each card. So the browser skips layout and drawing for cards off the screen but keeps them in the DOM.

| Technique | Best for | Cost |
|---|---|---|
| Pagination | Storefront, SEO, shareable pages | More clicks |
| Infinite scroll | Feeds | Footer unreachable, memory grows |
| Virtual scroll | Huge admin tables | Ctrl+F and screen readers see only rendered rows |
| `content-visibility: auto` | Long pages of similar items | Needs size hints, browser support varies |

**What great candidates add:**
- The row component is the busiest code: saving 1 ms per row saves 2 seconds on 2,000 rows.
- Virtual scrolling needs a fixed height on the scroll area. The fixed-size method also needs rows of a known height.
- If sorting and filtering 50,000 items blocks typing, move it to a Web Worker (a background thread).

**Red flags:**
- Reaching for virtual scroll before fixing `track` and per-row cost.
- Infinite scroll on the Storefront with no URLs.

**Follow-up:** *Virtual scroll breaks Ctrl+F and confuses screen readers. What do you do?*

**Answer:** Offer a real search and filter in the screen, because browser find only sees drawn rows. For screen readers, show the full size and position (`aria-rowcount` and `aria-rowindex` on a grid, or `aria-setsize` and `aria-posinset` on a list).

Test with Simran on a real screen reader. For the Storefront, use pages instead. See [Chapter 13](#ng-a11y-i18n).

**Follow-up:** *Rows have variable heights. Can you still virtualise?*

**Answer:** The CDK's built-in method expects a fixed `itemSize`. Your options:

- give rows a fixed height, cut long text and add a details panel;
- use an experimental auto-size method (check the CDK docs for its status);
- switch to pages or `content-visibility`.

A bad height guess makes the scroll jump. That is worse than no virtual scroll.

**Follow-up:** *The 50,000-row table gets 200 live updates a second from the order feed. How do you keep it smooth?*

**Answer:** Group the feed (`bufferTime(250)`). Apply each group as **one** state update that replaces only the changed row objects and keeps the others. Track by id, so only changed visible rows refresh.

Do not sort the whole list on every update. Sort less often, or only when the sort value changed. Four updates a second is enough for a person.

---

### Q35. What causes NG0100 (`ExpressionChangedAfterItHasBeenChecked`), and how do you fix it properly?

> **The idea:** Angular checks that values don't change while it is drawing. The error means data flowed the wrong way.

**Short answer:** In development mode, after a change detection pass, Angular runs a second pass to check that no binding changed. If one changed, it throws NG0100. That means data went **backwards** during drawing.

Usually a child changed parent state in a lifecycle hook, or a getter returned a new value on every call. Fix the data flow, not the error message: calculate the value earlier or use `computed`. `setTimeout` only hides it.

"With `setTimeout`, the red line is gone," says the candidate.

"From the console," says the interviewer. "And what does the user see before the timer runs?"

**Full answer:**

In year 2, Rohan's order page set the page header's title in `ngAfterViewInit`. The header is higher in the tree, and Angular had already checked it with the old title. So the second pass saw a different value and threw NG0100.

```ts
// DON'T: the child writes state the parent already rendered
ngAfterViewInit(): void {
  this.pageHeader.title = `Order ${this.orderId()}`;
}
```

The order of events that made the second pass throw:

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

The fix was to stop the child sending state **up** during drawing. The page title now comes from the route (`title` and `data` in the route config, read by the header from the router state). So it is known before anything is drawn. The other common causes:

| Cause | Example | Fix |
|---|---|---|
| Child writes parent state in a hook | `ngAfterViewInit` sets a shared field | Set it earlier, or let the owner derive it |
| New value on every read | `get now() { return new Date(); }` | A signal updated by a timer |
| New reference on every read | A getter that returns `items.filter(...)` | `computed` |
| A service updates during rendering | A loader flag flipped by a child's `ngOnInit` | Update in response to events, not rendering |

With signals, recent Angular versions can refresh views that a signal marked during change detection instead of throwing. So you see NG0100 less in signal code. Do not rely on that. Writing state during drawing is still wasted work and a sign of bad design. See [Chapter 11](#ng-change-detection).

**What great candidates add:**
- It only throws in development, because the second pass only runs there. In production, the screen silently shows the old value, which is worse.
- The rule is one-way data flow: data goes down during drawing, and events go up afterwards.

**Red flags:**
- `setTimeout(() => this.x = y)` as "the fix".
- Turning off dev mode to make the error go away.

**Follow-up:** *Why is `setTimeout` or `cdr.detectChanges()` the wrong fix?*

**Answer:** Both let the backwards write happen and then draw a **second** time. So the user sees the wrong value for a moment (a flicker), the drawing work doubles, and you can create loops. The error told you that one piece of state has two owners. These "fixes" keep both.

**Follow-up:** *A getter `get visibleLines()` returning a filtered array causes NG0100 on a child input. Why, when the contents are identical?*

**Answer:** Every call returns a **new array**. The binding compares references, so the second pass sees a "different" value. Replace the getter with `computed(() => this.lines().filter(...))`. It returns the same reference until a dependency changes.

**Follow-up:** *Can NG0100 happen in a zoneless app?*

**Answer:** Yes. It comes from the development-mode check of bindings, not from zone.js. Zoneless changes **when** change detection runs, not whether bindings are checked.

---

### Q36. How do you reduce bundle size in an Angular app?

> **The idea:** Smaller downloads start faster. Measure what is big before you change anything.

**Short answer:** Measure first, with build statistics and CLI budgets (size limits). Then attack the biggest items:

- split apps and lazy-load routes;
- `@defer` heavy widgets;
- replace heavy or CommonJS (old module format) libraries, and import only what you use;
- remove zone.js by going zoneless, and reduce polyfills (code for old browsers);
- build one bundle per language with `@angular/localize`.

Enforce budgets in CI, so the size does not grow back.

**Full answer:**

QuickCart's main bundle reached 4.8 MB in year 2 ([Chapter 7](#ng-routing)). The biggest gains, in order:

1. splitting Admin and Storefront into separate apps;
2. lazy-loading every feature route;
3. delaying the reviews and recommendations widgets;
4. replacing a heavy date library with `Intl` and a small date-functions library;
5. removing zone.js.

Then Manoj made the budgets fail the build:

```json
{
  "budgets": [
    { "type": "initial", "maximumWarning": "350kB", "maximumError": "500kB" },
    { "type": "anyComponentStyle", "maximumWarning": "6kB", "maximumError": "10kB" }
  ]
}
```

To see what is in a bundle, build with `ng build --stats-json`. Load the statistics file into an esbuild bundle analyser (check the CLI build docs for where the file is in your version). Look for duplicate libraries, whole icon sets, unused language data, and "small" helpers that pulled in a big library.

| Technique | What it removes from the initial load |
|---|---|
| Separate apps, lazy routes | Every feature the first page doesn't need |
| `@defer` | Heavy below-the-fold widgets |
| Replace CommonJS and heavy libraries | Code the optimiser can't tree-shake |
| Zoneless | zone.js and its patches |
| Per-locale builds | Unused translations |
| Fewer polyfills | Code modern browsers don't need |

**What great candidates add:**
- Compression (Brotli at Azure Front Door) reduces download size, not the time to read and run the code. That time is what hurts Radha's phone.
- Budgets measure the **first** load size. Check lazy chunks too, because a 2 MB lazy chunk still hurts on the first visit to that page.
- A bundle size report on every pull request shows the growth to the person who caused it.

**Red flags:**
- "We enabled gzip, so size doesn't matter."
- Optimising without measuring.

**Follow-up:** *The CLI warns that a dependency is CommonJS. Why should you care?*

**Answer:** The optimiser cannot reliably remove unused code from CommonJS modules, so you often ship the whole library. Choose an ES module (modern format) version or a built-in browser API. Adding the package to `allowedCommonJsDependencies` only hides the warning. It does not make anything smaller.

**Follow-up:** *The initial bundle is small now, but INP is still poor. How?*

**Answer:** Bundle size and runtime cost are different problems. Bad INP comes from long tasks when the user does something: heavy event handlers, big change detection passes, third-party scripts, hydration work on the main thread. Record one action in the performance panel and see what runs. See Q37 and [Chapter 11](#ng-change-detection).

**Follow-up:** *How do you stop the bundle growing back?*

**Answer:**

- budgets that **fail** CI, not only warn;
- a size report on every PR;
- lint rules or Nx module boundaries that stop Storefront code from importing Admin libraries ([Chapter 15](#ng-micro-frontends));
- a review question: "what does this add to the first load?".

---

### Q37. How does `NgOptimizedImage` help Core Web Vitals?

> **The idea:** Images often decide how fast a page feels and whether it jumps. This directive makes good habits the default.

**Short answer:** Core Web Vitals are three page quality numbers, measured at the 75th percentile (75 of 100 real visits are this good or better):

- **LCP** (when the biggest content appears), good at 2.5 s or less;
- **INP** (how fast the page reacts to input), good at 200 ms or less;
- **CLS** (how much the layout jumps), good at 0.1 or less.

`NgOptimizedImage` (`ngSrc`) forces good image habits. It requires `width` and `height` (or `fill`), which stops layout jumps. It lazy-loads by default. It lets you mark the LCP image as `priority`, so it loads early with high priority. It creates `srcset` (several image sizes) through image loaders, and it warns about common mistakes in development.

**Full answer:**

When QuickCart launched in APAC (year 3), LCP on Radha's cheap phone was **5.8 s**. The main image was a 2,400-pixel JPEG. It was lazy-loaded, so the browser found it late. It had no dimensions, so the page jumped when it arrived. See [Chapter 12](#ng-ssr).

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

- `width` and `height` keep the space free, so CLS goes down.
- `priority` loads the main image early with high priority, and with SSR adds a preload hint.
- `sizes` and a loader create a `srcset` for different screens. So Radha's phone downloads a small image, not the 2,400-pixel one.
- Every other product image lazy-loads by default.

**What great candidates add:**
- In development, the directive warns you in three cases. The LCP image is not marked `priority`. The shown size changes the image shape. Or images are much bigger than needed.
- There are built-in loaders for common image CDNs. Your own `IMAGE_LOADER` is a few lines.
- Lab tools (Lighthouse) help you debug. The real truth is data from real users (RUM).

**Red flags:**
- `priority` on 20 images (then nothing is a priority).
- Lazy-loading the LCP image.

"All our photos are important, so they all get `priority`," says a candidate.

"Then which one does the phone load first?" asks the interviewer.

**Follow-up:** *LCP is still 4 s after adding `priority`. What do you check next?*

**Answer:** Break LCP into parts:

- **TTFB** (time to first byte): is the SSR response slow? Is the HTML cached at Azure Front Door where possible?
- **Resource load delay**: is the image found late, or on another origin without a preconnect (early connection)?
- **Load time**: is the image too big or in an old format?
- **Render delay**: does blocking CSS, a web font or hydration work delay drawing?

Also check which element really is the LCP element. Sometimes it is a heading that waits for a font.

**Follow-up:** *What else causes CLS in an Angular app?*

**Answer:** `@defer` placeholders with no saved space, and banners or cookie bars added above content. Web fonts that change size when they load. Skeletons with a different size from the real content, and late third-party widgets. Save space for everything that loads later.

**Follow-up:** *What's Angular-specific about improving INP?*

**Answer:** Keep the work after a user action small:

- signals and OnPush, so only affected views refresh;
- no whole-app checks on every event (zoneless helps);
- a debounced search;
- heavy calculation moved to a Web Worker;
- work that is not urgent done later.

Incremental hydration also helps, because less JavaScript is hydrating on the main thread when Radha first taps. See [Chapter 11](#ng-change-detection).

---

## Architecture, testing and zoneless

### Q38. How do you choose a state-management approach?

> **The idea:** The main goal is one copy of each fact. Choose the smallest tool that achieves it.

**Short answer:** Use the simplest tool that keeps **one source of truth**.

- Local signals for state that one component owns.
- A service with private signals and public `computed` values for state that a feature shares.
- NgRx SignalStore when many features need the same patterns (entities, methods, hooks) with less code.
- Classic NgRx Store and Effects when many teams need a strict event-based flow and its tools.

Keep **server state** (cached API data) separate from **client state** (screen state). Put shareable state in the URL.

"I'd start with the classic NgRx Store," says the candidate. "Then we're ready for later."

"How many screens are there today?" asks the interviewer.

"Three."

**Full answer:**

In year 3 there was a bug. The cart badge showed 2, the cart page 3 and the mini-cart 1. Each kept its own copy of the cart ([Chapter 10](#ng-state)). The fix was one owner:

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
- One-way flow: state goes down, events go up, and only the owner writes.
- Immutability (never change data in place) is what makes `computed`, OnPush and pure pipes work.
- NgRx 22 needs Angular 22, so library versions move with the framework.

**Red flags:**
- Choosing NgRx Store for a three-screen app.
- Public writable signals on a store.

**Follow-up:** *When is classic NgRx Store worth its ceremony?*

**Answer:** When many teams change shared state and every change must be a named action that you can log, replay and inspect in devtools. Also when side effects across features are complex, and when consistency in a big organisation matters more than short code.

The cost is extra code and indirection, so new developers such as Rohan need longer to follow a feature.

**Follow-up:** *Where should the category page's filters and sort order live?*

**Answer:** In the URL query parameters. They can be shared and bookmarked, survive a refresh, work with Back and Forward, and render on the server. With `withComponentInputBinding()`, they arrive as inputs, and the page builds everything with `computed`. A copy of the same state in a store gives two sources of truth.

**Follow-up:** *Why separate server state from client state?*

**Answer:** They have different problems. Server state is a **cache** of data that someone else owns. It gets old, needs reloading and clearing, and has loading and error states.

Client state (an open panel, a draft) belongs to the screen and is always current. If you mix them in one store, old product prices sit next to fresh screen flags, and nobody refreshes them.

---

### Q39. How do you test components that use signals and HTTP?

> **The idea:** Test what a user can see and do. Fake only the network.

**Short answer:**

- Use `TestBed` (zoneless by default) with Vitest (the default test runner for new CLI projects).
- Set signal inputs with `fixture.componentRef.setInput()`.
- Provide `provideHttpClient()` and then `provideHttpClientTesting()`. Use `HttpTestingController` to expect and answer requests.
- Run change detection and effects with `TestBed.tick()`, and wait with `await fixture.whenStable()`.
- Check the **DOM**, not private fields. Call `verify()` to catch unexpected requests.

"My test is green: the private signal says 3," says the candidate.

"And what does the page say?" asks the interviewer.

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

The exact calls to run effects and resources changed between versions, so check the testing guide for yours. The principles do not change. Drive the component through its public side (inputs, DOM events). Fake only the **network edge**. Check what a user would see. See [Chapter 14](#ng-testing).

**What great candidates add:**
- Services with signals often need no `TestBed`: create them, call methods, read signals. Use `TestBed.runInInjectionContext` for code that calls `inject()`.
- Angular Testing Library finds elements by role and label, which also tests accessibility. Component harnesses (test helpers) give stable APIs for Angular Material components.
- Order matters: `provideHttpClient()` before `provideHttpClientTesting()`.

**Red flags:**
- Asserting on `component['privateSignal']()`.
- Mocking every child component and service, so the test proves nothing.

**Follow-up:** *Why `setInput('slug', …)` instead of `component.slug = …`?*

**Answer:** A signal input is a read-only `InputSignal`, so you cannot assign to it. `setInput` goes through Angular, just like a parent binding. So it updates the signal and marks the OnPush view dirty. It also works for decorator inputs, so tests do not care which kind the component uses.

**Follow-up:** *2,400 unit tests passed, but a release broke the checkout coupon field. How did that happen?*

**Answer:** The tests faked everything. The coupon component was tested with a fake store, and the store with a fake API. Nothing tested them **together** with a realistic response.

A change in the API's error format broke the real path. The fix: component tests with real child components and `HttpTestingController` at the edge, contract tests with Vivek's API, and a few Playwright tests for the money paths. This is the testing-trophy idea in [Chapter 14](#ng-testing).

**Follow-up:** *How do you test the search box's 250 ms debounce without waiting?*

**Answer:** Use fake timers. With Vitest: call `vi.useFakeTimers()`, type into the input, call `vi.advanceTimersByTime(250)`, then `TestBed.tick()`, and expect exactly one request with `expectOne`. Type twice within 250 ms and check that only the latest query was sent. This also proves the `switchMap` behaviour from Q22.

---

### Q40. What does zoneless change detection mean, and what breaks when you adopt it?

> **The idea:** Without Zone.js, Angular no longer guesses when something changed. Your code must tell it, mostly through signals.

**Short answer:** Zone.js changed the browser's async functions, so Angular could guess when "something may have changed" and check the app. Zoneless removes zone.js. Angular then runs change detection only when something tells it:

- a signal that a template reads changes;
- a template or host listener fires;
- `markForCheck` is called (also by `AsyncPipe`);
- `ComponentRef.setInput` is called;
- a dirty view is attached.

Zoneless is the default for new apps since v21. `provideZonelessChangeDetection()` is stable since v20. Code that changes plain fields in timers or promises, or waits for `NgZone.onStable`, must change. For example, a timer changes a plain field from 10 to 9. The field says 9, and the screen still says 10.

**Full answer:**

**Black Friday year 3.** QuickCart tried zoneless on the Storefront. With zone.js, a countdown timer and live stock numbers refreshed the **whole** storefront every second. Without it, with signals, only the countdown's own view refreshes. But two things broke:

- a component that changed a plain field in a `setTimeout` stopped updating;
- a scroll position helper that waited for `NgZone.onStable` never ran, because `onStable` does not fire without zone.js.

See [Chapter 11](#ng-change-detection).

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

The timer starts only in the browser and writes a **signal**. The signal marks only this view.

| Works without changes | Needs changing |
|---|---|
| Signals read in templates | Plain fields set in `setTimeout` or `.then()` |
| Template and host event listeners | `NgZone.onStable` and `onMicrotaskEmpty` waiters |
| `AsyncPipe` | Third-party callbacks that set plain fields |
| `ComponentRef.setInput` | Reactive forms `setValue` with nothing else marking the view |

For SSR, zone.js told Angular when the app was "done". Zoneless apps use `PendingTasks` (HttpClient already registers its requests), and the `pendingUntilEvent()` operator for your own async work.

**What great candidates add:**
- Benefits: no zone.js in the bundle, fewer and smaller change detection passes, clearer error stack traces, and no surprises from third-party code running "inside the zone".
- In tests, `TestBed` is zoneless by default. Use `await fixture.whenStable()`, not old `fakeAsync` habits.
- If an app is not ready, you can switch back with `provideZoneChangeDetection()`.

**Red flags:**
- "Zoneless means change detection is manual."
- Sprinkling `detectChanges()` instead of moving state into signals.

**Follow-up:** *The scroll-restoration helper waited for `ngZone.onStable` before measuring. What replaces it?*

**Answer:** `afterNextRender` with a `read` phase. It runs once, after the next drawing, in the browser. That means exactly "the DOM is ready to measure". For measuring after every drawing, use `afterEveryRender`, but rarely.

**Follow-up:** *A third-party map library updates a value in its own callback, and the UI doesn't refresh. Fix?*

**Answer:** Write the value into a **signal** inside the callback. The signal schedules the refresh. If the library changes its own objects that a template reads, call `markForCheck` on a `ChangeDetectorRef` that you injected.

If a whole old area depends on zone behaviour, keep `provideZoneChangeDetection()` for that app while you move. Do not patch each component.

**Follow-up:** *How does SSR know a zoneless app is ready to serialise?*

**Answer:** Angular waits until there are no pending tasks. `HttpClient` requests count automatically. For other async work, such as reading a cache before drawing, register it with `PendingTasks`, or pipe an observable through `pendingUntilEvent()`.

Then the server does not send HTML before the data is in it. If you forget, you get server HTML with empty parts and a risk of a hydration mismatch.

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

## Summary

- Signals hold state, and observables handle events over time.
- Name the failure first: races, leaks, double writes and repeated token refreshes.
- Guards help users, but the server must protect the data.
- Measure before you make something faster.

## Next steps

- [Interview bank · Tier 3, principal and architect](#ng-interview-tier3)
- [Chapter 6 · RxJS mastery and signal interop](#ng-rxjs)
- [Chapter 5 · Signals, the new reactive core](#ng-signals)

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
