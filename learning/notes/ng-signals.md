---
title: Chapter 5 · Signals, the new reactive core
track: Angular
date: 2026-12-01
summary: How Pankaj's 300-widget live dashboard hit a 600 ms INP under Zone.js and template getters, how signals build a lazy, memoised, glitch-free reactive graph, when to reach for signal, computed, linkedSignal, effect and untracked (and when not to), and the strictly typed Angular 22 store that fixed it.
---

"It's fine when I don't touch it," says a man on the phone. He's calling from a warehouse, and his screen is no use to him if he can't touch it. After this chapter you can explain that strange sentence. You can also say, for each value on a screen, who needs it and which signal tool it deserves.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a signal is and how readers are tracked
- Choose between `signal`, `computed`, `linkedSignal` and `effect`
- Explain why changing an object in place does not update the screen
- Fix a slow dashboard by replacing getters with computed values

## In short

A **signal** is a value in a box that knows who is reading it. When the value changes, Angular knows *exactly* which calculations and views depend on it. It redoes only those. It no longer checks the whole tree on every mouse move "just in case".

This chapter:

- takes apart Pankaj's frozen warehouse dashboard;
- explains the reactive graph (push the "dirty" flag, pull the value);
- rebuilds the dashboard with `signal`, `computed`, `linkedSignal`, `effect` and `untracked`.

## Words you need

| Word | Simple meaning |
|---|---|
| Signal | A value that tells its readers when it changes |
| Computed | A value calculated from other signals |
| Effect | Code that runs again when signals it read change |
| Dependency | Something a calculation reads and relies on |
| Change detection | Angular checking what on screen must be updated |
| Zone.js | A library that tells Angular "something happened" |
| OnPush | A setting: check a component only when there is a reason |
| Getter | A method that looks like a property |
| Mutate | Change an object in place |
| Immutable | Never changed; you make a new copy instead |
| Lazy | Calculated only when someone asks |
| Memoised | The last result is saved and reused |
| Stale | Old and no longer correct |
| INP | How long the page takes to react to a click or key press |
| Side effect | A change outside the calculation, such as saving or logging |

## The crisis

Ten hours a day is a long time to look at one screen. This one needs only 35 minutes to go wrong.

### Year 2, fulfilment centre, 06:40

QuickCart Admin has been live for six weeks. The screen the team is proudest of is the **live order dashboard**. Its most regular user is **Pankaj**, the operations manager at QuickCart's biggest fulfilment centre (the warehouse that packs orders).

He opens it at 06:40 on the shared warehouse PC next to the packing tables. He keeps it open for ten hours.

The dashboard has **300 widgets**:

- 48 pick-zone tiles (open orders, late orders and value per zone);
- 120 packing-station tiles;
- 60 carrier-lane tiles;
- 72 SLA countdowns;
- and one big throughput chart with a hover tooltip.

During the busy morning period there are about **4,200 open orders**. The live feed sends three or four order updates each second.

**07:15.** The busy period starts. Pankaj moves his mouse over the throughput chart to see the 07:00 time slot. The tooltip (small pop-up box) follows the cursor very slowly.

**07:22.** He clicks **Late only**. Nothing happens. He clicks again. Then both clicks run at once: the filter switches on and immediately off again.

**07:31.** Pankaj calls the Admin team. "It's fine when I don't touch it. As soon as I move the mouse, everything freezes."

**09:05.** Divya, the product manager for Admin, records it as P1 (highest priority): *Dashboard unusable during the morning wave.*

