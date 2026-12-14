---
title: Chapter 5 · Signals, the new reactive core
track: Angular
date: 2026-12-01
summary: How Gopal's 300-widget live dashboard hit a 600 ms INP under Zone.js and template getters, how signals build a lazy, memoised, glitch-free reactive graph, when to reach for signal, computed, linkedSignal, effect and untracked (and when not to), and the strictly typed Angular 22 store that fixed it.
---

## In short

A **signal** is a value in a box that knows who is reading it. When it changes, Angular knows *exactly* which calculations and views depend on it, and redoes only those. No more "check the whole tree on every mouse move, just in case". This chapter takes Gopal's frozen warehouse dashboard apart, explains the reactive graph (push the "dirty" flag, pull the value), and rebuilds it with `signal`, `computed`, `linkedSignal`, `effect` and `untracked`.

## The crisis

### Year 2, fulfilment centre, 06:40

QuickCart Admin has been live for six weeks. Its proudest screen is the **live order dashboard**, and its most loyal user is **Gopal**, the operations manager at QuickCart's biggest fulfilment centre. He opens it at 06:40 on the shared warehouse PC by the packing benches and keeps it open for ten hours.

The dashboard has **300 widgets**:

- 48 pick-zone tiles (open orders, late orders and value per zone);
- 120 packing-station tiles;
- 60 carrier-lane tiles;
- 72 SLA countdowns;
- and one big throughput chart with a hover tooltip.

During the morning wave there are about **4,200 open orders**, and the live feed pushes three or four order updates a second.

**07:15.** The morning wave starts. Gopal moves his mouse over the throughput chart to see the 07:00 bucket. The tooltip follows the cursor like it's wading through mud.

**07:22.** He clicks **Late only**. Nothing happens. He clicks again, and both clicks land at once: the filter switches on and straight off again.

**07:31.** Gopal calls the Admin team. "It's fine when I don't touch it. The moment I move the mouse, everything freezes."

**09:05.** Radhika Pandey, the product manager for Admin, files it as P1: *Dashboard unusable during the morning wave.*

**09:40.** Chetan Mehta, the SRE lead, pulls up real-user monitoring. The team sends Core Web Vitals from the browser using the `web-vitals` library. For `/admin/dashboard`, **INP at the 75th percentile is 610 ms**. web.dev calls anything up to 200 ms "good" and anything over 500 ms "poor".

> **Aha!** INP (Interaction to Next Paint) measures clicks, taps and key presses, not mouse moves. So why did *hovering* hurt? Because every mouse move kept the main thread busy. When Gopal finally clicked, his click had to queue behind that work, and then trigger a big chunk of work of its own.

### The trace

Yash Saxena, the junior developer who built half the tiles, records a performance trace while hovering over the chart. Every `mousemove` event shows the same flame:

```text
mousemove (chart library listener)       0.2 ms
`- Zone.js: "a task finished, something
   |         might have changed"
   `- ApplicationRef.tick()              about 38 ms
      |- check 300 components (all check-always)
      |- about 1,100 template getter calls
      `- each getter filters 4,200 orders
```

Mouse moves arrive far faster than one per 38 ms, so the passes run almost back to back: about 24 of them fit into each second (24 × 38 ms is about 910 ms), and the main thread is busy about 90% of the time while Gopal hovers. Yash adds one line to a getter, just to see:

```ts
get lateCount(): number {
  console.count('lateCount');
  // ...
}
```

One minute of hovering later, the console says `lateCount: 69120`: 48 tiles × about 24 change-detection passes a second × 60 seconds. That's *one* getter on *one* kind of tile. Here's the tile, as it was. Nothing in it is outrageous, which is the scary part:

```ts
// zone-tile.component.ts — as it was (legacy decorators, check-always change detection)
@Component({
  selector: 'app-zone-tile',
  templateUrl: './zone-tile.component.html',
})
export class ZoneTileComponent {
  @Input() zone!: string;
  @Input() orders: Order[] = []; // the SAME mutable array, shared by every widget

  get openCount(): number {
    return this.orders.filter((o) => o.zone === this.zone && isOpen(o)).length;
  }

  get lateCount(): number {
    const now = Date.now();
    return this.orders.filter((o) => o.zone === this.zone && isOpen(o) && o.promisedBy < now).length;
  }

  get valueMinor(): number {
    return this.orders
      .filter((o) => o.zone === this.zone)
      .reduce((sum, o) => sum + o.totalMinor, 0);
  }
}
```

And the parent fed it like this:

```ts
// order-dashboard.component.ts — as it was
ngOnInit(): void {
  this.feed.orders$.subscribe((order) => {
    const i = this.orders.findIndex((o) => o.id === order.id);
    if (i >= 0) this.orders[i] = order;   // mutate in place
    else this.orders.push(order);         // mutate in place
  });
}
```

> **Watch out!** See that `subscribe` with no cleanup? Hold that thought. It comes back to bite Gopal in [Chapter 6](#ng-rxjs).

### The post-mortem

Naina Oberoi, the CTO, asks her two usual questions. "What does it cost to fix? And do we need a rewrite?"

"No rewrite," you say. "Three things went wrong together."

1. **Zone.js can't tell what changed, only that *something* might have.** It patches every `addEventListener`, including the chart library's `mousemove` listener. After every event it tells Angular to run change detection.
2. **Every component used the check-always strategy** (the pre-v22 default; v22 calls it `ChangeDetectionStrategy.Eager`). So every pass walked all 300 widgets.
3. **Templates called getters that recompute from scratch.** Angular can't know that `lateCount` depends only on `orders`, `zone` and the clock, so it calls the getter every time. And the data arrived by **mutation**, so there was no "this changed" signal (pun intended) to go on.

"So Angular does a full stock-take every time someone breathes," Naina says.

"Exactly. We need Angular to know *what depends on what*, so a change to zone A3 refreshes the A3 tile and nothing else. That's what signals are."

> **Mini-challenge:** Yash's first idea is to cache `lateCount` in a field that `ngOnInit` fills once. Does that fix Gopal's morning?

<details><summary>Answer</summary>

No, it trades a slow screen for a wrong one. `ngOnInit` runs once, but the feed mutates `orders` in place several times a second, so the cached count is stale within a second. And Zone.js still runs a full pass over all 300 components on every mouse move. The fix needs Angular to know **when** the count's inputs change, which is exactly what a `computed` knows.

</details>

## How it works in plain English

### What a signal is: a spreadsheet cell

**In plain English:** a signal is a variable that remembers who has looked at it. When it changes, Angular tells exactly those readers and nobody else.

Open a spreadsheet. Put a price in `A1`, a quantity in `B1`, and in `C1` type `=A1*B1`. Change `A1` and `C1` updates by itself. The spreadsheet *knows* `C1` depends on `A1`, because it watched the formula read `A1`.

A **signal** is a spreadsheet cell for your app:

- It holds a value.
- You **read** it by calling it like a function: `late()`.
- You **write** it with `set()` or `update()`.
- Anything that reads it while calculating (a formula, a template, an effect) is automatically recorded as a **dependent**.

```ts
import { signal } from '@angular/core';

const lateOrders = signal(12);      // WritableSignal<number>
lateOrders();                       // 12: reading is calling
lateOrders.set(13);                 // replace the value
lateOrders.update((n) => n + 1);    // compute the new value from the old one
```

A **computed** signal is the `C1` cell: a formula over other signals.

```ts
import { computed } from '@angular/core';

