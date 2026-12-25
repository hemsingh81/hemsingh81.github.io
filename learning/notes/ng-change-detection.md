---
title: Chapter 11 · Change detection internals and zoneless Angular
track: Angular
date: 2026-12-01
summary: A Black Friday countdown timer checked the whole shop page dozens of times a second, and CarouselKit froze after the v22 OnPush default. Signals give targeted refresh. See how QuickCart moved to zoneless Angular without breaking code that waited on NgZone.onStable.
---

71 times in one second, the browser checks a whole shop page. Almost every time, one small label has changed, and nothing else. Meanwhile a shopper presses a button, and nothing happens. After this page, you can say what starts a check in Angular, what it looks at, and how to make it look at much less.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a change detection pass does
- Compare the Eager and OnPush strategies
- List what makes Angular check an OnPush view again
- Explain how a zoneless app knows when to update
- Profile a slow page and fix the cause

## In short

Change detection is Angular asking one question: "has anything shown on screen changed since last time?" Where the answer is yes, it updates the DOM.
(The DOM is the page in the browser.)

For years, Zone.js (a library that watches async work) made Angular ask that question. It asked after every timer, click and HTTP response, and it checked the whole app. Angular 22 changes three defaults:
- Components are **OnPush** unless they say something else.
- New apps have **no Zone.js**.
- **Signals** tell Angular exactly which views to refresh.

New defaults also break old code, and you'll see which code, and why. QuickCart's Black Friday page is the test. It starts at about 70 full-app checks a second, and the goal is one small, targeted check.

## Words you need

| Word | Simple meaning |
|---|---|
| Change detection | Angular checking if the screen needs an update |
| Binding | A place in a template that shows a value |
| View | One piece of rendered template |
| Pass | One full round of checking |
| Zone.js | A library that tells Angular when async work finishes |
| Zoneless | Angular without Zone.js |
| OnPush | Check a component only when it is marked |
| Eager | Check a component on every pass |
| Dirty | Marked as "needs a refresh" |
| Signal | A value that tells Angular when it changes |
| `markForCheck()` | Mark this view and its parents for a check |
| INP | How long the page takes to react to a tap |
| SSE | A server sends a stream of updates to the browser |
| Scheduler | The part that decides when a pass runs |

## The crisis

On the big screen, everything moves as it should. So watch the thumb of somebody who only wants to buy a TV.

### Black Friday year 3, nine days out

Monday, 11:28. Rohan's laptop is on the big screen in the third-floor meeting room. Forty-eight countdowns tick down together. Someone from marketing even claps. On the screen, everything looks calm. But underneath, the browser checks the whole shop page more than seventy times a second.

The big new page this year is the **Doorbuster Wall** (a wall of special deals): 48 deal tiles on one screen. Each tile has a photo, a price, a countdown ("Ends in 2h 14m 09s") and a live stock counter ("Only 7 left").

Above the tiles is the home page hero (the large top banner). It is a CarouselKit slider that marketing bought in year 2. Around them are the header, big menu, mini-cart, rows of suggestions and footer.

**Monday 11:30.** Rohan shows the wall. He built it in two days and it looks great. Pooja, who leads the Storefront team, asks her usual question: "How does each tile know when to update?"

Rohan says, "Each tile has its own `setInterval`. One for the countdown, every second. One asks the stock API for news, every two seconds. And I clear both in `ngOnDestroy`, like you taught me."

It's neat code, and nobody in the room has another question.

**Tuesday 10:40.** The wall is released to a 5% canary (a small group of users first).

**Tuesday 11:15.** Suresh leads SRE (keeping the site running). He posts a screenshot from the real-user monitoring screen. On mobile, **INP** for `/deals` at the 75th percentile has gone up from **170 ms to 610 ms**.

INP (Interaction to Next Paint) measures how long a page takes to visibly react to a tap. Over 500 ms counts as "poor". Long tasks per minute are up about **9×**.

**Tuesday 11:20.** Vivek owns the APIs. He says, "The stock API is getting **24 requests a second for each open tab**. Marketing expects 40,000 people on that page at midnight. That is nearly a million requests a second."

**Tuesday 13:50.** A support agent forwards a message from Radha. She shops on QuickCart with a cheap Android phone and weak mobile data:

> "I pressed Add to cart on the TV and nothing happened, so I pressed again. Now I have two TVs in my cart and the timer jumped from 41 seconds to 38."

**Tuesday 14:05.** You open the page in Chrome's Performance panel. You slow the CPU 4× to act like Radha's phone. The main thread is full of tasks, and every one ends in `ApplicationRef.tick()`.

Angular DevTools shows the rest:
- **71 change detection passes in one second.**
- Each pass checks **all 312 components** and about **6,100 bindings**.
- In almost every pass, only **one countdown label** had changed.
- Each pass costs about **11 ms** on the slowed CPU. That is about **780 ms of every second** spent asking "did anything change?"

Radha's taps waited in a queue behind all that work.

**Wednesday 09:30.** At the go/no-go meeting, Meera, the CTO (technology head), asks her two questions: "What does the fix cost? And what happens at 3 a.m. on Black Friday if the fix is wrong?"

Pooja's plan has four steps:
1. Replace 48 timers with **one shared clock signal**.
2. Replace repeated asking (polling) with **one server-sent events stream** for stock.
3. **Do the Angular 22 upgrade now.** `ng update` marks every old component `Eager`. So nothing changes until the team chooses to change it.
4. **Try zoneless** on a branch.

**Thursday 16:20.** v22 reaches staging (the test copy of production), and every test passes. Then a marketing manager walks over. "The Black Friday top area has five banners. Customers can see only one." The CarouselKit slider is frozen on slide 1.

A slide published from the CMS (content system) an hour ago does not appear at all.

Rohan says, "But `ng update` added `Eager` everywhere!"

"Everywhere in **our** code," says Pooja. "CarouselKit lives in `node_modules` (downloaded libraries)."

Rohan adds a `markForCheck()` call to the parent component. Nothing happens.

**Friday 15:00.** Pooja's zoneless branch is ready. Most of the shop just works. Two things do not:
- **"Back to results"** sends shoppers to the top of a category with 2,000 items.
- The **fixed table header** in QuickCart Admin has columns with zero width.

Both waited for `NgZone.onStable` before touching the DOM. Without Zone.js, `onStable` never fires.

**Friday 17:45.** "One week left," says Meera. "Can we release this?"

"Yes," says Pooja. "But only if we stop guessing and understand exactly what Angular is doing."

That is this chapter.

Here is the week at a glance:

```mermaid
timeline
  title Black Friday year 3, nine days out
  Monday : Rohan demos the Doorbuster Wall, 48 tiles with their own timers
  Tuesday : a 5 percent canary : INP p75 on /deals jumps from 170 ms to 610 ms : 24 stock requests a second per open tab : Radha ends up with two TVs
  Wednesday : go or no-go meeting, Pooja's four-step plan
  Thursday : v22 reaches staging, the CarouselKit hero freezes on slide 1
  Friday : zoneless branch up, Back to results and the sticky header break
```

## How it works in plain English

Two questions run through this whole part. Who starts a check? And how much does it look at?

> [!NOTE]
> From v22, a component with no `changeDetection` setting is OnPush. Older libraries are not changed for you.

### What change detection actually is: the stock-take

**In plain English:** change detection is how Angular keeps the screen matching your data. Nothing tells it what changed. It goes and looks.

Think of a shop worker counting stock with a list. Every shelf has a label: "Headphones, 12 left". At each label, the worker checks the real number in the storeroom.

- If it matches the label, the worker moves on.
- If not, the worker prints a new label and writes down the new number.

But a real worker soon learns to skip shelves that never change. Angular's worker checks every label on every shelf it visits, every time, unless you tell it what to skip.

That is change detection:
- The **labels** are your template **bindings**, such as `{{ deal.title }}` or `[disabled]="soldOut"`.
- The **storeroom** is your component's state.
- The **list** is the last value Angular remembers for each binding.

Angular turns every template into plain JavaScript. One function creates the DOM. Another, the **update function**, runs on every check. It looks roughly like this (simplified example code, not real compiler output):

```ts
function dealTileUpdate(ctx: DealTile, previous: unknown[]): void {
  const title = ctx.deal.title;
  if (!Object.is(previous[0], title)) { setText(titleNode, title); previous[0] = title; }
}
```

**A worked example: one tick of one old tile.** Here is Rohan's `DealTile` (the "before" version in the production code) in two passes, one second apart:

| Binding | Previous value | New value | Work done |
|---|---|---|---|
| `deal.title` | "55-inch TV" | "55-inch TV" | Compare, skip |
| `remaining` | "2h 14m 09s" | "2h 14m 08s" | Compare, write one text node |
| `stockLeft ?? 'Checking stock…'` | 7 | 7 | Compare, skip |

Three comparisons and one DOM write. Multiply by 312 components and you get the crisis: about 6,100 comparisons in each pass to find one or two changed labels.

> **Boundary check:** comparing is cheap. The costly part is making the value. A getter that filters 2,000 products, or a method call in a template, runs on **every** pass that reaches that view. Move that work into a `computed`. It works it out again only when its inputs change.

**Edge cases and exceptions:**

- **`NaN` is safe.** `Object.is(NaN, NaN)` is `true`. So a `NaN` price does not cause endless updates. (`+0` and `-0` do count as different, which you will almost never notice.)
- **Object literals in templates** such as `[options]="{ autoplay: false }"` are saved and reused by the compiler. So they do not create a new object in every pass. A method that *returns* a new object does create one. That breaks OnPush inputs further down.

