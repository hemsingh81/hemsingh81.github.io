---
title: Interview bank · Tier 3, principal and architect
track: Angular
date: 2026-12-01
summary: Eighteen principal and architect Angular questions, from change detection internals and a zoneless migration to micro-frontends, security, observability and upgrade governance, each with a QuickCart answer, red flags and hard interviewer follow-ups.
---

The drawing on the whiteboard is finished, and every arrow is right. A director has watched without a word. "What does it cost us?" the director asks. "And what would you *not* do?" After these 18 questions, you can answer both: with a decision, its price, and a number that shows if it worked.

## Learning objectives

After reading this page, you'll be able to:

- Explain change detection, signals and hydration in depth
- Plan large changes without stopping feature work
- Choose between options for many teams and explain the cost
- Describe how you would govern speed, security, testing and upgrades

## In short

This is the hardest part of the Angular interview bank: **Q41–Q58**. [Tier 1](#ng-interview-tier1) checked that you know the framework. [Tier 2](#ng-interview-tier2) checked that you can use signals, RxJS, forms and performance tools under pressure.

Tier 3 asks a different question: **can a company trust you with all of its frontend?** That means nine teams, two apps and ten locales (language and country settings). It also means a Black Friday peak, and a new Angular major every year that nobody may skip.

Every answer is set in QuickCart's year 4. QuickCart Storefront is public, server-rendered and used mostly on phones. QuickCart Admin is internal, with big tables, big forms and live dashboards.

Behind both is an ASP.NET Core BFF (a backend for the frontend) on Azure. The customers are in the EU, the US and APAC. If you have not met the people yet, start with [the QuickCart frontend story](#ng-story).

## How principal-level answers differ

The questions often sound the same as in the other tiers. But now somebody else is asking, with a budget in mind.

At this level, **knowing how Angular works is only the entry ticket, not the answer**. The real test is this. Nine teams disagree, the migration cannot stop feature work, and the CFO wants to know what the business gets. Can you make a good decision?

Meera, QuickCart's CTO, said it clearly when she hired her first principal frontend architect: *"A senior developer tells me how the component works. A principal tells me what it costs nine teams to adopt it, how we get there without a freeze, and which number on the dashboard proves it worked."*

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Mechanism** | Explains how OnPush works | Explains how it works, where it breaks, and how to roll it out to 500 components |
| **Trade-offs** | "It depends" | "At our numbers, X is true, so I pick A. Here's what would make me switch to B." |
| **Organisation** | Fixes their own team's code | Changes defaults, lint rules, generators and ownership so nine teams do the right thing without a meeting |
| **Migration** | Describes the end state | Describes reversible, shippable steps, with no feature freeze |
| **Measurement** | "It feels faster" | "p75 INP on the order board went from 380 ms to 140 ms in Application Insights, per build" |
| **Risk** | The happy path | Blast radius, kill switch, rollback, and what happens at 3 a.m. |
| **Cost** | Ignored | Build minutes, people-weeks, hiring, support load |

### The answer shape that works

"I'll draw the solution," says a candidate and takes the pen.

"Wait," says the interviewer. "How many teams have to change something? And who feels the problem today?"

So the drawing isn't the beginning. Use this order for every question on this page. It works for a 5-minute answer and for a 45-minute design discussion.

```mermaid
flowchart LR
  A["1 · Frame<br/>who is affected, what good looks like"] --> B["2 · Mechanism<br/>how Angular really does it"]
  B --> C["3 · Options<br/>trade-offs at QuickCart's numbers"]
  C --> D["4 · Recommend<br/>and what would change your mind"]
  D --> E["5 · Rollout<br/>reversible steps, no freeze"]
  E --> F["6 · Governance<br/>defaults, lint, owners"]
  F --> G["7 · Proof<br/>the metric that shows it worked"]
```

> **Aha!** Steps 5–7 are where principal candidates stand out. Anyone can draw the final design. The real job is to get nine teams there while QuickCart keeps selling, and to prove it with a number.

Every question below has a **Short answer** (what you say in the first 30 seconds) and a **Full answer**. It also has **What great candidates add**, **Red flags**, and two or three **follow-ups** that test unusual cases. Answer each follow-up out loud before you read the model answer.

---

## Change detection and reactivity internals

### Q41. Walk me through Angular change detection end to end, from the Zone.js era to zoneless. Then tell me how you'd land the v22 OnPush default across nine teams.

> **The idea:** Separate two questions: when should Angular check the screen, and what should it check? Then plan the change in safe steps.

**Short answer:** Change detection (how Angular updates the screen) answers two separate questions.

**When** should Angular check?

- Zone.js guessed, by changing every async browser function.
- Zoneless waits for clear messages: signals read in templates, template and host listeners, `markForCheck()`, `ComponentRef.setInput` and the `AsyncPipe`.

**What** should it check?

- Eager (the old Default) checks every component.
- OnPush skips parts of the tree that did not change.
- Signals let Angular refresh only the views that read a changed signal.

In v22, components that do not set `changeDetection` are OnPush. `ng update` sets existing components to `ChangeDetectionStrategy.Eager`, so nothing changes on day one. Introducing it means moving from Eager to OnPush step by step, and tracking it. The main risk is compiled third-party libraries.

**Full answer:**

If you keep "when" and "what" apart, the whole history makes sense:

| Era | When does a check run? | What gets checked? | What it cost QuickCart |
|---|---|---|---|
| **Zone.js + Default** | After any patched async task (click, timer, XHR, promise) once the microtask queue is empty | The whole tree, top-down, every binding compared | Pankaj's 300-widget order board: every mouse move checked 300 widgets. INP was about 600 ms ([Chapter 5](#ng-signals)) |
| **Zone.js + OnPush** | Same trigger | Skips a component and its subtree unless it's dirty: a new input reference, an event inside it, the `AsyncPipe`, or `markForCheck()` | A big win, but only with immutable data |
| **Signals in templates** | Same trigger, or a signal notification | The template is a reactive consumer. A signal change marks just that view, and Angular walks down through clean OnPush ancestors without re-checking them | The Black Friday countdown refreshes one view, not the whole storefront |
| **Zoneless** (default for new apps since v21) | Only explicit notifications | Same as above | No zone.js in polyfills, no patched browser APIs, readable stack traces |

```mermaid
flowchart LR
  subgraph WHEN["When to check"]
    Z["Zone.js<br/>patches timers, events, XHR, promises"]
    N["Zoneless scheduler<br/>signals, listeners, markForCheck, setInput"]
  end
  subgraph WHAT["What to check"]
    E["Eager<br/>every component, every time"]
    O["OnPush<br/>skip clean subtrees"]
    S["Signal-targeted<br/>only views that read a changed signal"]
  end
  Z -->|"onMicrotaskEmpty"| T["ApplicationRef.tick"]
  N -->|"coalesced notification"| T
  T --> E
  T --> O
  T --> S
```

**What exactly changed in v22.** A component that does not set a strategy is now OnPush. The old "check always" behaviour still exists, but you must choose it with `ChangeDetectionStrategy.Eager`. `ng update` adds `Eager` to existing components, so behaviour does not change.

Compiled third-party code is not changed. So a library component that silently relied on the old default can stop updating. This is exactly what happened to CarouselKit on Black Friday year 3 ([Chapter 11](#ng-change-detection)).

**Introducing it with nine teams.** This is a people problem that looks like a technical one:

1. **One page, not forty.** Write a short RFC (proposal document). Say what changed and why it matters (INP on Radha's cheap phone, CPU on Pankaj's warehouse PC). Say what each team must do on day one. The answer: nothing.
2. **Day 0: run `ng update` on the whole monorepo** (one shared repository) as its own release. It adds `Eager` everywhere, so behaviour does not change.
3. **Show the work left.** CI counts `Eager` components for each team on a dashboard. The goal is a falling line, not zero by Friday.
4. **New code gets the right default for free.** A lint rule flags only a *new* `Eager` without a comment that explains why.
5. **List third-party components.** Put each one inside an OnPush wrapper and click through it. Find the next CarouselKit before Black Friday does.
6. **Teach three rules and support the teams:** do not change inputs in place, keep state in signals, and when something outside Angular changes state, write to a signal. Offer help sessions and the Angular CLI MCP server's `onpush_zoneless_migration` tool.

A typical change (the old version had `@Input() product!: Product` and `changeDetection: ChangeDetectionStrategy.Eager` added by `ng update`):

```ts
// stock-badge.ts — after: OnPush by default, signal input, primitive value
@Component({
  selector: 'qc-stock-badge',
  template: `{{ stock() }} left`,
})
export class StockBadge {
  readonly stock = input.required<number>();
}
```

**What great candidates add:**
- They separate "when" and "what" in the first minute. They explain why OnPush plus signals is exactly what zoneless needs (Q42).
- They treat the number of `Eager` components as a **tracked metric with an owner**, not a lint error that blocks nine teams at once.

**Red flags:**
- "OnPush means the component only updates when its inputs change." Events inside it, signals, the `AsyncPipe` and `markForCheck()` all count.
- Claiming v22 removed the check-always mode, or that `ng update` converts everything to OnPush.
- Changing 500 components in one pull request.
- Adding `detectChanges()` everywhere to hide OnPush bugs.

**Follow-up:** *A team says "OnPush broke our list: we push an item into the array input and nothing renders." What do you tell them?*

**Answer:** OnPush compares input references (is it the same object?). `items.push(x)` keeps the same array, so Angular correctly sees "no change". Fix the data flow, not the strategy.

Make a new array (`[...items, x]`), or keep the list in a signal and update it with a new array. Warn them about the same bug in another form: `items.update(a => { a.push(x); return a; })` returns the same reference.

A signal's default equality check (`Object.is`) also says "not changed". `markForCheck()` would hide the problem here, but the next `computed` would still be wrong.

**Follow-up:** *CarouselKit is compiled, unmaintained, and stops updating under the new default. Black Friday is in three weeks.*

**Answer:** First limit the damage, then replace it.

1. Check for a vendor release that sets its strategy.
2. If there is none, give it new object references, so OnPush notices.
3. If its own autoplay timer changes its own state, that will not help. Then patch the package to declare `Eager`. It is ugly, but fixed to one version, tested and easy to undo.
4. Add a Playwright test that checks that the slide really moves.
5. After the peak, replace it with a small carousel built on the CDK and the design system. Write the decision down, so nobody "upgrades" the patch away.

---

### Q42. Design a zoneless migration plan for QuickCart Admin: 500 components, nine teams, no feature freeze.

> **The idea:** The switch is one setting for the whole app. The real work is getting each component ready before you flip it.

**Short answer:** Zoneless is a switch for the whole app, but the preparation is per component. So do the component work first, while still on Zone.js:

- make components work with OnPush and use signals;
- remove everything that relied on Zone.js side effects (`NgZone.onStable`, fields changed by timers, third-party callbacks, reactive forms updated from outside).

Then:

1. run tests and CI without Zone.js;
2. canary (try first) the zoneless build with one fulfilment centre (order packing warehouse);
3. switch production in one small commit that you can undo;
4. delete zone.js from the polyfills.

Measure INP, long tasks, errors and bundle size first, so you can prove the result.

**Full answer:**

The main idea: **OnPush plus signals code works in both modes**. Every pull request in the middle phase can ship on Zone.js today and is ready for zoneless tomorrow. That is how you avoid a feature freeze.

```mermaid
flowchart LR
  P0["Phase 0<br/>baseline INP, errors, bundle"] --> P1["Phase 1<br/>inventory Zone.js dependencies"]
  P1 --> P2["Phase 2<br/>OnPush and signals per team<br/>still on Zone.js"]
  P2 --> P3["Phase 3<br/>zoneless tests and CI"]
  P3 --> P4["Phase 4<br/>canary in one fulfilment centre"]
  P4 --> P5["Phase 5<br/>flip, remove zone.js"]
  P4 -.->|"regression found"| P2
```

**Phase 0, baseline (week 1).** p75 INP for each Admin route, long tasks, browser error rate, first bundle size. Pankaj's order board is the most important screen, so everyone should know its number.

**Phase 1, inventory (weeks 1–2).** An automatic scan makes a map per team ("Orders: 61 components, 14 `Eager`, 9 `NgZone` uses, 2 third-party grids"). It looks for:

- `NgZone.onStable`/`onMicrotaskEmpty`/`isStable`;
- components still on `Eager`;
- timers and library callbacks that write plain fields;
- reactive forms `setValue`/`patchValue` called outside template events;
- `fakeAsync` tests.

**Phase 2, convert per team (weeks 2–10, at the same time).** Each team does its list inside normal sprints, with an agreed share of time (say 15%). A typical change replaces `this.zone.onStable.pipe(take(1)).subscribe(...)`:

```ts
// order-grid.ts — after: runs once after the next render, in the write phase
private readonly grid = viewChild.required(DataGrid);

constructor() {
  afterNextRender({ write: () => this.grid().autosizeColumns() });
}
```

**Phase 3, zoneless in CI (from week 6).** TestBed is zoneless by default in v22, so change `fakeAsync` tests to `await fixture.whenStable()`. Run the Playwright tests against a zoneless build of Admin. In development, turn on the stricter "no changes" check (`provideCheckNoChangesConfig` in recent versions; check the zoneless guide for your version). It finds bindings that changed without telling Angular.

**Phase 4, canary (two weeks).** Admin is internal, so it is a perfect canary. Deploy the zoneless build to a separate Static Web Apps environment. Let Pankaj's fulfilment centre use it for real work shifts while you watch errors and INP.

**Phase 5, switch.** The production change is one small commit: replace `provideZoneChangeDetection()` with `provideZonelessChangeDetection()` and remove zone.js from the polyfills. To roll back, deploy the previous artefact (build output) again. This takes minutes.

The problems you will really see:

- library callbacks write plain fields (write to a signal instead);
- `onStable` code never runs (use `afterNextRender`);
- a validation message does not appear after a WebSocket `patchValue` (reactive forms do not start change detection alone);
- SSR finishes before its data arrives (register the work with `PendingTasks` or `pendingUntilEvent()`).

**What great candidates add:**
- Phase 2 gives value even if the switch is late: OnPush and signals improve INP on Zone.js too.
- They use the internal app as the canary and the public Storefront second.

**Red flags:**
- "Remove zone.js and fix whatever breaks."
- Planning zoneless per route. It's a bootstrap-level setting for the whole application.
- Fixing every symptom with `detectChanges()`.
- No baseline, so no proof.

**Follow-up:** *Why not load zone.js conditionally at runtime behind a feature flag, so rollback is instant?*

**Answer:** Because of async/await. Zone.js cannot follow native `async`/`await`. So the Angular CLI rewrites async/await into older code only when zone.js is in the polyfills.

If you remove zone.js from the build and load it at runtime, the "zone mode" you roll back to misses every update after an `await`, without any error. Your rollback would be a different app with hidden bugs.

There are two honest options:

- keep the switch as one commit you can undo, and deploy the old artefact again;
- or build two complete versions from the same commit, and send a canary group to one.

**Follow-up:** *Seema, the CFO, asks what the business gets for ten weeks of work across nine teams.*

**Answer:** Explain it in her words. "We need most of this work anyway, because v22 made OnPush the default. Zoneless is only the last 10% on top.

- The order board's p75 INP should go from about 380 ms to under 200 ms. Google calls that 'good'.
- Warehouse PCs do less work per click.
- Error reports become easier to read, so we fix incidents faster.
- We will not carry an old dependency into the v23 upgrade."

Then promise a before-and-after chart, and give it to her.

---

### Q43. Explain the signal reactive graph: push and pull, glitch-freedom and laziness. Where can signals still bite you in production?

> **The idea:** A change only marks values as possibly old. The new value is worked out later, when someone reads it.

**Short answer:** Signals form a graph of producers (signals) and consumers (`computed`, effects and templates).

- A write **pushes** only a cheap "you may be old" message and raises a version number. Nothing is calculated yet.
- Values are **pulled** when read. A `computed` calculates again only if a dependency's version really changed. An equal result stops the chain.
- Because calculation happens at read time, after all writes, nobody sees a half-updated mix (glitch-free).
- A `computed` that nobody reads never runs (lazy).

Signals can still cause problems through changing data in place, effects used to copy state, reads after `await`, and very large `computed`s over big lists.

**Full answer:**

Take QuickCart's cart. It is a classic "diamond" shape (one source, two paths, one result):

```ts
// cart-totals.ts
const items = signal<readonly CartItem[]>([]);
const subtotal = computed(() => items().reduce((sum, i) => sum + i.price * i.qty, 0));
const shipping = computed(() => (subtotal() >= 50 ? 0 : 4.99));
const total = computed(() => subtotal() + shipping());
```

```mermaid
flowchart TB
  I["items<br/>signal, version 8"] --> SUB["subtotal<br/>computed"]
  SUB --> SHIP["shipping<br/>computed"]
  SUB --> TOT["total<br/>computed"]
  SHIP --> TOT
  TOT --> V["cart-summary view<br/>template consumer"]
  I -.->|"1 · push: maybe dirty"| V
  V -.->|"2 · pull on refresh"| TOT
```

Step by step, when Rohan's "add to cart" handler calls `items.set(newItems)`:

1. **Push.** `items` raises its version from 7 to 8. It tells its live consumers that they *might* be old. The cart summary view is marked for refresh. No calculation happens.
2. **Pull.** When the view refreshes, it reads `total()`. `total` asks its dependencies if their versions changed. `subtotal` calculates again (45 becomes 60). So `shipping` calculates again (4.99 becomes 0). Then `total` calculates **once**: 60.
3. **Stop on equal value.** If `subtotal` had the same value again, its version would not change. Then `shipping` and `total` would skip their work completely.

A push system that acts at once, such as `combineLatest`, could briefly send 64.99 (new subtotal plus old shipping) before it settles on 60. That is a **glitch**. On screen it is only cosmetic. If it starts an API call, it is a bug.

**Lazy and "live".** A `computed` that nobody reads never runs, so a heavy calculation on a hidden admin tab costs nothing. In simple terms, Angular only connects *live* consumers (templates and effects) to the producers' message lists.

A `computed` read from normal code only checks versions when it is read. That is why a forgotten `computed` does not leak memory as a forgotten subscription does ([Chapter 5](#ng-signals)).

**Where signals still bite:**

| Bite | What happens | Fix |
|---|---|---|
| **In-place mutation** | `update(list => { list.push(x); return list; })` returns the same reference, so equality says "unchanged" | New references, or an entity store |
| **Effects that copy state** | `effect(() => total.set(a() + b()))` adds a stale window, extra scheduling and possible loops | `computed`, or `linkedSignal` if it must be writable |
| **Dynamic dependencies** | `computed(() => showVat() ? net() * vat() : net())` doesn't track `vat` while `showVat` is false: correct, but confusing to debug | Remember dependencies are re-collected on every run |
| **Reads after `await`** | Tracking is synchronous, so reads after an `await` aren't tracked | Read before the first `await`, or use `resource` |
| **One giant `computed`** | One order changes and a `computed` re-reduces all 5,000 | Normalised entities, incremental totals |

**What great candidates add:**
- Signals are for **state**. RxJS is for **events over time** (waiting, cancelling, WebSockets). At the border they use `toSignal` and `rxResource` ([Chapter 6](#ng-rxjs)).
- They know `untracked()`. They know that calling a signal in a template is fine, but calling a normal method that does heavy work is not.

**Red flags:**
- "Signals are just `BehaviorSubject`s with nicer syntax."
- "Effects are how you keep two signals in sync."
- Believing every `computed` reruns on every write.

**Follow-up:** *Pankaj's order board holds 5,000 live orders. Each WebSocket message updates one order, and the totals `computed` is now slow. Redesign it.*

**Answer:** Make three changes.

1. **Normalise** (store each item once by its id): use an entity store (SignalStore `withEntities`, or an `id → order` map). Then one message replaces one order, not the whole array.
2. **Update totals step by step:** the method that applies a message adds the difference between the old and new order to the running totals. It does not add up 5,000 rows again.
3. **Group messages:** collect WebSocket messages and apply them once per screen frame. Then 40 messages become one write and one refresh.

Add CDK virtual scrolling, so only the about 30 visible rows are drawn. Then measure INP again (Q51).

**Follow-up:** *If the graph is glitch-free, can an effect that calls an API still misbehave?*

**Answer:** Yes. Glitch-free is about values read directly in one pass. The effect itself runs later, and async work is not cancelled automatically.

Two quick writes cause two effect runs and two requests, and the answers can arrive in the wrong order. This is the "head" versus "headphones" race from [Chapter 6](#ng-rxjs). Use `resource` or `httpResource`, which cancel the old request with the `abortSignal`, or RxJS `switchMap`.

For changes to data, do not use an effect at all. Call a method on a clear user action.

---

## Server rendering and the edge

### Q44. Explain SSR, hydration and incremental hydration internals. Product pages throw hydration mismatches in 2% of sessions. How do you debug that at scale?

> **The idea:** Hydration reuses the server's HTML, so server and browser must build the same structure. To find a rare mismatch, collect data.

**Short answer:**

- SSR (server-side rendering) creates HTML on the server, so search robots and Radha see content before any JavaScript runs.
- Hydration lets the browser app **take over** that DOM instead of building it again. Angular walks through the server DOM using markers that the server wrote, and connects components and listeners.
- Incremental hydration (on by default in v22) leaves `@defer` blocks with `hydrate` triggers as plain server HTML until the trigger fires. Event replay records early clicks and plays them again when the block is ready.
- At scale: record NG05xx errors with route, build and browser, group them, and repeat the problem with the exact HTML the user got.

**Full answer:**

```mermaid
sequenceDiagram
  participant A as Radha's phone
  participant FD as Azure Front Door
  participant S as SSR server on App Service
  A->>FD: GET /p/noise-cancelling-headphones
  FD->>S: cache miss, forward
  S->>S: render, wait for pending tasks, serialise state
  S-->>FD: HTML with hydration markers and transfer state
  FD-->>A: HTML, content visible, LCP image starts
  A->>A: main bundle loads, page shell hydrates
  Note over A: reviews block is still plain server HTML
  A->>A: taps a review filter, event recorded
  A->>A: block code loads, hydrates, click replayed
```

What happens inside:

1. **Server.** Angular renders the route and waits until the app is stable, which means no pending tasks (`HttpClient` registers its requests for you). Then it writes out the DOM, hydration notes (including comment nodes that mark where `@if` and `@for` blocks start and end) and `TransferState`. `TransferState` carries HTTP responses, so the browser does not fetch them again.
2. **Client.** With `provideClientHydration()`, the app start **takes over** existing nodes in order instead of creating new ones. It uses the notes to know how many nodes each view owns.
3. **Incremental.** For `@defer (hydrate on viewport)` and similar, the server renders the real content. The browser does not even download that block's code until the trigger fires. `hydrate never` keeps a block static forever.
4. **Event replay.** A tiny early script records user actions in areas that are not yet hydrated and plays them again after hydration. So early taps are not lost.

```html
<!-- product-page.html -->
<qc-buy-box [product]="product()" />

@defer (hydrate on viewport) {
  <qc-reviews [productId]="product().id" />
} @placeholder {
  <div class="reviews-skeleton"></div>
}

@defer (hydrate never) {
  <qc-size-guide />
}
```

**Common causes of mismatch (server and browser differ) at QuickCart:**

| Cause | Example | Fix |
|---|---|---|
| Non-deterministic render | "Sale ends in 3 h 12 min" computed from `Date.now()`; server in UTC, Radha in Jakarta | Render an absolute end time; tick only in the browser with `afterNextRender` |
| Invalid HTML nesting | A `div` inside a `p`; the browser's parser repairs the server HTML, so the DOM differs | Valid HTML; Angular's dev-mode error names the node |
| Direct DOM changes | CarouselKit moves slides around in its constructor | `afterNextRender`, `Renderer2`, or `ngSkipHydration` on that host as a last resort |
| Something rewrites HTML in transit | A proxy or CDN "optimisation" strips HTML comments, which Angular uses as markers | Turn off HTML rewriting on SSR paths; the hydration guide warns about this |
| Server and client data differ | The transfer cache misses (a header with auth, or a different URL on server and client), so the client renders a loading state where the server rendered the product | Make the request identical; check `withHttpTransferCacheOptions` |

**Debugging at scale:**
1. A custom `ErrorHandler` sends data to Application Insights (Q54). It sends the NG error code, route template, build id and browser. (NG0500 is for a node mismatch; the angular.dev error reference lists the related codes.)
2. Group by code, route and build. "2% of sessions" usually becomes "one route, one browser family, since Tuesday's build".
3. Fetch that URL from the origin (your server) directly and through Front Door, and compare the HTML. If it differs, something at the edge rewrites it. If it is the same, the browser renders differently: repeat it with Playwright using the user's `locale` and `timezoneId`.
4. Stop it coming back: a Playwright check for each page type that fails on any console error with `NG05`.

**What great candidates add:**
- Hydration is not SSR; it is the handover. They mention `TransferState`, and why event replay matters for "dead clicks" and INP.
- They treat mismatches as bugs, not noise. Depending on where one happens, part of the page can break or be drawn again, which hurts LCP and CLS.

**Red flags:**
- "Add `ngSkipHydration` everywhere."
- "Turn SSR off."
- Not knowing that HTML-rewriting proxies can break hydration.

**Follow-up:** *The Black Friday countdown makes SSR requests take 10+ seconds. Why?*

**Answer:** If the Storefront still runs Zone.js, a `setInterval` started during server rendering is a task that never ends. So the app never becomes stable, and the server waits until it gives up. Zoneless removes this kind of bug, because stability follows `PendingTasks`, not zone tasks.

In both cases, do not start timers on the server. Send the end time as data, and start counting in `afterNextRender`, which never runs on the server.

**Follow-up:** *Marketing wants an A/B testing tool that rewrites the product title in the browser. What do you say?*

**Answer:** Rewriting the DOM before hydration causes mismatches, flicker and layout jumps. Offer server-side experiments instead. The BFF or edge gives the user a variant cookie, SSR renders that variant, and the variant becomes part of the cache key.

Warn about too many cache copies: two variants times ten locales is twenty cache entries per page. So keep experiments few and short.

---

### Q45. Design the render-mode strategy for QuickCart Storefront, route by route, with edge caching on Azure Front Door. Black Friday traffic is 20× normal.

> **The idea:** Ask two things about each page: is it the same for every visitor, and how fresh must it be?

**Short answer:** Decide for each route with two questions: *is the HTML the same for every visitor?* and *how fresh must it be?*

- Same and rarely changing: prerender and cache at the edge for a long time.
- Same but changing: server-render with a short edge TTL (cache lifetime) and purge (clear) on change.
- Personal: client-render, or server-render a shared frame and fetch the personal parts in the browser.
- Hashed files get a one-year cache that never changes.

Never cache HTML that differs by user. Put locale and market in the URL, so the cache key is honest.

"I'd prerender all 50,000 product pages," says a candidate. "Then everything is fast."

"And how long does each deploy take?" asks the interviewer.

**Full answer:**

| Route | Render mode | Edge caching | Why |
|---|---|---|---|
| `/` home | Server | 60 s, purge when a campaign is published | SEO, LCP, fresh banners |
| `/p/:slug` (50,000 products) | Prerender the top 2,000, server-render the rest | 5 min; price and stock fetched live in the browser | Prerendering 50,000 pages on every deploy is too slow |
| `/c/:category` | Server | 60 s; cache key includes only allowlisted query parameters (`sort`, `page`, `brand`) | `utm_*` and click IDs would shred the cache |
| `/help/**` | Prerender | 1 day, purge on deploy | Cheap and static |
| `/cart`, `/checkout/**`, `/account/**` | Client | Never: `Cache-Control: private, no-store` | Personal data, no SEO value |
| `main-*.js`, `chunk-*.js`, fonts | n/a | One year, `immutable` | File names change every build |

```ts
// app.routes.server.ts — shape only: check the SSR guide for your version
import { inject } from '@angular/core';
import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'help/**', renderMode: RenderMode.Prerender },
  {
    path: 'p/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      const slugs = await inject(CatalogApi).topSellerSlugs(2000);
      return slugs.map((slug) => ({ slug }));
    },
    fallback: PrerenderFallback.Server,
  },
  { path: 'cart', renderMode: RenderMode.Client },
  { path: 'checkout/**', renderMode: RenderMode.Client },
  { path: 'account/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
```

```mermaid
flowchart LR
  U["Shoppers"] --> FD["Azure Front Door<br/>WAF, cache, compression"]
  FD -->|"hashed assets, 1 year"| BL["Azure Blob Storage<br/>browser bundles"]
  FD -->|"HTML, short TTL"| AS["App Service<br/>Node SSR, prerendered pages"]
  FD -->|"/bff"| BFF["BFF on Container Apps"]
  AS --> BFF
  BFF --> API["ASP.NET Core APIs"]
```

**Front Door details that matter:**
- Set TTLs per route with the rules engine, and cache with "include specified query strings" only. If you rely on `s-maxage`, check how your Front Door tier reads it.
- Cacheable SSR responses must **never** carry `Set-Cookie` or differ by a cookie. A cached `Set-Cookie` is how one shopper's session appears on another shopper's screen.
- Clear the cache with `az afd endpoint purge` and content paths. Catalog events should start this, not people.

**Black Friday 20×:**

- load-test at 25× with Azure Load Testing;
- aim for a cache hit ratio of 90% or more on product pages;
- add App Service instances before the peak, not during it.

If the SSR tier is full, send the client-rendered frame instead of a 5xx error. A 5-minute-old price in cached HTML is fine, because the browser fetches the live price and checkout calculates the price again on the server.

**What great candidates add:**
- Clean cache keys (remove tracking parameters) and the `Set-Cookie` rule.
- Prerender costs build time. They estimate it, and use server rendering for the many rarely visited pages.
- On the server, a `@defer` block without `hydrate` triggers renders its placeholder. So it is a clean place for personal "recommended for you" content.

**Red flags:**
- "Server-render everything and let autoscale handle it."
- Caching personalised HTML.
- Locale or currency chosen by cookie behind a path-only cache key.

**Follow-up:** *A shopper in Paris sees prices in pounds from a page cached for a London shopper. How did that happen?*

**Answer:** The origin chose the market from a cookie or `Accept-Language`, but the cache key was only the path. So the first visitor's market was cached for everyone. Put the market and locale in the URL (`/fr-fr/p/...`), so the cache key is honest.

Adding the header to the cache key also works, but it splits the cache into many copies. Then purge the affected paths. Add a test that fetches the same product from two markets and compares currencies.

**Follow-up:** *Your SSR pages carry a CSP nonce, and they're cached at the edge for 5 minutes. Problem?*

**Answer:** Yes. A cached nonce (one-time code) is the same for every visitor for 5 minutes. It is then no longer a secret for each response, so it loses its purpose.

For cacheable HTML, use a hash-based CSP (security policy) for the inline scripts, or move inline scripts into files. The CLI's `autoCsp` option can create hashes; check its status in your version. Keep nonces for personal routes that are not cached. See Q52.

---

## Many teams, one product

### Q46. Nine frontend teams share one repo with 28-minute builds. Checkout wants daily releases, Catalog weekly. Monorepo or micro-frontends?

> **The idea:** Slow builds and team clashes are usually boundary and tool problems. Splitting releases is a separate choice with its own cost.

**Short answer:** Almost always start with a well-organised monorepo. Slow builds, merge conflicts and teams breaking each other are tool and boundary problems. Nx solves them: enforced library boundaries, building only what changed, and a shared build cache.

Add trunk-based development (small merges into one main branch) and feature flags, and every team can release daily.

Use micro-frontends (separately deployed app parts) only where you really need independent deployment across a team or technical border. Accept the runtime cost: shared libraries, different versions, duplicate code and harder end-to-end testing. Micro-frontends can also live inside the monorepo, so it is not only one or the other.

**Full answer:** Find the real problem before you choose a cure:

| Pain | Root cause | Fix without micro-frontends |
|---|---|---|
| 28-minute builds | Every PR builds and tests everything | `nx affected` plus remote caching: a Checkout PR builds Checkout's libraries and the app |
| Conflicts in `app.routes.ts` | One central routes file | Each domain exports its own routes; the app composes them with `loadChildren`; CODEOWNERS per folder |
| Checkout can't ship daily | A weekly train that waits for everyone | Daily train plus feature flags in App Configuration: **deploy isn't release** |
| Teams break each other | Deep imports, no boundaries | `@nx/enforce-module-boundaries` with `scope:` and `type:` tags |

```mermaid
flowchart TB
  Q1["Is the pain build time,<br/>conflicts or coupling?"] -->|"yes"| NX["Nx monorepo<br/>boundaries, affected, remote cache"]
  Q1 -->|"no, deploy independence"| Q2["Does a daily train with flags<br/>still block this team?"]
  Q2 -->|"no"| NX
  Q2 -->|"yes"| Q3["Is there an org or tech boundary?<br/>acquisition, vendor, own shell"]
  Q3 -->|"no"| NX
  Q3 -->|"yes"| MF["Micro-frontend for that slice<br/>Native Federation, same repo"]
  MF --> GOV["Platform contract<br/>shared deps, tokens, telemetry"]
```

```json
// eslint config excerpt — shape only
"@nx/enforce-module-boundaries": ["error", {
  "depConstraints": [
    { "sourceTag": "scope:checkout", "onlyDependOnLibsWithTags": ["scope:checkout", "scope:shared"] },
    { "sourceTag": "type:feature", "onlyDependOnLibsWithTags": ["type:ui", "type:data-access", "type:util"] },
    { "sourceTag": "type:ui", "onlyDependOnLibsWithTags": ["type:ui", "type:util"] }
  ]
}]
```

"So what would you *not* do?" asks the interviewer.

"I wouldn't split the app because the build is slow," says the candidate. "First I'd build only what changed, and measure again."

At QuickCart, the Storefront stays one app to deploy, because joining parts at runtime costs LCP on Radha's phone. The one real micro-frontend case is NorthStar's warehouse portal joining Admin ([Chapter 17](#ng-migration)). Manoj's result: the typical PR build went from 28 minutes to 7 ([Chapter 15](#ng-micro-frontends)).

**What great candidates add:**
- Conway's law (systems copy team structure), and a warning: micro-frontends do not fix unclear ownership; they make it permanent.
- "Deploy is not release": with flags, a daily release can carry unfinished work safely.

**Red flags:**
- "One micro-frontend per team" as the default.
- Micro-frontends because a famous company uses them.
- Mixing frameworks for fun.

**Follow-up:** *Today a Catalog bug blocks the daily release. Isn't that exactly why we need micro-frontends?*

**Answer:** First, the rule: no team may stop the release. A broken change is reverted on the main branch or switched off by its flag, and the release leaves on time. Second, measure.

If this happens every week, the problem is test quality (Q53), not architecture. Micro-frontends would move the same bug into production at runtime, where it is harder to catch.

**Follow-up:** *What can go wrong with remote caching?*

**Answer:** Three things:

- **Cache poisoning:** a developer's computer uploads a bad result. So only CI may write, and laptops only read.
- **Tasks with hidden inputs:** an environment variable or config file that is not listed as an input gives a wrong cache hit. So list `inputs` and `namedInputs` carefully.
- **Leaked secrets:** everyone who can read the cache can see what is in a cached output.

---

### Q47. With Native Federation, how do you manage shared dependencies and version skew between the Admin shell and its remotes?

> **The idea:** Separately released parts still run in one browser page. They must agree which libraries they share and which versions.

**Short answer:**

- Share framework packages (`@angular/*`, `rxjs`), the design system and the session and telemetry (monitoring data) libraries as **singletons**, so exactly one copy runs.
- Treat the shell's (main app's) versions as a platform contract that remotes build against.
- Native Federation chooses shared packages at runtime with an import map. If a remote's version range cannot be met, you get a second copy or a hard failure, depending on config.
- So stop version differences in CI. Load remotes through a runtime list (manifest), so one remote can roll back alone.
- Keep anything that needs a different Angular major apart, behind a Web Component or a route boundary.

**Full answer:**

```ts
// apps/admin-warehouse/federation.config.js — shape only: check the Native Federation docs
const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'warehouse',
  exposes: { './routes': './src/app/warehouse.routes.ts' },
  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },
  skip: ['rxjs/ajax', 'rxjs/fetch', 'rxjs/testing', 'rxjs/webSocket'],
});
```

The shell loads it lazily like any route: `loadChildren: () => loadRemoteModule('warehouse', './routes').then((m) => m.WAREHOUSE_ROUTES)`.

```mermaid
flowchart TB
  M["federation.manifest.json<br/>per environment"] --> SH["Admin shell<br/>Angular 22.3"]
  SH --> IM["Import map<br/>one copy per shared package"]
  IM --> NG["Angular, router, RxJS"]
  IM --> DS["QuickCart design system"]
  IM --> AUTH["Session and telemetry library"]
  SH -->|"loadRemoteModule"| R1["Orders remote"]
  SH -->|"loadRemoteModule"| R2["Warehouse remote"]
  R1 -.->|"resolves shared"| IM
  R2 -.->|"resolves shared"| IM
```

| Package | Share? | Why |
|---|---|---|
| `@angular/*`, `rxjs` | Singleton, strict | One runtime, one root injector, one change detection scheduler |
| Design system | Singleton | One look, one set of tokens, one download |
| Session, telemetry, feature flags | Singleton | Two copies means two root services: the [Chapter 4](#ng-di) badge bug, now across apps |
| A charting library used by one remote | Don't share | Let that remote own it |

**Version differences, by size:**
- **Minor or patch difference** (shell on 22.3, remote built on 22.1): the ranges usually give one copy. Still keep remotes on the same Renovate (update bot) schedule.
- **Major difference** (a remote still on v21): you cannot share a singleton across majors, and you should not run two Angular majors in one injector tree. Upgrade the remote, or show it for a while as a Web Component with its own copy. Give this setup an end date.
**CI checks:** every remote PR runs quick tests inside the production shell. Every shell PR runs against the production remotes. Remote URLs have versions (`/remotes/warehouse/1.42.0/remoteEntry.json`) and are never overwritten. So rolling back a remote means changing one manifest entry.

**What great candidates add:**
- A plan for when a remote does not load: a route-level message with a retry button, not a white screen.
- Security: a remote runs with full rights of your app. So load remotes only from your own servers, and list them in CSP.

**Red flags:**
- "Share everything" or "share nothing".
- Each remote picks its own Angular major.
- Overwriting remote files in place.

**Follow-up:** *The Orders remote shows a selection count of 0 while the shell shows 3. What happened?*

**Answer:** Two copies of the state library loaded, each with its own root service. Either it was not shared, or a version difference made the import map give the remote a second copy. Check it in the network panel (the library downloads twice).

Fix the sharing config. Add a protection: the library registers itself under a global key when it loads, and logs an error if it loads twice.

**Follow-up:** *A remote team wants v23 the day it ships, before the shell.*

**Answer:** They cannot share singletons across majors. The rule: the platform team upgrades the shell first, and remotes follow within an agreed time (Q58). The remote team can prepare on a branch against the release candidate (test version), so they are ready the day the shell moves.

---

### Q48. Design QuickCart's design system and accessibility programme for nine teams, with the European Accessibility Act in force.

> **The idea:** A design system gives teams the same building blocks. Accessibility needs checks, owners and deadlines, like security does.

**Short answer:**

- One design system, owned by a small platform team and open to contributions.
- **Design tokens** (named design values) are the single source of truth. They ship as CSS variables and map onto Angular Material's tokens.
- Accessible **behaviour** comes from Angular Aria and the CDK, with a thin QuickCart component library on top.
- Manage accessibility like security. Set a target standard: WCAG 2.2 AA. It covers the WCAG 2.1 AA level that the EU standard EN 301 549 currently refers to; confirm with legal. Add automatic checks in CI and manual audits of important user tasks. Add a champion in every team, and accessibility bugs with fix-time targets.

**Full answer:**

```mermaid
flowchart TB
  T["Design tokens<br/>colour, type, spacing, motion"] --> CSS["CSS custom properties<br/>light, dark, high contrast"]
  CSS --> MAT["Angular Material<br/>themed through its tokens"]
  ARIA["Angular Aria and CDK<br/>keyboard, focus, ARIA, overlays"] --> LIB["QuickCart UI library<br/>button, combobox, dialog"]
  MAT --> LIB
  CSS --> LIB
  LIB --> S["Storefront"]
  LIB --> A["Admin and remotes"]
```

**Tokens in three levels.** Reference tokens (`blue-600`) feed meaning tokens (`--qc-color-action`), which feed component tokens (`--qc-button-bg`). Feature code may only use meaning tokens. A style lint rule bans raw colour codes outside the design system library. Brand themes, dark mode and high contrast are token changes, not copies of components. For example, a partner wants green buttons. One token changes, and nobody copies a button.

**Behaviour, not only looks.** The custom dropdown that failed the year-3 audit ([Chapter 13](#ng-a11y-i18n)) is rebuilt on an Angular Aria pattern. Listbox, combobox, tabs and menus are among the patterns; check the Angular Aria docs for the current list.

Dialogs use the CDK `FocusTrap` (keeps focus inside). `LiveAnnouncer` reads cart updates aloud for screen readers. `FocusMonitor` controls the visible focus style.

**Governance:**
- **Definition of done** for every library component: keyboard map, ARIA notes, a component harness (test helper), an axe test (automatic accessibility test) and docs.
- **CI:** axe checks on every component example and every key page. The rule is "no new serious or critical problems".
- **Manual:** each release, screen-reader tests through search, product page, cart and checkout with NVDA, VoiceOver and TalkBack (on a cheap Android phone like Radha's).
- **People:** Simran leads, each team has a champion, and the accessibility statement has a working way to send feedback.

```ts
// e2e/a11y/checkout.spec.ts
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('checkout has no WCAG A or AA violations', async ({ page }) => {
  await page.goto('/checkout');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
```

**What great candidates add:**
- Automatic tools find only part of the problems (often quoted as between a third and a half), so manual testing is required.
- Focus handling when the route changes, `prefers-reduced-motion`, and logical CSS properties, so a right-to-left language later is not a rewrite.

**Red flags:**
- "We'll add ARIA at the end."
- "Lighthouse says 100, so we're accessible."
- Forking Angular Material to change a colour.

**Follow-up:** *Axe is green, but a blind customer reports they can't finish checkout.*

**Answer:** Axe cannot judge focus order, whether spoken messages make sense, or what happens when content redraws. A likely cause: applying a coupon redraws the summary and focus jumps to the top of the page.

Repeat it with a screen reader and fix the focus handling. Then add a keyboard-only Playwright test that tabs through checkout and checks where focus goes. Treat it as a high-severity bug: it harms customers and, in the EU, is a legal risk.

**Follow-up:** *How do you theme a white-label partner storefront without forking components?*

**Answer:** Change the meaning tokens for each brand with a class or attribute on the root element. CSS variables pass down, so no rebuild is needed. The token pipeline checks colour contrast for every brand in CI: at least 4.5:1 for normal text and 3:1 for large text and UI components, per WCAG.

---

### Q49. QuickCart launches in ten locales. Build-time or runtime i18n? Design the architecture.

> **The idea:** Split the text into three kinds: button and label text, product content and number or date formats. Each has a different owner.

**Short answer:** First split the problem.

- **UI strings** (button and label text) belong to engineering and change with releases.
- **Content** (product titles, descriptions) belongs to the catalog, changes daily and arrives from the API already translated.
- **Formats** (dates, numbers, currency) come from locale data.

For the Storefront, use build-time `@angular/localize`. It gives one optimised bundle per locale, with text put in directly and no lookup at runtime. Missing translations are found at build time. The locale is in the URL for search and caching.

For Admin, where staff want to change language without a reload, a runtime library such as Transloco is reasonable. Currency comes from the **market** (country), never from the locale.

**Full answer:**

| | `@angular/localize` (build time) | Runtime library (for example Transloco) |
|---|---|---|
| Output | One bundle per locale (`/de/`, `/fr/`, `/ja/`) | One bundle plus translation files |
| Runtime cost | None: strings are inlined | An extra request and a lookup per string |
| Switching language | Navigate to another locale URL | Instant, in place |
| Safety | Missing translations fail the build | Missing keys show up at runtime |
| Best fit at QuickCart | Storefront | Admin |

In `angular.json`, the `i18n` block lists the source locale and one translation file per locale. The build options add `"localize": true` and `"i18nMissingTranslation": "error"`, so a launched locale can never ship with a missing text.

The CLI compiles once and puts translations in per locale. All ten locales deploy together under one build id. Messages have fixed custom IDs, so fixing an English typo does not break ten translations:

```html
<!-- cart-summary.html -->
@let count = itemCount();
<h2 i18n="@@cart.title">Your cart</h2>
<p i18n="@@cart.count">{count, plural, =0 {Your cart is empty} =1 {One item} other {{{count}} items}}</p>
<p>{{ total() | currency: marketCurrency() }}</p>
```

```mermaid
flowchart LR
  DEV["Developers mark strings<br/>i18n and $localize"] --> EX["ng extract-i18n<br/>in CI"]
  EX --> TR["Translation vendor<br/>XLIFF per locale"]
  TR --> PR["Bot opens a PR<br/>with translated files"]
  PR --> B["Localised build<br/>ten locale bundles"]
  B --> SSR["SSR server<br/>serves the right locale"]
  CAT["Catalog API<br/>translated content"] --> SSR
```

**Locale is not market.** French in Switzerland pays in Swiss francs; French in Belgium pays in euros. Builds are per locale. Market rules (currency, tax, shipping) are runtime config. Always pass the currency code to `CurrencyPipe`, or provide `DEFAULT_CURRENCY_CODE` per market. So ten locales never become ten times five market builds.

**Quality:** a fake test locale (accented text, about 30–40% longer) runs through visual tests. It finds cut-off text before German does. Japanese pages get a smaller web font, so LCP does not suffer.

**What great candidates add:**
- Content versus UI text is a question of who owns it, not of technology.
- ICU plurals (a standard way to write plural forms) instead of joining strings, and `Intl.Collator` for sorting by language rules.

**Red flags:**
- Translating product content in the frontend.
- Deriving currency from the locale.
- Locale held in a cookie behind an edge cache (Q45).

**Follow-up:** *Marketing wants to fix a typo in the German checkout button without a deploy.*

**Answer:** With build-time i18n, text ships with code. If QuickCart releases daily, the fix goes out tomorrow. If marketing needs instant changes, that text is **content** and belongs in the CMS (content system), not in translation files. Decide this line once, in writing.

**Follow-up:** *A Japanese customer's order confirmation shows the delivery date a day off.*

**Answer:** A time zone bug. The date was formatted in the server's time zone (UTC), or built from a "midnight" value that crosses the date line. Store exact moments in UTC, and format them in the market's time zone on purpose (`DatePipe` accepts a time zone argument).

If server and browser format it differently, you will also get a hydration mismatch (Q44).

---

### Q50. Design the state architecture for nine teams. When do you use a service with signals, SignalStore or classic NgRx Store, and where does server state live?

> **The idea:** First sort the state by what it is. Much of it is a copy of server data and doesn't belong in a global store.

**Short answer:** Sort state into types before you choose a library.

- **Server state** (products, orders) is a copy of backend data. Read it with `httpResource` or `resource`, give it rules for reloading, and do not copy it into a global store.
- **URL state** (filters, page, sort) lives in the router.
- **Local UI state** stays in the component as signals.
- Only **shared client state** (cart, session, flags, a multi-step draft) needs a store.

Start with a service with signals. Use NgRx SignalStore when a feature store needs structure (entities, hooks, reusable features). Use classic NgRx Store only where a clear event log and many separate reactions to the same events are worth the extra code. Then write it down in an ADR (decision record) and enforce boundaries.

**Full answer:**

| State | QuickCart example | Home |
|---|---|---|
| Server, read | Product page, order history | `httpResource` with a `parse` schema |
| Server, live | Pankaj's live orders | SignalStore with entities, fed by a WebSocket |
| URL | Category filters, admin table page | Query parameters plus `withComponentInputBinding` |
| Local UI | Dropdown open, accordion | Component signals |
| Shared client, small | Cart count, session, flags | A root service with private writable signals |
| Feature workflow | Seller onboarding wizard | SignalStore provided on the route |
| Event-heavy and audited | Admin refund approvals | Classic NgRx Store and Effects, or SignalStore with the Events plugin (check its status) |

The same sorting as a decision path, asked in order:

```mermaid
flowchart TB
  s{"Who owns this state?"}
  s -->|"the backend"| srv{"Live updates?"}
  srv -->|"no"| res["httpResource<br/>with a parse schema"]
  srv -->|"yes"| ent["SignalStore with entities<br/>fed by a WebSocket"]
  s -->|"the user, and it must be shareable"| url["URL query parameters"]
  s -->|"one component"| local["Component signals"]
  s -->|"several features in the browser"| shared{"What shape is it?"}
  shared -->|"small and shared"| svc["Root service<br/>private writable signals"]
  shared -->|"a feature workflow"| route["SignalStore<br/>provided on the route"]
  shared -->|"event-heavy and audited"| ngrx["Classic NgRx Store and Effects"]
```

```ts
// cart-store.ts — the default: a service with signals
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly http = inject(HttpClient);
  private readonly items = signal<readonly CartItem[]>([]);

  readonly lines = this.items.asReadonly();
  readonly count = computed(() => this.items().reduce((n, i) => n + i.qty, 0));

  async add(productId: string, qty = 1): Promise<void> {
    const cart = await firstValueFrom(
      this.http.post<Cart>('/bff/cart/items', { productId, qty }),
    );
    this.items.set(cart.items); // the server's cart is the truth
  }
}
```

**Rules across teams:** each domain's state lives in a `data-access` library that offers a small facade (simple front: read-only signals and methods). Nx boundaries stop other teams from importing its inside parts. Teams share data through the URL, the server or events, not by injecting another team's store everywhere.

The cart is a platform store owned by Amit's Checkout team.

**What great candidates add:**
- Reloading after changes: `reload()` the resource, or an optimistic update (show first, confirm later) with rollback.
- Keeping the cart the same in all browser tabs with `BroadcastChannel`.
- Money needs more than frontend state. Anjali's double refund ([Chapter 6](#ng-rxjs)) is stopped by a disabled button **and** an idempotency key (no double action) that the server enforces.

**Red flags:**
- "NgRx for everything", or "never NgRx".
- One god store with 40 slices.
- Copying server data into a store and never invalidating it.

**Follow-up:** *The badge shows 2, the cart page 3 and the mini-cart 1, but now across the shell and two remotes.*

**Answer:** Usually two copies of `CartStore` (Q47). One shared singleton fixes this. Then all three views build from it with `computed`, every change replaces state with the server's cart, and other tabs stay in step with `BroadcastChannel`.

If a remote cannot share the instance, the server is the truth, and an event tells the others to fetch again.

**Follow-up:** *Why not use `httpResource` for the "Refund" call too?*

**Answer:** It is made for reads. It runs again when its params change and cancels the old request. A POST that fires again or is cancelled halfway is exactly the double-refund case. Changes go through `HttpClient` in a method, started by a clear user action, with an idempotency key.

---

## Quality, performance and security governance

### Q51. How do you govern performance budgets across nine teams, and measure real users' Core Web Vitals in Application Insights?

> **The idea:** Check speed in two places: before the code is merged, and on real users' devices afterwards.

"The average is fine," says the candidate.

"Is Radha average?" asks the interviewer.

She isn't, with her cheap phone and weak mobile data. An average hides her. That's why the charts here show the 75th percentile.

**Short answer:** Run two loops.

- The **lab loop** stops things from getting worse before merge: CLI bundle budgets, JavaScript budgets per route, and Lighthouse CI on preview environments.
- The **field loop** shows what real users feel. Send LCP, INP and CLS from Google's `web-vitals` library to Application Insights, with route template, device type and build id. Chart the 75th percentile per route against the "good" limits (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1).

Every route has an owner team. A broken budget works like an SLO error budget (agreed failure limit): it becomes that team's priority.

**Full answer:**

```ts
// web-vitals.ts
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';
import type { ApplicationInsights } from '@microsoft/applicationinsights-web';

export function reportWebVitals(ai: ApplicationInsights, route: () => string, buildId: string): void {
  const send = (m: Metric) =>
    ai.trackMetric(
      { name: m.name, average: m.value },
      { route: route(), rating: m.rating, buildId, navigationType: m.navigationType },
    );
  onLCP(send);
  onINP(send);
  onCLS(send);
}
```

Send the **route template** (`/p/:slug`), never the full URL. Full URLs create too many different values and can contain personal data. The library's attribution build tells you which element was the LCP and which action was slow. Add these as properties when you are searching for a cause.

The two loops, and how the field loop sends work back into the lab loop:

```mermaid
flowchart TB
  subgraph lab["Lab loop, before merge"]
    pr["Pull request"] --> bud["CLI bundle budgets<br/>per-route JavaScript budgets"]
    bud --> lh["Lighthouse CI<br/>on a preview environment"]
    lh -->|"within budget"| merge["Merge and release"]
  end
  subgraph field["Field loop, after release"]
    rum["web-vitals in real browsers"] --> ai["Application Insights<br/>route template, device, build id"]
    ai --> p75["p75 per route against<br/>the good thresholds"]
    p75 -->|"outside good for seven days"| team["The owning team fixes it<br/>in its next sprint"]
  end
  merge --> rum
  team --> pr
```

```text
customMetrics
| where name in ("LCP", "INP", "CLS") and timestamp > ago(7d)
| extend route = tostring(customDimensions.route), build = tostring(customDimensions.buildId)
| summarize p75 = percentile(value, 75), samples = count() by name, route, build
| order by name asc, p75 desc
```

**Rules that work with nine teams:**
- **Budgets only get smaller.** `angular.json` budgets (`initial`, `anyComponentStyle`) start at today's measured size and only shrink. CODEOWNERS puts `angular.json` under platform review, so raising a budget is a visible decision.
- **Owners per route.** Product pages belong to Catalog, checkout to Amit's team, the order board to Admin Orders.
- **Error budget rule.** If a route's p75 is outside "good" for seven days, its team's next sprint includes the fix. For example, product pages stay at an LCP of 2.9 s for a week. Then Catalog repairs that before it builds something new. Suresh's monthly review shows the chart.
- **Different apps, different priorities.** For the Storefront, LCP and CLS drive search ranking and sales. For Admin, INP is what Pankaj feels ten hours a day.

**What great candidates add:**
- Lab and field numbers differ for good reasons: one test device versus Radha. They split field data by country, device and connection.
- Only some browsers report some of these numbers (check web-vitals browser support), so field data is mostly from Chromium. Google's CrUX data (from real Chrome users) is the comparison for search.

**Red flags:**
- The Lighthouse score as the KPI.
- Averages instead of p75.
- One app-wide budget with no owner.

**Follow-up:** *Lab LCP is 1.8 s, but field p75 on product pages in APAC is 4.1 s. Who's right?*

**Answer:** Both. Split the field data.

- If TTFB (time to first byte) is high, check the Front Door cache hit ratio in APAC (Q45).
- If the data says the LCP element is the main image found late, check that it is marked `priority` with `NgOptimizedImage` and is not lazy-loaded.
- Fonts and Radha's slow 3G network add the rest.

Fix, then check each build with field data, not in the lab.

**Follow-up:** *INP p75 on Pankaj's order board is 380 ms. Walk me through finding the cause.*

**Answer:** The attribution data names the action and splits it into waiting time before processing, processing time and drawing time. Long processing points to the handler or change detection: record it in Angular DevTools. The usual causes are a `computed` over 5,000 rows (Q43), no virtual scroll, or sorting on the main thread.

Fix with entities, CDK virtual scrolling, and a Web Worker (background thread) for heavy sorts. Then watch the p75 for the next build.

---

### Q52. Design QuickCart's frontend security architecture: XSS, CSP, Trusted Types, token handling and the supply chain.

> **The idea:** Use several layers, so one mistake isn't enough for an attacker. Keep sign-in tokens out of the browser.

**Short answer:** Several layers of defence.

- Angular's built-in cleaning, with no `bypassSecurityTrust*` in feature code, is the first wall.
- A strict CSP (nonces or hashes, no `unsafe-inline`) plus Trusted Types (the browser refuses raw text in risky places). Then an XSS (script injection) that gets through still cannot run scripts.
- A **BFF** keeps sign-in tokens out of the browser. The browser holds only an HttpOnly, Secure, SameSite session cookie, and requests that change data carry an XSRF token (against forged requests).
- The supply chain (your libraries) is locked. Use lockfiles, `npm ci` and a private package feed. Wait before you use new releases. Turn install scripts off in CI, and allow no third-party script tags.
- CSP violation reports go into monitoring, so you see attacks and mistakes.

**Full answer:**

```mermaid
flowchart TB
  subgraph BROWSER["Browser"]
    SAN["Angular sanitisation<br/>no bypass in feature code"]
    CSP["Strict CSP<br/>nonces or hashes"]
    TT["Trusted Types<br/>Angular policies only"]
    CK["Session cookie only<br/>HttpOnly, Secure, SameSite"]
  end
  subgraph SERVER["Edge and server"]
    FD["Azure Front Door<br/>WAF, security headers"]
    BFF["BFF<br/>holds tokens, checks XSRF"]
    KV["Key Vault<br/>server secrets"]
  end
  CK --> FD
  FD --> BFF
  BFF --> KV
```

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-{per-response}';
  style-src 'self' 'nonce-{per-response}';
  img-src 'self' https://images.quickcart.example data:;
  connect-src 'self' https://*.in.applicationinsights.azure.com;
  frame-ancestors 'none'; base-uri 'self'; object-src 'none';
  require-trusted-types-for 'script';
  trusted-types angular angular#bundler;
```

Angular specifics:
- **Nonces.** The SSR server creates a new nonce for each response. It gives it to Angular (the `ngCspNonce` attribute or the `CSP_NONCE` token), so the styles that Angular adds carry it. Static apps, such as Admin on Static Web Apps, cannot create a nonce for each request. So they use a hash-based CSP set in the `staticwebapp.config.json` headers. The CLI's `autoCsp` option can calculate hashes; check its status. Check the exact Application Insights endpoints for your connection string.
- **Trusted Types.** The policy names above come from the angular.dev security guide; `angular#bundler` covers lazy chunk loading. Never allow `angular#unsafe-bypass` unless you still have bypass calls, which you should not.
- **Rollout.** Send `Content-Security-Policy-Report-Only` for two weeks, fix the problems, then enforce.

**Tokens and the BFF** ([gateways](#services-gateways), [secrets](#services-security)): any XSS can read tokens in `localStorage`. With an HttpOnly cookie, it cannot steal a long-lived token. Use `withXsrfConfiguration` for the second (double-submit) token.

Angular adds it only to requests that change data and use relative URLs. That is another reason to keep the BFF on the same origin. Three separate walls protect seller descriptions: Vivek's cleaner on the server, Angular's cleaner on output, and CSP ([Chapter 9](#ng-http)).

**Supply chain:**

- a private package feed that copies the public one (Azure Artifacts, for example), so you can block a version;
- a minimum age for releases in bot update PRs, because most bad versions are found within days;
- `--ignore-scripts` in CI, with an allowed list;
- an SBOM (list of all components) for each build.

Two public events show why. In 2024, a popular polyfill CDN domain got a new owner and served harmful code to sites that loaded it directly. In 2025, attackers tricked maintainers into giving up accounts, and self-spreading malware published bad versions of popular npm packages.

**What great candidates add:**
- The conflict between nonces and edge caching (Q45).
- No secrets in `environment.ts` or `TransferState`. Keep source maps private (Q54).
- A lint ban on `bypassSecurityTrust*` and on direct `innerHTML` writes through `ElementRef`.

**Red flags:**
- "Angular sanitises, so we're safe."
- Tokens in `localStorage` "because refresh is easier".
- `unsafe-inline` "temporarily", forever.

**Follow-up:** *A third-party chat widget needs `unsafe-inline` and `unsafe-eval`, and product wants it on checkout.*

**Answer:** Not on checkout or payment pages, where PayGate's card fields are. CSP can differ by route: the SSR server sets headers per path, and Static Web Apps routes can too. Put the widget on help pages, best in a sandboxed (isolated) iframe from a separate origin, after a security review of the vendor.

**Follow-up:** *With a BFF, is XSS still a problem?*

**Answer:** Yes. XSS cannot steal the token, but it can still send requests to your own server that carry the cookie: place orders, change the delivery address. The BFF limits theft and lifetime. CSP and Trusted Types limit what code can run. A second sign-in step and server-side checks protect the riskiest actions.

**Follow-up:** *A bot PR bumps a transitive dependency of the date picker; the diff is 2,000 lines of minified code. Approve?*

**Answer:** Nobody can review that change, so rely on your process:

- the release-age delay has passed;
- the package origin (provenance) checks out;
- there are no new install scripts;
- CI ran with scripts off.

The CSP `connect-src` allowed list is the safety net: code that tries to send data to an unknown domain is blocked and reported. Ship it to the canary first and watch the CSP reports.

---

### Q53. Design a testing strategy for nine teams. The E2E suite takes 70 minutes and is flaky. Fix it.

> **The idea:** Slow and unreliable tests lose people's trust. Move most checks to faster tests and treat flakiness as a bug.

**Short answer:** Move towards fast tests of real behaviour:

- many component and integration tests (Vitest, Angular Testing Library and component harnesses) that draw real templates and fake only the HTTP edge;
- contract checks between the frontend and the BFF;
- a small Playwright set of important user tasks, with owners.

Treat flakiness (a test that passes and fails randomly) as a measured bug. Track the flake rate per test. Put flaky tests aside with an owner and a deadline. Fix the real causes (shared data, timing, environment). Split the tests into parts (shards), so the required run takes under 15 minutes.

**Full answer:** The year-3 incident set the direction: 2,400 unit tests passed while the coupon field was broken, because they faked everything ([Chapter 14](#ng-testing)).

| Layer | Tools | Scope | Runs |
|---|---|---|---|
| Static | Strict TypeScript, ESLint, template type-checking | Everything | Every PR |
| Component and integration | Vitest, zoneless TestBed, Testing Library, harnesses, `HttpTestingController` | A feature with its real template and children | Affected projects |
| Contract | OpenAPI-generated types, schema `parse` in `httpResource`, consumer tests against the BFF | Frontend and BFF | PRs on either side |
| E2E | Playwright | 30–40 critical journeys, sharded | Every PR, under 15 min |
| Visual and accessibility | Playwright screenshots, axe | Design-system components and key pages | PR |

**Why the old tests were flaky**, and the fix for each cause:
1. **Shared data**: two tests used the same seller account. A setup step now creates new data for each test through a test-data API that Vivek's team owns.
2. **Timing**: `waitForTimeout(3000)` everywhere. Replaced with checks that wait for a condition.
3. **Environment**: a shared staging (test) site that other people deployed to during a run. Now every PR gets its own preview environment, and PayGate runs in test mode.
4. **Real bugs**: some "flakes" were real timing bugs, like the search race from [Chapter 6](#ng-rxjs). Retrying those hides product bugs.

```ts
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  fullyParallel: true,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['html'], ['junit', { outputFile: 'results/junit.xml' }]],
  use: { baseURL: process.env['BASE_URL'], trace: 'on-first-retry' },
  grepInvert: process.env['BLOCKING'] ? /@quarantine/ : undefined,
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'asha', use: { ...devices['Pixel 7'] } },
  ],
});
```

CI runs `npx playwright test --shard=1/6` on six machines. A test that fails and then passes on retry counts as **flaky** on the dashboard, not green. Tests set aside (tagged `@quarantine`) still run every night.

Each has an owner and a two-week limit; then it is fixed or deleted. Swati owns the framework and the dashboards; each team owns its tests. Result: 180 E2E tests became 38 user tasks plus component tests, and the required run went from 70 minutes to 12.

**What great candidates add:**
- Test ownership follows code ownership (CODEOWNERS).
- A flake-rate target (for example, under 1% of runs), reviewed like any other SLO.

**Red flags:**
- "Set retries to 3."
- "Delete the E2E suite."
- A 100% coverage target.

**Follow-up:** *How do you test payments end to end without charging cards?*

**Answer:** Most PRs fake the payment provider at the network level with `page.route`, which is fast and gives the same result every time. A nightly run uses PayGate's test mode with its published test cards in a preview environment.

Never production. And one test that Anjali insists on: double-click **Refund** and check that exactly one refund exists.

**Follow-up:** *A team mocks every service in its component tests. How do you change the habit, not just this test?*

**Answer:** Change the defaults. The team's code generator creates tests with Testing Library, real child components and `HttpTestingController`. Then faking only at the HTTP edge is the easiest way. Add it to the review checklist. Go through the coupon incident in a no-blame review, so people remember the reason.

---

### Q54. Design frontend observability for QuickCart: errors, source maps and correlation with backend traces.

> **The idea:** Join what happens in the browser to what happens on the server. One trace ID lets you follow a request.

**Short answer:**

- Treat the browser as the first step of every distributed trace (the path of one request).
- The Application Insights JavaScript SDK runs in W3C trace-context mode. So every API call has a `traceparent` header that the BFF and the ASP.NET Core services continue with OpenTelemetry.
- A custom `ErrorHandler` sends Angular errors with build id, route template and NG code.
- Hidden source maps (files that map built code back to source) go to private storage, so the portal can show readable stack traces.
- Personal data is removed, cookies wait for user consent, and alerts fire on the error rate per release, not on raw counts.

**Full answer:** The test case is Geeta's failed order, QC-20417. Without linked traces, three teams spend two hours guessing. With them, one operation id links her click, the BFF request, the Orders API and the PayGate adapter's 502 error.

```mermaid
sequenceDiagram
  participant B as Browser with App Insights SDK
  participant BFF as BFF on Container Apps
  participant API as Orders API
  participant AI as Application Insights
  B->>BFF: POST /bff/orders with traceparent
  BFF->>API: same trace id
  API-->>BFF: 502 from the PayGate adapter
  BFF-->>B: 502 with an error code
  B->>AI: exception and dependency, one operation id
  BFF->>AI: request and dependency spans
  API->>AI: spans and logs
```

```ts
// telemetry.ts — shape only: check the Application Insights JavaScript SDK docs
export function createTelemetry(cfg: RuntimeConfig): ApplicationInsights {
  const ai = new ApplicationInsights({
    config: {
      connectionString: cfg.appInsightsConnectionString,
      distributedTracingMode: DistributedTracingModes.W3C,
      enableCorsCorrelation: true,
      correlationHeaderDomains: ['api.quickcart.example'],
      enableAutoRouteTracking: false, // we track route templates ourselves
      disableCookiesUsage: !cfg.analyticsConsent,
    },
  });
  ai.loadAppInsights();
  ai.addTelemetryInitializer((item) => {
    item.tags = { ...item.tags, 'ai.application.ver': cfg.buildId };
  });
  return ai;
}
```

```ts
// telemetry-error-handler.ts
@Injectable()
export class TelemetryErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);

  handleError(error: unknown): void {
    const err = error instanceof Error ? error : new Error(String(error));
    const router = this.injector.get(Router); // lazy: avoids a DI cycle at startup
    this.injector.get(APP_INSIGHTS).trackException({
      exception: err,
      properties: { route: routeTemplate(router), ngCode: err.message.match(/NG0\d{3,4}/)?.[0] },
    });
    console.error(error);
  }
}
```

`routeTemplate` walks `router.routerState.snapshot.root` down its `firstChild` chain and joins each `routeConfig.path`, so you log `/orders/:id`, not a URL.

**Source maps.** Build with `"sourceMap": { "scripts": true, "hidden": true }`: the maps are created, but the bundle does not point to them. Upload them per build id to a private Blob Storage container. Link it to Application Insights' source map support, so the portal shows readable stacks. Never publish them.

**Alerting:** errors per 1,000 page views by `application_Version`, compared with the previous build. A new build with twice the old rate pages (alerts) Suresh's on-call engineer. Raw counts only follow the amount of traffic. For example, 50 errors in 10,000 page views are 5 per 1,000. On a busy day, 500 errors in 200,000 are only 2.5 per 1,000. The count is ten times higher, and the app is in better shape.

**What great candidates add:**
- Build id on every signal: telemetry, HTML, `version.json`.
- Filters for noise from browser extensions and harmless errors (a telemetry initializer can drop an item).
- Frontend SLOs, for example "99.5% of checkout attempts finish without a browser error". See [observability](#services-observability) for the backend side.

**Red flags:**
- Public source maps "for convenience".
- `console.log` as observability.
- Logging full URLs with emails or tokens in them.

**Follow-up:** *Correlation works locally, but in production the browser and API spans have different operation ids.*

**Answer:** The classic cause is CORS (browser rules for calls between sites). The API is on another origin, so the SDK only adds trace headers for domains that you list (`enableCorsCorrelation`, `correlationHeaderDomains`). **And** the API's CORS policy must allow `traceparent` and `tracestate` in `Access-Control-Allow-Headers`, or the browser fails the preflight (check request).

Also check that no Front Door rule removes the headers. A BFF on the same origin avoids the whole problem.

**Follow-up:** *Support wants to search browser telemetry by order number. Privacy?*

**Answer:** Keep personal data out of browser telemetry. The BFF already records the order number with the trace id on the server, under the server's data retention rules. Support searches there for QC-20417, then uses the operation id to find the browser telemetry. Names, emails and addresses never go into custom fields.

---

## Shipping, migrating and choosing

### Q55. Design zero-downtime frontend deployments. After every deploy, users with old tabs get chunk-load errors. Fix it for good.

> **The idea:** Old tabs keep running old code after a release. The server must still serve the files they ask for.

**Short answer:** A frontend deploy is a version-difference problem. Old HTML and JavaScript keep running in open tabs for hours, while the server has new files. So:

- give every file a hash and **keep old files for days** (only add, never delete on release);
- send HTML with `no-cache`;
- return a real 404, not `index.html`, for a missing chunk;
- catch failed lazy loads and reload at a safe moment;
- keep the BFF working with the previous frontend;
- deploy the SSR server with slots or revisions, so you can switch and roll back at once.

**Full answer:** Why it happens: Pankaj opens Admin at 09:00 on build 41. Manoj deploys build 42 at 14:00, and build 41's `chunk-*.js` files disappear. At 14:20 Pankaj clicks **Returns**.

The router imports a file that no longer exists, and he sees "Failed to fetch dynamically imported module". It is worse when the SPA fallback sends `index.html` with status 200 for the missing file. Then the browser reports a module with the wrong MIME type (file type), which is much harder to recognise.

```mermaid
flowchart LR
  CI["CI build 42<br/>hashed files and manifest"] --> BL["Azure Blob Storage<br/>add new files, keep old 30 days"]
  CI --> SLOT["App Service staging slot<br/>SSR server build 42"]
  SLOT -->|"warm up, smoke test, swap"| PROD["App Service production slot"]
  FD["Azure Front Door"] -->|"assets, immutable"| BL
  FD -->|"HTML, no-cache or short TTL"| PROD
  TAB["Old tab on build 41"] -->|"old chunk still there"| FD
```

```text
index.html and SSR HTML      Cache-Control: no-cache
main-*.js, chunk-*.js        Cache-Control: public, max-age=31536000, immutable
version.json                 Cache-Control: no-store
```

For Admin on Static Web Apps, exclude static files from the SPA fallback, so a missing chunk is an honest 404. Static Web Apps serves only the current deploy's files, so old chunks disappear there. So recovery in the browser is even more important.

```json
// staticwebapp.config.json — excerpt
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/*.{js,css,map}", "/assets/*", "/media/*"]
  }
}
```

Recovery in the browser, with protection against reload loops:

```ts
// app.config.ts — excerpt; check withNavigationErrorHandler in the router docs
provideRouter(
  routes,
  withNavigationErrorHandler((e) => {
    const isChunkError = /dynamically imported module|Importing a module script failed/i.test(
      String(e.error?.message ?? e.error),
    );
    if (!isChunkError || !isPlatformBrowser(inject(PLATFORM_ID))) return;
    if (sessionStorage.getItem('qc-reloaded-for') !== e.url) {
      sessionStorage.setItem('qc-reloaded-for', e.url);
      window.location.assign(e.url); // full load picks up the new build
    }
  }),
),
```

`@defer` blocks get an `@error` block with a "Reload" button. For tabs that stay open long, Admin checks `version.json` when the tab becomes visible. When a new build is out, the next page change does a full page load instead, unless a `canDeactivate` guard reports unsaved work.

The BFF adds new things first and removes old ones later (expand-and-contract), so builds 41 and 42 can both call it ([deployments](#services-deployments), [Chapter 16](#ng-azure-deploy)).

**What great candidates add:**
- How long to keep files = the longest likely tab age plus the HTML cache lifetime. A cleanup job reads old manifests (file lists).
- The chunk-load error rate per build as a sign of deploy health.

**Red flags:**
- "Tell users to hard-refresh."
- Turning off lazy loading.
- `no-cache` on every asset.
- Automatic reloads with no loop guard.

**Follow-up:** *You roll back from build 42 to 41. What breaks?*

**Answer:** Tabs on 42 still find their chunks, because deploys only add files. The risk is data. Build 42 may have written a new `localStorage` format, or the server may have data that 41 does not understand.

Use versions in browser storage with readers that accept differences. Use expand-and-contract on the server. Turn off 42's flags before you roll back.

**Follow-up:** *Pankaj is ten minutes into a 30-field returns form when a deploy lands. Your reload-on-navigate loses his work.*

**Answer:** It must not. Reload-on-navigate only happens when the route's `canDeactivate` guard says the form has no changes ([Chapter 7](#ng-routing)). Drafts are saved to `sessionStorage` as he types, and a banner says "New version ready: refresh when you're done". Never force a reload in the middle of a form.

---

### Q56. NorthStar's Angular 8 warehouse portal (NgModules, Karma, Protractor, TSLint, RxJS 6) must join QuickCart Admin. No feature freeze. Plan it.

> **The idea:** Replace the old app piece by piece while users see one product. Protect it with tests first.

**Short answer:** No big-bang rewrite, no freeze.

1. First put black-box Playwright tests (they test only what users see) around the old portal.
2. Put it behind the same domain, sign-in (through the BFF) and Front Door, so users already see one product.
3. Then strangle it (replace it piece by piece): move routes one at a time into QuickCart Admin, most valuable first. A Front Door path rule switches each route, and can switch it back.

The team rule: new features go in the new code; the old code only gets fixes. Track progress by the share of traffic on new routes, not by tickets closed.

"I'd write it new, in six months," says a candidate.

"And what does the warehouse have after three?" asks the interviewer.

With a rewrite, nothing. With one route at a time, people can already work in the first new pages.

**Full answer:** Spend two weeks checking everything with Arjun. Check the size (say 180 components, 40 routes, 12 NgModules) and test health (Karma at 20% coverage, Protractor broken). Check for dead libraries (a UI kit that stopped at Angular 8) and which routes the warehouses really use.

| Option | Pros | Cons |
|---|---|---|
| Upgrade in place, 8 to 22 | One app throughout | 14 `ng update` hops, several big ones; blocked by the dead UI kit; still a separate app at the end |
| **Strangle into Admin** | Every step ships; dead dependencies die with their routes; users get the new UX early | Two apps for months; navigation and session must be shared |
| Rewrite | None worth having | A second system that's never quite done |

```mermaid
flowchart LR
  U["Warehouse staff"] --> FD["Azure Front Door<br/>one domain, path rules"]
  FD -->|"migrated paths: picking, returns"| NEW["QuickCart Admin<br/>Angular 22"]
  FD -->|"all other warehouse paths"| OLD["NorthStar portal<br/>Angular 8, fixes only"]
  NEW --> BFF["Admin BFF<br/>one session cookie"]
  OLD --> BFF
```

The steps:
1. **Month 1: tests that record behaviour.** Black-box Playwright tests record how it behaves today. They survive the move and become each new route's acceptance tests. Protractor stops on day one.
2. **Month 1: one front door.** Same domain, single sign-on through the BFF cookie, and the old portal restyled with the design tokens' CSS, so it looks related.
3. **Months 2–8: route by route.** Start with returns (medium traffic, low risk), then picking (highest value). Each switch is one Front Door rule; rollback switches it back.
4. **Do not move tests for code that you will delete.** Karma runs on old code until it is gone. Moved code gets Vitest, ESLint and RxJS 7 habits (`firstValueFrom` instead of `toPromise`).
5. **Avoid two Angular runtimes on one page.** If an old widget must appear inside a new page, an iframe is the simplest way to keep them apart.
6. **Switch off** when old routes have under 2% of traffic for 30 days.

Feature requests are sorted against the plan. If the route has moved, build it in Admin. If not, small fixes go into the old app.

A big feature moves its route first, so the feature pays for the migration. Divya agrees a fixed share of time for migration (about 20% of capacity) in the Admin roadmap ([Chapter 17](#ng-migration)).

**What great candidates add:**
- Behaviour tests first, because they record knowledge that nobody wrote down.
- Angular 8 has had no support for years. Extra protections (WAF, strict CSP, BFF sign-in, internal access only) are written down and accepted by Meera until the portal is gone.

**Red flags:**
- "Rewrite it in six months."
- Running Angular 8 and 22 in the same page by default.
- A feature freeze as the opening move.

**Follow-up:** *Why not upgrade in place to v22 first and then merge?*

**Answer:** You would spend months making code current and then move it anyway. But decide with data: a two-day trial that upgrades 8 to 12 shows the real pain. If the code is healthy and well tested, upgrading in place can win. NorthStar's dead UI kit and weak tests point to strangling.

**Follow-up:** *Arjun is leaving in three months.*

**Answer:** Raise it with Meera as a risk on the day you hear. Pair with Arjun on the behaviour tests, which turn his knowledge into checks that run. Record walkthroughs and write short ADRs for the unusual business rules.

Move the areas that only he understands first. Keep him as a reviewer on migration PRs until he leaves.

---

### Q57. QuickCart is starting a B2B portal for business buyers: bulk orders, quotes and approvals. Angular or React?

> **The idea:** Choose from your people and what you already have, not from speed tests. Write down why.

**Short answer:** Decide from your organisation, not from speed tests; both can build it well. At QuickCart, Angular fits better:

- nine teams know it;
- the design system, sign-in, telemetry, Nx setup and test patterns already exist;
- a business app with many forms that lives long suits Angular's "everything included" style and yearly releases.

React would win in some cases. The programme is a separate organisation with React skills. Or it needs libraries that exist only for React. Or the job market strongly favours React. Record the choice as an ADR with weighted criteria and a date to look again.

**Full answer:**

| Criterion | Weight | Angular | React |
|---|---|---|---|
| Existing skills and assets | High | Design system, libraries, tooling all reusable | Rebuild the component library; only tokens carry over |
| Form-heavy workflows | High | Typed reactive forms, Signal Forms, DI, router, CDK in one box | Strong, but you choose and integrate form, state and routing libraries |
| Consistency across many teams | High | One CLI, one style guide, generators | Needs strong internal conventions |
| Hiring pool | Medium | Good | Larger in many markets; check yours |
| Rendering | Low here | SSR, incremental hydration, per-route modes | Server Components through frameworks such as Next.js |
| Upgrades | Medium | Yearly major, LTS windows, `ng update` migrations | Library by library |

"I'd take the faster one," says a candidate.

"Faster at what?" asks the interviewer. "These people fill in forms all day."

The portal needs sign-in, so search ranking matters less than easy forms. Seema's cost question has a clear answer. React means building the component library again (only the CSS variable tokens carry over). It means a second set of tools for Manoj's team, and less movement of people between teams.

The benefit is more people to hire from. Recommendation: Angular. Look again if the programme becomes a separate organisation.

**What would change my mind:** the portal has to sit inside partners' React apps. Then ship small widgets as Web Components, whatever the main framework is. Or hiring data shows that we cannot find Angular staff in a new region.

The recommendation and the conditions that would change it, as one decision:

```mermaid
flowchart TB
  start["B2B portal for business buyers"] --> q1{"A separate organisation with React skills,<br/>React-only ecosystem needs, or hiring data<br/>that says we cannot staff Angular?"}
  q1 -->|"any of these"| react["React"]
  q1 -->|"none"| ng["Angular<br/>reuse design system, auth, telemetry, Nx"]
  react --> q4{"Must it embed inside<br/>partner React apps?"}
  ng --> q4
  q4 -->|"yes"| wc["Ship embeddable widgets<br/>as Web Components"]
  q4 -->|"no"| adr["ADR with weighted criteria<br/>and a revisit date"]
  wc --> adr
```

**What great candidates add:**
- An honest view of React's strengths, not loyalty to one side.
- A trial with a fixed time limit: build the hardest screen (the quote approval grid) both ways and score it against agreed criteria.

**Red flags:**
- "Angular is for enterprises, React is for startups."
- Deciding from benchmark charts.
- "Let each team choose."

**Follow-up:** *The new portal lead, hired from outside, knows only React and says Angular is "too heavy".*

**Answer:** Ask what "heavy" means. If it is bundle size, measure a real screen with standalone components, zoneless, lazy routes and `@defer`. If it is new ideas to learn, signals have replaced most of the RxJS that a newcomer used to need.

Offer the trial, pair them with Pooja, and let the ADR decide, not job title or loud voices.

**Follow-up:** *Could we use React for the portal and Angular everywhere else, joined by micro-frontends?*

**Answer:** Technically yes, with Web Components or separate routes. But you pay twice. You get two component libraries (or one Web Component library with its own form and SSR problems). You get two sets of tools, two kinds of hiring and two sets of on-call knowledge.

The user experience also slowly differs. Do it only if team boundaries already justify it.

---

### Q58. Angular now ships one major a year, and v20 just left LTS. Design upgrade governance for nine teams.

> **The idea:** An upgrade is regular work, not a surprise. Give it an owner, a calendar and a rule for supported versions.

**Short answer:** Make upgrades a platform team job on a calendar, not a task that each team plans alone. The policy:

- production is always on a supported major;
- the platform team moves the monorepo to each new major within an agreed time, with `ng update` and Angular's migrations, while teams keep shipping;
- minor and patch updates arrive weekly through an update bot;
- deprecated code is removed during the year, so the major upgrade is small;
- blocking libraries (NgRx, Material, Native Federation, libraries like CarouselKit) are tracked months early.

Anything without support, such as v20 since 28 November 2026, is a recorded risk with an owner and a date.

**Full answer:** The facts to plan with:

| Version | Status in December 2026 |
|---|---|
| v20 | Out of support since 28 November 2026 |
| v21 | LTS until about June 2027 |
| v22 (22.0.0 on 3 June 2026; 22.3.0 on 18 November 2026) | Active until about June 2027, then LTS until about June 2028 |
| v23 | Planned for around June 2027 |

From v22, Angular releases one major every 12 months with four to six minors. Each major gets 12 months of active support and 12 months of LTS (long-term support). So there are fewer breaking changes to plan for, and each major may carry more change. That means you need a proper process ([Chapter 17](#ng-migration)).

**The policy, as an ADR:**
1. **Lowest allowed version.** No production app on a major without support. Exceptions need Meera's approval, extra protections and an end date.
2. **Major window.** The monorepo moves within one quarter of a new major, after the first patch releases, and well before the Black Friday change freeze.
3. **Minors and patches.** Weekly grouped bot PRs with a short delay after release, merged when CI is green.
4. **Deprecations during the year.** `@typescript-eslint/no-deprecated` marks uses. The platform team runs Angular's migrations for everyone (control flow, `inject()`, signal inputs and others; check `ng generate @angular/core:` for the current list). Then the major upgrade is mostly mechanical.
5. **Next-version CI.** From the release candidate (test version), a nightly job builds and tests the monorepo against the next major. So blockers appear before release day.
6. **Compatibility table.** NgRx 22 needs Angular 22. Material and the CDK move together. Native Federation majors follow Angular's. Each third-party library has an owner and a replacement plan if it stops.
7. **Remotes follow the shell** within an agreed number of weeks (Q47).

```bash
# the yearly major, run by the platform crew on a short-lived branch
ng update @angular/core@23 @angular/cli@23
ng update @angular/material@23
npx nx affected -t lint test build e2e
```

Measure it: days behind the latest major, apps on a supported version (target 100%), uses of deprecated APIs, and person-days for each upgrade.

**What great candidates add:**
- `ng update` moves one major at a time. So falling two majors behind more than doubles the work. For example, an app on v20 goes to v21 first and then to v22, with a full round of tests each time.
- The upgrade is planned around the business calendar: finished before the peak freeze, never during it.

**Red flags:**
- "Each team upgrades when it's ready."
- "We'll skip a version to save time."
- Upgrading production on day one of a `.0` with no soak in CI.

**Follow-up:** *An acquired app is still on v20. Its team says upgrading isn't worth it because the app will be strangled within six months.*

**Answer:** It has no support today, so no security fixes. Check how exposed it is. If it is internal and behind the BFF, with WAF, strict CSP and dependency scanning, a written risk acceptance from Meera with an end date may be fine.

If it is public, it is not fine: upgrade at least to a supported major, or strangle it faster. Some vendors sell extra support for old Angular versions; consider that only if the dates really cannot move.

**Follow-up:** *v23 breaks 30% of your E2E tests in the release-candidate run. Black Friday is five months after release. Upgrade now or after the peak?*

**Answer:** There is no hurry: v22 stays in active support until about June 2027 and in LTS until about June 2028. The broken tests tell you the cost, not a deadline. Try the fixes now.

Then plan the upgrade so it lands well before the peak freeze. If it cannot land by then, it waits until after Black Friday. Never let the upgrade and the peak happen at the same time.

---

## How to practise this page

"I've read all 18 answers, and I knew every one," says a candidate.

"Then close the page and explain Q44 to me," says a friend.

That's the difference between knowing an answer again and giving it. So practise aloud:

- **One question a day.** Answer out loud in five minutes using the answer order. Then try every follow-up before you read the model answer.
- **Draw the diagram.** If you cannot draw the hydration sequence or the strangler routing from memory, you cannot explain it under pressure.
- **Say a number.** Every answer should end with the number that proves it worked.
- Then go on to [live coding, debugging and frontend system design](#ng-interview-practical).

| Questions | Go deeper in |
|---|---|
| Q41–Q43 | [Chapter 5](#ng-signals), [Chapter 11](#ng-change-detection) |
| Q44–Q45 | [Chapter 12](#ng-ssr), [Chapter 16](#ng-azure-deploy) |
| Q46–Q47 | [Chapter 15](#ng-micro-frontends) |
| Q48–Q49 | [Chapter 13](#ng-a11y-i18n) |
| Q50 | [Chapter 10](#ng-state) |
| Q51–Q54 | [Chapter 12](#ng-ssr), [Chapter 9](#ng-http), [Chapter 14](#ng-testing), [observability](#services-observability) |
| Q55–Q58 | [Chapter 16](#ng-azure-deploy), [Chapter 17](#ng-migration), [deployments](#services-deployments) |

## Summary

- Say the decision, its cost and the number that proves it worked.
- Prefer small steps you can undo to a single big change.
- Fix boundaries and tooling before splitting the app.
- Give speed, security, accessibility and upgrades a clear owner.

## Next steps

- [Interview bank · Live coding, debugging and frontend system design](#ng-interview-practical)
- [Chapter 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends)
- [Chapter 17 · Migrating a legacy Angular app](#ng-migration)

## Sources

- angular.dev guides: *Zoneless* (https://angular.dev/guide/zoneless), *Signals* (https://angular.dev/guide/signals), *Hydration* (https://angular.dev/guide/hydration). *Incremental hydration* (https://angular.dev/guide/incremental-hydration), *Server-side and hybrid rendering* (https://angular.dev/guide/ssr). *Internationalization* (https://angular.dev/guide/i18n), *Security* (https://angular.dev/best-practices/security). *Releases and versioning* (https://angular.dev/reference/releases) and the *Update guide* (https://angular.dev/update-guide). Also the *Error reference*, *Angular Aria* and the *CDK* (https://angular.dev).
- The Angular blog: https://blog.angular.dev
- NgRx docs, SignalStore and Store: https://ngrx.io
- Native Federation docs: the `@angular-architects/native-federation` package (https://www.npmjs.com/package/@angular-architects/native-federation)
- Nx docs: module boundaries, affected commands and caching (https://nx.dev)
- web.dev: *Web Vitals* (https://web.dev/articles/vitals); the `web-vitals` library (https://github.com/GoogleChrome/web-vitals)
- MDN: *Content Security Policy* and the *Trusted Types API* (https://developer.mozilla.org)
- W3C: *WCAG 2.2* (https://www.w3.org/TR/WCAG22/) and the *WAI-ARIA Authoring Practices Guide* (https://www.w3.org/WAI/ARIA/apg/)
- European Commission: the *European Accessibility Act*, and the harmonised standard EN 301 549 (check the current version with your legal team)
- Playwright docs: retries, sharding, tags and traces (https://playwright.dev); axe-core (https://github.com/dequelabs/axe-core)
- OWASP Cheat Sheet Series: XSS prevention and CSP (https://cheatsheetseries.owasp.org)
- Microsoft Learn (https://learn.microsoft.com/azure/): Azure Front Door caching and rules engine. Application Insights JavaScript SDK and source map support. Azure Static Web Apps configuration; App Service deployment slots; Container Apps revisions. Azure App Configuration feature flags; Azure Load Testing.