const openOrders = signal(4200);
const latePercent = computed(() => Math.round((lateOrders() / openOrders()) * 100));
```

You can't write to `latePercent`: a computed is a `Signal<number>`, with no `set`. It recalculates when `lateOrders` or `openOrders` changes, and only then.

Where the analogy breaks: a spreadsheet recalculates `C1` the moment you type into `A1`. A `computed` waits until somebody reads it, as the next sections show.

**In the warehouse:** at 07:20, order QC-20417 passes its promised dispatch time and zone A3's late count goes from 12 to 13. Two things read that value, the A3 tile and the KPI header, so Angular refreshes those two. The other 299 widgets aren't even looked at.

> **Boundary check:** a signal always has a **current value**, read synchronously. "A scanner beeped" or "a key was pressed" has no meaningful current value, and its timing matters. Those are streams, and they belong in RxJS ([Chapter 6](#ng-rxjs)).

**Edge cases and exceptions:**

- **Forgetting the brackets.** `@if (isLate)` instead of `@if (isLate())` tests the signal *function*, which is always truthy. Angular's extended template diagnostics catch some of these; check which ones your version enables.
- **Signals don't need DI.** `signal()` works in any class or test. Only `effect()` and its relatives need an injection context.

### The reactive graph: producers and consumers

**In plain English:** Angular keeps a map of who reads what, drawn from real reads at run time, so you never write a dependency list by hand.

**The everyday analogy:** a library's reservation cards. Borrow a book and you leave your name card in its slot; when a new edition arrives, the librarian rings only the names in that slot. Where the analogy breaks: Angular throws away a consumer's cards and writes fresh ones **every time it runs**.

Under the hood, Angular builds a graph.

- A **producer** is something that has a value others can depend on: a `signal` or a `computed`.
- A **consumer** is something that reads producers and wants to know when they change: a `computed`, an `effect`, or a **component template**.
- A `computed` is both: it consumes its inputs and produces its result.

How does Angular know who reads what, with no dependency arrays? While a consumer runs, Angular marks it as the **active consumer**, and every signal read during that run records an edge to it. When the run finishes, the edges *are* the dependency list.

Here is Gopal's rebuilt dashboard as a graph:

```mermaid
flowchart LR
  subgraph STATE["State: writable signals"]
    O["orders"]
    F["filters"]
    N["now<br/>clock tick"]
  end
  subgraph DERIVED["Derived: computed and linkedSignal"]
    FO["filteredOrders"]
    T["totals"]
    Z["zoneSummaries"]
    S["selectedId<br/>linkedSignal"]
  end
  subgraph CONSUMERS["Consumers"]
    KPI["KPI header template"]
    TILES["Zone tile templates"]
    SAVE["Persist filters effect"]
  end
  O --> FO
  F --> FO
  N -.->|"only while Late only is on"| FO
  FO --> T
  FO --> Z
  N --> Z
  FO --> S
  T --> KPI
  Z --> TILES
  F --> SAVE
```

> **Boundary check:** tracking only sees reads that happen **synchronously** while the consumer runs. A read after an `await`, inside a `setTimeout` or in a `subscribe` callback draws no edge, so that dependency silently doesn't exist.

**Edge cases and exceptions:**

- **Helper functions count.** If a computed calls `formatZone(o)` and the helper reads `this.locale()`, the locale becomes a dependency. Usually right; occasionally a surprise that `untracked` fixes.
- **Constructors aren't consumers.** A signal read in a constructor is a one-off read. To stay live, read it in a `computed`, a template or an effect.

### Push the dirty flag, pull the value

**In plain English:** a change only sticks an "out of date" note on everything downstream. The real recalculating happens later, and only for what somebody actually reads.

**The everyday analogy:** a hospital ward. When the lab has a new result, it doesn't rewrite every chart in the building; it puts a flag on one patient's chart, and the doctor reads the result on the morning round. Where the analogy breaks: a `computed` whose reader has left the screen is never pulled at all, flag or no flag.

Here's why signals are fast. When a signal changes, Angular does **not** recalculate everything downstream. It splits the work into two phases.

1. **Write.** The live feed calls `orders.set(nextMap)`. The signal compares the new value with the old one using its **equality function**. If they're equal, the story ends here: nobody is notified.
2. **Push (cheap).** If the value really changed, the signal bumps its internal **version number** and walks its consumers, marking each one *maybe dirty*. That's just setting a flag. No formulas run. Templates that are (directly or indirectly) affected are marked for refresh, and effects are scheduled.
3. **Wait.** Nothing else happens yet. Three more writes in the same task cost almost nothing: the flags are already set.
4. **Pull (on demand).** Later, when Angular refreshes the KPI header, the template reads `totals()`. `totals` asks its producers, "has your version changed since I last ran?". `filteredOrders` asks `orders` and `filters` the same question. Only the producers that really changed cause a recalculation.
5. **Equality cut-off.** If `filteredOrders` recalculates but `totals` produces numbers *equal* to last time (by its equality function), `totals` keeps its old version. Anything downstream of `totals` sees "no change" and doesn't recompute.
6. **Done.** Each computed ran **at most once**, in dependency order, and only if someone actually read it.

```mermaid
sequenceDiagram
  participant Feed as Live feed
  participant O as orders signal
  participant FO as filteredOrders
  participant T as totals
  participant V as KPI header view
  Feed->>O: set the new orders map
  O-->>FO: mark maybe dirty
  FO-->>T: mark maybe dirty
  T-->>V: mark view for refresh
  Note over O,V: Push phase. Flags only, no maths yet
  V->>T: read totals while refreshing
  T->>FO: has your version changed
  FO->>O: has your version changed
  O-->>FO: yes, recompute the list
  FO-->>T: new list, recompute totals
  T-->>V: same numbers, so no DOM writes
  Note over V,T: Pull phase. Compute only what is read
```

People call this **push-dirty, pull-value**. It gives you three properties for free.

**Laziness.** A computed that nobody reads never runs. Collapse the carrier panel and its computeds stop calculating, with no `if` in sight.

**Memoisation.** A computed caches its last value, so a thousand reads without a change cost a thousand cache hits. The getter re-filtered 4,200 orders on every read.

**Glitch-freedom.** You never see a half-updated graph. More on that next.

> **Try this yourself:** In any Angular 22 app, paste this into a component constructor and watch the console.
> ```ts
> const a = signal(1);
> const doubled = computed(() => { console.log('computing'); return a() * 2; });
> a.set(2); a.set(3); a.set(4);   // nothing logged: nobody has read it
> console.log(doubled());         // "computing", then 8
> console.log(doubled());         // 8, no "computing": memoised
> ```

**A worked example.** At 07:15:02 three feed messages arrive in one task:

| Step | Formulas run |
|---|---|
| `orders` is written as one batch; four computeds are flagged | 0 |
| Angular refreshes; the header pulls `totals`, the tiles pull `zoneSummaries` | `filteredOrders`, `totals` and `zoneSummaries` once each |
| `totals` comes out equal to last time, so the header's DOM is left alone | 0 more |

The getter version did about 1,100 getter calls, each re-filtering 4,200 orders, on every one of 24 passes a second.

> **Boundary check:** push-pull makes a **write** cheap, not a **formula**. When `orders` changes, `filteredOrders` still re-filters all 4,200 orders. At 400,000 rows you'd need an index (a map per zone, say) kept up to date by your commands.

**Edge cases and exceptions:**

- **New objects defeat the cut-off.** `zoneSummaries` builds 48 fresh objects per run, so every tile sees a "new" input and re-checks its bindings even when its numbers didn't move. Cheap here; if a profile ever shows it, reuse the old object for unchanged zones.

### Glitch-freedom: the diamond problem

**In plain English:** a glitch is a moment when you can see new and old values mixed together. Signals are built so you never can.

**The everyday analogy:** a cricket scoreboard with two operators, one for runs and one for wickets. Photograph it between their two updates and you get a score that never happened. Signals finish both numbers before anyone may look.

Picture the checkout total:

```text
 price --+
         +--> subtotal --+---------> total
 qty ----+               |            ^
                         +--> tax ----+

 total = subtotal + tax
```

`total` depends on `subtotal` twice: directly, and through `tax`. That's a **diamond**.

In a naive "push the new value immediately" system, changing `qty` updates `subtotal`, which pushes straight to `total` while `tax` is still the *old* tax. For a moment `total` is new subtotal plus old tax; then `tax` updates and `total` recalculates again. That brief wrong value is a **glitch**, and an analytics event fired on it would log a total that never existed.

With signals, changing `qty` only *marks* things dirty. When something reads `total`, it pulls `subtotal` and `tax`, both of which are brought up to date first. `total` runs **once**, with consistent inputs. No glitch.

> **Aha!** You'll meet the opposite behaviour in [Chapter 6](#ng-rxjs): `combineLatest` over two streams derived from the same source *does* emit the in-between combination. That's one reason derived *state* belongs in `computed`, not in RxJS.

> **Boundary check:** glitch-freedom covers **one** write rippling through the graph, not a transaction across several. After `price.set()` and before `qty.set()`, a synchronous read sees new price with old quantity. Values that must change together belong in **one** signal, written in one `update`.

### `signal()`, `set`, `update` and `asReadonly`

**In plain English:** the store owns the pen; everyone else gets a window.

**The everyday analogy:** your bank account. You can see the balance in the app whenever you like, but only the bank changes it, through named operations that check the rules first. `asReadonly()` is the app; the store's methods are the counter.

The everyday pattern in a service or store is **private writable, public read-only**:

```ts
@Injectable({ providedIn: 'root' })
export class CartBadge {
  readonly #count = signal(0);                 // only this class can write
  readonly count = this.#count.asReadonly();   // Signal<number>: read-only for everyone else