> **Aha!** Angular never watches your objects. It *reads them again* and compares with last time. So the cost is simple: **bindings checked × how often you check**. Every technique in this chapter reduces one of those two numbers.

### The view tree, and what Angular keeps for each view

Each component instance gets a **view**: its own piece of rendered template. Each `@if` branch and each `@for` row gets an **embedded view** (a view inside a view). Views are nested like your templates, so together they form a tree. For example, a price tag sits in a tile, the tile sits in the wall, and the wall sits in the app.

It is like a company chart. Every manager passes news down to their own team, and nobody skips a level:

```text
App (root view)
+-- Header --- MiniCart
+-- HeroCarousel --- ck-carousel
|                    (CarouselKit, compiled library)
+-- DoorbusterWall
|   +-- @for row x 48 --- DealTile
|                         +-- DealCountdown
|                         +-- StockBadge
+-- Footer
```

For each view, Angular keeps a short list of records. Inside Angular it is called an **`LView`** ("logical view"). In plain words, it holds:
- the DOM nodes that the view created;
- the last value of every binding (the list);
- a link to the component instance;
- a few **flags** (yes/no marks): attached? dirty? which strategy?
- links to the parent and child views.

> **Watch out!** `LView` and its flags are internal and change between versions. You will never touch them. Know them only because they explain what you see. Views are checked one at a time, and flags decide which ones are skipped.

A **pass** starts at the root (top) view. Angular runs the root's update function. Then it visits each child view in order and asks, "should I refresh this one?" Data flows **down**, parent before child, in one direction.

So a child that changes its parent's state in the middle of a pass causes trouble (NG0100, later in this chapter).

**Edge cases and exceptions:**

- **Projected content belongs to its author.** You can pass content into a component through `<ng-content>`. That content is part of the view that *declared* it, and is checked with that view. It is not checked with the component that shows it. An OnPush card does not stop this content refreshing, and does not refresh it either.
- **Every `@for` row is a view.** The Doorbuster Wall has 48 row views plus 48 `DealTile` views, each with its own records. `track` decides if a row's view is reused, or destroyed and built again ([Chapter 2](#ng-templates)).

### Zone.js: a doorbell wired to every door

So what starts a pass? For most of Angular's life, the answer was **Zone.js**.

**In plain English:** Zone.js decided *when* Angular checks. It watched every piece of async work in the browser. After each one, it told Angular "something may have changed, go and look".

When your app starts, Zone.js **monkey-patches** the browser. This means it replaces async functions with wrapped copies. These include `setTimeout`, `setInterval`, `Promise.then`, `addEventListener`, `XMLHttpRequest`, `fetch` and `requestAnimationFrame`.

Each wrapper runs your callback and then tells Angular that async work has finished. When the microtask queue (short follow-up tasks) is empty, Angular calls `ApplicationRef.tick()`. This runs a pass from the root.

Imagine a building where **every door has a bell that calls the shop worker**. Any door opens, and the worker counts all the stock, even if it was only the cleaner's cupboard. Zone.js cannot tell if your callback changed anything on screen. So it assumes it may have.

```mermaid
sequenceDiagram
  participant T as setInterval callback
  participant Z as Zone.js wrapper
  participant N as NgZone
  participant A as ApplicationRef
  participant V as View tree
  T->>Z: timer fires, runs the callback
  Z->>N: async task finished
  N->>N: wait for microtasks to drain
  N->>A: onMicrotaskEmpty, call tick
  A->>V: check root, then every child in order
  V-->>A: one countdown label changed
  A-->>N: pass done, emit onStable
```

Now count Rohan's door bells:
- 48 countdown timers, each ringing every second: **48 passes a second**.
- 48 stock requests every two seconds: **24 more** when the answers arrive.

That is 72 bells a second, and 72 passes. The profiler measured one second. That never matches 96 separate timers exactly, so it caught 71 of them.