**09:40.** Suresh, the SRE lead, opens the monitoring of real users. The team collects Core Web Vitals (Google's page speed measures) from the browser with the `web-vitals` library. For `/admin/dashboard`, **INP at the 75th percentile is 610 ms**.

This means 1 in 4 interactions is at least that slow. web.dev calls up to 200 ms "good" and over 500 ms "poor".

> **Key idea:** INP (Interaction to Next Paint) measures clicks, taps and key presses, not mouse moves. So why did *moving the mouse* hurt? Because every mouse move kept the main thread (the browser's one main worker) busy. When Pankaj finally clicked, his click had to wait behind that work. Then it started a large amount of work of its own.

### The trace

Rohan, the junior developer who built half the tiles, records a performance trace (a recording of where time goes) while moving the mouse over the chart. Every `mousemove` event shows the same pattern:

```text
mousemove (chart library listener)       0.2 ms
`- Zone.js: "a task finished, something
   |         might have changed"
   `- ApplicationRef.tick()              about 38 ms
      |- check 300 components (all check-always)
      |- about 1,100 template getter calls
      `- each getter filters 4,200 orders
```

Mouse moves arrive much faster than one every 38 ms. So the checks run almost one after another. About 24 of them fit into each second (24 × 38 ms is about 910 ms).

So the main thread is busy about 90% of the time while Pankaj moves the mouse. Rohan adds one line to a getter, just to see:

```ts
get lateCount(): number {
  console.count('lateCount');
  // ...
}
```

After one minute of moving the mouse, the console says `lateCount: 69120`. That is 48 tiles × about 24 change-detection passes a second × 60 seconds. And this is only *one* getter on *one* kind of tile.

"But no order has changed," Rohan says. "I only moved the mouse."

"Then who asked for the count?" Pooja asks.

"Nobody. And we answered 69,120 times."

Here is the old tile. Nothing in it looks unusual, and that is the worrying part:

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

> **Watch out!** Do you see the `subscribe` with no cleanup? Remember it. It causes trouble for Pankaj again in [Chapter 6](#ng-rxjs).

### The post-mortem

Meera, the CTO, asks her two usual questions. "What does it cost to fix? And do we need to rewrite it?"

"No rewrite," you say. "Three things went wrong at the same time."

1. **Zone.js cannot tell what changed, only that *something* might have changed.** It changes every `addEventListener` so that it can watch them, including the chart library's `mousemove` listener. After every event it tells Angular to run change detection.
2. **Every component used the check-always setting.** This was the default before v22, and v22 calls it `ChangeDetectionStrategy.Eager`. So every check went through all 300 widgets.
3. **Templates called getters that calculate from the start every time.** Angular cannot know that `lateCount` depends only on `orders`, `zone` and the clock. So it calls the getter every time. Also, the code changed the data by **mutation** (changed in place). So nothing showed Angular that it had changed.

"So Angular checks everything again every time someone moves," Meera says.

"Exactly. We need Angular to know *what depends on what*. Then a change to zone A3 updates the A3 tile and nothing else. That is what signals do."

> **Small test:** Rohan's first idea is to save `lateCount` in a field that `ngOnInit` fills once. Does that fix Pankaj's morning?

<details><summary>Answer</summary>

No. It replaces a slow screen with a wrong one. `ngOnInit` runs once, but the feed changes `orders` in place several times a second.

So the saved count is old within a second. And Zone.js still checks all 300 components on every mouse move. The fix needs Angular to know **when** the inputs of the count change. A `computed` knows exactly that.

</details>

## How it works in plain English

We start with one cell of a spreadsheet and end with Pankaj's whole dashboard.

> [!IMPORTANT]
> A signal only notices a different object. Replace arrays and objects instead of changing them inside.

### What a signal is: a spreadsheet cell

**In plain English:** a signal is a variable that remembers who has read it. When it changes, Angular tells exactly those readers and nobody else.

Open a spreadsheet. Put a price in `A1`, a quantity in `B1`, and in `C1` type `=A1*B1`. Change `A1` and `C1` updates by itself. The spreadsheet *knows* that `C1` depends on `A1`, because it saw the formula read `A1`.

A **signal** is a spreadsheet cell for your app:

- It holds a value.
- You **read** it by calling it like a function: `late()`.
- You **write** it with `set()` or `update()`.
- Anything that reads it while calculating (a formula, a template, an effect) is recorded automatically as a **dependent** (someone who relies on it).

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

You cannot write to `latePercent`. A computed is a `Signal<number>`, with no `set`. It recalculates when `lateOrders` or `openOrders` changes, and only then.

But a spreadsheet recalculates `C1` as soon as you type into `A1`. A `computed` is lazier: it waits until somebody reads it.

**In the warehouse:** at 07:20, order QC-20417 passes its promised dispatch time. The late count of zone A3 goes from 12 to 13. Two things read that value: the A3 tile and the KPI header (the summary numbers at the top).

So Angular updates those two. It does not even look at the other 299 widgets.

> **Limits:** a signal always has a **current value**, which you can read at once. "A scanner beeped" or "a key was pressed" has no useful current value, and the timing matters. Those are streams (events over time), and they belong in RxJS ([Chapter 6](#ng-rxjs)).

**Special cases:**

- **Forgetting the brackets.** `@if (isLate)` instead of `@if (isLate())` tests the signal *function* itself, which always counts as true. Angular's extended template checks find some of these. Check which ones your version turns on.
- **Signals do not need DI.** `signal()` works in any class or test. Only `effect()` and similar functions need an injection context.

### The reactive graph: producers and consumers

**In plain English:** Angular keeps a map of who reads what. It builds the map from real reads while the app runs, so you never write a dependency list by hand.

**The everyday example:** a library's waiting list. To borrow a book, you leave your name card with it. When a new edition arrives, the librarian calls only the names on the cards. But Angular throws away a reader's cards and writes new ones **every time the reader runs**.

Inside, Angular builds a graph (points joined by lines).

- A **producer** is something with a value that others can depend on: a `signal` or a `computed`.
- A **consumer** is something that reads producers and wants to know when they change: a `computed`, an `effect`, or a **component template**.
- A `computed` is both. It reads its inputs and produces its result.

"And where do I write the list of dependencies?" Rohan asks.

"Nowhere," Pooja says. "While a consumer runs, Angular marks it as the **active consumer**. Every signal that it reads in that run records a link to it. When the run ends, these links *are* the list."

For example, the KPI header reads `totals()` while Angular draws it. From that moment, `totals` has the header's name card.

This is Pankaj's rebuilt dashboard as a graph:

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

> **Limits:** tracking only sees reads that happen **at once** (synchronously) while the consumer runs. A read after an `await`, inside a `setTimeout` or in a `subscribe` callback creates no link. That dependency then does not exist, and you get no warning.

**Special cases:**

- **Helper functions count.** If a computed calls `formatZone(o)` and the helper reads `this.locale()`, the locale becomes a dependency. This is usually right. Sometimes it is a surprise, and `untracked` fixes it.
- **Constructors are not consumers.** Reading a signal in a constructor reads it only once. To stay up to date, read it in a `computed`, a template or an effect.

### Push the dirty flag, pull the value

**In plain English:** a change only puts an "out of date" note on everything that depends on it. The real recalculating happens later, and only for what somebody actually reads.

**The everyday example:** a hospital ward. When the lab has a new result, it does not rewrite every patient file in the building. It puts a flag on one patient's file, and the doctor reads the result on the morning visit.

But the doctor visits every patient. A `computed` whose reader has left the screen is never read again, even with a flag.

This is why signals are fast. When a signal changes, Angular does **not** recalculate everything that depends on it. It splits the work into two parts.

1. **Write.** The live feed calls `orders.set(nextMap)`. The signal compares the new value with the old one using its **equality function** (the "is it different?" test). If they are equal, nothing more happens. Nobody is told.
2. **Push (cheap).** If the value really changed, the signal raises its internal **version number**. It visits its consumers and marks each one *maybe dirty* (maybe out of date). This is only setting a flag. No formulas run. Templates that are affected, directly or indirectly, are marked for update. Effects are scheduled.
3. **Wait.** Nothing else happens yet. Three more writes in the same task cost almost nothing, because the flags are already set.
4. **Pull (when asked).** Later, when Angular updates the KPI header, the template reads `totals()`. `totals` asks its producers, "has your version changed since I last ran?". `filteredOrders` asks `orders` and `filters` the same question. Only producers that really changed cause a recalculation.
5. **Equality cut-off (stopping early).** `filteredOrders` may recalculate, but `totals` may produce numbers *equal* to last time (by its equality function). Then `totals` keeps its old version. Anything that depends on `totals` sees "no change" and does not recalculate.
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

People call this **push-dirty, pull-value**. It gives you three benefits with no extra work.

**Laziness.** A computed that nobody reads never runs. Close the carrier panel and its computeds stop calculating. You do not need any `if`.

**Memoisation.** A computed saves its last value. So a thousand reads with no change just return the saved value. The getter filtered 4,200 orders again on every read.

**Glitch-freedom.** You never see a graph that is only half updated. The next section explains this.

> **Try this yourself:** In any Angular 22 app, paste this into a component constructor and watch the console.
> ```ts
> const a = signal(1);
> const doubled = computed(() => { console.log('computing'); return a() * 2; });
> a.set(2); a.set(3); a.set(4);   // nothing logged: nobody has read it
> console.log(doubled());         // "computing", then 8
> console.log(doubled());         // 8, no "computing": memoised
> ```

**A worked example.** At 07:15:02, three feed messages arrive in one task:

| Step | Formulas run |
|---|---|
| `orders` is written as one batch; four computeds are flagged | 0 |
| Angular refreshes; the header pulls `totals`, the tiles pull `zoneSummaries` | `filteredOrders`, `totals` and `zoneSummaries` once each |
| `totals` comes out equal to last time, so the header's DOM is left alone | 0 more |

The getter version made about 1,100 getter calls on every pass, and there were 24 passes a second. Each call filtered 4,200 orders again.

> **Limits:** push-pull makes a **write** cheap, not a **formula**. When `orders` changes, `filteredOrders` still filters all 4,200 orders again. At 400,000 rows you would need an index (for example, a map for each zone) that your commands keep up to date.

**Special cases:**

- **New objects stop the cut-off from working.** `zoneSummaries` builds 48 new objects on each run. So every tile sees a "new" input and checks its bindings again, even when its numbers did not change. The cost is small here. If a profile (performance measurement) ever shows it, reuse the old object for zones that did not change.

### Glitch-freedom: the diamond problem

**In plain English:** a glitch is a moment when you can see new and old values mixed together. Signals are built so that you never can.

**The everyday example:** a cricket scoreboard with two people, one for runs and one for wickets. Take a photo between their two updates and you see a score that never happened. Signals finish both numbers before anyone may look.

Look at the checkout total:

```text
 price --+
         +--> subtotal --+---------> total
 qty ----+               |            ^
                         +--> tax ----+

 total = subtotal + tax
```

`total` depends on `subtotal` twice: directly, and through `tax`. This shape is called a **diamond**.

Imagine a simple system that pushes each new value immediately. Changing `qty` updates `subtotal`, which goes straight to `total` while `tax` is still the *old* tax. For a moment, `total` is the new subtotal plus the old tax.

Then `tax` updates and `total` calculates again. That short wrong value is a **glitch**.

For example, a lamp costs 100 euros plus 20 euros tax, so the total is 120. Now the shopper takes two. The right total is 240. But for one moment, the simple system says 220: two lamps, and the tax for one.

"Who paid 220?" Seema, the CFO, would ask.

Nobody did. But an analytics event sent at that moment would record a total that never existed.

With signals, changing `qty` only *marks* things as dirty. When something reads `total`, it pulls `subtotal` and `tax`, and both are updated first. `total` runs **once**, with inputs that agree. No glitch.

> **Key idea:** [Chapter 6](#ng-rxjs) shows the opposite behaviour. `combineLatest` over two streams made from the same source *does* send out the in-between mix. That is one reason why calculated *state* belongs in `computed`, not in RxJS.

> **Limits:** glitch-freedom covers **one** write moving through the graph. It is not a transaction across several writes. After `price.set()` and before `qty.set()`, a read sees the new price with the old quantity. Values that must change together belong in **one** signal, written in one `update`.

### `signal()`, `set`, `update` and `asReadonly`

**In plain English:** only the store can write. Everyone else can only look.

**The everyday example:** your bank account. You can see the balance in the app at any time. Only the bank changes it, through named actions that check the rules first. `asReadonly()` is like the app. The store's methods are like the bank counter.

The usual pattern in a service or store is **private writable, public read-only**:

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

`asReadonly()` returns a `Signal<number>` view of the same value. Users of it can read it and depend on it, but there is no `set` to call. All writes go through methods that you control. That is where checks, logging and rules that must always be true live. [Chapter 10](#ng-state) builds a whole state design on this one idea.

- `set(value)` replaces the value.
- `update(fn)` calculates the next value from the current one. Use it when the new value depends on the old one. Then you never write based on an old value.

> **Limits:** `asReadonly()` removes `set` and `update`. It does not freeze the **value**. A reader can still change the inside of a changeable object. This is why the next sections insist on read-only types.

**Special cases:**

- **Writing inside a `computed` throws an error** (`NG0600`). Formulas read; commands write.
- **`update` must be pure.** Don't call services or start timers inside it.

### Equality: when is a change a change?

**In plain English:** before a signal tells anyone that it changed, it asks "is the new value really different?". The equality function answers that question.

**The everyday example:** counting stock. If shelf B7 holds the same 40 boxes, the checker writes "same as last count". Now replace them with 40 identical new boxes. A strict checker (the default `Object.is`) writes "changed". A sensible checker (your own `equal`) looks inside and writes "same".

Every signal has an **equality function** that decides whether a new value counts as a change. The default is `Object.is`: the same primitive value, or the **same object reference**.

```ts
const zone = signal('A3');
zone.set('A3');    // Object.is('A3', 'A3') is true: no notification, nothing recomputes
```

You can write your own `equal` for objects that are compared by their values (`sameFilters` compares every field; it is in the production code below):

```ts
const filters = signal<DashboardFilters>(DEFAULT_FILTERS, { equal: sameFilters });
filters.set({ ...DEFAULT_FILTERS });   // a new object, but "equal": no recompute
```

`computed` accepts an `equal` option too. This is the **equality cut-off** from earlier. When a computed recalculates and the result is "equal", the things that depend on it are not disturbed.

> **Watch out!** Your own `equal` must be **cheap** (it runs on every write) and **honest**. If it says "equal" when something visible changed, that change never reaches the screen.

**Special cases:**

- **`Object.is` has two unusual cases.** `Object.is(NaN, NaN)` is `true`, but `Object.is(0, -0)` is `false`. So a sum that changes between `0` and `-0` sends a notification for a change that nobody can see.
- **Dates compare by reference.** Two `new Date(t)` are different objects. Store epoch milliseconds, as `Order` does.

> **Small test:** can you make two filter objects that `sameFilters` (in the production code below) calls "equal" but that show different results?

<details><summary>Answer</summary>

Yes: `statuses: ['new', 'new']` and `statuses: ['new', 'picking']`. They have the same length, and every item of the first is in the second. `toggleStatus` never creates duplicates, but `isDashboardFilters` would accept them from a `localStorage` value edited by hand. An honest version compares sets, and its unit test includes the duplicate case.

</details>

### Why mutating in place doesn't notify

**In plain English:** a signal only notices when you give it a **different** object. If you change the inside of the object it already holds, it cannot know.

**The everyday example:** a framed photo in a gallery. The guard only checks "is it the same frame?". Draw a moustache on the photo and nothing is reported. Replace the frame and the guard notices at once.

This is the most common signals bug, and Rohan met it on day two:

```ts
const orders = signal<Order[]>([]);

orders().push(newOrder);                  // ❌ mutates the array; the signal never hears about it

orders.update((list) => {                 // ❌ same array back: Object.is(old, new) is true
  list.push(newOrder);
  return list;
});

orders.update((list) => [...list, newOrder]);   // ✅ a new array: a real change
```

The signal holds a **reference** (a pointer to the object). If you give back the same reference, the default test says "no change". Nobody is told. Every computed keeps its saved value, which is now wrong. The screen stops updating, with no error.

The fix is **immutability**: never change an object or array inside a signal. Replace it.

- For arrays, use `[...list, item]`, `filter`, `map` or `toSorted()`.
- For objects, use `{ ...order, status: 'packed' }`.
- For maps, use `new Map(current).set(id, order)`.

Let the compiler protect you: type state as read-only, `signal<readonly Order[]>([])`. Now `orders().push(x)` is a **compile error**.

> **Key idea:** Is it slow to copy 4,200 orders? No. You copy the *list* of references, not the orders. That is much cheaper than 1,100 getter calls on each mouse move. Orders that did not change stay the same objects, so comparing references still shows "unchanged".

> **Old vs new:** Vue's `ref()` and Svelte 5's `$state` wrap objects in **deep proxies** (wrappers that watch every level). So `list.push(x)` *does* notify there. Angular signals are **shallow** on purpose: they only compare references. This makes them cheaper and more predictable, but you must write immutable updates.

> **Limits:** the spread (`...`) copies only **one level**. `{ ...order, status: 'packed' }` is a new order, but `order.address` is the same object. Copy every object on the path to the change, or keep state flat. This is one reason why [Chapter 10](#ng-state/h-normalisation-one-copy-of-each-thing) normalises it (stores one copy of each thing).

### `computed()`: derived, lazy, memoised and dynamic

**In plain English:** a `computed` is a formula with a memory. It calculates its answer when first asked and keeps it. It calculates again only when something it used has changed.

**The everyday example:** a recipe card that says "serves 4". Someone asks for six people. The cook recalculates the amounts once and writes them on the card. The next five times, the cook uses the written numbers. Only a new number of guests makes the cook calculate again.

A `computed` is a read-only signal whose value is a formula over other signals. You have seen that it is lazy and memoised. Two more features are important.

**Dynamic dependency tracking.** Dependencies are recorded *on each run*. So they follow the path that the code takes:

```ts
const showDetails = signal(false);
const label = computed(() =>
  showDetails() ? `${orderId()} · zone ${zone()} · ${carrier()}` : orderId(),
);
```

While `showDetails` is `false`, `label` depends only on `showDetails` and `orderId`. A change to `zone` does not even mark it dirty. For example, an order gets a new carrier while its details are closed. The label doesn't care. Set `showDetails` to `true`, and the next run picks up `zone` and `carrier` too.

**Formulas must be pure and synchronous** (no outside changes, and finished at once). Inside a computed:

- do not write to signals (Angular throws `NG0600`);
- do not use HTTP, timers or the DOM;
- do not return promises. Data that arrives later belongs in `resource` or `httpResource` ([Chapter 6](#ng-rxjs)).

If a computed throws an error, Angular saves the error and throws it again to each reader. This lasts until a dependency changes and the formula gets another chance.

"My countdown says 12 minutes," Rohan says. "It has said 12 minutes since breakfast."

"What does your formula read?" Pooja asks.

"The computer's clock."

"That's not a signal. So nobody tells your formula that a minute has passed."

> **Limits:** a `computed` can only depend on **signals**. `computed(() => Date.now())` runs once and returns that time for ever. This is why the store keeps the time in a `#now` signal that a timer updates. The same is true for plain fields, `window.innerWidth` and `localStorage`.

**Special cases:**

- **A computed that reads itself**, directly or through another one, is a circle. Angular throws an error and does not loop. One of those formulas is really state.
- **Saved errors stay** until a dependency changes. Fix the data, not the reader.

> **Small test:** `label` above has been read once while `showDetails()` was `false`. Then `zone.set('B7')` runs, and the template reads `label()` again. Does the formula run?

<details><summary>Answer</summary>

No. In the last run, the formula took the `false` path and never read `zone`. So `zone` is not one of its dependencies. Changing it does not mark `label` dirty, and the next read returns the saved value. This is why you do not need to "optimise" conditional computeds by hand.

</details>

### `effect()`: the escape hatch to the non-signal world

**In plain English:** an effect is code that runs again whenever the signals it read change. It exists to send values out to things that do not understand signals.

**The everyday example:** a smart doorbell that sends you a message when someone presses it. The press is the signal, and the message is the effect. You would not use the doorbell to decide what to cook for dinner. In the same way, do not use an effect to calculate a value.

Computeds produce values. But sometimes a change must cause a **side effect** in a world that does not understand signals. Examples are saving to `localStorage`, writing a log line, drawing on a canvas, or calling a widget from another company. That is an **effect**.

```ts
import { effect } from '@angular/core';

effect(() => {
  const f = this.filters();                                   // tracked: re-run when filters change
  localStorage.setItem('qc.dashboard.filters', JSON.stringify(f));
});
```

How effects behave:

- **They always run at least once**, to find their dependencies, and then again whenever one changes.
- **They are scheduled, not immediate.** Effects run during Angular's change-detection pass. So five quick writes lead to one run with the final values. Component effects run while their component is checked. "Root effects" created in services run before components are checked. This order arrived in v19; check the signals guide for your version.
- **They need an injection context**: a constructor or field starting value, or an `{ injector }` that you pass in ([Chapter 4](#ng-di)).
- **They clean up automatically** when their component or injector is destroyed.

**Cleanup between runs.** The callback receives an `onCleanup` function. Whatever you register runs before the next run and when the effect is destroyed:

```ts
effect((onCleanup) => {
  const station = this.station();                                     // tracked
  const timer = setInterval(() => this.#printer.ping(station), 10_000);
  onCleanup(() => clearInterval(timer));     // runs before the next run and on destroy
});
```

**Stopping by hand.** To stop an effect at an exact moment, pass `manualCleanup: true` and call `destroy()` on the returned `EffectRef`:

```ts
const ref = effect(() => this.#audit.record(this.mode()), {
  injector: this.#injector,
  manualCleanup: true,
});
// later, when the audit session ends:
ref.destroy();
```

> **Limits:** effects run **later**, when Angular schedules them. Anything that must happen at the same moment as a write, such as checking the value, belongs in the command method that does the write.

**Special cases:**

- **Outside an injection context**, creating an effect throws an error (`NG0203`). In a click handler, pass `{ injector }`, or create the effect earlier.
- **An effect that reads no signals runs once and never again.** Usually the read you wanted to track comes after an `await`.

### Why effects are "the last API you reach for"

The Angular docs say effects are **"the last API you reach for"**: use them only when nothing else works. The classic mistake is to use an effect to **keep one piece of state the same as another**:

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

- **It is wrong for a short time.** After `items.set()` and before the effect runs, `total` is old. Anything that reads it in that gap gets the old number.
- **It costs an extra pass**, because the effect writes a signal that the template reads.
- **It can cause loops.** The docs warn about circular updates, extra change-detection rounds and, in older setups, `ExpressionChangedAfterItHasBeenChecked` errors.

For example, the basket already holds two lamps, and the total still shows the price of one. Here is that gap, next to the computed version that has none:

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

The fix is almost always one line:

```ts
// ✅ Derived state is a computed
readonly total = computed(() => this.items().reduce((sum, l) => sum + l.priceMinor * l.qty, 0));
```

A simple test: **if the effect's only job is to call `.set()` on another signal, it should be a `computed`.** The user may also need to change that value. Then it should be a `linkedSignal`. Good uses of `effect` all send something *out* of the signal world:

- saving to `localStorage`;
- logging and analytics;
- updating `document.title`;
- controlling a third-party widget through its own commands.

(Drawing on a canvas belongs in `afterRenderEffect`, described next.)

> **Old vs new:** Earlier versions needed `allowSignalWrites: true` to write signals inside an effect. Recent versions allow it without that option. But *allowed* does not mean *a good idea*.

> **Small test:** which of these should be an `effect`? (a) Keep `visibleCount` equal to `filteredOrders().length`. (b) Set `document.title` to "(3 late) Dashboard". (c) Reset the selected row when filters change. (d) Send an analytics event when Late only is switched on.

<details><summary>Answer</summary>

Only **(b)** and **(d)**, because both send something out of the signal world. **(a)** is a `computed`. **(c)** is a `linkedSignal`, exactly like `selectedId` in the production code. If (d) also reads `filteredOrders()` for the event data, that read belongs in `untracked`.

</details>

### `afterRenderEffect`: effects that touch the DOM

**In plain English:** some work needs the finished page, such as measuring a box or drawing on a canvas. `afterRenderEffect` waits until Angular has updated the screen.

**The everyday example:** a painter waits for new plaster to dry before painting. If you measure an element before Angular has drawn it, you get the old size. It is like painting on wet plaster.

A normal `effect` might run before Angular has updated the DOM. If your side effect *measures* or *draws on* the page, use `afterRenderEffect`. It runs **after** drawing, **in the browser only** (never during server-side rendering), and runs again when the signals it reads change.

```ts
afterRenderEffect(() => {
  const ctx = this.canvas().nativeElement.getContext('2d');
  drawSparkline(ctx, this.points());   // re-draws whenever points() changes
});
```

It also has a form with phases: `afterRenderEffect({ earlyRead, write, mixedReadWrite, read })`. Each phase receives the result of the phase before it. This lets you group DOM reads and writes, so the browser does not recalculate the layout again and again (**layout thrashing**).

Treat the phased form as "shape only" and check the API reference for your version. For DOM work that happens only once after the first draw, `afterNextRender` is still the right tool ([Chapter 3](#ng-directives-pipes)).

> **Limits:** `afterRenderEffect` never runs on the server. So HTML drawn on the server has an **empty** canvas. Anything that a screen reader or a slow connection must see needs another way, such as the `aria-label` of the sparkline (small line chart).

**Special cases:**

- **Changing the size of a canvas clears it.** That is why the sparkline's effect reads `width()` and `height()`: a size change runs it again and it redraws.

### `linkedSignal()`: derived, but writable

**In plain English:** a sensible starting value that the user may change. It goes back to a new starting value when the thing it depends on changes.

**The everyday example:** a waiter suggests today's special. You may order something else, and your choice stays. Then the kitchen changes to the dinner menu, and the waiter suggests the dinner special.

Some state *starts from a calculation but can be changed by the user*. A typical case is checkout:

- the **shipping options** depend on the **delivery country**;
- the **selected option** is the first one at the start;
- the shopper can change it;
- it **must reset** when the country changes (no "parcel locker" in a country without lockers).

A `computed` cannot do this, because the user cannot write to it. A `signal` plus an effect that resets it is the bad pattern from above. `linkedSignal` is made exactly for this:

```ts
import { computed, linkedSignal, signal } from '@angular/core';

readonly country = signal<CountryCode>('DE');
readonly options = computed(() => SHIPPING_OPTIONS[this.country()]);

// Shorthand: recomputes (resets) whenever options() changes, but you can set() it in between.
readonly shipping = linkedSignal(() => this.options()[0]);

this.shipping.set(expressOption);   // the user picks Express
this.country.set('NL');             // reset: back to the first NL option
```

The short form always resets. Often you want something better: **keep the user's choice if the new country also offers it**. Use the `{ source, computation }` form. Here `computation` receives the new source value and the **previous** source and value:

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

`previous` is `undefined` on the first run, so the code uses `previous?.value`. You can also pass `equal`.

> **Limits:** a `linkedSignal` resets when its **source** changes, using the source's equality test. It keeps no history, so it is not a saved preference.

**Special cases:**

- **A source that builds the same content again resets the short form.** Say `options` produces a new array with the same options. The short form then resets the shopper's choice. The `{ source, computation }` form keeps it, because it finds the choice by its `id`.

> **Small test:** The country is `DE` and the shopper picks Express. They change to `NL` (no Express), then straight back to `DE`. Which option is selected now?

<details><summary>Answer</summary>

**Standard**, not Express. When the country became `NL`, the computation reset the value to Standard, because `NL` does not offer Express. Changing back to `DE` runs the computation again, with `previous.value` equal to **Standard**.

`DE` offers Standard, so it is kept. A `linkedSignal` remembers only its current value, not its history. The business may want "remember the last choice for each country".

That is a separate piece of state (for example, a `signal` holding a map from country to choice) that the computation reads.

</details>

### `untracked()`: read without subscribing

**In plain English:** read a signal's value without asking to be told about changes.

**The everyday example:** looking at the station clock, or setting an alarm. Both give you the time, but only the alarm wakes you later.

Sometimes you want to read a signal inside a computed or effect **without** making it a dependency. Put the read inside `untracked`:

```ts
effect(() => {
  const filters = this.filters();   // tracked: re-run when filters change
  untracked(() => {
    // Read the visible count for the log line, but do NOT re-run on every feed update.
    this.#log.info('filters changed', { filters, visible: this.filteredOrders().length });
  });
});
```

Without `untracked`, the effect would also depend on `filteredOrders`. It would write a log line on every order change: about 125,000 lines during Pankaj's working day.

"I only want to know when the *filter* changes," Rohan says.

"Then read the filter openly, and the count in secret," Pooja says.

It has a less obvious use too. It protects against **dependencies added by accident** in code that you call. If `this.#log.info()` reads a signal inside (for example, the current user), that read silently becomes a dependency of your effect. It does not if the call is inside `untracked`.

> **Limits:** if you use `untracked` to hide a **real** dependency, the screen shows old data with no error. Every `untracked` needs a reason that a reviewer can check. Writes inside it are still writes; it only affects reads.

### Signals in templates: how Angular knows which view to refresh

**In plain English:** every template is a reader too. So Angular knows which parts of the screen depend on which signals, and updates only those.

**The everyday example:** the old way was a manager walking down every warehouse aisle after every phone call. The new way is a bell for each aisle: the manager walks straight to the one that rang.

Each component's template is a consumer. When a template reads `totals()`, the graph records "this view depends on `totals`". When `totals` changes, Angular marks **that view** for update. The parent views are only marked so that Angular can *pass through* them. It does not check them again (if they use OnPush).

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

In the crisis, *every* event checked *every* widget again. With signals and OnPush (the default in v22), the work depends on **what changed**, not on **how big the page is**. In a zoneless app (without Zone.js), a change to a signal in a template is also what *starts* change detection. [Chapter 11](#ng-change-detection) explains how this works in detail.

> **Key idea:** Calling a signal in a template (`{{ totals().late }}`) looks just like the getter calls that we told you not to use. The difference: a getter is *calculated* again on every check. Reading a signal just returns a saved value, and it also tells Angular *when* to check. For example, when the feed loses its connection, only the small status badge is refreshed. The 48 tiles stay as they are.

> **Limits:** this targeted update only works for state that Angular can see. In an OnPush component, a **plain field** changed by a `setTimeout` does not appear on screen until something else marks the view. Make it a signal.

**Special cases:**

- **A method that reads signals is tracked but runs again** on every check of its view. Use a `computed` for anything that costs a lot.
- **One forgotten Eager component** is still checked on every pass ([Chapter 11](#ng-change-detection/h-eager-and-onpush-two-house-rules)).

### Signal inputs and queries are signals too

**In plain English:** whatever a component receives from its parent, or finds in its own template, now arrives as a signal that you can build formulas on.

With the newer signal-based component APIs, everything a component receives is a signal:

- `input()` and `input.required()` for inputs;
- `model()` for two-way bindings;
- `viewChild()`, `viewChildren()`, `contentChild()` and `contentChildren()` for queries.

So you can calculate values from inputs with `computed`, with no `ngOnChanges`. For example, a tile gets a summary with one late order, and its `health` follows by itself:

```ts
export class ZoneTile {
  readonly summary = input.required<ZoneSummary>();
  protected readonly health = computed(() => (this.summary().late > 0 ? 'late' : 'ok'));
}
```

[Chapter 2](#ng-templates) covers inputs, outputs and `model()` in detail. One trap: reading a **required** input before Angular has set it (for example in the constructor) throws an error.

**Special cases:**

- **Inputs are read-only.** If you need a local value that resets when the parent sends a new one, use a `linkedSignal` over the input.
- **Boolean attributes** (`<app-zone-tile selected>`) arrive as an empty string unless the input uses a transform such as `booleanAttribute`.

### Debugging signals

"One of my formulas runs too often," Rohan says. "I think I know which one."

"Don't think," Pooja says. "Let it count for you."

- **Angular DevTools.** The component inspector shows the current values of a component's signals and inputs. The profiler shows which components were checked in each change-detection pass. Recent DevTools versions can also draw a component's **signal dependency graph**. It started as an experimental feature, so look for it in the settings of your DevTools version. Feature names change between releases, so check the DevTools guide on angular.dev.
- **Name your signals.** Recent versions accept a `debugName` option on `signal`, `computed` and `effect`, which DevTools can show. Check the API reference for your version.
- **The `console.count` trick.** Put `console.count('totals')` at the top of a computed. If the number goes up on every mouse move, something writes to a dependency far too often.

### Where three equals signs still surprise you

`===` stops JavaScript from changing types to make a match. It doesn't make every comparison safe.

**The everyday analogy:** two copies of the same ticket look alike. They're still two pieces of paper.

The code shows the common surprises.

```typescript
const a = { id: 1 };
const b = { id: 1 };
a === b;                       // false: two different objects
new Date(0) === new Date(0);   // false: two objects too
0.1 + 0.2 === 0.3;             // false: binary fractions
NaN === NaN;                   // false: NaN equals nothing
Number.isNaN(NaN);             // true
```

What to do in each case:

- **Objects:** compare an ID or the fields that matter.
- **Dates:** compare `getTime()` values.
- **Money:** store whole cents, and compare whole numbers.
- **Other decimals:** check that the difference is very small.
- **NaN** (a failed number): use `Number.isNaN`.

This matters for signals. By default, a signal compares values by identity. A new object with the same content counts as a change. A changed field inside the same object doesn't. You can pass your own `equal` function when you need to.

For illustration: a cart signal holds `{ items: 2, total: 40 }`. A reload creates a new object with the same values. The signal treats it as a change, so dependants run again. If that costs too much, give the signal an `equal` function that compares the two fields. Keep that function small, and include every field the screen shows. A field you leave out can change without the screen noticing.

Tests have the same trap. Use a matcher that compares contents, such as `toEqual`, when you mean the same values. Use `toBe` when you mean the very same object.

**The mistake:** you use a long text copy of two objects to compare them. It breaks when the keys are in another order.

## Modern vs legacy, and the trade-offs

Try `computed` before anything more complex. It already replaces getters, `ngOnChanges` and most effects.

### The primitives, one by one

| API | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `signal()` | Holds state that changes | Local UI state, store state | Derived values; events with no "current value" | Synchronous reads, precise tracking, nothing to unsubscribe | Shallow; update immutably |
| `computed()` | Derives state from state | Totals, filters, view models | Async work, side effects, user-overridable values | Lazy, memoised, glitch-free | Must be pure and synchronous |
| `linkedSignal()` | Derived **and** writable | Selections and defaults that reset when a source changes | Pure derivations; state with no source | Replaces the effect-reset anti-pattern | Remembers only its current value |
| `effect()` | Connects to APIs that do not use signals | Storage, logging, third-party widgets | Copying one signal to another | Finds dependencies and cleans up by itself | Runs on a schedule; easy to use too much |
| `afterRenderEffect()` | DOM work after render | Canvas, layout measuring | Work that doesn't need the DOM | Browser-only, render-aligned | Never runs on the server |
| `untracked()` | Reads without depending | Logging inside effects | Hiding a real dependency | Exact dependency lists | Too much use means old UI |

### Legacy Angular vs modern Angular

Read the last column first. It says what you stop paying for. For example, Rohan's tile was the first row: a getter in a template.

| Job | Legacy | Modern | What you gain |
|---|---|---|---|
| Derived value in a template | Getter or method call | `computed()` | Runs only when its inputs change |
| React to an input changing | `ngOnChanges` or an `@Input` setter | `computed()` over `input()` | No lifecycle bookkeeping, type-safe |
| Reset local state when an input changes | `ngOnChanges` plus manual reset | `linkedSignal()` | One declaration, no ordering bugs |
| Shared state in a service | `BehaviorSubject` plus the `async` pipe | `signal()` plus `asReadonly()` | Synchronous reads, no subscriptions to leak |
| DOM work after the view updates | `ngAfterViewChecked` | `afterRenderEffect()` | Runs only when its signals change |
| Knowing what to re-render | Zone.js plus a check-always tree walk | Signals in templates plus OnPush | Work proportional to what changed |

> **Limits:** you do not have to convert everything at once. Signals and observables can live together, connected by [the interop functions in Chapter 6](#ng-rxjs/h-interop-part-1-tosignal). The CLI has offered automatic migrations (code conversion) for signal inputs and queries. Check which ones your version includes.

### Angular signals next to other frameworks

| | Angular | React | Vue 3 | Solid | Svelte 5 |
|---|---|---|---|---|---|
| State | `signal()` | `useState` | `ref()` | `createSignal` | `$state` |
| Derived | `computed()` | `useMemo` | `computed()` | `createMemo` | `$derived` |
| Side effect | `effect()` | `useEffect` | `watchEffect` | `createEffect` | `$effect` |
| How dependencies are found | Automatically, at runtime | Dependency arrays you write (or the React Compiler) | Automatically, via proxies | Automatically, at runtime | Compiler plus runtime |
| Objects and arrays | Shallow; replace to notify | Shallow; replace to re-render | Deeply reactive by default | Shallow signals; stores for deep | `$state` objects are deeply reactive |
| What re-runs on change | The views that read it | The component function and its subtree | The component's render | Just the affected DOM bindings | Just the affected DOM bindings |

Solid is the most similar: it has the same style of getter functions and the same push-pull graph. React's page "You Might Not Need an Effect" makes the same point as Angular's "last API you reach for".

There is an early TC39 proposal (TC39 is the group that designs JavaScript) to add signals to the language. Do not plan around it yet.

### How to choose

"I'd start with `effect`," Rohan says. "It can do everything."

"That's why it's only number 4," Pooja says. "Most of your values stop at number 2."

1. **Is it a value that changes?** Use `signal`.
2. **Can it be calculated from other signals?** Use `computed`. Always try this first.
3. **Calculated, but the user can change it until the source changes?** Use `linkedSignal`.
4. **Must it go outside the signal world (storage, logs, a third-party widget)?** Use `effect`, or `afterRenderEffect` if it touches the drawn page.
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

> **Small test:** choose the tool for each item on Pankaj's dashboard. The items are: (a) the list of carriers, loaded once for each shift; (b) whether Late only is ticked; (c) how many rows are visible; (d) barcode scans, ignoring repeats within half a second; (e) the tab title.

<details><summary>Answer</summary>

(a) `resource` or `httpResource`. (b) `signal`. (c) `computed`. (d) RxJS, because timing matters. (e) `effect`, because it writes `document.title`.

</details>

## The production code

Here is the rebuilt dashboard: a store that owns the state, simple tiles and one canvas drawing.

The rebuilt dashboard has three parts:

- a **signal store** that owns the state (including a `linkedSignal` selection);
- **simple tiles** that take signal inputs;
- a **canvas sparkline** drawn with `afterRenderEffect`.

File names follow the CLI's style from v20 (`order-dashboard.ts`); older projects use `order-dashboard.component.ts`. Components do not set `changeDetection`, because OnPush is the default in v22. (At the time, the team added `ChangeDetectionStrategy.OnPush` by hand.)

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

  /** Keeps Pankaj's selection while it stays visible; otherwise falls back to the first row. */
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

> **Key idea:** Look at what is *not* here: no getters, no `ngOnChanges`, no `BehaviorSubject`, and no effect that calls `.set()`. There are two effects, and both send something out of the signal world. Everything else is a formula.

This is the shape of the store, and the components that use it:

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

> **Small test:** while tidying, Rohan moves `readonly #storage = inject(BROWSER_STORAGE);` below `#filters` "so the state is at the top". It compiles and the tests pass. What breaks?

<details><summary>Answer</summary>

Pankaj's saved filters no longer come back. Fields are filled from top to bottom. So `#filters` calls `#restoreFilters()` while `#storage` is still `undefined`.

The optional chain (`?.`) quietly returns `undefined`, and the store uses `DEFAULT_FILTERS` every morning. No error is thrown. That is why the code has the comment "first: #filters reads it on init".

A test that puts data in storage first would find the bug.

</details>

### Before and after

The data and widgets are the same, measured on the same warehouse PC during the next morning's busy period. As a temporary fix, the team also ran the setup of the chart library inside `NgZone.runOutsideAngular`, so its `mousemove` listener no longer woke Zone.js. [Chapter 11](#ng-change-detection) makes this trick unnecessary.

| | Before: getters, mutation, check-always | After: signals, immutable updates, OnPush |
|---|---|---|
| Work per mouse move | Full tick: 300 components, \~1,100 getters, \~38 ms | Nothing (no signal changed) |
| Work per feed message | Full tick plus every getter | One map copy, one filter pass, refresh only affected views |
| `lateCount` calls per minute of hovering | 69,120 | 0 (it's a `computed`, recalculated only on change) |
| Main thread busy while hovering | \~90% | \~5% |
| INP p75 on `/admin/dashboard` | 610 ms | 90 ms |

Two days later, Pankaj said: "I forgot the dashboard existed. That's a compliment."

### Production guardrails

"Which of these do people forget first?" Meera asks.

"The read-only types," Pooja says. "A `push` looks so harmless. With the type, the compiler says no, and nobody has to remember it."

- [ ] State is **private and writable**, and shared with **`asReadonly()`**. All writes go through named methods.
- [ ] Signal state has **read-only** types (`readonly Order[]`, `ReadonlyMap`), and every update is **immutable**.
- [ ] Calculated values are **`computed`**, never getters or methods in templates.
- [ ] No effect exists only to call `.set()`. Use `computed`, or `linkedSignal` for calculated state that can be written.
- [ ] Every effect **sends something out of the signal world**, cleans up with `onCleanup`, and puts logging or service calls inside **`untracked`**.
- [ ] DOM and canvas work uses **`afterRenderEffect`** or `afterNextRender`, never a normal effect.
- [ ] Browser APIs are **safe for server-side rendering** (an injection token or `isPlatformBrowser`), with `try`/`catch` around storage.
- [ ] Anything read back from storage or the URL is **checked** before it becomes state.
- [ ] Your own `equal` functions are **cheap and honest**, and have unit tests.
- [ ] Required inputs are never read in a constructor.
- [ ] The INP of heavy screens, from real users, is on Suresh's dashboard. It sends an alert when the 75th percentile is over 200 ms.

## War stories

Two different bugs, and both times it's Pankaj who sees them first.

> [!CAUTION]
> Two effects that write to each other can loop for ever and freeze the page.

> **Production war story:** *The effect that kept starting itself.* A month after the rebuild, Rohan added an "edit order note" panel. One effect copied the selected order into a `draft` signal. A second effect copied `draft` back into the store "to keep the list the same". Each write started the other effect. At 14:20 on a Tuesday, Pankaj's dashboard used a whole CPU core at 100% and froze. The fix removed both effects. The draft became a `linkedSignal` over `selectedOrder`, and saving became a clear `save()` command. New review rule: **an effect that writes a signal must explain why it cannot be a `computed` or `linkedSignal`.**

> **Production war story:** *The counter that stopped at 37.* One morning, the "late" counter on carrier lane 4 stayed at 37 for an hour. But the lane was clearly getting empty. A helper did `lane.orders.splice(i, 1)` on an array held inside a signal, to take out a finished order. The reference was the same, so there was no notification. The saved value stayed 37. The quick fix was a spread (`...`) to copy the array. The lasting fix was to type all signal state as `readonly`, so the compiler rejects `splice` and `push`.

## Interview corner

If you only list the tools, the interviewer has a second question: "And when would you *not* use it?" Have that answer ready too.

**Q: What's the difference between `computed` and `effect`?**
A `computed` *produces a value*. It is pure, lazy, memoised and read-only. An `effect` *does something* when signals change. It is scheduled, runs at least once, and talks to APIs that do not use signals, such as storage or logging. An effect that only calls `.set()` on another signal should be a `computed` or `linkedSignal`. More in [Interview bank · Tier 2](#ng-interview-tier2).

**Q: Why doesn't `items.update(list => { list.push(x); return list; })` update the UI?**
The default equality test is `Object.is`. The same array reference means "no change". So nobody is told, and computeds keep their saved values. Return a new array, and give state a `readonly` type. See [Tier 1](#ng-interview-tier1).

**Q: Explain "push-dirty, pull-value" and why it makes signals glitch-free.**
A write only *marks* consumers as possibly dirty. Values are *pulled* when read. Each computed first checks whether the versions of its producers really changed. Calculation happens on read, in dependency order. So a diamond is calculated once, with inputs that agree, and nobody sees a half-updated state.

**Q: When would you use `linkedSignal` instead of `computed` plus an effect?**
Use it when the state has a calculated default, the user can change it, and it must reset when its source changes. Examples: the shipping option after a country change, or the selected row after a filter change. `linkedSignal` does this in one declaration and can read the previous value. The effect version is old for a short time and can cause loops.

**Q: A dashboard with 300 widgets is slow under Zone.js. Explain your fix step by step.**
Measure first: a performance trace and INP from real users. Then:

- move getters into `computed`;
- keep state in signals with immutable updates;
- use OnPush, so signal reads lead to targeted updates;
- stop busy third-party listeners from starting change detection;
- plan the move to zoneless.

Check again with the profiler and INP. Practise it in [Live coding, debugging and frontend system design](#ng-interview-practical). The architecture side is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. A computed reads `a()`. You call `a.set()` five times in one task and never read the computed. How many times does its formula run?

<details><summary>Answer</summary>

Zero. Writes only set flags. The formula runs once, when somebody reads it.

</details>

2. What happens with `orders.update((m) => { m.set(o.id, o); return m; })` on a `signal<Map<string, Order>>`?

<details><summary>Answer</summary>

Nothing changes on screen. The same `Map` comes back, `Object.is` says "no change", and every computed keeps its saved value. Copy the map, and give it the type `ReadonlyMap`.

</details>

3. Why does `computed(() => Date.now() > deadline)` never turn true?

<details><summary>Answer</summary>

It reads no signals, so it never calculates again. Keep the time in a signal, like the store's `#now`.

</details>

4. "The payment method defaults to the saved card, can be changed, and resets when the basket's currency changes." `computed`, `signal` plus an effect, or `linkedSignal`?

<details><summary>Answer</summary>

`linkedSignal`, with the currency as its source. You cannot write to a `computed`. An effect that resets the value is old for a short time and can cause loops.

</details>

5. An effect logs filter changes with `filteredOrders().length`. What goes wrong?

<details><summary>Answer</summary>

The effect also depends on `filteredOrders`, so it logs on every feed message, about 125,000 lines a day. Read the count inside `untracked`.

</details>

## Key takeaways

1. **A signal is like a spreadsheet cell.** Read it by calling it, and write it with `set` or `update`. Readers are tracked automatically.
2. **Push the dirty flag, pull the value.** Writes only set cheap flags. Work happens on read, at most once, in order. This gives laziness, memoisation and no glitches.
3. **The equality test decides what counts as a change.** The default is `Object.is`. Your own `equal` can stop updates early. Keep it cheap and honest.
4. **Never change state in place.** Replace arrays and objects, and type state as `readonly` so that the compiler enforces it.
5. **Always try `computed` first.** It replaces getters, `ngOnChanges` and most effects.
6. **`linkedSignal` is calculated state that you can also write.** Its `{ source, computation }` form can keep the user's choice when it still makes sense.
7. **Effects are the last tool you use.** Use them to send things out of the signal world, never to copy state. Use `afterRenderEffect` for DOM work, and `untracked` to keep dependency lists honest.
8. **Signals in templates make updates targeted:** the work depends on what changed, not on the page size.

Next: the dashboard is fast. But Pankaj's browser tab crashes after six hours, the search box shows results for "head" after you have typed "headphones", and a double-click refunds Geeta twice. Go to [Chapter 6: RxJS mastery and signal interop](#ng-rxjs).

## Next steps

- [Chapter 6 · RxJS mastery and signal interop](#ng-rxjs)
- [Chapter 10 · State management architecture](#ng-state)
- [Chapter 11 · Change detection internals and zoneless Angular](#ng-change-detection)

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