  add(n: number): void {
    this.#count.update((c) => c + n);
  }
}
```

`asReadonly()` returns a `Signal<number>` view of the same value. Consumers can read it and depend on it, but there's no `set` to call. All writes go through methods you control, which is where validation, logging and invariants live. [Chapter 10](#ng-state) builds a whole state architecture on this one idea.

- `set(value)` replaces the value.
- `update(fn)` computes the next value from the current one. Use it whenever the new value depends on the old one, so you never read-then-write a stale value.

> **Boundary check:** `asReadonly()` removes `set` and `update`; it doesn't freeze the **value**. A reader can still change the insides of a mutable object, which is why the next sections insist on read-only types.

**Edge cases and exceptions:**

- **Writing inside a `computed` throws** (`NG0600`). Formulas read; commands write.
- **`update` must be pure.** Don't call services or start timers inside it.

### Equality: when is a change a change?

**In plain English:** before a signal tells anyone it changed, it asks "is the new value really different?". The equality function is that question.

**The everyday analogy:** a stock-take. If shelf B7 holds the same 40 boxes, the checker ticks "same as last count". Swap them for 40 identical new boxes and a strict checker (the default `Object.is`) writes "changed", while a sensible one (your custom `equal`) looks inside and ticks "same".

Every signal has an **equality function** that decides whether a new value counts as a change. The default is `Object.is`: the same primitive value, or the **same object reference**.

```ts
const zone = signal('A3');
zone.set('A3');    // Object.is('A3', 'A3') is true: no notification, nothing recomputes
```

You can supply your own `equal` for value-like objects (`sameFilters` compares every field; it's in the production code below):

```ts
const filters = signal<DashboardFilters>(DEFAULT_FILTERS, { equal: sameFilters });
filters.set({ ...DEFAULT_FILTERS });   // a new object, but "equal": no recompute
```

`computed` takes an `equal` option too. That's the **equality cut-off** from earlier: when a computed recalculates but the result is "equal", downstream consumers aren't disturbed.

> **Watch out!** A custom `equal` must be **cheap** (it runs on every write) and **honest**. If it says "equal" when something visible changed, that change never reaches the screen.

**Edge cases and exceptions:**

- **`Object.is` has two odd corners.** `Object.is(NaN, NaN)` is `true`, but `Object.is(0, -0)` is `false`, so a sum that flips between `0` and `-0` notifies for a change nobody can see.
- **Dates compare by reference.** Two `new Date(t)` are different objects. Store epoch milliseconds, as `Order` does.

> **Mini-challenge:** can you build two filter objects that `sameFilters` (in the production code below) calls "equal" but that show different results?

<details><summary>Answer</summary>

Yes: `statuses: ['new', 'new']` and `statuses: ['new', 'picking']`. Same length, and every entry of the first is in the second. `toggleStatus` never creates duplicates, but `isDashboardFilters` would accept them from a hand-edited `localStorage`. An honest version compares sets, and its unit test includes the duplicate case.

</details>

### Why mutating in place doesn't notify

**In plain English:** a signal only notices when you hand it a **different** object. Change the inside of the one it holds, and it can't know.

**The everyday analogy:** a framed photo in a gallery. The attendant only checks "is it the same frame?". Paint a moustache on the photo and nothing is reported; swap the frame and it's noticed at once.

This is the number-one signals bug, and Yash met it on day two:

```ts
const orders = signal<Order[]>([]);

orders().push(newOrder);                  // ❌ mutates the array; the signal never hears about it

orders.update((list) => {                 // ❌ same array back: Object.is(old, new) is true
  list.push(newOrder);
  return list;
});

orders.update((list) => [...list, newOrder]);   // ✅ a new array: a real change
```

The signal holds a **reference**. Hand back the same reference and the default equality says "no change": nothing is notified, every computed keeps its cached (now wrong) value, and the screen quietly stops updating.

The fix is **immutability**: never change an object or array inside a signal; replace it. Use `[...list, item]`, `filter`, `map` or `toSorted()` for arrays, `{ ...order, status: 'packed' }` for objects, and `new Map(current).set(id, order)` for maps.

Make the compiler your bodyguard by typing state as read-only: `signal<readonly Order[]>([])`. Now `orders().push(x)` is a **compile error**.

> **Aha!** Isn't copying 4,200 orders slow? You copy the *list* of references, not the orders, which is far cheaper than 1,100 getter calls per mouse move. Unchanged orders stay the same objects, so reference comparisons still see "unchanged".

> **Legacy vs modern:** Vue's `ref()` and Svelte 5's `$state` wrap objects in **deep proxies**, so `list.push(x)` *does* notify there. Angular signals are deliberately **shallow** and reference-based. That makes them cheaper and more predictable, at the price of writing immutable updates.

> **Boundary check:** spreading copies **one level**. `{ ...order, status: 'packed' }` is a new order, but `order.address` is the same object. Copy every object on the path to the change, or keep state flat, one reason [Chapter 10](#ng-state/h-normalisation-one-copy-of-each-thing) normalises it.

### `computed()`: derived, lazy, memoised and dynamic

**In plain English:** a `computed` is a formula with a memory. It works its answer out when first asked, keeps it, and redoes it only when something it used has changed.

**The everyday analogy:** a recipe card that says "serves 4". Asked for six, the cook rescales it once and pencils the numbers in; the next five people get the pencilled answer. Only a new guest count sends the cook back to the calculator.

A `computed` is a read-only signal whose value is a formula over other signals. You've seen that it's lazy and memoised. Two more properties matter.

**Dynamic dependency tracking.** Dependencies are recorded *on each run*, so they follow your branches:

```ts
const showDetails = signal(false);
const label = computed(() =>
  showDetails() ? `${orderId()} · zone ${zone()} · ${carrier()}` : orderId(),
);
```

While `showDetails` is `false`, `label` depends only on `showDetails` and `orderId`. A change to `zone` doesn't even mark it dirty. Flip `showDetails` to `true` and the next run picks up `zone` and `carrier` as well.

**Pure, synchronous formulas only.** Inside a computed, don't write to signals (Angular throws `NG0600`), don't touch HTTP, timers or the DOM, and don't return promises: async data belongs in `resource` or `httpResource` ([Chapter 6](#ng-rxjs)).

If a computed throws, Angular caches the error and rethrows it to each reader until a dependency changes and the formula gets another chance.

> **Boundary check:** a `computed` can only depend on **signals**. `computed(() => Date.now())` runs once and returns that time forever, which is why the store keeps time in a `#now` signal that a timer ticks. The same goes for plain fields, `window.innerWidth` and `localStorage`.

**Edge cases and exceptions:**

- **A computed that reads itself**, directly or through another, is a cycle, and Angular throws rather than looping. One of those formulas is really state.
- **Cached errors stick** until a dependency changes. Fix the data, not the reader.

> **Mini-challenge:** `label` above has been read once with `showDetails()` being `false`. Then `zone.set('B7')` runs, and the template reads `label()` again. Does the formula run?

<details><summary>Answer</summary>

No. During the last run, the formula took the `false` branch and never read `zone`, so `zone` isn't one of its dependencies. Changing it doesn't mark `label` dirty, and the next read returns the cached value. This is why you don't need to "optimise" conditional computeds by hand.

</details>

### `effect()`: the escape hatch to the non-signal world

**In plain English:** an effect is code that re-runs whenever the signals it read change. It exists to push values out to things that don't understand signals.

**The everyday analogy:** a smart doorbell that texts you when someone presses it. The press is the signal; the text is the effect. You wouldn't use the doorbell to work out what's for dinner, and you shouldn't use an effect to work out a value.

Computeds produce values. But sometimes a change must cause a **side effect** in a world that doesn't speak signals: saving to `localStorage`, writing a log line, drawing on a canvas, poking a third-party widget. That's an **effect**.

```ts
import { effect } from '@angular/core';

effect(() => {
  const f = this.filters();                                   // tracked: re-run when filters change
  localStorage.setItem('qc.dashboard.filters', JSON.stringify(f));
});
```

How effects behave:

- **They always run at least once**, to discover their dependencies, and then again whenever one changes.
- **They're scheduled, not synchronous.** Effects run during Angular's change-detection pass, so five quick writes lead to one run with the final values. Component effects run as part of checking their component; "root effects" created in services run before components are checked. That ordering arrived in v19; check the signals guide for your version.
- **They need an injection context**: a constructor or field initializer, or an explicit `{ injector }` ([Chapter 4](#ng-di)).
- **They clean up automatically** when their component or injector is destroyed.

**Cleanup between runs.** The callback receives an `onCleanup` function. Whatever you register runs before the next run and when the effect is destroyed:

```ts
effect((onCleanup) => {
  const station = this.station();                                     // tracked
  const timer = setInterval(() => this.#printer.ping(station), 10_000);
  onCleanup(() => clearInterval(timer));     // runs before the next run and on destroy
});
```

**Manual lifetime.** To stop an effect at a precise moment, pass `manualCleanup: true` and call `destroy()` on the returned `EffectRef`:

```ts
const ref = effect(() => this.#audit.record(this.mode()), {
  injector: this.#injector,
  manualCleanup: true,
});
// later, when the audit session ends:
ref.destroy();
```

> **Boundary check:** effects run **later**, on Angular's schedule. Anything that must happen in the same tick as a write, such as validating it, belongs in the command method that does the write.

**Edge cases and exceptions:**

- **Outside an injection context** an effect throws (`NG0203`). In a click handler, pass `{ injector }` or create it earlier.
- **An effect that reads no signals runs once, then never again.** Usually the read you meant to track sits after an `await`.

### Why effects are "the last API you reach for"

The Angular docs say effects are **"the last API you reach for"**, and they mean it. The classic misuse is using an effect to **keep one piece of state in sync with another**:

```ts
// ❌ Anti-pattern: syncing state with an effect
readonly items = signal<readonly CartLine[]>([]);
readonly total = signal(0);

constructor() {
  effect(() => {
    this.total.set(this.items().reduce((sum, l) => sum + l.priceMinor * l.qty, 0));
  });
}
```

What goes wrong:

- **It's briefly wrong.** Between `items.set()` and the effect running, `total` is stale. Anything that reads it in between gets the old number.
- **It costs an extra pass**, because the effect writes a signal the template reads.
- **It invites loops.** The docs warn about circular updates, unnecessary change-detection cycles and, in older setups, `ExpressionChangedAfterItHasBeenChecked` errors.

Here's the stale window, next to the computed version that has none:

```mermaid
sequenceDiagram
  participant C as Your code
  participant I as items signal
  participant E as Sync effect
  participant T as total
  alt total is a signal kept in sync by an effect
    C->>I: items.set with a new line
    C->>T: reads total straight away
    T-->>C: the old number
    Note over E: the effect is scheduled, it has not run yet
    E->>I: reads items when change detection runs
    E->>T: total.set with the new sum
  else total is a computed
    C->>I: items.set with a new line
    C->>T: reads total straight away
    T->>I: pulls items, which changed
    T-->>C: the new number, computed once
  end
```

The fix is almost always a one-liner:

```ts
// ✅ Derived state is a computed
readonly total = computed(() => this.items().reduce((sum, l) => sum + l.priceMinor * l.qty, 0));
```

A simple test: **if the effect's only job is to call `.set()` on another signal, it should be a `computed`.** If that derived value also needs to be overridable by the user, it should be a `linkedSignal`. Good uses of `effect` all *leave* the signal world: persisting to `localStorage`, logging and analytics, updating `document.title`, and driving a third-party widget with its own imperative API. (Canvas drawing belongs in `afterRenderEffect`, next.)

> **Legacy vs modern:** Earlier versions needed `allowSignalWrites: true` to write signals inside an effect. Recent versions allow it, but *allowed* doesn't mean *advisable*.

> **Mini-challenge:** which should be an `effect`? (a) Keep `visibleCount` equal to `filteredOrders().length`. (b) Set `document.title` to "(3 late) Dashboard". (c) Reset the selected row when filters change. (d) Send an analytics event when Late only is switched on.

<details><summary>Answer</summary>

Only **(b)** and **(d)**: both leave the signal world. **(a)** is a `computed`; **(c)** is a `linkedSignal`, exactly like `selectedId` in the production code. If (d) also read `filteredOrders()` for its payload, that read belongs in `untracked`.

</details>

### `afterRenderEffect`: effects that touch the DOM

**In plain English:** some work needs the finished page, such as measuring a box or drawing on a canvas. `afterRenderEffect` waits until Angular has updated the screen.

**The everyday analogy:** a decorator waits for the plaster to dry before painting. Measure an element before Angular has rendered it and you get the old size, just as paint on wet plaster spoils the wall.

A plain `effect` might run before Angular has updated the DOM. If your side effect *measures* or *draws on* the rendered DOM, use `afterRenderEffect`: it runs **after** rendering, **in the browser only** (never during SSR), and re-runs when the signals it reads change.

```ts
afterRenderEffect(() => {
  const ctx = this.canvas().nativeElement.getContext('2d');
  drawSparkline(ctx, this.points());   // re-draws whenever points() changes
});
```

It also has a phased form, `afterRenderEffect({ earlyRead, write, mixedReadWrite, read })`, where each phase receives the previous phase's result. That lets you batch DOM reads and writes so the browser doesn't recalculate layout over and over (**layout thrashing**). Treat the phased form as "shape only" and check the API reference for your version. For one-off DOM work after the first render, `afterNextRender` is still the tool ([Chapter 3](#ng-directives-pipes)).

> **Boundary check:** `afterRenderEffect` never runs on the server, so server-rendered HTML contains an **empty** canvas. Anything a screen reader or a slow connection must see needs another path, such as the sparkline's `aria-label`.

**Edge cases and exceptions:**

- **Resizing a canvas clears it.** That's why the sparkline's effect reads `width()` and `height()`: a resize re-runs it and redraws.

### `linkedSignal()`: derived, but writable

**In plain English:** a sensible default the user may change, which snaps back to a new default when the thing it depends on changes.

**The everyday analogy:** a waiter suggests today's special. You may order something else, and your choice stands, until the kitchen switches to the dinner menu and the waiter suggests the dinner special instead.

Some state is *derived by default but overridable by the user*. The textbook case is checkout: the **shipping options** depend on the **delivery country**, and the **selected option** defaults to the first one, can be changed by the shopper, and **must reset** when the country changes (no "parcel locker" in a country without lockers).

A `computed` can't do this (the user can't write to it), and a `signal` plus a resetting effect is the anti-pattern from above. `linkedSignal` is the purpose-built answer:

```ts
import { computed, linkedSignal, signal } from '@angular/core';

readonly country = signal<CountryCode>('DE');
readonly options = computed(() => SHIPPING_OPTIONS[this.country()]);

// Shorthand: recomputes (resets) whenever options() changes, but you can set() it in between.
readonly shipping = linkedSignal(() => this.options()[0]);

this.shipping.set(expressOption);   // the user picks Express
this.country.set('NL');             // reset: back to the first NL option
```

The shorthand always resets. Often you want something smarter: **keep the user's choice if the new country also offers it**. That's the `{ source, computation }` form, where `computation` receives the new source value and the **previous** source and value:

```ts
readonly shipping = linkedSignal<NonEmpty<ShippingOption>, ShippingOption>({
  source: this.options,
  computation: (options, previous) =>
    options.find((o) => o.id === previous?.value.id) ?? options[0],
});
```

```text
DE  options:  standard, express, locker
    user:     picks express
    shipping: standard -> express
FR  options:  standard, express
    shipping: express (kept)
NL  options:  standard, locker
    shipping: standard (reset)
```

`previous` is `undefined` on the first run, hence `previous?.value`. You can also pass `equal`.

> **Boundary check:** a `linkedSignal` resets when its **source** changes, judged by the source's equality. It keeps no history, so it isn't a saved preference.

**Edge cases and exceptions:**

- **A source that rebuilds equal content resets the shorthand.** If `options` produced a new array with the same options, the shorthand resets the shopper's choice; the `{ source, computation }` form keeps it by looking it up by `id`.

> **Mini-challenge:** Country `DE`, the shopper picks Express. They switch to `NL` (no Express), then straight back to `DE`. Which option is selected now?

<details><summary>Answer</summary>

**Standard**, not Express. When the country became `NL`, the computation reset the value to Standard, because `NL` doesn't offer Express. Switching back to `DE` runs the computation again with `previous.value` equal to **Standard**. `DE` offers Standard, so it's kept. A `linkedSignal` remembers only its current value, not its history. If the business wants "remember the last choice per country", that's a separate piece of state (say, a `signal` holding a map from country to choice) that the computation reads.

</details>

### `untracked()`: read without subscribing

**In plain English:** look at a signal's value without signing up for its updates.

**The everyday analogy:** glancing at the station clock versus setting an alarm. Both tell you the time; only the alarm wakes you later.

Sometimes you want to read a signal inside a computed or effect **without** making it a dependency. Wrap the read in `untracked`:

```ts
effect(() => {
  const filters = this.filters();   // tracked: re-run when filters change
  untracked(() => {
    // Read the visible count for the log line, but do NOT re-run on every feed update.
    this.#log.info('filters changed', { filters, visible: this.filteredOrders().length });
  });
});
```

Without `untracked`, the effect would also depend on `filteredOrders` and log a line on every order change: about 125,000 lines over Gopal's working day.

It has a sneakier use too: guarding against **accidental dependencies** in code you call. If `this.#log.info()` reads a signal internally (say, the current user), that read silently becomes a dependency of your effect, unless the call sits inside `untracked`.

> **Boundary check:** `untracked` used to hide a **real** dependency gives a screen that's quietly stale. Every `untracked` needs a reason a reviewer can check. Writes inside it are still writes; it only affects reads.

### Signals in templates: how Angular knows which view to refresh

**In plain English:** every template is a reader too, so Angular knows which bits of the screen depend on which signals, and refreshes only those.

**The everyday analogy:** the old way was a manager walking every warehouse aisle after every phone call. The new way is a call bell per aisle: the manager walks straight to the one that rang.

Each component's template is itself a consumer. When a template reads `totals()`, the graph records "this view depends on `totals`". When `totals` changes, Angular marks **that view** for refresh. Its ancestors are only marked for *traversal*, so change detection can walk down to it without re-checking them (as long as they're OnPush).

```mermaid
flowchart TB
  SIG["connected signal flips to false"] -.->|"notifies its template consumer"| BADGE
  APP["App root<br/>traversed, not re-checked"] --> SHELL["Admin shell<br/>traversed, not re-checked"]
  SHELL --> NAV["Side nav<br/>skipped"]
  SHELL --> DASH["Order dashboard<br/>traversed, not re-checked"]
  DASH --> BADGE["Feed status badge<br/>refreshed"]
  DASH --> KPI["KPI header<br/>skipped"]
  DASH --> TILES["48 zone tiles<br/>skipped"]
```

In the crisis, *every* event re-checked *every* widget. With signals and OnPush (the default in v22), work is proportional to **what changed**, not to **how big the page is**. In a zoneless app, a template's signal changing is also what *schedules* change detection in the first place. [Chapter 11](#ng-change-detection) takes the engine apart properly.

> **Aha!** Calling a signal in a template (`{{ totals().late }}`) looks just like the getter calls we've been banning. The difference: a getter is re-*computed* on every check, while a signal read is a cached lookup that also tells Angular *when* to check.

> **Boundary check:** targeted refresh only works for state Angular can see. In an OnPush component, a **plain field** changed by a `setTimeout` won't reach the screen until something else marks the view. Make it a signal.

**Edge cases and exceptions:**

- **A method that reads signals is tracked but re-runs** on every check of its view. Prefer a `computed` for anything costly.
- **One forgotten Eager component** is still checked on every pass ([Chapter 11](#ng-change-detection/h-eager-and-onpush-two-house-rules)).

### Signal inputs and queries are signals too

**In plain English:** whatever a component receives from its parent, or finds in its own template, now arrives as a signal you can build formulas on.

Since the signal-based component APIs arrived, everything a component receives is a signal:

- `input()` and `input.required()` for inputs;
- `model()` for two-way bindings;
- `viewChild()`, `viewChildren()`, `contentChild()` and `contentChildren()` for queries.

So you can derive from inputs with `computed`, with no `ngOnChanges`:

```ts
export class ZoneTile {
  readonly summary = input.required<ZoneSummary>();
  protected readonly health = computed(() => (this.summary().late > 0 ? 'late' : 'ok'));
}
```

[Chapter 2](#ng-templates) covers inputs, outputs and `model()` in depth. One gotcha: reading a **required** input before Angular sets it (in the constructor, say) throws an error.

**Edge cases and exceptions:**

- **Inputs are read-only.** For a local override that resets when the parent sends a new value, use a `linkedSignal` over the input.
- **Boolean attributes** (`<app-zone-tile selected>`) arrive as an empty string unless the input uses a transform such as `booleanAttribute`.

### Debugging signals

- **Angular DevTools.** The component inspector shows the current values of a component's signals and inputs, and the profiler shows which components were checked in each change-detection pass. Recent DevTools versions can also draw a component's **signal dependency graph**; it started as an experimental feature, so look for it under your DevTools version's settings. Feature names move between releases, so check the DevTools guide on angular.dev.
- **Name your signals.** Recent versions accept a `debugName` option on `signal`, `computed` and `effect`, which DevTools can display. Check the API reference for your version.
- **The `console.count` trick.** Put `console.count('totals')` at the top of a computed. If it climbs on every mouse move, something writes to a dependency far too often.

## Modern vs legacy, and the trade-offs

### The primitives, one by one

| API | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `signal()` | Holds state that changes | Local UI state, store state | Derived values; events with no "current value" | Synchronous reads, precise tracking, nothing to unsubscribe | Shallow; update immutably |
| `computed()` | Derives state from state | Totals, filters, view models | Async work, side effects, user-overridable values | Lazy, memoised, glitch-free | Must be pure and synchronous |
| `linkedSignal()` | Derived **and** writable | Selections and defaults that reset when a source changes | Pure derivations; state with no source | Replaces the effect-reset anti-pattern | Remembers only its current value |
| `effect()` | Bridges to non-signal APIs | Storage, logging, third-party widgets | Syncing one signal to another | Automatic dependencies and cleanup | Scheduled timing; easy to overuse |
| `afterRenderEffect()` | DOM work after render | Canvas, layout measuring | Work that doesn't need the DOM | Browser-only, render-aligned | Never runs on the server |
| `untracked()` | Reads without depending | Logging inside effects | Hiding a real dependency | Precise dependency lists | Overuse means stale UI |

### Legacy Angular vs modern Angular

| Job | Legacy | Modern | What you gain |
|---|---|---|---|
| Derived value in a template | Getter or method call | `computed()` | Runs only when its inputs change |
| React to an input changing | `ngOnChanges` or an `@Input` setter | `computed()` over `input()` | No lifecycle bookkeeping, type-safe |
| Reset local state when an input changes | `ngOnChanges` plus manual reset | `linkedSignal()` | One declaration, no ordering bugs |
| Shared state in a service | `BehaviorSubject` plus the `async` pipe | `signal()` plus `asReadonly()` | Synchronous reads, no subscriptions to leak |
| DOM work after the view updates | `ngAfterViewChecked` | `afterRenderEffect()` | Runs only when its signals change |
| Knowing what to re-render | Zone.js plus a check-always tree walk | Signals in templates plus OnPush | Work proportional to what changed |

> **Boundary check:** you don't have to convert in one go. Signals and observables coexist, bridged by [Chapter 6's interop functions](#ng-rxjs/h-interop-part-1-tosignal). The CLI has offered automated migrations for signal inputs and queries; check which your version ships.

### Angular signals next to other frameworks

| | Angular | React | Vue 3 | Solid | Svelte 5 |
|---|---|---|---|---|---|
| State | `signal()` | `useState` | `ref()` | `createSignal` | `$state` |
| Derived | `computed()` | `useMemo` | `computed()` | `createMemo` | `$derived` |
| Side effect | `effect()` | `useEffect` | `watchEffect` | `createEffect` | `$effect` |
| How dependencies are found | Automatically, at runtime | Dependency arrays you write (or the React Compiler) | Automatically, via proxies | Automatically, at runtime | Compiler plus runtime |
| Objects and arrays | Shallow; replace to notify | Shallow; replace to re-render | Deeply reactive by default | Shallow signals; stores for deep | `$state` objects are deeply reactive |
| What re-runs on change | The views that read it | The component function and its subtree | The component's render | Just the affected DOM bindings | Just the affected DOM bindings |

Solid is the closest cousin: the same getter-function style and push-pull graph. React's "You Might Not Need an Effect" page makes the same argument as Angular's "last API you reach for". An early-stage TC39 proposal aims to standardise signals in JavaScript itself; don't plan around it yet.

### How to choose

1. **Is it a value that changes?** Use `signal`.
2. **Can it be calculated from other signals?** Use `computed`. Always try this first.
3. **Calculated, but the user can override it until the source changes?** Use `linkedSignal`.
4. **Must it leave the signal world (storage, logs, a third-party widget)?** Use `effect`, or `afterRenderEffect` if it touches the rendered DOM.
5. **Is it a stream of events where timing matters (debounce, cancel, retry)?** Use RxJS ([Chapter 6](#ng-rxjs)).
6. **Is it server data that arrives later?** Use `resource` or `httpResource` ([Chapter 6](#ng-rxjs)).

The same six questions as a decision tree:

```mermaid
flowchart TB
  q1{"Is it a value that changes?"}
  q1 -->|"yes"| q2{"Can it be calculated<br/>from other signals?"}
  q2 -->|"no"| sig["signal"]
  q2 -->|"yes"| q3{"Can the user override it<br/>until the source changes?"}
  q3 -->|"no"| cmp["computed<br/>always try this first"]
  q3 -->|"yes"| lnk["linkedSignal"]
  q1 -->|"no"| q4{"What is it, then?"}
  q4 -->|"a side effect outside<br/>the signal world"| q5{"Does it touch<br/>the rendered DOM?"}
  q5 -->|"yes"| are["afterRenderEffect"]
  q5 -->|"no"| eff["effect"]
  q4 -->|"events where timing matters"| rx["RxJS"]
  q4 -->|"server data that arrives later"| res["resource or httpResource"]
```

> **Mini-challenge:** classify each for Gopal's dashboard: (a) the carrier list, fetched once a shift; (b) whether Late only is ticked; (c) how many rows are visible; (d) barcode scans, ignoring repeats within half a second; (e) the tab title.

<details><summary>Answer</summary>

(a) `resource` or `httpResource`. (b) `signal`. (c) `computed`. (d) RxJS, because timing matters. (e) `effect`, because it writes `document.title`.

</details>

## The production code

The rebuilt dashboard has three parts: a **signal store** that owns the state (including a `linkedSignal` selection), **dumb tiles** that take signal inputs, and a **canvas sparkline** drawn with `afterRenderEffect`. File names follow the CLI's v20+ style (`order-dashboard.ts`); older projects use `order-dashboard.component.ts`. Components don't set `changeDetection`, because OnPush is the default in v22. (At the time, the team added `ChangeDetectionStrategy.OnPush` explicitly.)

**src/app/admin/dashboard/order.ts**

```ts
export const ORDER_STATUSES = ['new', 'picking', 'packed', 'shipped', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Order {
  readonly id: string;           // "QC-20417"
  readonly zone: string;         // pick zone, "A3"
  readonly carrier: string;
  readonly status: OrderStatus;
  readonly totalMinor: number;   // money in minor units: 24900 is €249.00
  readonly promisedBy: number;   // epoch ms by which we promised dispatch
  readonly updatedAt: number;    // epoch ms of the last change, set by the server
}

export interface DashboardFilters {
  readonly statuses: readonly OrderStatus[];
  readonly zone: string | null;
  readonly lateOnly: boolean;
  readonly search: string;
}

export const DEFAULT_FILTERS: DashboardFilters = {
  statuses: ['new', 'picking', 'packed'],
  zone: null,
  lateOnly: false,
  search: '',
};

export interface DashboardTotals {
  readonly count: number;
  readonly late: number;
  readonly valueMinor: number;
}

export interface ZoneSummary {
  readonly zone: string;
  readonly open: number;
  readonly late: number;
  readonly valueMinor: number;
}

export function isOpen(order: Order): boolean {
  return order.status !== 'shipped' && order.status !== 'cancelled';
}

export function isLate(order: Order, now: number): boolean {
  return isOpen(order) && order.promisedBy < now;
}

export function isDashboardFilters(value: unknown): value is DashboardFilters {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const statuses = v['statuses'];
  return (
    Array.isArray(statuses) &&
    statuses.every((s) => (ORDER_STATUSES as readonly unknown[]).includes(s)) &&
    (v['zone'] === null || typeof v['zone'] === 'string') &&
    typeof v['lateOnly'] === 'boolean' &&
    typeof v['search'] === 'string'
  );
}
```

**src/app/admin/dashboard/equality.ts**

```ts
import { DashboardFilters, DashboardTotals } from './order';

/** Value equality for filters: re-selecting the same chips must not recompute 4,200 rows. */
export function sameFilters(a: DashboardFilters, b: DashboardFilters): boolean {
  return (
    a.zone === b.zone &&
    a.lateOnly === b.lateOnly &&
    a.search === b.search &&
    a.statuses.length === b.statuses.length &&
    a.statuses.every((s) => b.statuses.includes(s))
  );
}

/** Value equality for totals: the KPI header ignores changes that don't move the numbers. */
export function sameTotals(a: DashboardTotals, b: DashboardTotals): boolean {
  return a.count === b.count && a.late === b.late && a.valueMinor === b.valueMinor;
}
```

**src/app/core/browser-storage.ts**

```ts
import { InjectionToken, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** localStorage in the browser; null on the server or when the browser blocks storage. */
export const BROWSER_STORAGE = new InjectionToken<Storage | null>('BROWSER_STORAGE', {
  providedIn: 'root',
  factory: () => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return null;
    try {
      const probe = '__qc_probe__';
      localStorage.setItem(probe, probe);
      localStorage.removeItem(probe);
      return localStorage;
    } catch {
      return null; // private mode, storage disabled by policy, or quota full
    }
  },
});
```

**src/app/admin/dashboard/order-dashboard-store.ts**

```ts
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BROWSER_STORAGE } from '../../core/browser-storage';
import {
  DEFAULT_FILTERS,
  DashboardFilters,
  DashboardTotals,
  Order,
  OrderStatus,
  ZoneSummary,
  isDashboardFilters,
  isLate,
  isOpen,
} from './order';
import { sameFilters, sameTotals } from './equality';

const FILTERS_KEY = 'qc.admin.dashboard.filters.v1';
const CLOCK_TICK_MS = 30_000;
const TREND_POINTS = 60; // 30 minutes at one point per 30 s

/** Provided by OrderDashboard, so each dashboard instance gets its own store. */
@Injectable()
export class OrderDashboardStore {
  readonly #storage = inject(BROWSER_STORAGE); // first: #filters reads it on init

  // ── 1. State: private and writable ────────────────────────────────────────
  readonly #orders = signal<ReadonlyMap<string, Order>>(new Map());
  readonly #filters = signal<DashboardFilters>(this.#restoreFilters(), { equal: sameFilters });
  readonly #now = signal(Date.now());
  readonly #lateTrend = signal<readonly number[]>([]);

  // ── 2. Read-only views for the outside world ──────────────────────────────
  readonly filters = this.#filters.asReadonly();
  readonly now = this.#now.asReadonly();
  readonly lateTrend = this.#lateTrend.asReadonly();

  // ── 3. Derived state ──────────────────────────────────────────────────────
  readonly allOrders = computed(() => Array.from(this.#orders().values()));

  readonly filteredOrders = computed(() => {
    const { statuses, zone, lateOnly, search } = this.#filters();
    // Dynamic dependency: the clock is tracked only while "Late only" is on.
    const now = lateOnly ? this.#now() : 0;
    const term = search.trim().toLowerCase();
    return this.allOrders().filter(
      (o) =>
        statuses.includes(o.status) &&
        (zone === null || o.zone === zone) &&
        (!lateOnly || isLate(o, now)) &&
        (term === '' || o.id.toLowerCase().includes(term)),
    );
  });

  readonly totals = computed<DashboardTotals>(
    () => {
      const orders = this.filteredOrders();
      const now = this.#now();
      let late = 0;
      let valueMinor = 0;
      for (const o of orders) {
        valueMinor += o.totalMinor;
        if (isLate(o, now)) late++;
      }
      return { count: orders.length, late, valueMinor };
    },
    { equal: sameTotals }, // equality cut-off: same numbers, no downstream work
  );

  readonly zoneSummaries = computed<readonly ZoneSummary[]>(() => {
    const now = this.#now();
    const byZone = new Map<string, { open: number; late: number; valueMinor: number }>();
    for (const o of this.filteredOrders()) {
      const z = byZone.get(o.zone) ?? { open: 0, late: 0, valueMinor: 0 };
      if (isOpen(o)) z.open++;
      if (isLate(o, now)) z.late++;
      z.valueMinor += o.totalMinor;
      byZone.set(o.zone, z); // a local Map, not signal state, so mutating it is fine
    }
    return Array.from(byZone, ([zone, s]) => ({ zone, ...s })).sort((a, b) =>
      a.zone.localeCompare(b.zone),
    );
  });

  /** Keeps Gopal's selection while it stays visible; otherwise falls back to the first row. */
  readonly selectedId = linkedSignal<readonly Order[], string | null>({
    source: this.filteredOrders,
    computation: (visible, previous) => {
      const kept = previous?.value ?? null;
      if (kept !== null && visible.some((o) => o.id === kept)) return kept;
      return visible.length > 0 ? visible[0].id : null;
    },
  });

  readonly selectedOrder = computed(() => {
    const id = this.selectedId();
    return id === null ? null : (this.#orders().get(id) ?? null);
  });

  constructor() {
    // Effect 1: persist filters. It leaves the signal world, so it IS an effect.
    const storage = this.#storage;
    if (storage) {
      effect(() => {
        const filters = this.#filters();
        try {
          storage.setItem(FILTERS_KEY, JSON.stringify(filters));
        } catch {
          // Quota or policy errors must never break the dashboard.
        }
      });
    }

    // Effect 2: log filter changes with the visible count, without depending on the count.
    effect(() => {
      const filters = this.#filters();
      untracked(() =>
        console.debug('[dashboard] filters changed', {
          filters,
          visible: this.filteredOrders().length,
        }),
      );
    });

    // The clock: browser only, stopped when the store's injector is destroyed.
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const id = setInterval(() => {
        this.#now.set(Date.now());
        // A plain callback, not a reactive context: reading totals() here tracks nothing.
        this.#lateTrend.update((t) => [...t.slice(-(TREND_POINTS - 1)), this.totals().late]);
      }, CLOCK_TICK_MS);
      inject(DestroyRef).onDestroy(() => clearInterval(id));
    }
  }

  // ── 4. Commands: the only way state changes ───────────────────────────────
  loadSnapshot(orders: readonly Order[]): void {
    this.#orders.set(new Map(orders.map((o) => [o.id, o])));
  }

  /** Applies a batch of feed messages with at most one copy of the map. */
  upsertMany(batch: readonly Order[]): void {
    this.#orders.update((current) => {
      let next: Map<string, Order> | null = null;
      for (const order of batch) {
        const existing = (next ?? current).get(order.id);
        if (existing && existing.updatedAt >= order.updatedAt) continue; // stale or duplicate
        next ??= new Map(current);
        next.set(order.id, order);
      }
      return next ?? current; // same reference back: no notification at all
    });
  }

  toggleStatus(status: OrderStatus): void {
    this.#filters.update((f) => ({
      ...f,
      statuses: f.statuses.includes(status)
        ? f.statuses.filter((s) => s !== status)
        : [...f.statuses, status],
    }));
  }

  setZone(zone: string | null): void {
    this.#filters.update((f) => ({ ...f, zone: f.zone === zone ? null : zone }));
  }

  setLateOnly(lateOnly: boolean): void {
    this.#filters.update((f) => ({ ...f, lateOnly }));
  }

  setSearch(search: string): void {
    this.#filters.update((f) => ({ ...f, search }));
  }

  resetFilters(): void {
    this.#filters.set(DEFAULT_FILTERS);
  }

  select(id: string): void {
    this.selectedId.set(id);
  }

  #restoreFilters(): DashboardFilters {
    const raw = this.#storage?.getItem(FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isDashboardFilters(parsed) ? parsed : DEFAULT_FILTERS; // never trust storage
    } catch {
      return DEFAULT_FILTERS;
    }
  }
}
```

> **Aha!** Look at what's *not* here: no getters, no `ngOnChanges`, no `BehaviorSubject`, no effect that calls `.set()`. Two effects, and both leave the signal world. Everything else is a formula.

Here's the store's shape, and the components that use it:

```mermaid
classDiagram
  direction LR
  class OrderDashboardStore {
    -orders writable signal
    -filters writable signal
    -now writable signal
    +filters read-only view
    +filteredOrders computed
    +totals computed
    +zoneSummaries computed
    +selectedId linkedSignal
    +loadSnapshot(orders)
    +upsertMany(batch)
    +toggleStatus(status)
    +setLateOnly(lateOnly)
    +select(id)
  }
  class OrderDashboard {
    +rows computed
  }
  class ZoneTile {
    +summary input
    +selected input
    +picked output
  }
  class Sparkline {
    +points input
    +label input
  }
  OrderDashboard *-- OrderDashboardStore : providers, one store per dashboard
  OrderDashboard --> ZoneTile : one per zone summary
  OrderDashboard --> Sparkline : lateTrend as points
```

**src/app/admin/dashboard/zone-tile.ts**

```ts
import { Component, computed, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ZoneSummary } from './order';

@Component({
  selector: 'app-zone-tile',
  imports: [CurrencyPipe],
  template: `
    <button type="button" [attr.aria-pressed]="selected()" (click)="picked.emit(summary().zone)">
      <span class="zone">Zone {{ summary().zone }}</span>
      <span>{{ summary().open }} open</span>
      <span class="late">{{ summary().late }} late</span>
      <span>{{ summary().valueMinor / 100 | currency: 'EUR' }}</span>
    </button>
  `,
  host: {
    class: 'tile',
    '[class.tile--late]': 'health() === "late"',
    '[class.tile--busy]': 'health() === "busy"',
  },
})
export class ZoneTile {
  readonly summary = input.required<ZoneSummary>();
  readonly selected = input(false);
  readonly picked = output<string>();

  protected readonly health = computed(() => {
    const { open, late } = this.summary();
    if (late > 0) return 'late';
    return open > 40 ? 'busy' : 'ok';
  });
}
```

**src/app/admin/dashboard/sparkline.ts**

```ts
import { Component, ElementRef, afterRenderEffect, input, viewChild } from '@angular/core';

@Component({
  selector: 'app-sparkline',
  template: `<canvas #canvas [width]="width()" [height]="height()" role="img" [attr.aria-label]="label()"></canvas>`,
})
export class Sparkline {
  readonly points = input.required<readonly number[]>();
  readonly label = input.required<string>();
  readonly width = input(160);
  readonly height = input(40);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    // After render, browser only, and again whenever a signal read here changes.
    afterRenderEffect(() => {
      const el = this.canvas().nativeElement;
      const points = this.points();
      const w = this.width();
      const h = this.height();
      const ctx = el.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, w, h);
      if (points.length < 2) return;
      const max = Math.max(...points, 1);
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = (i / (points.length - 1)) * w;
        const y = h - 1 - (p / max) * (h - 2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = getComputedStyle(el).color; // follows the theme's text colour
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }
}
```

**src/app/admin/dashboard/order-dashboard.ts**

```ts
import { Component, computed, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ORDER_STATUSES } from './order';
import { OrderDashboardStore } from './order-dashboard-store';
import { Sparkline } from './sparkline';
import { ZoneTile } from './zone-tile';

const MAX_ROWS = 50;

@Component({
  selector: 'app-order-dashboard',
  imports: [CurrencyPipe, Sparkline, ZoneTile],
  providers: [OrderDashboardStore],
  templateUrl: './order-dashboard.html',
  styleUrl: './order-dashboard.scss',
})
export class OrderDashboard {
  protected readonly store = inject(OrderDashboardStore);
  protected readonly statuses = ORDER_STATUSES;
  protected readonly rows = computed(() => this.store.filteredOrders().slice(0, MAX_ROWS));

  // Chapter 6 connects LiveOrderFeed here and calls store.upsertMany() for each batch.

  protected onSearch(event: Event): void {
    this.store.setSearch((event.target as HTMLInputElement).value);
  }

  protected onLateOnly(event: Event): void {
    this.store.setLateOnly((event.target as HTMLInputElement).checked);
  }
}
```

**src/app/admin/dashboard/order-dashboard.html**

```html
@let totals = store.totals();

<header class="kpis">
  <p><strong>{{ totals.count }}</strong> open orders</p>
  <p [class.alert]="totals.late > 0"><strong>{{ totals.late }}</strong> late</p>
  <p><strong>{{ totals.valueMinor / 100 | currency: 'EUR' }}</strong> in flight</p>
  <app-sparkline [points]="store.lateTrend()" label="Late orders over the last 30 minutes" />
</header>

<form class="filters" (submit)="$event.preventDefault()">
  @for (status of statuses; track status) {
    <label>
      <input type="checkbox"
             [checked]="store.filters().statuses.includes(status)"
             (change)="store.toggleStatus(status)" />
      {{ status }}
    </label>
  }
  <label>
    <input type="checkbox" [checked]="store.filters().lateOnly" (change)="onLateOnly($event)" />
    Late only
  </label>
  <input type="search" placeholder="Order number" aria-label="Search by order number"
         [value]="store.filters().search" (input)="onSearch($event)" />
  <button type="button" (click)="store.resetFilters()">Reset filters</button>
</form>

<section class="tiles" aria-label="Pick zones">
  @for (summary of store.zoneSummaries(); track summary.zone) {
    <app-zone-tile [summary]="summary"
                   [selected]="store.filters().zone === summary.zone"
                   (picked)="store.setZone($event)" />
  } @empty {
    <p>No open orders match these filters.</p>
  }
</section>

<table class="orders">
  <thead><tr><th>Order</th><th>Zone</th><th>Status</th><th>Value</th></tr></thead>
  <tbody>
    @for (order of rows(); track order.id) {
      <tr [class.selected]="order.id === store.selectedId()" (click)="store.select(order.id)">
        <td>{{ order.id }}</td>
        <td>{{ order.zone }}</td>
        <td>{{ order.status }}</td>
        <td>{{ order.totalMinor / 100 | currency: 'EUR' }}</td>
      </tr>
    }
  </tbody>
</table>

@if (store.selectedOrder(); as order) {
  <aside class="details" aria-label="Selected order">
    <h2>{{ order.id }}</h2>
    <p>Zone {{ order.zone }} · {{ order.carrier }} · {{ order.status }}</p>
    <p>{{ order.totalMinor / 100 | currency: 'EUR' }}</p>
  </aside>
}
```

> **Mini-challenge:** tidying up, Yash moves `readonly #storage = inject(BROWSER_STORAGE);` below `#filters` "so the state is at the top". It compiles and the tests pass. What breaks?

<details><summary>Answer</summary>

Gopal's saved filters stop coming back. Fields initialise top to bottom, so `#filters` calls `#restoreFilters()` while `#storage` is still `undefined`; the optional chain quietly returns `undefined`, and the store falls back to `DEFAULT_FILTERS` every morning. Nothing throws, which is why the code carries the comment "first: #filters reads it on init". A test that pre-fills storage would catch it.

</details>

### Before and after

Same data and widgets, measured on the same warehouse PC during the next morning wave. As a stopgap, the team also wrapped the chart library's setup in `NgZone.runOutsideAngular`, so its `mousemove` listener stopped waking Zone.js; [Chapter 11](#ng-change-detection) makes that trick unnecessary.

| | Before: getters, mutation, check-always | After: signals, immutable updates, OnPush |
|---|---|---|
| Work per mouse move | Full tick: 300 components, \~1,100 getters, \~38 ms | Nothing (no signal changed) |
| Work per feed message | Full tick plus every getter | One map copy, one filter pass, refresh only affected views |
| `lateCount` calls per minute of hovering | 69,120 | 0 (it's a `computed`, recalculated only on change) |
| Main thread busy while hovering | \~90% | \~5% |
| INP p75 on `/admin/dashboard` | 610 ms | 90 ms |

Gopal's verdict, two days later: "I forgot the dashboard existed. That's a compliment."

### Production guardrails

- [ ] State is **private and writable**, exposed with **`asReadonly()`**; all writes go through named methods.
- [ ] Signal state is typed **read-only** (`readonly Order[]`, `ReadonlyMap`), and every update is **immutable**.
- [ ] Derived values are **`computed`**, never getters or methods in templates.
- [ ] No effect exists only to call `.set()`; use `computed`, or `linkedSignal` for writable derived state.
- [ ] Every effect **leaves the signal world**, cleans up with `onCleanup`, and wraps logging or service calls in **`untracked`**.
- [ ] DOM and canvas work uses **`afterRenderEffect`** or `afterNextRender`, never a plain effect.
- [ ] Browser APIs are **SSR-safe** (an injection token or `isPlatformBrowser`), with `try`/`catch` around storage.
- [ ] Anything restored from storage or the URL is **validated** before it becomes state.
- [ ] Custom `equal` functions are **cheap, honest** and unit-tested.
- [ ] Required inputs are never read in a constructor.
- [ ] Real-user INP for heavy screens is on Chetan's dashboard, alerting when the 75th percentile passes 200 ms.

## War stories

> **Production war story:** *The effect that chased its own tail.* A month after the rebuild, Yash added an "edit order note" panel. One effect copied the selected order into a `draft` signal; a second copied `draft` back into the store "to keep the list in sync". Each write woke the other. At 14:20 on a Tuesday, Gopal's dashboard pinned a CPU core and froze. The fix deleted both effects: the draft became a `linkedSignal` over `selectedOrder`, and saving became an explicit `save()` command. New review rule: **an effect that writes a signal must explain why it can't be a `computed` or `linkedSignal`.**

> **Production war story:** *The counter that stopped at 37.* For an hour one morning, the "late" counter on carrier lane 4 sat at 37 while the lane visibly cleared. A helper did `lane.orders.push(order)` on an array held inside a signal: same reference, no notification, cached 37. The quick fix was a spread; the lasting fix was typing all signal state as `readonly`, so the compiler rejects `push`.

## Interview corner

**Q: What's the difference between `computed` and `effect`?**
A `computed` *produces a value*: pure, lazy, memoised, read-only. An `effect` *does something* when signals change: it's scheduled, runs at least once, and talks to non-signal APIs such as storage or logging. An effect that only calls `.set()` on another signal should be a `computed` or `linkedSignal`. More in [Interview bank · Tier 2](#ng-interview-tier2).

**Q: Why doesn't `items.update(list => { list.push(x); return list; })` update the UI?**
The default equality is `Object.is`, so the same array reference means "no change": nothing is notified and computeds keep their cached values. Return a new array and type state as `readonly`. See [Tier 1](#ng-interview-tier1).

**Q: Explain "push-dirty, pull-value" and why it makes signals glitch-free.**
A write only *marks* consumers as possibly dirty. Values are *pulled* on read, and each computed first checks whether its producers' versions really changed. Because recomputation happens on read, in dependency order, a diamond is evaluated once with consistent inputs, and nobody sees a half-updated state.

**Q: When would you use `linkedSignal` instead of `computed` plus an effect?**
When state is derived by default, the user can override it, and it must reset when its source changes: the shipping option after a country change, or the selected row after a filter change. `linkedSignal` does it in one declaration with access to the previous value; the effect version is briefly stale and invites loops.

**Q: A 300-widget dashboard is slow under Zone.js. Walk me through your fix.**
Measure first: a performance trace and real-user INP. Then move getters into `computed`, hold state in signals with immutable updates, use OnPush so signal reads drive targeted refresh, stop noisy third-party listeners from triggering change detection, and plan the zoneless move. Verify with the profiler and INP again. Practise it in [Live coding, debugging and frontend system design](#ng-interview-practical); the architecture angle is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. A computed reads `a()`. You call `a.set()` five times in one task and never read the computed. How many times does its formula run?

<details><summary>Answer</summary>

Zero. Writes only set flags; the formula runs once, when somebody reads it.

</details>

2. What happens with `orders.update((m) => { m.set(o.id, o); return m; })` on a `signal<Map<string, Order>>`?

<details><summary>Answer</summary>

Nothing visible: the same `Map` comes back, `Object.is` says "no change", and every computed keeps its cache. Copy the map, and type it `ReadonlyMap`.

</details>

3. Why does `computed(() => Date.now() > deadline)` never turn true?

<details><summary>Answer</summary>

It reads no signals, so it never recomputes. Keep time in a signal, like the store's `#now`.

</details>

4. "The payment method defaults to the saved card, can be changed, and resets when the basket's currency changes." `computed`, `signal` plus an effect, or `linkedSignal`?

<details><summary>Answer</summary>

`linkedSignal`, sourced from the currency. A `computed` can't be written; an effect-reset is briefly stale and invites loops.

</details>

5. An effect logs filter changes with `filteredOrders().length`. What goes wrong?

<details><summary>Answer</summary>

It also depends on `filteredOrders`, so it logs on every feed message, about 125,000 lines a day. Read the count inside `untracked`.

</details>

## Key takeaways

1. **A signal is a spreadsheet cell.** Read it by calling it, write it with `set` or `update`; readers are tracked automatically.
2. **Push the dirty flag, pull the value.** Writes are cheap flags; work happens on read, at most once, in order. Hence laziness, memoisation and glitch-freedom.
3. **Equality decides what counts as a change.** The default is `Object.is`; a custom `equal` adds a cut-off. Keep it cheap and honest.
4. **Never mutate state in place.** Replace arrays and objects, and type state as `readonly` so the compiler enforces it.
5. **`computed` first, always.** It's the answer to getters, `ngOnChanges` and most effects.
6. **`linkedSignal` is derived-but-writable state**, and its `{ source, computation }` form can keep the user's choice when it still makes sense.
7. **Effects are the last API you reach for.** Use them to leave the signal world, never to sync state; `afterRenderEffect` for DOM work, `untracked` for honest dependency lists.
8. **Signals in templates make refresh targeted:** work proportional to what changed, not to page size.

Next: the dashboard is fast, but Gopal's tab dies after six hours, the search box shows "head" results after you've typed "headphones", and a double-click refunds Ishita twice. On to [Chapter 6: RxJS mastery and signal interop](#ng-rxjs).

## Sources

- angular.dev, Signals guide: [Signals overview](https://angular.dev/guide/signals)
- angular.dev, Signals guide: [Dependent state with linkedSignal](https://angular.dev/guide/signals/linked-signal)
- angular.dev, Components guide: [Accepting data with input properties](https://angular.dev/guide/components/inputs) and [Referencing component children with queries](https://angular.dev/guide/components/queries)
- angular.dev, API reference: [afterRenderEffect](https://angular.dev/api/core/afterRenderEffect), [linkedSignal](https://angular.dev/api/core/linkedSignal) and [untracked](https://angular.dev/api/core/untracked)
- angular.dev, Tools: [Angular DevTools](https://angular.dev/tools/devtools)
- angular.dev: [Zoneless Angular](https://angular.dev/guide/zoneless)
- The Angular blog: [blog.angular.dev](https://blog.angular.dev)
- web.dev: [Interaction to Next Paint (INP)](https://web.dev/articles/inp)
- React docs: [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- Vue docs: [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html)
- Solid docs: [docs.solidjs.com](https://docs.solidjs.com)
- Svelte docs: [What are runes?](https://svelte.dev/docs/svelte/what-are-runes)
- TC39: [JavaScript Signals standard proposal](https://github.com/tc39/proposal-signals)