> **Boundary check:** Zone.js can only react to things it patched. Native `async`/`await` cannot be patched. So the Angular CLI rewrites it into older code for Zone.js apps (check your builder's behaviour). And a script that took a browser function before Zone.js loaded keeps the unpatched one. Event coalescing (`provideZoneChangeDetection({ eventCoalescing: true })`) joins passes for events in the same frame. But it cannot join 96 separate timers.

> **Legacy vs modern:** `NgZone.runOutsideAngular()` was the usual way out, because code run inside it does not ring the bell. Teams wrapped maps, charts and analytics scripts in it. This stopped **zone pollution**: async work that starts passes for no reason. It worked, but only if everyone remembered to do it.

### Eager and OnPush: two house rules

Each component tells the worker how to treat its own area:

| Strategy | House rule | What a pass does |
|---|---|---|
| **Eager** (always check, the old default) | "Check me every time you walk past." | Refreshes the view on every pass that reaches it |
| **OnPush** (the v22 default) | "Skip my area unless someone marked it." | Skips the view **and its whole subtree** unless it is marked |

Notice "whole subtree" (all the views below). If an OnPush parent is skipped, the pass never reaches its children. So even an Eager child inside it is not checked.

> **Mini-challenge:** Before the v22 upgrade, Pooja tries a quick fix. She makes `DoorbusterWall` OnPush. She leaves Rohan's 48 tiles as they were, with their own timers setting plain fields. Zone.js is still on. What does the wall look like after ten seconds?

<details><summary>Answer</summary>

Mostly frozen. Every timer still rings the bell, and every pass starts at the root. But the pass skips the clean OnPush wall **and everything below it**.

So the Eager tiles inside are never reached. The countdowns jump forward only when something marks the wall. A click on an **Add to cart** button inside it does that, because it marks the tile and all its parents.

Making a parent OnPush is only safe after its children tell Angular about changes correctly.

</details>

> **Boundary check:** OnPush decides **when** a view is checked, not how much DOM it renders. A slow OnPush component is still slow every time it refreshes. It just refreshes less often.

> **Legacy vs modern:** Before v22, "always check" was `ChangeDetectionStrategy.Default`, and you got it by writing nothing. In v22 it is written `ChangeDetectionStrategy.Eager`, and writing nothing gives you OnPush. Check the API docs for your version to see the status of the old `Default` name.

### Exactly what flags an OnPush view

Learn this list by heart. An OnPush view is refreshed on the next pass when:

1. **An input changes through a template binding**, or through `ComponentRef.setInput`. Angular compares old and new with `Object.is`. For objects and arrays, that means the **reference** (the address in memory). A new array counts as a change. Adding to the old one does not.
2. **An event is handled by a listener in its template or `host` bindings.** The view **and every parent above it**, up to the root, are marked.
3. **`markForCheck()` is called.** Again, the view and all its parents are marked. The `async` pipe calls it every time a new value arrives.
4. **A signal read in its template changes.** The view is marked. Its parents get only a small trail marker (more on that below).

There are smaller cases too. For example, a `@defer` block changes state, or you attach a view that is already dirty.

"I pushed a new deal into the array," says Rohan. "Something *has* changed. Why doesn't it see that?"

"It looks at the address, not into the box," says Pooja. "It's the same array, so for Angular nothing happened."

So learn a second list too. These things do **not** mark an OnPush view:
- **Changing an input where it is**, such as `deal.price = 99` or `slides.push(s)`.
- **Setting a plain field** from a `setTimeout`, a `Promise` or a `subscribe()` callback. This is true **even with Zone.js**. Zone.js starts a pass, and the pass skips the clean view.
- **Calling `markForCheck()` in the parent.** It marks *upward*, never down into children.
- **Calling `detectChanges()` on the parent.** It runs from the parent down, but it still follows each child's OnPush rules.

**Edge cases and exceptions:**

- **Setting an input by assignment.** `componentRef.instance.deal = newDeal` goes around the input system and marks nothing. Use `componentRef.setInput('deal', newDeal)`.
- **Global host listeners.** `host: { '(window:resize)': 'onResize()' }` is a template-level listener. So every resize event marks the view and its parents. For events that fire very often, see the scroll example later in this chapter.

> **Mini-challenge:** `ProductCard` is OnPush and has `readonly product = input.required<Product>()`. Its parent binds `[product]="products[3]"`. Which of these update the card on screen?
> 1. The parent runs `this.products[3].price = 79`.
> 2. The parent runs `this.products = this.products.map(p => p.id === id ? { ...p, price: 79 } : p)`.
> 3. A button inside the card is clicked, and its code sets a plain field on the card.
> 4. The card subscribes to a WebSocket (a live connection) and sets a plain field, `liveViewers`.

<details><summary>Answer</summary>

1. **No.** The input still points to the same object.
2. **Yes.** Product 3 is a new object, so the input reference changed.
3. **Yes.** A template listener inside the card marks the card and its parents.
4. **No.** A plain subscription marks nothing. Make `liveViewers` a signal (for example with `toSignal()`), or call `markForCheck()` after setting it.

</details>

### Angular 22 flips the default, and why CarouselKit broke

From v22, a component with no `changeDetection` setting is **OnPush**. Changing that for millions of old components would break apps. So `ng update` runs a migration (an automatic code change). It adds `Eager` to every old component that did not choose a strategy:

```ts
@Component({
  selector: 'qc-order-history',
  templateUrl: './order-history.html',
  changeDetection: ChangeDetectionStrategy.Eager, // added by the v22 migration: behaviour unchanged
})
export class OrderHistory { /* ... */ }
```

After the migration, you remove `Eager` one component at a time, when each one is safe for OnPush.

**But the migration only edits your own source code.** Libraries arrive in `node_modules` already compiled, and nobody migrates them. If a library component never named a strategy, it was using the old default. When your v22 app compiles it, nothing says `Eager`, so it gets OnPush.

It is like a new building rule that sends a letter of exception to every current tenant. CarouselKit moved in with its furniture in sealed boxes from another country, so it never got the letter.

CarouselKit 3.x advanced its slides like this:

```ts
// Inside CarouselKit 3.x (compiled library code, simplified)
this.autoplayTimer = setInterval(() => {
  this.index = (this.index + 1) % this.slides.length; // a plain field, set from a timer
}, 5000);
```

On top of that, QuickCart's CMS service added new slides into the array it had already passed in. Under OnPush, neither change marks the carousel's view.

"But Zone.js still rings the bell every five seconds," says Rohan.

"It does," says Pooja. "And every pass walks past the clean carousel."

"And my `markForCheck()`?"

"It marked the parent and the views above it. Never the child."

> **Watch out!** Whether a library breaks depends on how, and with which Angular version, it was compiled. Its release notes for v22 give the true answer. After every major upgrade, quickly test any outside component that updates itself: carousels, tickers, charts and date pickers.

There are three real fixes, from best to worst. The production code shows each one:
1. **Upgrade** to a release that declares its strategy or uses signals.
2. **Wrap** the component, so its state arrives as new input references.
3. **Replace** it with your own code.

### Signals: targeted refresh

[Chapter 5](#ng-signals) introduced signals. This is what they do for change detection.

**The everyday analogy:** in the old way, a caretaker knocks on every flat in the building when any parcel arrives. Signals are like a parcel box that texts only the owner of the parcel. The caretaker walks the halls only to reach that one door.

When Angular runs a view's update function, it records **which signals the template read**. It does this with a small "consumer" (listener) attached to that view. When one of those signals changes:

1. Angular marks **that view** for refresh.
2. It leaves a **trail marker** on each parent: "a view below needs a visit". The parents themselves are *not* marked dirty.
3. It asks the scheduler for a pass.
4. The pass follows the trail down from the root. It walks *through* clean OnPush parents without running their bindings again, and refreshes the marked view.
5. Before refreshing, Angular can check if any signal the view read really gave a new value. If a `computed` works out the same value again, nothing renders again.

`markForCheck()` is different. It marks the view **and every parent**, so they all run their bindings again.

```mermaid
flowchart TB
  subgraph MFC["markForCheck or a Zone.js tick"]
    A1["App<br/>refreshed"] --> W1["DoorbusterWall<br/>refreshed"]
    W1 --> T1["DealTile 17<br/>refreshed"]
    T1 --> C1["DealCountdown<br/>refreshed"]
  end
  subgraph SIG["A signal read by DealCountdown changes"]
    A2["App<br/>walked through"] --> W2["DoorbusterWall<br/>walked through"]
    W2 --> T2["DealTile 17<br/>walked through"]
    T2 --> C2["DealCountdown<br/>refreshed"]
  end
```

**A worked example: one clock tick after the fix.** The shared clock changes once a second. This is what the pass does:

| Views | What happens | Bindings re-run |
|---|---|---|
| `App`, header, footer, rows of suggestions | Clean, no trail marker: skipped | 0 |
| `DoorbusterWall` and 48 `DealTile`s | Trail marker only: walked through | 0 |
| 48 `DealCountdown`s | Marked: refreshed | About 3 each, about 150 in all |

About 150 bindings instead of 6,100. That is the "work per clock tick" row in the INP table at the end of this section.

> **Aha!** With signals, the cost of a change is "the views that read it", not "the path from the root". So **read fast-changing signals as low in the tree as you can**. If the `DealTile` template reads `clock.now()`, the whole tile refreshes every second. If only a tiny `DealCountdown` child reads it, only that child refreshes.

> **Watch out!** The Angular docs describe the *result*: since about v17, a signal change refreshes only the views that read it. The flags behind this are internal. Which parents are still checked again depends on your version. It also depends on whether something else (an event, `markForCheck()` or a Zone.js tick) asked for a wider pass in the same frame. Treat targeted refresh as a speed-up, not a promise.

**Edge cases and exceptions:**

- **New objects always count as changes.** `signal.set({ ...state })` tells readers even if every field is the same. Return simple values from `computed`, or give the signal an `equal` function.
- **Reads through functions are tracked.** A template calls `formatLabel()`, which reads `clock.now()` inside. Then the template depends on the clock, just as if it read it directly. "I don't read the clock in this template" is only true if nothing it calls reads it.

### Zoneless: who rings the bell now?

**In plain English:** zoneless Angular removes the watcher. It no longer checks after every async event. It checks only when its own tools (signals, template events, `markForCheck()`) say something on screen may have changed.

Without Zone.js, nothing patches the browser. A `setTimeout` is just a `setTimeout`. So how does Angular know when to check?

**The everyday analogy:** the building removes every door bell. Instead, each person in a flat phones the front desk when something changes there. It is quieter and cheaper. It works well as long as everyone remembers to phone. For example, a new stock number arrives and lands in a plain field. Nobody phones, so the tile still shows the old number.

**Angular tells itself.** Every place in the framework that can change the screen sends a message to a **scheduler**:
- `markForCheck()`, which is also what the `async` pipe calls;
- `ComponentRef.setInput()`;
- a change to a signal that a template reads;
- a template or host listener running;
- attaching a view that is already dirty.

The scheduler joins these into **one pass**. Two hundred stock updates arriving together cause one pass, not two hundred. (Exactly when that pass runs is an internal detail.)

```mermaid
flowchart LR
  subgraph N["Notifications"]
    S["Template signal<br/>changes"]
    L["Template or<br/>host listener"]
    M["markForCheck<br/>or async pipe"]
    I["ComponentRef.setInput"]
    D["Dirty view attached"]
  end
  N --> SCH["Zoneless scheduler<br/>one pass per burst"]
  SCH --> TICK["ApplicationRef.tick"]
  TICK --> P["Refresh flagged views"]
  P --> R["Render hooks run"]
```

"So zoneless is just faster," says Rohan.

"It does less, and it forgives less," says Pooja. "These bells are gone."

On their own, these things **no longer** start a pass:
- `setTimeout`, `setInterval` or `Promise` callbacks that set plain fields;
- `subscribe()` callbacks that set plain fields;
- reactive forms' `setValue()` and `patchValue()`. The input's own DOM value still updates. But other bindings that depend on the form wait until something else starts a pass.

> **Aha!** Zoneless means using OnPush thinking for the whole app. If your components already follow OnPush rules, zoneless mostly just works.

**A worked example: one second on `/deals`, zoneless.**

- The shared clock ticks once: one pass.
- An SSE (server stream) batch updates 48 stock levels in one `update()` call: one set of messages, one pass.
- Radha taps **Add to cart**: the template listener asks for one pass.

That is three passes in the second. Each one touches only marked views. Before, there were 72 full checks.

> **Mini-challenge:** On Pooja's zoneless branch, one forgotten copy of the old `DealTile` is left on a promo page (Eager, plain fields set from `setInterval`). Does its countdown update?

<details><summary>Answer</summary>

Sometimes, which is worse than never. Its timer no longer asks for a pass. So the label only moves when some *other* message happens to cause a pass that reaches it, such as a click or a signal elsewhere on the page.

In testing it looks "a bit slow". In production it is wrong. Make `remaining` a signal (or read the shared clock) and the bug is gone.

</details>

> **Boundary check:** zoneless makes Angular check less often. It does not make each check cheaper. Eager components are still checked again whenever a pass reaches them. A slow `computed` is still slow.

Here are the facts to remember:
- **The provider.** It is `provideZonelessChangeDetection()`, stable since v20.2 (it was a developer preview in v20.0).
- **The default.** New apps are zoneless since **v21**.
- **The way back.** `provideZoneChangeDetection()`, with `zone.js` in the polyfills (extra browser code), keeps or brings back Zone.js.
- **Zone.js apps listen too.** Since about v18, they also react to these messages. So a signal set outside the zone still refreshes the screen. Check the API docs for the options.

What you gain:
- fewer and smaller passes;
- one less polyfill to download;
- error traces without Zone.js lines;
- no zone pollution from outside scripts.

### Life after NgZone.onStable: render hooks

A lot of older code used `NgZone.onStable` to mean "rendering is done, now I can measure the DOM". In a zoneless app, `NgZone` does nothing. `onStable`, `onMicrotaskEmpty` and `onUnstable` never emit, and `isStable` tells you nothing. That is what broke "Back to results" and the fixed table header.

Think of a decorator who measures for curtains. They wait until the wall plaster is dry, not until the builders' van has left. `onStable` was the van. Render hooks are the dry plaster.

The replacements are the **render hooks** (functions Angular runs after drawing the screen):

| Hook | When it runs | Use it for |
|---|---|---|
| `afterNextRender(fn)` | Once, after the next render | One-time DOM setup: start a widget, focus a box, measure once |
| `afterEveryRender(fn)` | After **every** render | Rarely. It must be very cheap |
| `afterRenderEffect(fn)` | After a render, whenever the signals it reads change | "When the new list is on screen, put the scroll position back" |

> **Legacy vs modern:** `afterEveryRender` was called `afterRender` until v20.

Render hooks accept **phases** (stages). They stop reads and writes from mixing and forcing the page to work out the layout again and again ("layout thrashing"). In order, they are:
1. `earlyRead`
2. `write`
3. `mixedReadWrite`, the default for a plain function
4. `read`

Render hooks **never run on the server**. So in an SSR app, they are the safe place for `window`, `localStorage` and DOM measurement ([Chapter 12](#ng-ssr)).

**A worked example: "Back to results", fixed.** Geeta opens **TVs** (2,000 items). She scrolls to the 55-inch model at position 1,412, opens it, then presses Back:

| Step | With `onStable`, zoneless | With `afterRenderEffect` |
|---|---|---|
| Route changes, list request starts | Waiting for `onStable` | Effect runs, finds no list yet, and waits |
| Products arrive, list renders | `onStable` never fires | Effect runs after this render |
| Scroll position | Top of the page | Item 1,412, centred |

Nobody added a delay or a timer. The scroll now waits for the one moment that matters: the new list is on screen.

Two other jobs now have their own tools:
- In **tests**, wait with `await fixture.whenStable()`.
- In **SSR**, use `PendingTasks` to tell the server "not finished yet".

**Edge cases and exceptions:**

- **No render, no hook.** Render hooks run after Angular renders. If nothing asks for a pass, `afterNextRender` waits. So do not use it as a general "run this soon" timer.
- **Destroyed first.** If the component is destroyed before the next render, its `afterNextRender` callback never runs. Put clean-up in `DestroyRef.onDestroy`, not in a render hook.

### runOutsideAngular in a zoneless world

In a zoneless app, you can still inject `NgZone`. But `runOutsideAngular(fn)` just calls `fn`, because there is no zone to leave. Old calls are harmless if you keep them. This helps libraries that support both modes.

"It's one small 'Back to top' button," says Simran. "How can that be expensive?"

"The button is cheap," says Pooja. "Listening to every bit of scrolling isn't."

So the rule for very frequent events changes:
- **Template and host listeners ask for a pass on every event.** A `(scroll)` or `(mousemove)` listener in a template asks for dozens of passes a second.
- **For events that fire very often, use a plain `addEventListener`** inside `afterNextRender`. Write a signal only when the visible value changes.

```ts
// back-to-top.ts: a zoneless-friendly scroll listener
@Component({
  selector: 'qc-back-to-top',
  template: `@if (visible()) { <button type="button" (click)="scrollUp()">Back to top</button> }`,
})
export class BackToTop {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly visible = signal(false);

  constructor() {
    afterNextRender(() => {
      const onScroll = () => this.visible.set(window.scrollY > 800);
      window.addEventListener('scroll', onScroll, { passive: true });
      this.destroyRef.onDestroy(() => window.removeEventListener('scroll', onScroll));
    });
  }

  protected scrollUp(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
```

> **Aha!** Setting a signal to a value equal to its current one does nothing: no message and no pass. So this listener asks for work only twice: when the user scrolls down past 800 px, and again when they come back up.

> **Boundary check:** Angular cannot see a plain `addEventListener`, in either direction. It will not ask for passes, and Angular will not remove it for you. The `DestroyRef.onDestroy` line is required. Without it, every visit to the page leaves another scroll listener behind.

### ExpressionChangedAfterItHasBeenChecked (NG0100)

In development mode, Angular follows every pass with a second, checking pass. It works out each binding again and compares it with what it just wrote. If anything is different, it throws **NG0100**.

**The everyday analogy:** a checker reads each page twice before printing. If the words changed between the two readings, someone is editing while the printer is running.

Why? Data should flow down once in each pass. A value that changes *after* its binding was checked leaves old data on screen. Production builds skip the checking pass, so there the bug does not throw. It just quietly shows the wrong thing.

Rohan hit NG0100 during Black Friday week, and at first it seemed random:

```ts
// deal-banner.ts: the getter that throws NG0100 "sometimes" (do not copy)
@Component({
  selector: 'qc-deal-banner',
  template: `<p>Hurry: {{ secondsLeft }} seconds left</p>`,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class DealBanner {
  readonly endsAt = input.required<number>();

  get secondsLeft(): number {
    return Math.floor((this.endsAt() - Date.now()) / 1_000); // the answer depends on WHEN you ask
  }
}
```

Usually both passes happen in the same second. But every few hundred passes, a new second starts between them. Then you get `Previous value: '42'. Current value: '41'.`

This is that unlucky pass, step by step:

```mermaid
sequenceDiagram
  participant CD as Change detection
  participant DB as DealBanner getter
  participant CL as Date.now
  CD->>DB: pass reads secondsLeft
  DB->>CL: what time is it
  DB-->>CD: 42, written to the DOM
  Note over CL: a second boundary passes
  CD->>DB: dev-mode verifying pass reads secondsLeft again
  DB->>CL: what time is it
  DB-->>CD: 41
  CD->>CD: 42 is not 41, throw NG0100
```

The usual cause is different, though. A child pushes state into its parent from `ngAfterViewInit`. By then, the parent's header has already shown "Showing 0 products".

**The real fixes** make the value come from one source of truth:
- **Work it out with `computed`.** For example, `shownCount = computed(() => this.filters.visibleProducts().length)`, read by both the header and the grid. Nobody pushes anything, so the order of the pass does not matter.
- **Make time a signal.** Do not call `Date.now()` in a getter. The shared `Clock` below changes between passes, never during one.
- **Move the change to an event.** A child sends an output after a user action, not from a lifecycle hook (a method Angular calls at set times).

**The wrong fixes** are still common in old forum posts: `setTimeout(() => …)` or `detectChanges()` inside `ngAfterViewInit`. Both start an extra pass to hide the error, and both make the screen flicker.

> **Mini-challenge:** Rohan "fixes" the "Showing 0 products" NG0100. He puts the child's assignment in `setTimeout(() => (this.header.count = n))`. The error goes away. What did that cost under Zone.js, and what happens on Pooja's zoneless branch?

<details><summary>Answer</summary>

Under Zone.js, the timer rings the bell for a second full pass. The header visibly jumps from "Showing 0" to "Showing 48". On the zoneless branch, setting a plain field from a `setTimeout` asks for nothing.

So the header can stay at "Showing 0" until some unrelated pass happens. The real fix is a `computed` count that both the header and the grid read.

</details>

> **Try this yourself:** Zoneless apps can fail in a new way: state changes without telling Angular, so the screen quietly becomes old. Recent versions offer an optional full check through `provideCheckNoChangesConfig()`. After going zoneless, turn it on in development for a day and see what it finds. Check the zoneless guide for its options.

### The manual levers: markForCheck, detectChanges, detach, reattach

`ChangeDetectorRef` gives you direct control. You will need it less every year, but know what each control does. Think of the hand brake and manual gears in a car. They help in a skid, but cause trouble in daily traffic.

| Method | What it does | Use it for |
|---|---|---|
| `markForCheck()` | Marks this view and its parents. In zoneless apps it also asks for a pass | State that is not in signals, in OnPush code: old code, libraries |
| `detectChanges()` | Runs a pass on this view and its children, right now | Rarely: measuring the DOM at once, some old tests |
| `detach()` | Removes the view from passes. Its bindings freeze, **even if signals it reads change** | A very busy widget that you draw by hand at a fixed rate |
| `reattach()` | Puts a removed view back | When the frozen panel is needed again |

> **Boundary check:** every manual control is something you must remember to manage yourself. `detach()` freezes a view even against signals. `detectChanges()` runs at once, in the middle of whatever you are doing. If a control fixes a bug, ask which message was missing, and fix that instead.

Direction is what confuses people. This is which way the first two controls travel from the carousel's parent. This drawing finally made it clear for Rohan:

```mermaid
flowchart TB
  subgraph MFC["markForCheck in the parent flags upward"]
    a1["App and other ancestors<br/>flagged"] --> h1["Parent of the carousel<br/>flagged, the caller"]
    h1 --> k1["ck-carousel<br/>clean OnPush, skipped"]
  end
  subgraph DC["detectChanges on the parent runs downward"]
    a2["App and other ancestors<br/>not involved"] --> h2["Parent of the carousel<br/>checked now, the caller"]
    h2 --> k2["ck-carousel<br/>clean OnPush, still skipped"]
  end
```

Pankaj keeps a live "orders per minute" counter open in QuickCart Admin all day. Its feed updates about 50 times a second, and nobody can read 50 numbers a second. The old answer was `detach()` plus a `setInterval` calling `detectChanges()` four times a second.

The modern answer says what you want, not how to do it:

```ts
// order-ticker.ts
@Component({
  selector: 'qc-order-ticker',
  template: `<span class="value">{{ perMinute() }}</span> orders / min`,
})
export class OrderTicker {
  private readonly feed = inject(OrderFeed);
  protected readonly perMinute = toSignal(this.feed.rate$.pipe(sampleTime(250)), { initialValue: 0 });
}
```

### Profiling: Angular DevTools and the Chrome Performance panel

You need two tools, because they answer different questions. Angular DevTools is the worker's list: which shelves were checked, and why. The Performance panel is the stopwatch: how long the area was blocked while they were checked.

**Angular DevTools** is a browser extension for Chrome and Firefox. It works with development builds. Its **Profiler** answers "what did Angular do, and why?":
1. Open the **Angular** tab, then **Profiler**, then start recording.
2. Do the slow thing, or wait ten seconds without touching anything.
3. Stop. Each bar is **one change detection pass**. Taller bars took longer.
4. Click a bar to see which components were refreshed and how long each took, as a list or a flame graph (a chart of time spent).

What to look for:
- **Passes when nothing visible changed.** That suggests zone pollution or busy timers.
- **Components refreshed for no reason.** Usually Eager components, or `markForCheck()` where a signal belongs.
- **One component that takes most of every pass.** Usually a costly getter in a template, which should be a `computed`.

**The Chrome Performance panel** answers "what did the browser spend its time on?":
1. Set CPU throttling to 4× or 6× to act like a mid-range phone.
2. Record while you interact.
3. Look for **long tasks** (over 50 ms, marked with a red corner) on the **Main** track.
4. Check the **Interactions** track to see how long each tap took to paint.
5. Use the **Bottom-up** view to see which functions used the time.

Recent Angular versions can also add an Angular track to this panel. You turn it on by calling `ng.enableProfiling()` in the console. Check the profiling docs for your version.

> **Try this yourself:** Record ten idle seconds of your busiest page in the Angular DevTools profiler. In a healthy zoneless app, an idle page shows almost no bars. Every bar is something waking Angular up, so find out what.

**A worked example: ten idle seconds on `/deals`.** Before the fix, the Angular profiler recorded about 710 bars in ten seconds without any touch. Each was as tall as the whole tree. After the fix, it recorded 10: one for each clock tick, each very thin.

The Performance panel agreed: long tasks on the Main track went from a solid wall to none.

> **Boundary check:** Angular DevTools needs a development build. Development builds run the extra NG0100 checking pass, so every pass costs about double. In DevTools, compare counts and shapes. Take timings from a production build in the Performance panel. Then confirm with real user data, because CPU throttling only roughly copies a real cheap phone.

### What this has to do with INP

INP is the Core Web Vital (a main Google speed score) for response time. "Good" means **200 ms or less** at the 75th percentile of real visits. [Chapter 12](#ng-ssr) covers all three scores. The delay of one action has three parts, and extra passes make every one worse:

| INP part | Meaning | How needless passes hurt |
|---|---|---|
| **Input delay** | The tap waits for work that is already running | Radha's tap waited behind 71 passes a second |
| **Processing time** | Your code runs, plus the pass it causes | A pass over 6,100 bindings instead of 30 |
| **Presentation delay** | Style, layout and paint | Large DOM updates from passes that rewrote too much |

**A worked example: Radha's tap, step by step.** Example numbers for one tap on **Add to cart** at the 75th percentile:

| INP part | Before | After |
|---|---|---|
| Input delay | 380 ms, waiting behind passes already running | 40 ms |
| Processing time | 160 ms, the code plus a full-tree pass | 80 ms |
| Presentation delay | 70 ms | 40 ms |
| **Total** | **610 ms** | **160 ms** |

"So her tap was never slow?" asks Suresh.

"The tap itself took 160 milliseconds," you say. "But before that, it stood in a queue for 380."

The biggest win was not a faster click handler. It was emptying the queue in front of it.

This is where the Doorbuster Wall ended up. The numbers are illustrative but realistic, and before and after were measured the same way:

| On `/deals` | Before: Zone.js, Eager, 96 timers | After: zoneless, OnPush, signals |
|---|---|---|
| Passes per idle second | \~71 | 1 (the shared clock) |
| Work per clock tick | 312 components, \~6,100 bindings | 48 countdown views, \~150 bindings |
| Main-thread time in change detection, mid-range phone | \~780 ms per second | \~20 ms per second |
| INP p75, mobile | 610 ms | 160 ms |
| Stock traffic per open tab | 24 requests a second | 1 server-sent events connection |

### Web Workers: moving heavy work off the main thread

The browser has one **main thread** (one line of work) for your code, clicks and drawing. While a long calculation runs on it, nothing else can happen. Signals and zoneless change detection don't help here, because the time goes into your own code. A **Web Worker** is a second thread that runs JavaScript beside the page.

**An everyday example:** a café has one person at the till. If that person also bakes the bread, the queue stops, so the baking moves to a back room.

This is how it works:

1. Run `ng generate web-worker` in your project. The CLI adds the settings and a `.worker.ts` file.
2. The page creates the worker and sends it data with `postMessage`.
3. The worker does the calculation and sends the result back with `postMessage`.
4. The page puts the result into a signal, so the view updates.

A worker can't touch the page. It has no DOM, and no Angular services are injected into it. Data is **copied** between the two threads, so very large objects have a cost of their own.

Suppose QuickCart Admin sorts and totals 80,000 order rows, a number chosen for illustration.

```ts
// totals.worker.ts
addEventListener('message', ({ data }) => {
  postMessage(totalBySeller(data.orders)); // your own pure function
});

// in the component or a service
readonly totals = signal<SellerTotal[]>([]);
private worker?: Worker;

recalculate(orders: Order[]) {
  if (typeof Worker === 'undefined') {       // for example, during SSR
    this.totals.set(totalBySeller(orders));
    return;
  }
  this.worker ??= new Worker(new URL('./totals.worker', import.meta.url));
  this.worker.onmessage = ({ data }) => this.totals.set(data);
  this.worker.postMessage({ orders });
}
```

The `typeof Worker` check matters, because server rendering has no workers. Call `this.worker?.terminate()` when the component is destroyed.

**Use a worker** when a profile shows a long task made of pure calculation: parsing a big file, image work, heavy filtering. **Don't use one** for waiting on the network, which doesn't block anyway. If the server can send ready totals, or a page at a time, do that first.

**The mistake people make** is to add a worker before measuring. Often the slow part is drawing thousands of rows, and a worker can't draw. Then you need virtual scrolling or paging ([Chapter 2](#ng-templates)).

## Modern vs legacy, and the trade-offs

The old defaults forgive more, and the new ones cost less. So read the **Cons** rows first. They tell you what will hurt on the way.

### Eager vs OnPush

| | Eager (check-always) | OnPush (v22 default) |
|---|---|---|
| **Why** | Simple model: "the screen will catch up" | Skips subtrees that cannot have changed |
| **When to use** | Old components in the middle of migration | Everything new: anything using signals, signal inputs or the `async` pipe |
| **When NOT to use** | New code, big lists, pages with many passes | Components that set plain fields from timers or subscriptions (fix them first) |
| **Pros** | Works even if you edit data where it is | Fast, predictable, forces clear state and immutable inputs |
| **Cons** | Cost grows with app size × pass frequency. Hides data flow bugs. | The screen can quietly be old if someone edits state where it is, or forgets to tell Angular |

### Zone.js vs zoneless

| | Zone.js | Zoneless (default for new apps since v21) |
|---|---|---|
| **Why** | Any async callback starts a pass by itself | Angular is told exactly when something changed |
| **When to use** | Large old apps in the middle of migration | New apps. Any app whose components are safe for OnPush. |
| **When NOT to use** | New code. Pages with a lot of async noise from outside code. | Before you remove `onStable` use and plain-field updates |
| **Pros** | Old code keeps working | Fewer passes, faster startup, clean error traces, no patched browser |
| **Cons** | Zone pollution. You must remember `runOutsideAngular`. | Code that relied on "Zone.js will notice" shows old data until you fix it |

The version history behind these defaults, one step per release:

```mermaid
timeline
  title How Angular change detection reached v22
  About v17 : a signal change refreshes only the views that read it
  About v18 : Zone.js apps also respond to zoneless notifications
  v20 : provideZonelessChangeDetection is stable : afterRender is renamed afterEveryRender
  v21 : new apps are zoneless by default
  v22 : OnPush is the default and check-always is spelled Eager : TestBed is zoneless by default
```

### How to notify Angular

"Four ways to say that something changed," says Rohan. "Which one do I learn first?"

"The first row," says Pooja. "You'll meet the others in streams, in old code and in libraries."

| Approach | How it notifies | What gets refreshed | Use it for |
|---|---|---|---|
| **Signals** in templates | Automatically, on read | Only views that read the signal | All component and service state |
| **`async` pipe** | `markForCheck()` on each new value | The view and every parent | Observables in templates ([Chapter 6](#ng-rxjs)) |
| **`markForCheck()`** | You call it | The view and every parent | Old code, libraries, callback APIs |
| **`detectChanges()`** | A pass right now | The view and its children | Rare special cases |
| `NgZone.onStable` | n/a | n/a | Replace with `afterNextRender` or `afterRenderEffect` |

### Other frameworks

| Framework | How it finds what changed | Granularity |
|---|---|---|
| **Angular (legacy)** | Zone.js notices async work. Check the whole tree. | Whole app for each pass |
| **Angular 22** | Signals and direct messages. OnPush skips subtrees. | For each view |
| **React** | A state update renders a component subtree again and compares a virtual DOM. The React Compiler saves results for you. | For each component subtree |
| **Vue 3** | Reactive proxies track what each component reads. It renders that component again and compares. | For each component |
| **Svelte 5** | Runes compile to small, precise signals | For each DOM update |
| **Solid** | Components run once. Signals update DOM nodes directly. | For each DOM node |

Angular is now close to Vue: tracking what is read decides *which* views refresh. It is less precise than Solid, which updates single nodes. But it needs no virtual DOM comparison.

> **How to choose:** New component? **OnPush (the default) plus signals.** New app? **Zoneless (the default).** Existing app?
> 1. Run `ng update` and keep `Eager` wherever the migration put it.
> 2. Start with the lowest components. Make one safe for OnPush, remove its `Eager`, and repeat.
> 3. When no code relies on "Zone.js will notice" or on `onStable`, switch to `provideZonelessChangeDetection()` with a canary release.
>
> Use `markForCheck()` only at the edges of your app. Use `detectChanges()` and `detach()` almost never.

> **Mini-challenge:** QuickCart Admin's order grid (table) is six years old. It has about 400 Eager components and six `NgZone.onStable` calls. A big release is three weeks before Black Friday. Do you switch it to zoneless now?

<details><summary>Answer</summary>

No. Keep Zone.js for now and turn on event coalescing. Start with the lowest components: make the busiest ones safe for OnPush, and replace the six `onStable` calls with render hooks.

Switch to zoneless after Black Friday, with a canary release ([Services · Strategy 4: Canary releases](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting)). Use `provideZoneChangeDetection()` to roll back. The default is a goal, not a deadline.

</details>

## The production code

> [!IMPORTANT]
> Pass a new array or object to an OnPush child. Changing the old one in place won't update it.

This is the code QuickCart released for Black Friday, written for Angular 22. It uses the CLI's v20+ file names, such as `deal-countdown.ts`. Older projects use `deal-countdown.component.ts`. The components have no `changeDetection` setting, because OnPush is the v22 default. On v21 or earlier, add `ChangeDetectionStrategy.OnPush` yourself.

### Before: the tile that rang the bell 72 times a second

**`src/app/deals/deal-tile.component.ts` (before)**

```ts
@Component({
  selector: 'qc-deal-tile',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.Eager, // added by ng update; this tile depends on it
  template: `
    <h3>{{ deal.title }}</h3>
    <p class="countdown">Ends in {{ remaining }}</p>
    <p class="stock">{{ stockLeft ?? 'Checking stock…' }}</p>
  `,
})
export class DealTileComponent implements OnInit, OnDestroy {
  @Input() deal!: Deal;
  remaining = '';
  stockLeft?: number;
  private timer?: ReturnType<typeof setInterval>;
  private poll?: ReturnType<typeof setInterval>;

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void {
    this.timer = setInterval(() => (this.remaining = formatRemaining(this.deal.endsAt - Date.now())), 1000);
    this.poll = setInterval(
      () => this.http.get<number>(`/api/stock/${this.deal.sku}`).subscribe((n) => (this.stockLeft = n)),
      2000,
    );
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    clearInterval(this.poll);
  }
}
```

It cleans up after itself, it is easy to read, and many of us have written it. Its only real fault is that it needs Zone.js to ring the bell and the whole tree to be checked. Under OnPush or zoneless rules, `remaining` and `stockLeft` would never reach the screen.

### After: one clock for the whole app

**`src/app/shared/time/clock.ts`**

```ts
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** One shared, once-a-second clock. Every countdown reads it; nobody owns a timer. */
@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly nowMs = signal(Date.now());

  /** Epoch milliseconds: ticks once a second in the browser, fixed during a server render. */
  readonly now = this.nowMs.asReadonly();

  constructor() {
    if (!this.isBrowser) {
      return; // no timer on the server: one render, one value
    }
    const id = setInterval(() => this.nowMs.set(Date.now()), 1_000);
    this.destroyRef.onDestroy(() => clearInterval(id));
  }
}
```

**`src/app/shared/time/format-remaining.ts`**

```ts
/** Formats a duration as "2h 05m 09s", "5m 09s" or "9s". Negative durations count as zero. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1_000));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;
  const pad = (n: number): string => n.toString().padStart(2, '0');

  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`;
  return `${seconds}s`;
}
```

**`src/app/deals/deal-countdown.ts`**

```ts
import { Component, computed, inject, input } from '@angular/core';
import { Clock } from '../shared/time/clock';
import { formatRemaining } from '../shared/time/format-remaining';

@Component({
  selector: 'qc-deal-countdown',
  template: `
    @if (ended()) {
      <span class="ended">Deal ended</span>
    } @else {
      <span class="caption">Ends in</span> <span class="value">{{ label() }}</span>
    }
  `,
  host: { class: 'deal-countdown', role: 'timer' }, // timer role: screen readers aren't interrupted every second
})
export class DealCountdown {
  private readonly clock = inject(Clock);

  /** When the deal ends, in epoch milliseconds. */
  readonly endsAt = input.required<number>();

  private readonly remainingMs = computed(() => Math.max(0, this.endsAt() - this.clock.now()));
  protected readonly ended = computed(() => this.remainingMs() === 0);
  protected readonly label = computed(() => formatRemaining(this.remainingMs()));
}
```

This small component at the bottom of the tree is the only one that reads the clock. Each second, 48 countdown views refresh and nothing else is checked again.

> **Boundary check:** browsers slow down timers in background tabs, sometimes to once a minute. The clock reads `Date.now()` again on each tick. It does not count ticks. So when a tab comes back to the front, the countdown jumps straight to the right time and does not fall behind. Never work out time by counting intervals.

### A stock badge that only re-renders when its words change

Vivek replaced 24 requests a second for each tab with one **server-sent events** (SSE) stream. This is one long HTTP response that the server keeps writing to. The backend groups stock changes every 500 ms. [The Messaging track](#messaging-story) explains how the backend gets them.

**`src/app/deals/stock-feed.ts`**

```ts
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

interface StockUpdate {
  readonly sku: string;
  readonly available: number;
}

/** Live stock levels from one SSE connection, shared by every badge on the page. */
@Injectable({ providedIn: 'root' })
export class StockFeed {
  private readonly destroyRef = inject(DestroyRef);
  private readonly levels = signal<ReadonlyMap<string, number>>(new Map());

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this.connect();
    }
  }

  /** Units available, or undefined before the first update. Reading it tracks the levels signal. */
  level(sku: string): number | undefined {
    return this.levels().get(sku);
  }

  private connect(): void {
    const source = new EventSource('/api/stock/stream'); // reconnects by itself after network blips
    source.addEventListener('message', (event: MessageEvent<string>) => {
      const updates = JSON.parse(event.data) as readonly StockUpdate[];
      this.levels.update((current) => {
        const next = new Map(current); // a new Map, so the signal really changes
        for (const { sku, available } of updates) {
          next.set(sku, available);
        }
        return next;
      });
    });
    this.destroyRef.onDestroy(() => source.close());
  }
}
```

**`src/app/deals/stock-badge.ts`**

```ts
import { Component, computed, inject, input } from '@angular/core';
import { StockFeed } from './stock-feed';

@Component({
  selector: 'qc-stock-badge',
  template: `<span class="badge" [class]="tone()">{{ label() }}</span>`,
})
export class StockBadge {
  private readonly feed = inject(StockFeed);

  readonly sku = input.required<string>();

  private readonly left = computed(() => this.feed.level(this.sku()));

  /** Strings compare by value, so an unchanged label does NOT refresh the view. */
  protected readonly label = computed(() => {
    const left = this.left();
    if (left === undefined) return 'Checking stock…';
    if (left === 0) return 'Sold out';
    return left <= 10 ? `Only ${left} left` : 'In stock';
  });

  protected readonly tone = computed(() => {
    const left = this.left();
    if (left === undefined) return 'unknown';
    if (left === 0) return 'out';
    return left <= 10 ? 'low' : 'ok';
  });
}
```

"So one TV is sold, and 48 badges are drawn again?" asks Rohan.

"No badge changes its words," says Vivek. "So no badge is drawn again."

> **Aha!** Each batch replaces the whole map. So the `left` computed values for all 48 badges run again. That costs microseconds. But a TV going from 214 to 213 units still says "In stock". The badge's `label` and `tone` are equal strings, so its view is not refreshed. A `computed` that returns a simple value is a free filter.

**Edge cases and exceptions:**

- **Proxies and idle timeouts.** An SSE response is a long HTTP response. Anything on the way that holds back responses, or closes quiet connections, breaks it. Have the server send a comment line every few seconds as a heartbeat (sign of life). Check your gateway's timeout settings.
- **Reconnecting loses the gap.** `EventSource` reconnects by itself. But updates sent while it was disconnected are lost, unless the server can continue from the `Last-Event-ID` that it sends. Fetch a fresh copy after each reconnect. For example, a phone loses the network in a tunnel for 20 seconds, and in that time the last headphones are sold.

**`src/app/deals/deal-tile.ts`**

```ts
import { Component, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { DealCountdown } from './deal-countdown';
import { StockBadge } from './stock-badge';

export interface Deal {
  readonly sku: string;
  readonly title: string;
  readonly price: number;
  readonly currency: string;
  readonly imageUrl: string;
  readonly endsAt: number;
}

@Component({
  selector: 'qc-deal-tile',
  imports: [CurrencyPipe, DealCountdown, StockBadge],
  template: `
    @let d = deal();
    <article class="tile">
      <img [src]="d.imageUrl" width="320" height="320" loading="lazy" [alt]="d.title" />
      <h3>{{ d.title }}</h3>
      <p class="price">{{ d.price | currency: d.currency }}</p>
      <qc-deal-countdown [endsAt]="d.endsAt" />
      <qc-stock-badge [sku]="d.sku" />
      <button type="button" (click)="addToCart.emit(d.sku)">Add to cart</button>
    </article>
  `,
})
export class DealTile {
  readonly deal = input.required<Deal>();
  readonly addToCart = output<string>();
}
```

The tile itself reads no fast-changing signal. It refreshes only when its `deal` input changes reference, or when its button is clicked.

### The CarouselKit fixes

**Fix 1: upgrade.** CarouselKit 4.x names its strategy and runs autoplay with a signal. If an upgrade exists, take it. Test it like any other library update.

**Fix 2: wrap it.** CarouselKit 3.x had no version ready for v22 before Black Friday. So the team wrapped it in an **anti-corruption layer** (a shield around outside code). QuickCart code talks only to the wrapper, and only the wrapper talks to CarouselKit.

CarouselKit is made up for this story. But its `slides`, `activeIndex`, `autoplay` and `activeIndexChange` API is normal for carousel libraries.

**`src/app/home/hero-carousel.ts`**

```ts
import { Component, DestroyRef, afterNextRender, inject, input, linkedSignal, signal } from '@angular/core';
import { CkCarousel } from 'carousel-kit';

export interface HeroSlide {
  readonly id: string;
  readonly imageUrl: string;
  readonly alt: string;
  readonly href: string;
}

/**
 * Makes CarouselKit 3.x work under OnPush and zoneless:
 * slides arrive as a NEW array, the active index is OUR signal passed down as an input,
 * and CarouselKit's own timer-driven autoplay (which sets a plain field) is switched off.
 */
@Component({
  selector: 'qc-hero-carousel',
  imports: [CkCarousel],
  template: `
    <ck-carousel
      [slides]="slides()"
      [activeIndex]="active()"
      [autoplay]="false"
      (activeIndexChange)="active.set($event)"
    />
  `,
  host: {
    '(mouseenter)': 'paused.set(true)',
    '(mouseleave)': 'paused.set(false)',
    '(focusin)': 'paused.set(true)',
    '(focusout)': 'paused.set(false)',
  },
})
export class HeroCarousel {
  private readonly destroyRef = inject(DestroyRef);

  /** Always pass a new array when slides change. Never push into the old one. */
  readonly slides = input.required<readonly HeroSlide[]>();
  readonly intervalMs = input(6_000);

  /** Keeps the current slide when the list changes, unless it no longer exists. */
  protected readonly active = linkedSignal<readonly HeroSlide[], number>({
    source: this.slides,
    computation: (slides, previous) => (previous && previous.value < slides.length ? previous.value : 0),
  });
  protected readonly paused = signal(false);

  constructor() {
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return; // Simran's rule: no auto-moving content for people who asked for reduced motion
      }
      const id = setInterval(() => this.advance(), this.intervalMs());
      this.destroyRef.onDestroy(() => clearInterval(id));
    });
  }

  private advance(): void {
    const count = this.slides().length;
    if (!this.paused() && count > 1) {
      this.active.update((index) => (index + 1) % count);
    }
  }
}
```

Every change now reaches CarouselKit as a **new input value**, which is one of the OnPush triggers. The parent loads slides with a resource, which gives a new array on every load: `<qc-hero-carousel [slides]="heroSlides.value() ?? []" />`.

**Fix 3: replace it.** After Black Friday, Pooja's team replaced CarouselKit with about 80 lines of their own. They used a CSS `scroll-snap` track, previous and next buttons, and the same signal-driven autoplay. That is one less library to check at every upgrade.

> **Watch out!** Some teams edit the compiled library in `node_modules` to add `Eager`. Treat that as a two-week temporary fix, with an owner and a ticket. It disappears without warning at the next version update.

### Going zoneless

**`src/app/app.config.ts`**

```ts
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // New v21+ apps are zoneless out of the box; stating it documents intent and is
    // required when migrating an older app. Check what your CLI version generates.
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(), // Chapter 9's interceptors plug in here
    provideClientHydration(),
  ],
};
```

Then remove Zone.js from the build. In `angular.json`, the build target's `polyfills` becomes an empty list:

```json
{ "build": { "options": { "polyfills": [] } } }
```

Last, uninstall the package and find the remaining uses:

```bash
npm uninstall zone.js
grep -rn "zone.js\|NgZone" src/   # every hit is a decision to make
```

**To undo it**, put `zone.js` back in the polyfills and change the provider back:

```ts
provideZoneChangeDetection({ eventCoalescing: true }), // instead of provideZonelessChangeDetection()
```

> **Try this yourself:** The Angular CLI includes an MCP server (a tool connection) for AI coding helpers (`npx @angular/cli mcp`). Its `onpush_zoneless_migration` tool studies a project and plans this change. Run it on a branch and compare its plan with your own `grep` results.

### Replacing NgZone.onStable

**Before** (Zone.js only):

```ts
this.api.list(category).subscribe((products) => {
  this.products = products;
  this.zone.onStable.pipe(first()).subscribe(() => this.restoreScroll(category)); // never fires when zoneless
});
```

**After** (works with or without Zone.js, and does nothing on the server):

**`src/app/catalog/product-list.ts`**

```ts
import { Component, DOCUMENT, afterRenderEffect, inject, input, untracked } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ScrollMemory } from './scroll-memory'; // a root service: a Map of category to last-opened SKU

interface ProductSummary {
  readonly sku: string;
  readonly slug: string;
  readonly title: string;
}

@Component({
  selector: 'qc-product-list',
  imports: [RouterLink],
  template: `
    @if (products.hasValue()) {
      <ul class="grid">
        @for (p of products.value(); track p.sku) {
          <li [id]="'p-' + p.sku">
            <a [routerLink]="['/p', p.slug]" (click)="memory.remember(category(), p.sku)">{{ p.title }}</a>
          </li>
        }
      </ul>
    } @else if (products.error()) {
      <p role="alert">We couldn't load this category. Please try again.</p>
    } @else {
      <p>Loading products…</p>
    }
  `,
})
export class ProductList {
  private readonly document = inject(DOCUMENT);
  protected readonly memory = inject(ScrollMemory);

  readonly category = input.required<string>(); // bound from the route by withComponentInputBinding()

  protected readonly products = httpResource<readonly ProductSummary[]>(
    () => `/api/catalog/${encodeURIComponent(this.category())}/products`,
  );

  constructor() {
    // Runs after a render, and again only when the signals it reads change.
    afterRenderEffect(() => {
      if (!this.products.hasValue()) {
        return;
      }
      this.products.value(); // track it: re-run after each new list is on screen
      const sku = untracked(() => this.memory.recall(this.category()));
      if (sku) {
        this.document.getElementById(`p-${sku}`)?.scrollIntoView({ block: 'center' });
      }
    });
  }
}
```

For one-time setup that used `onStable`, such as the Admin's fixed header, the change is one line:

```ts
afterNextRender({ read: () => this.measureColumns() }); // was: zone.onStable.pipe(first()).subscribe(...)
```

> **Legacy vs modern:** `DOCUMENT` used to come from `@angular/common`. Recent versions also export it from `@angular/core`.

### Holding the server render with PendingTasks

With SSR ([Chapter 12](#ng-ssr)), the server must know when the page is finished before it sends the HTML. `HttpClient` and the router report their work automatically. Any other async work the page needs must report itself. An example is an outside SDK that does its own network calls:

**`src/app/home/promo-banners.ts`**

```ts
import { Injectable, InjectionToken, PendingTasks, inject, signal } from '@angular/core';
import { HeroSlide } from './hero-carousel';

export interface PromoSdk {
  heroSlides(): Promise<readonly HeroSlide[]>; // a vendor SDK Angular can't see into
}
export const PROMO_SDK = new InjectionToken<PromoSdk>('PROMO_SDK');

@Injectable({ providedIn: 'root' })
export class PromoBanners {
  private readonly sdk = inject(PROMO_SDK);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly slidesState = signal<readonly HeroSlide[]>([]);
  readonly slides = this.slidesState.asReadonly();

  async load(): Promise<void> {
    const done = this.pendingTasks.add(); // "the page isn't finished yet"
    try {
      this.slidesState.set(await this.sdk.heroSlides());
    } finally {
      done(); // always release it, or the server waits until it times out
    }
  }
}
```

For Observables, the `pendingUntilEvent()` operator from `@angular/core/rxjs-interop` does the same job. Check the API docs for your version.

### Testing it without Zone.js

In v22, TestBed is zoneless by default, and Vitest is the default test runner for new projects ([Chapter 14](#ng-testing)). The pattern is: change some state, `await fixture.whenStable()`, then check the result. There is no `fakeAsync`, no `tick()`, and no `detectChanges()` spread between lines.

**`src/app/deals/deal-countdown.spec.ts`**

```ts
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Clock } from '../shared/time/clock';
import { DealCountdown } from './deal-countdown';

describe('DealCountdown', () => {
  it('re-renders when the clock ticks, with no zone and no manual detectChanges', async () => {
    const start = 1_000_000;
    const now = signal(start);
    TestBed.configureTestingModule({
      providers: [{ provide: Clock, useValue: { now: now.asReadonly() } satisfies Pick<Clock, 'now'> }],
    });
    const fixture = TestBed.createComponent(DealCountdown);
    fixture.componentRef.setInput('endsAt', start + 65_000);
    const text = (selector: string) =>
      (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim();

    await fixture.whenStable();
    expect(text('.value')).toBe('1m 05s');

    now.set(start + 60_000);
    await fixture.whenStable();
    expect(text('.value')).toBe('5s');

    now.set(start + 65_000);
    await fixture.whenStable();
    expect(text('.ended')).toBe('Deal ended');
  });
});
```

> **Aha!** This test also checks your design. Sometimes you cannot drive a component by setting a signal and awaiting `whenStable()`. Then it is probably updating plain fields from callbacks, and it will show old data in production too.

### Production guardrails

"Which of these would have saved the canary?" asks Meera.

"The second one," says Rohan. "One timer for each job. I had 96."

- [ ] **No new `Eager`.** Code review flags any new `ChangeDetectionStrategy.Eager`. The ones added by the migration are on a list, to remove over time.
- [ ] **One timer for each job, not for each component.** Shared clocks and feeds live in root services and offer signals.
- [ ] **Fast-changing signals are read in small components at the bottom of the tree.** The `computed`s used by templates return simple values.
- [ ] **Inputs are immutable.** Pass new arrays and objects. Never `push` or edit where it is. Type them `readonly`.
- [ ] **No `NgZone.onStable`, `onMicrotaskEmpty` or `isStable`** in app code. Use render hooks, `whenStable()` in tests and `PendingTasks` for SSR.
- [ ] **Very frequent DOM events** (scroll, pointer moves, resize) use `addEventListener` in `afterNextRender`, not template listeners.
- [ ] **Outside components that update themselves** are quickly tested after every major Angular version.
- [ ] **No live regions on ticking counters.** Screen readers would speak every second ([Chapter 13](#ng-a11y-i18n)).
- [ ] **Speed pull requests include proof**: an Angular DevTools recording and a Performance panel recording with a slowed CPU.
- [ ] **INP is watched with real users.** Suresh's dashboard sends an alert when INP p75 on a top-20 route goes over 200 ms ([Chapter 16](#ng-azure-deploy)).
- [ ] **Zoneless is released as a canary**, with the same release controls as any risky change ([Services: deployments](#services-deployments)).

## War stories

In the first story, nobody touches the page, and the page is busy all day.

> **Production war story: the analytics script that never slept.** For weeks, QuickCart Admin felt slow all day on Pankaj's warehouse PC. Angular DevTools showed about ten passes a second on a page where nothing was happening. The cause was a session analytics script. It was loaded inside the Angular zone and checked the DOM every 100 ms, so Zone.js rang the bell every time. The quick fix was to load the script inside `runOutsideAngular()`. The lasting fix was zoneless, where nobody can ring the bell by accident. This kind of zone pollution is well known with maps, chart libraries, chat windows and analytics SDKs.

> **Production war story: the `markForCheck()` that did nothing.** Rohan's first CarouselKit fix called `markForCheck()` in the parent of the top banner every five seconds. It compiled and ran, and it did nothing. `markForCheck()` marks *parents*, never children. Next he tried `detectChanges()` on the parent. That runs downward, but it still skips a clean OnPush child. Only a whiteboard drawing of the view tree made "upward, not downward" clear to him. The wrapper in this chapter is his.

> **Production war story: the removed price panel.** Earlier that year, an engineer made the Admin pricing screen faster. They called `detach()` on a side panel and refreshed it by hand when the selected product changed. Months later, someone else added a signal-driven "bulk discount applied" banner to the same panel. Signals do not refresh a detached view. For 40 minutes on a sale day, sellers saw old prices (before discount) in the panel. The table next to it showed the new, discounted ones. The fix was to delete the `detach()`. With OnPush and signals, the panel was already cheap. `detach()` is a promise to manage a view by hand **forever**, also for people who never knew about the promise.

## Interview corner

"Angular re-renders when something changes, right?" asks the interviewer.

"It doesn't know what changed until it looks," you say. "So first I ask who sends it to look, and how far it walks."

Practise the one-minute explanation. It is a very common opening question.

**Q: What is change detection in Angular, in one minute?**
Angular turns templates into update functions. Each one reads its bindings again, compares them with the old values and updates the DOM where they differ. A pass walks the view tree from the root down. The cost depends on two things. First, what starts a pass (Zone.js, or direct messages in zoneless apps). Second, which views a pass skips (OnPush and signals). More basics are in [Tier 1](#ng-interview-tier1).

**Q: Exactly what makes Angular re-check an OnPush component?**
Four things do this:
- an input reference changes, through a template binding or `ComponentRef.setInput`;
- one of its own template or host listeners handles an event (this marks its parents too);
- `markForCheck()` is called, also by the `async` pipe;
- a signal read in its template changes.

Changing an input where it is, or setting a plain field from a timer, does nothing. See [Tier 2](#ng-interview-tier2).

**Q: After upgrading to v22, an outside component stops updating. Why, and what do you do?**
OnPush became the default. `ng update` added `Eager` to your own components, but not to compiled library code. Upgrade the library, or wrap it so its state flows through new input references, or replace it. `markForCheck()` in the parent will not help, because it marks upward.

**Q: How do you migrate a large app to zoneless safely?**
1. Start with the lowest components. Move them to OnPush and signals.
2. Replace `NgZone` events with render hooks.
3. Use `PendingTasks` for SSR and `whenStable()` in tests.
4. Switch to `provideZonelessChangeDetection()` with a canary, and use `provideZoneChangeDetection()` to roll back.

The senior (principal) form of this question is in [Tier 3](#ng-interview-tier3).

**Q: A page has an INP of 600 ms. How do you investigate?**
1. Use real user data to find the route and the type of device.
2. Repeat it with a slowed Performance panel recording and look for long tasks around taps and clicks.
3. Count passes in the Angular DevTools profiler and find the components that take most of the time.

The usual causes are zone pollution, a timer in each component, Eager components in big lists and costly template getters. Practise this in [the practical round](#ng-interview-practical).

## Check your understanding

1. Which two numbers decide the cost of change detection? Which one does OnPush reduce, and which one does zoneless reduce?

<details><summary>Answer</summary>

Bindings checked in each pass, and passes per second. OnPush and signals reduce the bindings checked. Zoneless reduces the passes.

</details>

2. An OnPush component's parent runs `this.slides.push(newSlide)`. Does the child update? What should the parent do instead?

<details><summary>Answer</summary>

No, because the input reference did not change. Pass a new array, such as `this.slides = [...this.slides, newSlide]`. Or keep the list in a signal and `update` it with a new array.

</details>

3. Why did Rohan's `markForCheck()` in the carousel's parent not fix the frozen CarouselKit?

<details><summary>Answer</summary>

`markForCheck()` marks the view and its **parents**, never its children. The clean OnPush carousel below it was still skipped.

</details>

4. In a zoneless app, a `subscribe()` callback sets a plain field. When does the screen update?

<details><summary>Answer</summary>

Only when something else happens to ask for a pass that reaches the view. Change the stream with `toSignal()`, or use the `async` pipe.

</details>

5. Which render hook would you use to put the scroll position back each time a new product list is on screen?

<details><summary>Answer</summary>

`afterRenderEffect`, reading the list signal. It runs after the render that shows each new list, and never on the server.

</details>

6. Your app throws NG0100 in development but not in production. Is production fine?

<details><summary>Answer</summary>

No. Production skips the checking pass, so it silently shows an old value. Fix the data flow: work the value out with `computed`, make time a signal, or move the change to an event.

</details>

## Key takeaways

- Change detection reads bindings again and compares them with their old values. **The cost is bindings × passes.**
- **Zone.js** starts a full pass after every async callback it patched. This is easy, but costly at large scale.
- **OnPush is the v22 default.** An OnPush view refreshes only on:
  - a new input reference;
  - its own events;
  - `markForCheck()`, also through the `async` pipe;
  - a change to a signal its template reads.
- **`ng update` marks your components `Eager`, but compiled libraries are not changed.** Upgrade, wrap or replace them.
- **Signals give targeted refresh.** Read fast-changing signals in small bottom components, and return simple values from `computed`.
- **New apps are zoneless since v21.** `NgZone` events never fire, so use render hooks, `PendingTasks` and `whenStable()` instead.
- **NG0100 means data changed after it was checked.** Fix the data flow. Do not hide it with `setTimeout`.
- **Measure with both tools, and judge by INP from real users.**

## Next steps

- [Chapter 12 · SSR, hydration and Core Web Vitals](#ng-ssr)
- [Chapter 5 · Signals, the new reactive core](#ng-signals)
- [Chapter 14 · Testing strategy](#ng-testing)

## Sources

- angular.dev, "Zoneless": https://angular.dev/guide/zoneless
- angular.dev, "Skipping component subtrees" (OnPush): https://angular.dev/best-practices/skipping-subtrees
- angular.dev, "Resolving zone pollution": https://angular.dev/best-practices/zone-pollution
- angular.dev, "Runtime performance": https://angular.dev/best-practices/runtime-performance
- angular.dev, "Signals": https://angular.dev/guide/signals
- angular.dev, "Component lifecycle" (render hooks and phases): https://angular.dev/guide/components/lifecycle
- angular.dev, API reference (`ChangeDetectorRef`, `ChangeDetectionStrategy`, `PendingTasks`): https://angular.dev/api
- angular.dev, error reference NG0100: https://angular.dev/errors/NG0100
- angular.dev, "Angular DevTools": https://angular.dev/tools/devtools
- angular.dev, "Testing": https://angular.dev/guide/testing
- angular.dev, Update guide: https://angular.dev/update-guide
- The Angular blog (v17 to v22 release posts): https://blog.angular.dev
- Zone.js source and docs: https://github.com/angular/angular/tree/main/packages/zone.js
- web.dev, "Interaction to Next Paint (INP)": https://web.dev/articles/inp
- web.dev, "Optimize INP": https://web.dev/articles/optimize-inp
- Chrome for Developers, Performance panel: https://developer.chrome.com/docs/devtools/performance
- MDN, `EventSource` (server-sent events): https://developer.mozilla.org/en-US/docs/Web/API/EventSource
- angular.dev, "Background processing using web workers": https://angular.dev/ecosystem/web-workers
