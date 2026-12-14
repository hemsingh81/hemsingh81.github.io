---
title: Interview bank · Tier 3, principal and architect
track: Angular
date: 2026-12-01
summary: Eighteen principal and architect Angular questions, from change detection internals and a zoneless migration to micro-frontends, security, observability and upgrade governance, each with a QuickCart answer, red flags and hard interviewer follow-ups.
---

## In short

This is the deep end of the Angular interview bank: **Q41–Q58**. [Tier 1](#ng-interview-tier1) checked that you know the framework. [Tier 2](#ng-interview-tier2) checked that you can use signals, RxJS, forms and the performance tools under pressure. Tier 3 asks a different question: **can you be trusted with the frontend of a whole company?** That means nine teams, two apps, ten locales, a Black Friday peak and an Angular major every year that nobody gets to skip.

Every answer is set in QuickCart's year 4. QuickCart Storefront is public, server-rendered and mobile-heavy. QuickCart Admin is internal, with big tables, big forms and live dashboards. Behind both sits an ASP.NET Core BFF on Azure, and the customers are in the EU, the US and APAC. If you haven't met the cast yet, start with [the QuickCart frontend story](#ng-story).

## How principal-level answers differ

At this level, **knowing how Angular works is the entry ticket, not the answer**. The real test is whether you can make a good call when nine teams disagree, the migration can't stop feature work, and the CFO wants to know what the business gets.

Naina Oberoi, QuickCart's CTO, said it plainly when she hired her first principal frontend architect: *"A senior developer tells me how the component works. A principal tells me what it costs nine teams to adopt it, how we get there without a freeze, and which number on the dashboard proves it worked."*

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

Use this arc for every question on this page. It works for a 5-minute answer and for a 45-minute design round.

```mermaid
flowchart LR
  A["1 · Frame<br/>who is affected, what good looks like"] --> B["2 · Mechanism<br/>how Angular really does it"]
  B --> C["3 · Options<br/>trade-offs at QuickCart's numbers"]
  C --> D["4 · Recommend<br/>and what would change your mind"]
  D --> E["5 · Rollout<br/>reversible steps, no freeze"]
  E --> F["6 · Governance<br/>defaults, lint, owners"]
  F --> G["7 · Proof<br/>the metric that shows it worked"]
```

> **Aha!** Steps 5–7 are where principal candidates separate themselves. Anyone can draw the end state. The job is getting nine teams there while QuickCart keeps selling, and proving it with a number.

Every question below has a **Short answer** (what you'd say in the first 30 seconds), a **Full answer**, **What great candidates add**, **Red flags**, and two or three **follow-ups** that test the edge cases. Answer each follow-up out loud before you read the model answer.

---

## Change detection and reactivity internals

### Q41. Walk me through Angular change detection end to end, from the Zone.js era to zoneless. Then tell me how you'd land the v22 OnPush default across nine teams.

**Short answer:** Change detection answers two separate questions. **When** should Angular check? Zone.js guessed, by patching every async API. Zoneless waits for explicit notifications: signals read in templates, template and host listeners, `markForCheck()`, `ComponentRef.setInput` and the `AsyncPipe`. **What** should it check? Eager (the old Default) checks every component. OnPush skips clean subtrees. Signals let Angular refresh only the views that read a changed signal. In v22, components that don't set `changeDetection` are OnPush, and `ng update` pins existing components to `ChangeDetectionStrategy.Eager`, so nothing changes on day one. Landing it is a tracked march from Eager to OnPush, with compiled third-party libraries as the main risk.

**Full answer:**

Split "when" from "what" and the whole history makes sense:

| Era | When does a check run? | What gets checked? | What it cost QuickCart |
|---|---|---|---|
| **Zone.js + Default** | After any patched async task (click, timer, XHR, promise) once the microtask queue is empty | The whole tree, top-down, every binding compared | Gopal's 300-widget order board: every mouse move checked 300 widgets. INP was about 600 ms ([Chapter 5](#ng-signals)) |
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

**What exactly changed in v22.** Components that don't declare a strategy are now OnPush. The old check-always behaviour still exists, but you opt into it explicitly with `ChangeDetectionStrategy.Eager`. `ng update` adds `Eager` to existing components, so behaviour doesn't change. Compiled third-party library code isn't migrated, so a library component that silently relied on the old default can stop updating. That's exactly what happened to CarouselKit on Black Friday year 3 ([Chapter 11](#ng-change-detection)).

**Landing it with nine teams.** This is an organisational problem wearing a technical costume:

1. **One page, not forty.** A short RFC: what changed, why it matters (INP on Asha's budget phone, CPU on Gopal's warehouse PC), and what each team must do on day one. Answer: nothing.
2. **Day 0: run `ng update` across the monorepo** as its own release. It adds `Eager` everywhere, so behaviour doesn't move.
3. **Make the debt visible.** CI counts `Eager` components per team on a dashboard. The goal is a falling line, not zero by Friday.
4. **New code gets the right default for free.** A lint rule only flags a *new* `Eager` without a justification comment.
5. **Inventory third-party components.** Mount each in an OnPush host and click through it. Find the CarouselKit before Black Friday does.
6. **Teach three rules and support them:** don't mutate inputs, keep state in signals, and when something outside Angular changes state, write to a signal. Back it with office hours and the Angular CLI MCP server's `onpush_zoneless_migration` tool.

A typical conversion (the old version had `@Input() product!: Product` and `changeDetection: ChangeDetectionStrategy.Eager` added by `ng update`):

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
- They separate "when" from "what" in the first minute, and explain why OnPush plus signals is exactly the shape zoneless needs (Q42).
- They treat the `Eager` count as a **tracked metric with an owner**, not a lint error that blocks nine teams overnight.

**Red flags:**
- "OnPush means the component only updates when its inputs change." Events inside it, signals, the `AsyncPipe` and `markForCheck()` all count.
- Claiming v22 removed the check-always mode, or that `ng update` converts everything to OnPush.
- Flipping 500 components in one pull request.
- Sprinkling `detectChanges()` to make OnPush bugs go away.

**Follow-up:** *A team says "OnPush broke our list: we push an item into the array input and nothing renders." What do you tell them?*

**Answer:** OnPush compares input references. `items.push(x)` keeps the same array, so Angular correctly sees "no change". Fix the data flow, not the strategy: produce a new array (`[...items, x]`) or keep the list in a signal and update it immutably. Warn them about the same bug in a new costume: `items.update(a => { a.push(x); return a; })` returns the same reference, and a signal's default equality (`Object.is`) also says "unchanged". `markForCheck()` would hide the symptom here, but the next `computed` downstream would still be wrong.

**Follow-up:** *CarouselKit is compiled, unmaintained, and stops updating under the new default. Black Friday is in three weeks.*

**Answer:** Contain it, then replace it. Check for a vendor release that declares its strategy. If there isn't one, feed it new object references so OnPush notices. If its internal autoplay timer mutates its own state, that won't help, so patch the package to declare `Eager`: ugly, but pinned, tested and reversible. Add a Playwright test that asserts the slide actually advances. After the peak, replace it with a small carousel built on the CDK and the design system, and write the decision down so nobody "upgrades" the patch away.

---

### Q42. Design a zoneless migration plan for QuickCart Admin: 500 components, nine teams, no feature freeze.

**Short answer:** Zoneless is an app-wide switch, but the readiness work is per component. So do the per-component work first, while still on Zone.js: make components OnPush-compatible and signal-driven, and remove everything that relied on Zone.js side effects (`NgZone.onStable`, timer-driven field updates, third-party callbacks, reactive forms updated from outside). Then run tests and CI zoneless, canary the zoneless build with one fulfilment centre, flip production in one small revertable commit, and delete zone.js from the polyfills. Baseline INP, long tasks, errors and bundle size first, so you can prove the result.

**Full answer:**

The key insight is that **OnPush plus signals code works in both worlds**. Every pull request in the middle phase is shippable on Zone.js today and ready for zoneless tomorrow. That's how you avoid a freeze.

```mermaid
flowchart LR
  P0["Phase 0<br/>baseline INP, errors, bundle"] --> P1["Phase 1<br/>inventory Zone.js dependencies"]
  P1 --> P2["Phase 2<br/>OnPush and signals per team<br/>still on Zone.js"]
  P2 --> P3["Phase 3<br/>zoneless tests and CI"]
  P3 --> P4["Phase 4<br/>canary in one fulfilment centre"]
  P4 --> P5["Phase 5<br/>flip, remove zone.js"]
  P4 -.->|"regression found"| P2
```

**Phase 0, baseline (week 1).** p75 INP per Admin route, long tasks, client error rate, initial bundle size. Gopal's order board is the flagship screen; everyone should know its number.

**Phase 1, inventory (weeks 1–2).** An automated scan produces a heat map per team ("Orders: 61 components, 14 `Eager`, 9 `NgZone` usages, 2 third-party grids"). It looks for `NgZone.onStable`/`onMicrotaskEmpty`/`isStable`, components still on `Eager`, timers and library callbacks that assign to plain fields, reactive forms `setValue`/`patchValue` called outside template events, and `fakeAsync` tests.

**Phase 2, convert per team (weeks 2–10, in parallel).** Each team works through its list inside normal sprints, with an agreed capacity (say 15%). A typical change replaces `this.zone.onStable.pipe(take(1)).subscribe(...)`:

```ts
// order-grid.ts — after: runs once after the next render, in the write phase
private readonly grid = viewChild.required(DataGrid);

constructor() {
  afterNextRender({ write: () => this.grid().autosizeColumns() });
}
```

**Phase 3, zoneless in CI (from week 6).** TestBed is zoneless by default in v22, so move `fakeAsync` tests to `await fixture.whenStable()`. Run the Playwright suite against a zoneless build of Admin. In development, turn on the exhaustive no-changes check (`provideCheckNoChangesConfig` in recent versions; check the zoneless guide for your version) to catch bindings that changed without notifying Angular.

**Phase 4, canary (two weeks).** Admin is internal, so it's a perfect canary: deploy the zoneless build to a separate Static Web Apps environment and let Gopal's fulfilment centre use it for real shifts while you watch errors and INP.

**Phase 5, flip.** The production change is one small commit: swap `provideZoneChangeDetection()` for `provideZonelessChangeDetection()` and remove zone.js from the polyfills. Rollback is redeploying the previous artefact, which takes minutes.

The breakages you'll actually meet: data assigned to plain fields in library callbacks (write to a signal instead), `onStable` code that never runs (`afterNextRender`), a validation message that doesn't appear after a WebSocket `patchValue` (reactive forms don't schedule change detection by themselves), and SSR that finishes before its data arrives (register the work with `PendingTasks` or `pendingUntilEvent()`).

**What great candidates add:**
- Phase 2 delivers value even if the flip slips: OnPush and signals cut INP on Zone.js too.
- They use the internal app as the canary and the public Storefront second.

**Red flags:**
- "Remove zone.js and fix whatever breaks."
- Planning zoneless per route. It's a bootstrap-level setting for the whole application.
- Fixing every symptom with `detectChanges()`.
- No baseline, so no proof.

**Follow-up:** *Why not load zone.js conditionally at runtime behind a feature flag, so rollback is instant?*

**Answer:** Because of async/await. Zone.js can't track native `async`/`await`, so the Angular CLI downlevels async/await only when zone.js is in the polyfills. If you strip zone.js from the build and import it at runtime, the "zone mode" you roll back to silently misses every update after an `await`. Your rollback would be a different, subtly broken app. Two honest options: keep the flip as one revertable commit and redeploy the previous artefact, or build two complete variants from the same commit and route a canary group to one.

**Follow-up:** *Hema, the CFO, asks what the business gets for ten weeks of work across nine teams.*

**Answer:** Put it in her terms. "Most of this work is required anyway, because v22 made OnPush the default; zoneless is the last 10% on top. The order board's p75 INP should drop from about 380 ms to under 200 ms, which is the threshold Google calls 'good'. Warehouse PCs do less work per click. Error reports become readable, so incidents close faster. And we won't be carrying a dependency the framework has moved away from into the v23 upgrade." Then promise a before-and-after chart, and deliver it.

---

### Q43. Explain the signal reactive graph: push and pull, glitch-freedom and laziness. Where can signals still bite you in production?

**Short answer:** Signals form a graph of producers (signals) and consumers (`computed`, effects and templates). A write **pushes** only a cheap "you may be stale" notification and bumps a version; nothing recomputes yet. Values are **pulled** on read: a `computed` recomputes only if a dependency's version really changed, and an equal result stops propagation. Because recomputation happens on read, after the writes, no consumer sees a half-updated mix (glitch-free), and a `computed` nobody reads never runs (lazy). Signals still bite through mutation, effects used to copy state, reads after `await`, and huge `computed`s over big lists.

**Full answer:**

Take QuickCart's cart, which is a classic "diamond":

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

Step by step, when Yash's "add to cart" handler calls `items.set(newItems)`:

1. **Push.** `items` bumps its version from 7 to 8 and notifies its live consumers that they *might* be stale. The cart-summary view is marked for refresh. No arithmetic happens.
2. **Pull.** When the view refreshes, it reads `total()`. `total` asks its dependencies whether their versions changed. `subtotal` recomputes (45 becomes 60), so `shipping` recomputes (4.99 becomes 0), and `total` recomputes **once**: 60.
3. **Equality cut-off.** If `subtotal` had recomputed to the same value, its version wouldn't change, and `shipping` and `total` would skip their work entirely.

An eager push system such as `combineLatest` could briefly emit 64.99 (new subtotal plus old shipping) before settling on 60. That's a **glitch**: cosmetic on screen, a bug if it triggers an API call.

**Laziness and liveness.** A `computed` that nobody reads never runs, so an expensive derivation on a hidden admin tab costs nothing. Conceptually, Angular only links *live* consumers (templates and effects) into the producers' notification lists. A `computed` read from plain code just re-validates versions when it's read. That's why a forgotten `computed` doesn't leak the way a forgotten subscription does ([Chapter 5](#ng-signals)).

**Where signals still bite:**

| Bite | What happens | Fix |
|---|---|---|
| **In-place mutation** | `update(list => { list.push(x); return list; })` returns the same reference, so equality says "unchanged" | New references, or an entity store |
| **Effects that copy state** | `effect(() => total.set(a() + b()))` adds a stale window, extra scheduling and possible loops | `computed`, or `linkedSignal` if it must be writable |
| **Dynamic dependencies** | `computed(() => showVat() ? net() * vat() : net())` doesn't track `vat` while `showVat` is false: correct, but confusing to debug | Remember dependencies are re-collected on every run |
| **Reads after `await`** | Tracking is synchronous, so reads after an `await` aren't tracked | Read before the first `await`, or use `resource` |
| **One giant `computed`** | One order changes and a `computed` re-reduces all 5,000 | Normalised entities, incremental totals |

**What great candidates add:**
- Signals are for **state**; RxJS is for **events over time** (debounce, cancellation, WebSockets). They use `toSignal` and `rxResource` at the seam ([Chapter 6](#ng-rxjs)).
- They know `untracked()`, and they know that calling a signal in a template is fine while calling a plain method that does heavy work is not.

**Red flags:**
- "Signals are just `BehaviorSubject`s with nicer syntax."
- "Effects are how you keep two signals in sync."
- Believing every `computed` reruns on every write.

**Follow-up:** *Gopal's order board holds 5,000 live orders. Each WebSocket message updates one order, and the totals `computed` is now slow. Redesign it.*

**Answer:** Three changes. First, **normalise**: an entity store (SignalStore `withEntities`, or an `id → order` map) so one message replaces one entity, not the whole array. Second, **make totals incremental**: the method that applies a message adjusts running totals by the difference between the old and new order, instead of re-reducing 5,000 rows. Third, **batch**: buffer WebSocket messages and apply them once per animation frame, so 40 messages become one write and one refresh. Add CDK virtual scrolling so only the \~30 visible rows render. Then measure INP again (Q51).

**Follow-up:** *If the graph is glitch-free, can an effect that calls an API still misbehave?*

**Answer:** Yes. Glitch-freedom is about values read synchronously in one pass. The effect itself runs later, and async work doesn't get cancellation for free. Two quick writes cause two effect runs and two requests, and the responses can arrive in the wrong order: the "head" versus "headphones" race from [Chapter 6](#ng-rxjs). Use `resource` or `httpResource`, which abort the previous request through the `abortSignal`, or RxJS `switchMap`. For mutations, don't use an effect at all; call a method on an explicit user action.

---

## Server rendering and the edge

### Q44. Explain SSR, hydration and incremental hydration internals. Product pages throw hydration mismatches in 2% of sessions. How do you debug that at scale?

**Short answer:** SSR renders HTML on the server so crawlers and Asha see content before any JavaScript runs. Hydration lets the browser app **adopt** that DOM instead of rebuilding it: Angular walks the server DOM using markers the server wrote and attaches components and listeners. Incremental hydration (on by default in v22) leaves `@defer` blocks with `hydrate` triggers as inert server HTML until the trigger fires, and event replay records early clicks and replays them once the block is live. At scale: capture NG05xx errors with route, build and browser, group them, and reproduce with the exact HTML the user received.

**Full answer:**

```mermaid
sequenceDiagram
  participant A as Asha's phone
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

What happens under the hood:

1. **Server.** Angular renders the route and waits until the app is stable, meaning no pending tasks (`HttpClient` registers its requests for you). It then serialises the DOM, hydration annotations (including comment nodes that mark where `@if` and `@for` blocks start and end) and `TransferState`, which carries HTTP responses so the client doesn't fetch them again.
2. **Client.** With `provideClientHydration()`, bootstrap **claims** existing nodes in order instead of creating new ones, using the annotations to know how many nodes each view owns.
3. **Incremental.** For `@defer (hydrate on viewport)` and friends, the server renders the real content. The client doesn't even download that block's code until the trigger fires. `hydrate never` keeps a block static forever.
4. **Event replay.** A tiny early script records interactions inside not-yet-hydrated regions and replays them after hydration, so early taps aren't lost.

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

**Common mismatch causes at QuickCart:**

| Cause | Example | Fix |
|---|---|---|
| Non-deterministic render | "Sale ends in 3 h 12 min" computed from `Date.now()`; server in UTC, Asha in Jakarta | Render an absolute end time; tick only in the browser with `afterNextRender` |
| Invalid HTML nesting | A `div` inside a `p`; the browser's parser repairs the server HTML, so the DOM differs | Valid HTML; Angular's dev-mode error names the node |
| Direct DOM changes | CarouselKit moves slides around in its constructor | `afterNextRender`, `Renderer2`, or `ngSkipHydration` on that host as a last resort |
| Something rewrites HTML in transit | A proxy or CDN "optimisation" strips HTML comments, which Angular uses as markers | Turn off HTML rewriting on SSR paths; the hydration guide warns about this |
| Server and client data differ | The transfer cache misses (a header with auth, or a different URL on server and client), so the client renders a loading state where the server rendered the product | Make the request identical; check `withHttpTransferCacheOptions` |

**Debugging at scale:**
1. A custom `ErrorHandler` sends the NG error code (NG0500 for a node mismatch; the angular.dev error reference lists its siblings), route template, build id and user agent to Application Insights (Q54).
2. Group by code, route and build. "2% of sessions" usually turns into "one route, one browser family, since Tuesday's build".
3. Fetch that URL from the origin directly and through Front Door, and diff the HTML. Different? Something at the edge rewrites it. Identical? The client renders differently: reproduce with Playwright using the user's `locale` and `timezoneId`.
4. Prevent regressions: a Playwright check per page type that fails on any console error containing `NG05`.

**What great candidates add:**
- Hydration isn't SSR; it's the handover. They mention `TransferState` and why event replay matters for "dead clicks" and INP.
- They treat mismatches as bugs, not noise: depending on where one happens, part of the page can end up broken or re-rendered, costing LCP and CLS.

**Red flags:**
- "Add `ngSkipHydration` everywhere."
- "Turn SSR off."
- Not knowing that HTML-rewriting proxies can break hydration.

**Follow-up:** *The Black Friday countdown makes SSR requests take 10+ seconds. Why?*

**Answer:** If the Storefront still runs Zone.js, a `setInterval` started during server rendering is a macrotask that never ends, so the app never becomes stable and the server waits until it gives up. Zoneless removes that class of bug, because stability follows `PendingTasks`, not zone macrotasks. Either way, don't start timers on the server: render the end time as data and start ticking in `afterNextRender`, which never runs on the server.

**Follow-up:** *Marketing wants an A/B testing tool that rewrites the product title in the browser. What do you say?*

**Answer:** Rewriting the DOM before hydration causes mismatches, flicker and layout shift. Offer server-side experiments instead: the BFF or edge assigns a variant cookie, SSR renders that variant, and the variant becomes part of the cache key. Warn about fragmentation, though: two variants times ten locales is twenty cache entries per page, so keep experiments few and short.

---

### Q45. Design the render-mode strategy for QuickCart Storefront, route by route, with edge caching on Azure Front Door. Black Friday traffic is 20× normal.

**Short answer:** Decide per route with two questions: *is the HTML the same for every visitor?* and *how fresh must it be?* Same and rarely changing: prerender and cache at the edge for a long time. Same but changing: server-render with a short edge TTL and purge on change. Personal: client-render, or server-render a shared shell and fetch the personal parts in the browser. Hashed assets get a one-year immutable cache. Never cache HTML that varies by user, and put locale and market in the URL so the cache key is honest.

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
- Set TTLs per route with the rules engine, and cache on "include specified query strings" only. If you rely on `s-maxage`, check how your Front Door tier reads it.
- Cacheable SSR responses must **never** carry `Set-Cookie` or vary by a cookie. A cached `Set-Cookie` is how one shopper's session ends up on another shopper's screen.
- Purge with `az afd endpoint purge` and content paths, triggered by catalog events rather than by humans.

**Black Friday 20×:** load-test at 25× with Azure Load Testing, target a 90%+ cache hit ratio on product pages, and scale App Service out before the peak, not during it. If the SSR tier saturates, serve the client-rendered shell instead of a 5xx. A 5-minute-old price in cached HTML is fine: the browser fetches the live price and checkout re-prices on the server.

**What great candidates add:**
- Cache key hygiene (strip tracking parameters) and the `Set-Cookie` rule.
- Prerender is a build-time cost: they size it, and use server fallback for the long tail.
- On the server, a `@defer` block without `hydrate` triggers renders its placeholder, which makes it a clean place for personal "recommended for you" content.

**Red flags:**
- "Server-render everything and let autoscale handle it."
- Caching personalised HTML.
- Locale or currency chosen by cookie behind a path-only cache key.

**Follow-up:** *A shopper in Paris sees prices in pounds from a page cached for a London shopper. How did that happen?*

**Answer:** The origin chose the market from a cookie or `Accept-Language`, but the cache key was the path alone, so the first visitor's market was cached for everyone. Put the market and locale in the URL (`/fr-fr/p/...`) so the cache key is honest. Adding the header to the cache key also works, but it fragments the cache. Then purge the affected paths, and add a synthetic check that fetches the same product from two markets and compares currencies.

**Follow-up:** *Your SSR pages carry a CSP nonce, and they're cached at the edge for 5 minutes. Problem?*

**Answer:** Yes. A cached nonce is the same for every visitor for 5 minutes, so it's no longer a secret per response, which defeats its purpose. For cacheable HTML, use hash-based CSP for the inline scripts (the CLI's `autoCsp` option can generate hashes; check its status in your version) or move inline scripts into files. Keep nonces for uncached, personal routes. See Q52.

---

## Many teams, one product

### Q46. Nine frontend teams share one repo with 28-minute builds. Checkout wants daily releases, Catalog weekly. Monorepo or micro-frontends?

**Short answer:** Almost always a well-structured monorepo first. Slow builds, merge conflicts and teams breaking each other are tooling and boundary problems that Nx solves: enforced library boundaries, affected builds and remote caching. Add trunk-based development and feature flags, and every team can release daily. Use micro-frontends only where you need genuinely independent deployment across an organisational or technical boundary, and accept the runtime cost: shared dependencies, version skew, duplicated code and harder end-to-end testing. Micro-frontends can live inside the monorepo too, so it isn't either/or.

**Full answer:** Diagnose before you prescribe:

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

At QuickCart, the Storefront stays one deployable app, because runtime composition costs LCP on Asha's phone. The one real micro-frontend case is NorthStar's warehouse portal joining Admin ([Chapter 17](#ng-migration)). Manav's result: median PR build from 28 minutes to 7 ([Chapter 15](#ng-micro-frontends)).

**What great candidates add:**
- Conway's law, and the warning that micro-frontends don't fix unclear ownership; they fossilise it.
- "Deploy isn't release": flags let a daily train carry unfinished work safely.

**Red flags:**
- "One micro-frontend per team" as the default.
- Micro-frontends because a famous company uses them.
- Mixing frameworks for fun.

**Follow-up:** *Today a Catalog bug blocks the daily release. Isn't that exactly why we need micro-frontends?*

**Answer:** First, the rule: no team can hold the train. A broken change is reverted on trunk or switched off by its flag, and the train leaves on time. Second, measure. If this happens weekly, the problem is test quality (Q53), not architecture. Micro-frontends would move the same bug into production at runtime, where it's harder to catch.

**Follow-up:** *What can go wrong with remote caching?*

**Answer:** Three things. **Cache poisoning**: a developer machine uploads a bad artefact, so only CI may write and laptops read. **Non-hermetic tasks**: an environment variable or config file that isn't declared as an input gives a wrong cache hit, so declare `inputs` and `namedInputs` carefully. **Leaked secrets**: anything in a cached output is shared with everyone who can read the cache.

---

### Q47. With Native Federation, how do you manage shared dependencies and version skew between the Admin shell and its remotes?

**Short answer:** Share framework packages (`@angular/*`, `rxjs`), the design system and the session and telemetry libraries as **singletons**, so exactly one copy runs. Treat the shell's versions as a platform contract that remotes build against. Native Federation resolves shared packages through an import map at runtime; when a remote's version range can't be satisfied, you get either a second copy or a hard failure, depending on configuration. So prevent skew in CI, load remotes through a runtime manifest so one remote can roll back alone, and isolate anything that needs a different Angular major behind a Web Component or a route boundary.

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

The shell lazy-loads it like any route: `loadChildren: () => loadRemoteModule('warehouse', './routes').then((m) => m.WAREHOUSE_ROUTES)`.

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

**Version skew, by size:**
- **Minor or patch drift** (shell on 22.3, remote built on 22.1): ranges usually resolve to one copy. Keep remotes on the same Renovate train anyway.
- **Major skew** (a remote still on v21): you can't share a singleton across majors, and you shouldn't run two Angular majors in one injector tree. Upgrade the remote, or mount it temporarily as a Web Component with its own copy, and give that arrangement an expiry date.
**CI guards:** every remote PR runs smoke tests inside the production shell, and every shell PR runs against the production remotes. Remote URLs are versioned (`/remotes/warehouse/1.42.0/remoteEntry.json`) and never overwritten, so rolling back a remote means editing one manifest entry.

**What great candidates add:**
- A failure UX when a remote won't load: a route-level fallback with a retry, not a white screen.
- Security: a remote runs with full first-party privileges, so load remotes only from your own origins and allowlist them in CSP.

**Red flags:**
- "Share everything" or "share nothing".
- Each remote picks its own Angular major.
- Overwriting remote files in place.

**Follow-up:** *The Orders remote shows a selection count of 0 while the shell shows 3. What happened?*

**Answer:** Two copies of the state library loaded, each with its own root-provided service. Either it wasn't shared, or a version mismatch made the import map hand the remote a second copy. Confirm it in the network panel (the library downloads twice), fix the sharing config, and add a guard: the library registers itself on a global key when it loads and logs an error if it's loaded twice.

**Follow-up:** *A remote team wants v23 the day it ships, before the shell.*

**Answer:** They can't share singletons across majors. Policy: the platform team upgrades the shell first, and remotes follow within an agreed window (Q58). The remote team can prepare on a branch against the release candidate, so they're ready the day the shell moves.

---

### Q48. Design QuickCart's design system and accessibility programme for nine teams, with the European Accessibility Act in force.

**Short answer:** One design system, owned by a small platform team and open to contributions. **Design tokens** are the single source of truth, shipped as CSS custom properties and mapped onto Angular Material's tokens. Accessible **behaviour** comes from Angular Aria and the CDK, and a thin QuickCart component library sits on top. Govern accessibility like security: a target standard (WCAG 2.2 AA, which covers the WCAG 2.1 AA level the EU's harmonised standard EN 301 549 currently references; confirm with legal), automated checks in CI, manual audits of critical journeys, a champion in every team, and accessibility bugs triaged with fix-time targets.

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

**Tokens in three tiers.** Reference tokens (`blue-600`) feed semantic tokens (`--qc-color-action`), which feed component tokens (`--qc-button-bg`). Feature code may only use semantic tokens; a stylelint rule bans raw hex values outside the design-system library. Brand themes, dark mode and high contrast are token swaps, not component forks.

**Behaviour, not just looks.** The custom dropdown that failed the year-3 audit ([Chapter 13](#ng-a11y-i18n)) is rebuilt on an Angular Aria pattern (listbox, combobox, tabs and menus are among them; check the Angular Aria docs for the current list). Dialogs use the CDK `FocusTrap`, cart updates are announced with `LiveAnnouncer`, and `FocusMonitor` drives focus-visible styles.

**Governance:**
- **Definition of done** for every library component: keyboard map, ARIA notes, a component harness, an axe test, and docs.
- **CI:** axe checks on every component story and every key page; the rule is "no new serious or critical violations".
- **Manual:** each release, screen-reader passes through search, product page, cart and checkout with NVDA, VoiceOver and TalkBack (on an Asha-class Android phone).
- **People:** Shreya leads, each team has a champion, and the accessibility statement has a working feedback route.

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
- Automated tools catch only part of the problem (often quoted as somewhere between a third and a half of issues), so manual testing isn't optional.
- Focus management on route changes, `prefers-reduced-motion`, and logical CSS properties so a right-to-left locale later isn't a rewrite.

**Red flags:**
- "We'll add ARIA at the end."
- "Lighthouse says 100, so we're accessible."
- Forking Angular Material to change a colour.

**Follow-up:** *Axe is green, but a blind customer reports they can't finish checkout.*

**Answer:** Axe can't judge focus order, whether announcements make sense, or what happens when content re-renders. A likely culprit: applying a coupon re-renders the summary and focus drops to the top of the page. Reproduce it with a screen reader, fix the focus management, then add a keyboard-only Playwright journey that tabs through checkout and asserts where focus lands. Treat it as a high-severity bug: it's customer harm and, in the EU, legal exposure.

**Follow-up:** *How do you theme a white-label partner storefront without forking components?*

**Answer:** Swap semantic tokens per brand with a class or attribute on the root element; CSS custom properties cascade, so there's no rebuild. The token pipeline checks contrast for every brand palette in CI: at least 4.5:1 for normal text and 3:1 for large text and UI components, per WCAG.

---

### Q49. QuickCart launches in ten locales. Build-time or runtime i18n? Design the architecture.

**Short answer:** First split the problem. **UI strings** are owned by engineering and change with releases. **Content** (product titles, descriptions) is owned by the catalog, changes daily and arrives from the API already translated. **Formats** (dates, numbers, currency) come from locale data. For the Storefront, use build-time `@angular/localize`: one optimised bundle per locale, strings inlined with no runtime lookup, missing translations caught at build time, and the locale in the URL for SEO and caching. For Admin, where staff want to switch language without a reload, a runtime library such as Transloco is reasonable. Currency comes from the **market**, never from the locale.

**Full answer:**

| | `@angular/localize` (build time) | Runtime library (for example Transloco) |
|---|---|---|
| Output | One bundle per locale (`/de/`, `/fr/`, `/ja/`) | One bundle plus translation files |
| Runtime cost | None: strings are inlined | An extra request and a lookup per string |
| Switching language | Navigate to another locale URL | Instant, in place |
| Safety | Missing translations fail the build | Missing keys show up at runtime |
| Best fit at QuickCart | Storefront | Admin |

In `angular.json`, the `i18n` block lists the source locale and one translation file per locale, and the build options add `"localize": true` and `"i18nMissingTranslation": "error"`, so a launched locale can never ship with a gap. The CLI compiles once and inlines translations per locale, and all ten locales deploy together under one build id. Messages get stable custom IDs, so fixing an English typo doesn't orphan ten translations:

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

**Locale isn't market.** French in Switzerland pays in Swiss francs; French in Belgium pays in euros. Builds are per locale; market rules (currency, tax, shipping) are runtime config. Always pass the currency code to `CurrencyPipe` explicitly, or provide `DEFAULT_CURRENCY_CODE` per market. Ten locales never become ten times five market builds.

**Quality:** a pseudo-locale (accented, padded by about 30–40%) runs through visual tests to catch truncation before German does, and Japanese pages get a subset web font so LCP doesn't suffer.

**What great candidates add:**
- Content versus UI strings as an ownership line, not a technology choice.
- ICU plurals instead of string concatenation, and `Intl.Collator` for locale-aware sorting.

**Red flags:**
- Translating product content in the frontend.
- Deriving currency from the locale.
- Locale held in a cookie behind an edge cache (Q45).

**Follow-up:** *Marketing wants to fix a typo in the German checkout button without a deploy.*

**Answer:** With build-time i18n, strings ship with code. If QuickCart releases daily, the fix is tomorrow's train. If marketing needs instant edits, that text is **content** and belongs in the CMS, not in the translation files. Draw that line once, in writing.

**Follow-up:** *A Japanese customer's order confirmation shows the delivery date a day off.*

**Answer:** A time-zone bug: the date was formatted in the server's time zone (UTC) or built from a "midnight" value that crosses the date line. Store instants in UTC and format in the market's time zone explicitly (`DatePipe` accepts a time-zone argument). If the server and the browser format it differently, that's also a hydration mismatch waiting to happen (Q44).

---

### Q50. Design the state architecture for nine teams. When do you use a service with signals, SignalStore or classic NgRx Store, and where does server state live?

**Short answer:** Classify state before choosing a library. **Server state** (products, orders) is a cache of the backend: read it with `httpResource` or `resource`, give it invalidation rules, and don't copy it into a global store. **URL state** (filters, page, sort) lives in the router. **Local UI state** stays in the component as signals. Only **shared client state** (cart, session, flags, a multi-step draft) needs a store. Default to a service with signals; use NgRx SignalStore when a feature store needs structure (entities, hooks, reusable features); use classic NgRx Store only where an explicit event log and many independent reactions to the same events pay for the ceremony. Then govern it with an ADR and enforced boundaries.

**Full answer:**

| State | QuickCart example | Home |
|---|---|---|
| Server, read | Product page, order history | `httpResource` with a `parse` schema |
| Server, live | Gopal's live orders | SignalStore with entities, fed by a WebSocket |
| URL | Category filters, admin table page | Query parameters plus `withComponentInputBinding` |
| Local UI | Dropdown open, accordion | Component signals |
| Shared client, small | Cart count, session, flags | A root service with private writable signals |
| Feature workflow | Seller onboarding wizard | SignalStore provided on the route |
| Event-heavy and audited | Admin refund approvals | Classic NgRx Store and Effects, or SignalStore with the Events plugin (check its status) |

The same classification as a decision path, asked in order:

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

**Governance across teams:** each domain's state lives in a `data-access` library that exports a small facade (readonly signals plus methods). Nx boundaries stop other teams importing its internals. Cross-domain communication goes through the URL, the server or events, not by injecting another team's store everywhere. The cart is a platform store owned by Tarun's Checkout team.

**What great candidates add:**
- Invalidation after mutations: `reload()` the resource, or an optimistic update with rollback.
- Cross-tab consistency for the cart with `BroadcastChannel`.
- Money needs more than frontend state: Pallavi's double refund ([Chapter 6](#ng-rxjs)) is stopped by a disabled button **and** an idempotency key the server enforces.

**Red flags:**
- "NgRx for everything", or "never NgRx".
- One god store with 40 slices.
- Copying server data into a store and never invalidating it.

**Follow-up:** *The badge shows 2, the cart page 3 and the mini-cart 1, but now across the shell and two remotes.*

**Answer:** Usually two copies of `CartStore` (Q47). One shared singleton fixes the instance problem. Then all three views derive from it with `computed`, every mutation replaces state with the server's cart, and other tabs sync through `BroadcastChannel`. If a remote can't share the instance, the server is the truth, and an event tells the others to refetch.

**Follow-up:** *Why not use `httpResource` for the "Refund" call too?*

**Answer:** It's built for reads. It re-runs when its params change and aborts the previous request, and a POST that fires again or aborts mid-flight is exactly the double-refund scenario. Mutations go through `HttpClient` in a method, triggered by an explicit user action and carrying an idempotency key.

---

## Quality, performance and security governance

### Q51. How do you govern performance budgets across nine teams, and measure real users' Core Web Vitals in Application Insights?

**Short answer:** Run two loops. The **lab loop** stops regressions before merge: CLI bundle budgets, per-route JavaScript budgets and Lighthouse CI on preview environments. The **field loop** shows what real users feel: send LCP, INP and CLS from Google's `web-vitals` library to Application Insights, tagged with route template, device class and build id, and chart the 75th percentile per route against the "good" thresholds (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1). Every route has an owning team, and a breached budget works like an SLO error budget: it becomes that team's priority.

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

Send the **route template** (`/p/:slug`), never the raw URL: raw URLs explode cardinality and can carry personal data. The library's attribution build tells you which element was the LCP and which interaction was slow; add those as properties when you're hunting.

The two loops, and how the field loop feeds work back into the lab loop:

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

**Governance that works with nine teams:**
- **Budgets ratchet down.** `angular.json` budgets (`initial`, `anyComponentStyle`) start at today's measured size and only shrink. CODEOWNERS puts `angular.json` under platform review, so raising a budget is a visible decision.
- **Per-route ownership.** Product pages belong to Catalog, checkout to Tarun's team, the order board to Admin Orders.
- **Error budget rule.** If a route's p75 sits outside "good" for seven days, its team's next sprint includes the fix. Chetan's monthly review shows the chart.
- **Different apps, different priorities.** For the Storefront, LCP and CLS drive SEO and conversion. For Admin, INP is what Gopal feels ten hours a day.

**What great candidates add:**
- Lab and field disagree for good reasons: one device versus Asha. They segment field data by country, device and connection.
- Some vitals are reported only by some browsers (check web-vitals browser support), so field data leans towards Chromium. Google's CrUX data is the comparison point for search.

**Red flags:**
- The Lighthouse score as the KPI.
- Averages instead of p75.
- One app-wide budget with no owner.

**Follow-up:** *Lab LCP is 1.8 s, but field p75 on product pages in APAC is 4.1 s. Who's right?*

**Answer:** Both. Segment the field data: if TTFB is high, check the Front Door cache hit ratio in APAC (Q45). If the attribution says the LCP element is the hero image discovered late, check it's marked `priority` with `NgOptimizedImage` and isn't lazy-loaded. Fonts and Asha's 3G round trips do the rest. Fix, then verify by build in the field, not in the lab.

**Follow-up:** *INP p75 on Gopal's order board is 380 ms. Walk me through finding the cause.*

**Answer:** The attribution data names the interaction and splits it into input delay, processing time and presentation delay. Long processing points at the handler or change detection: profile it in Angular DevTools. Usual suspects are a `computed` over 5,000 rows (Q43), a missing virtual scroll, or sorting on the main thread. Fix with entities, CDK virtual scrolling, and a Web Worker for heavy sorts, then watch the p75 for the next build.

---

### Q52. Design QuickCart's frontend security architecture: XSS, CSP, Trusted Types, token handling and the supply chain.

**Short answer:** Defence in layers. Angular's built-in sanitisation, with no `bypassSecurityTrust*` in feature code, is the first wall. A strict CSP (nonces or hashes, no `unsafe-inline`) plus Trusted Types means an XSS that slips through still can't run script or reach dangerous DOM sinks. A **BFF** keeps OAuth tokens off the browser entirely: the browser holds only an HttpOnly, Secure, SameSite session cookie, and mutations carry an XSRF token. The supply chain is locked down: lockfiles, `npm ci`, a private feed, a release-age delay, install scripts off in CI, and no third-party script tags. CSP violation reports flow into monitoring, so you see attacks and mistakes.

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
- **Nonces.** The SSR server generates a nonce per response and passes it to Angular (the `ngCspNonce` attribute or the `CSP_NONCE` token), so the styles Angular inserts carry it. Static apps such as Admin on Static Web Apps can't generate per-request nonces, so they use hash-based CSP set in `staticwebapp.config.json` headers (the CLI's `autoCsp` option can compute hashes; check its status). Check the exact Application Insights endpoints for your connection string.
- **Trusted Types.** The policy names above come from the angular.dev security guide; `angular#bundler` covers lazy-chunk loading. Never allow `angular#unsafe-bypass` unless you still have bypass calls, which you shouldn't.
- **Rollout.** Ship `Content-Security-Policy-Report-Only` for two weeks, fix the violations, then enforce.

**Tokens and the BFF** ([gateways](#services-gateways), [secrets](#services-security)): any XSS can read tokens in `localStorage`. With an HttpOnly cookie it can't steal a long-lived token. Use `withXsrfConfiguration` for the double-submit token; Angular only adds it to mutating requests to relative URLs, which is another reason to keep the BFF same-origin. Vivek's seller-description sanitiser on the server, Angular's sanitiser on output and CSP form three independent walls ([Chapter 9](#ng-http)).

**Supply chain:** a private feed with upstream proxying (Azure Artifacts, for example) so you can block a version; a minimum release age on dependency-bot PRs, because most poisoned versions are caught within days; `--ignore-scripts` in CI with an allowlist; an SBOM per build. Two public patterns justify this: in 2024 a widely used polyfill CDN domain changed hands and served malicious code to the sites that loaded it directly, and in 2025 phished maintainer accounts and self-spreading malware published poisoned versions of popular npm packages.

**What great candidates add:**
- The conflict between nonces and edge caching (Q45).
- No secrets in `environment.ts` or `TransferState`; private source maps (Q54).
- A lint ban on `bypassSecurityTrust*` and direct `innerHTML` writes through `ElementRef`.

**Red flags:**
- "Angular sanitises, so we're safe."
- Tokens in `localStorage` "because refresh is easier".
- `unsafe-inline` "temporarily", forever.

**Follow-up:** *A third-party chat widget needs `unsafe-inline` and `unsafe-eval`, and product wants it on checkout.*

**Answer:** Not on checkout or payment pages, where PayGate's hosted fields live. CSP can differ per route: the SSR server sets headers per path, and Static Web Apps routes can too. Put the widget on help pages, ideally in a sandboxed iframe from a separate origin, after a vendor security review.

**Follow-up:** *With a BFF, is XSS still a problem?*

**Answer:** Yes. XSS can't steal the token, but it can still send same-origin requests that carry the cookie: place orders, change the delivery address. The BFF limits theft and lifetime; CSP and Trusted Types limit execution; step-up authentication and server-side checks protect the riskiest actions.

**Follow-up:** *A bot PR bumps a transitive dependency of the date picker; the diff is 2,000 lines of minified code. Approve?*

**Answer:** Nobody can review that diff, so rely on process: the release-age delay has passed, provenance checks out, no new install scripts, CI ran with scripts disabled. The CSP `connect-src` allowlist is the safety net: code that tries to send data to an unknown domain is blocked and reported. Ship it to the canary first and watch the CSP reports.

---

### Q53. Design a testing strategy for nine teams. The E2E suite takes 70 minutes and is flaky. Fix it.

**Short answer:** Rebalance towards fast tests of real behaviour: many component and integration tests (Vitest, Angular Testing Library and component harnesses) that render real templates and mock only at the HTTP boundary; contract checks between the frontend and the BFF; and a small, owned Playwright suite of critical journeys. Treat flakiness as a measured defect: track the flake rate per test, quarantine with an owner and a deadline, fix root causes (shared data, timing, environment), and shard so the blocking suite runs in under 15 minutes.

**Full answer:** The year-3 incident set the agenda: 2,400 unit tests passed while the coupon field was broken, because they mocked everything ([Chapter 14](#ng-testing)).

| Layer | Tools | Scope | Runs |
|---|---|---|---|
| Static | Strict TypeScript, ESLint, template type-checking | Everything | Every PR |
| Component and integration | Vitest, zoneless TestBed, Testing Library, harnesses, `HttpTestingController` | A feature with its real template and children | Affected projects |
| Contract | OpenAPI-generated types, schema `parse` in `httpResource`, consumer tests against the BFF | Frontend and BFF | PRs on either side |
| E2E | Playwright | 30–40 critical journeys, sharded | Every PR, under 15 min |
| Visual and accessibility | Playwright screenshots, axe | Design-system components and key pages | PR |

**Why the old suite flaked**, and the fix for each cause:
1. **Shared data**: two tests used the same seller account. A seeding fixture now creates fresh data per test through a test-data API that Vivek's team owns.
2. **Timing**: `waitForTimeout(3000)` everywhere. Replaced with web-first assertions that wait for a condition.
3. **Environment**: a shared staging site that other people deployed to mid-run. Now every PR gets its own preview environment, and PayGate runs in its test mode.
4. **Real bugs**: some "flakes" were genuine races, like the search race from [Chapter 6](#ng-rxjs). Retrying those hides product bugs.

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

CI runs `npx playwright test --shard=1/6` across six machines. A test that fails and then passes on retry counts as **flaky** in the dashboard, not green. Quarantined tests (tagged `@quarantine`) still run nightly; each has an owner and a two-week expiry, after which it's fixed or deleted. Aditi owns the framework and the dashboards; each team owns its tests. Result: 180 E2E tests became 38 journeys plus component tests, and the blocking run dropped from 70 minutes to 12.

**What great candidates add:**
- Test ownership mirrors code ownership (CODEOWNERS).
- A flake-rate target (for example, under 1% of runs) reviewed like any other SLO.

**Red flags:**
- "Set retries to 3."
- "Delete the E2E suite."
- A 100% coverage target.

**Follow-up:** *How do you test payments end to end without charging cards?*

**Answer:** Most PRs stub the payment provider at the network layer with `page.route`, which is fast and deterministic. A nightly run uses PayGate's test mode with its published test cards in a preview environment. Never production. And one test Pallavi insists on: double-click **Refund** and assert that exactly one refund exists.

**Follow-up:** *A team mocks every service in its component tests. How do you change the habit, not just this test?*

**Answer:** Change the defaults. The team's generator creates tests with Testing Library, real child components and `HttpTestingController`, so mocking only at the HTTP boundary is the path of least effort. Add it to the review checklist, and walk through the coupon incident in a blameless review so the "why" sticks.

---

### Q54. Design frontend observability for QuickCart: errors, source maps and correlation with backend traces.

**Short answer:** Treat the browser as the first hop of every distributed trace. The Application Insights JavaScript SDK runs in W3C trace-context mode, so every API call carries a `traceparent` header that the BFF and the ASP.NET Core services continue with OpenTelemetry. A custom `ErrorHandler` sends Angular errors with build id, route template and NG code. Hidden source maps go to private storage so stacks can be unminified in the portal. Personal data is scrubbed, cookies wait for consent, and alerts fire on error rate per release, not raw counts.

**Full answer:** The test case is Ishita's failed order, QC-20417. Without correlation, three teams spend two hours guessing. With it, one operation id links her click, the BFF request, the Orders API and the PayGate adapter's 502.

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

**Source maps.** Build with `"sourceMap": { "scripts": true, "hidden": true }`: maps are generated but the bundle doesn't reference them. Upload them per build id to a private Blob Storage container and link it to Application Insights' source map support, so stacks unminify in the portal. Never deploy them publicly.

**Alerting:** errors per 1,000 page views by `application_Version`, compared with the previous build. A new build at twice the old rate pages Chetan's on-call engineer. Raw counts just track traffic.

**What great candidates add:**
- Build id on every signal: telemetry, HTML, `version.json`.
- Noise filters for browser extensions and benign errors (a telemetry initializer can drop an item).
- Frontend SLOs, for example "99.5% of checkout attempts finish without a client-side error". See [observability](#services-observability) for the backend half.

**Red flags:**
- Public source maps "for convenience".
- `console.log` as observability.
- Logging full URLs with emails or tokens in them.

**Follow-up:** *Correlation works locally, but in production the browser and API spans have different operation ids.*

**Answer:** Classic CORS. The API is on another origin, so the SDK only adds trace headers for domains you list (`enableCorsCorrelation`, `correlationHeaderDomains`), **and** the API's CORS policy must allow `traceparent` and `tracestate` in `Access-Control-Allow-Headers`, or the browser fails the preflight. Also check that no Front Door rule strips the headers. A same-origin BFF avoids the whole problem.

**Follow-up:** *Support wants to search browser telemetry by order number. Privacy?*

**Answer:** Keep personal data out of browser telemetry. The BFF already logs the order number with the trace id on the server, under the server's retention rules. Support searches there for QC-20417, then follows the operation id to the browser telemetry. Names, emails and addresses never go into custom dimensions.

---

## Shipping, migrating and choosing

### Q55. Design zero-downtime frontend deployments. After every deploy, users with old tabs get chunk-load errors. Fix it for good.

**Short answer:** A frontend deploy is a version-skew problem: old HTML and JavaScript keep running in open tabs for hours while the server holds new files. So hash every asset and **keep old assets for days** (additive deploys, no deletes on release); serve HTML with `no-cache`; return a real 404, not `index.html`, for a missing chunk; catch dynamic-import failures and reload at a safe moment; keep the BFF compatible with the previous frontend; and deploy the SSR server through slots or revisions so you can swap and roll back instantly.

**Full answer:** Why it happens: Gopal opens Admin at 09:00 on build 41. Manav deploys build 42 at 14:00, and build 41's `chunk-*.js` files disappear. At 14:20 Gopal clicks **Returns**, the router imports a file that no longer exists, and he sees "Failed to fetch dynamically imported module". It's worse when the SPA fallback serves `index.html` with a 200 for the missing file: the browser then reports a module with the wrong MIME type, which is much harder to recognise.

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

For Admin on Static Web Apps, exclude assets from the SPA fallback so a missing chunk is an honest 404. Static Web Apps serves only the current deployment's files, so old chunks disappear there and client-side recovery matters even more.

```json
// staticwebapp.config.json — excerpt
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/*.{js,css,map}", "/assets/*", "/media/*"]
  }
}
```

Client recovery, with a loop guard:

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

`@defer` blocks get an `@error` block with a "Reload" button. For long-lived tabs, Admin polls `version.json` when the tab becomes visible; when a new build is out, the next router navigation does a full page load instead, unless a `canDeactivate` guard reports unsaved work. The BFF follows expand-and-contract, so build 41 and build 42 can both call it ([deployments](#services-deployments), [Chapter 16](#ng-azure-deploy)).

**What great candidates add:**
- Retention window = longest plausible tab age plus the HTML cache TTL, cleaned up by a job that reads old manifests.
- Chunk-load error rate per build as a deploy-health signal.

**Red flags:**
- "Tell users to hard-refresh."
- Turning off lazy loading.
- `no-cache` on every asset.
- Automatic reloads with no loop guard.

**Follow-up:** *You roll back from build 42 to 41. What breaks?*

**Answer:** Tabs on 42 still find their chunks, because deploys are additive. The risk is data: 42 may have written a new `localStorage` shape, or the server may already hold data 41 doesn't understand. Use versioned client storage with tolerant readers, expand-and-contract on the server, and turn off 42's flags before you roll back.

**Follow-up:** *Gopal is ten minutes into a 30-field returns form when a deploy lands. Your reload-on-navigate loses his work.*

**Answer:** It mustn't. Reload-on-navigate only fires when the route's `canDeactivate` guard says the form is clean ([Chapter 7](#ng-routing)). Drafts are saved to `sessionStorage` as he types, and the banner says "New version ready: refresh when you're done". Never force a reload in the middle of a form.

---

### Q56. NorthStar's Angular 8 warehouse portal (NgModules, Karma, Protractor, TSLint, RxJS 6) must join QuickCart Admin. No feature freeze. Plan it.

**Short answer:** No big-bang rewrite, no freeze. First wrap the old portal in black-box Playwright tests and put it behind the same domain, login (through the BFF) and Front Door, so users already see one product. Then strangle it: move routes one at a time into QuickCart Admin, most valuable first, with a Front Door path rule as each route's switch and rollback. The team rule: new features land in the new code; the old code only gets fixes. Track progress by traffic share on new routes, not by tickets closed.

**Full answer:** Spend two weeks assessing with Jayant: size (say 180 components, 40 routes, 12 NgModules), test health (Karma at 20% coverage, Protractor broken), dead dependencies (a UI kit that stopped at Angular 8) and which routes the warehouses actually use.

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
1. **Month 1: characterisation tests.** Black-box Playwright tests capture today's behaviour, survive the migration and become each new route's acceptance tests. Protractor retires on day one.
2. **Month 1: one front door.** Same domain, single sign-on through the BFF cookie, and the old portal restyled with the design tokens' CSS so it looks related.
3. **Months 2–8: route by route.** Start with returns (medium traffic, low risk), then picking (highest value). Each flip is one Front Door rule; rollback flips it back.
4. **Don't migrate tests for code you're deleting.** Karma runs on old code until it's gone; moved code gets Vitest, ESLint and RxJS 7 habits (`firstValueFrom` instead of `toPromise`).
5. **Avoid two Angular runtimes on one page.** If an old widget must appear inside a new page, an iframe is the simplest isolation.
6. **Decommission** when old routes carry under 2% of traffic for 30 days.

Feature requests are triaged against the map: if the route has moved, build it in Admin; if not, small fixes go in the old app and big features migrate their route first, so the feature pays for the migration. Radhika agrees a fixed migration allowance (about 20% of capacity) for the Admin roadmap ([Chapter 17](#ng-migration)).

**What great candidates add:**
- Characterisation tests first, because they encode knowledge nobody wrote down.
- Angular 8 has been unsupported for years: compensating controls (WAF, strict CSP, BFF auth, internal-only access) are documented and accepted by Naina until the portal is gone.

**Red flags:**
- "Rewrite it in six months."
- Running Angular 8 and 22 in the same page by default.
- A feature freeze as the opening move.

**Follow-up:** *Why not upgrade in place to v22 first and then merge?*

**Answer:** You'd spend months making code current and then move it anyway. But decide with data: a two-day spike that upgrades 8 to 12 tells you the real pain. If the code is healthy and well-tested, in-place can win. NorthStar's dead UI kit and weak tests point to strangling.

**Follow-up:** *Jayant is leaving in three months.*

**Answer:** Raise it with Naina as a risk the day you hear. Pair Jayant on the characterisation tests, which turn his knowledge into executable checks. Record walkthroughs, write short ADRs for the odd business rules, migrate the areas only he understands first, and keep him as a reviewer on migration PRs until he leaves.

---

### Q57. QuickCart is starting a B2B portal for business buyers: bulk orders, quotes and approvals. Angular or React?

**Short answer:** Decide on the organisation, not on benchmarks; both can build it well. At QuickCart, Angular wins on fit: nine teams know it; the design system, auth, telemetry, Nx setup and test patterns already exist; and a form-heavy, long-lived business app suits Angular's batteries-included model and predictable yearly cadence. React would win if the programme were a separate organisation with React skills, needed React-only ecosystem pieces, or faced a hiring market that strongly favoured it. Record it as an ADR with weighted criteria and a revisit date.

**Full answer:**

| Criterion | Weight | Angular | React |
|---|---|---|---|
| Existing skills and assets | High | Design system, libraries, tooling all reusable | Rebuild the component library; only tokens carry over |
| Form-heavy workflows | High | Typed reactive forms, Signal Forms, DI, router, CDK in one box | Strong, but you choose and integrate form, state and routing libraries |
| Consistency across many teams | High | One CLI, one style guide, generators | Needs strong internal conventions |
| Hiring pool | Medium | Good | Larger in many markets; check yours |
| Rendering | Low here | SSR, incremental hydration, per-route modes | Server Components through frameworks such as Next.js |
| Upgrades | Medium | Yearly major, LTS windows, `ng update` migrations | Library by library |

The portal is behind a login, so SEO weighs less than form ergonomics. Hema's cost question has a concrete answer: React means rebuilding the component library (only the CSS-variable tokens carry over), a second toolchain for Manav's team, and less movement of people between teams. The benefit is a wider hiring pool. Recommendation: Angular, revisited if the programme becomes a separate organisation.

**What would change my mind:** the portal has to embed inside partners' React apps (then ship embeddable widgets as Web Components, whatever the main framework is), or hiring data shows we can't staff Angular in a new region.

The recommendation and the conditions that would flip it, as one decision:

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
- An honest account of React's strengths, not tribalism.
- A time-boxed spike: build the hardest screen (the quote-approval grid) both ways and score it against agreed criteria.

**Red flags:**
- "Angular is for enterprises, React is for startups."
- Deciding from benchmark charts.
- "Let each team choose."

**Follow-up:** *The new portal lead, hired from outside, knows only React and says Angular is "too heavy".*

**Answer:** Ask what "heavy" means. If it's bundle size, measure a real screen with standalone components, zoneless, lazy routes and `@defer`. If it's concepts, signals have replaced most of the RxJS a newcomer used to need. Offer the spike, pair them with Riya, and let the ADR decide, not seniority or volume.

**Follow-up:** *Could we use React for the portal and Angular everywhere else, joined by micro-frontends?*

**Answer:** Technically yes, through Web Components or separate routes. But you pay twice: two component libraries (or one Web Component library with its own form and SSR friction), two toolchains, two hiring profiles and two sets of on-call knowledge, plus a UX that drifts. Do it only if organisational boundaries already justify it.

---

### Q58. Angular now ships one major a year, and v20 just left LTS. Design upgrade governance for nine teams.

**Short answer:** Make upgrades a platform responsibility on a calendar, not a chore each team schedules for itself. The policy: production is always on a supported major. The platform team moves the monorepo to each new major within an agreed window, using `ng update` and Angular's migrations while teams keep shipping. Minors and patches flow weekly through a dependency bot. Deprecations are removed during the year, so the major itself is small. Blocking dependencies (NgRx, Material, Native Federation, CarouselKit-style libraries) are tracked months ahead. Anything off support, like v20 since 28 November 2026, is a recorded risk with an owner and a date.

**Full answer:** The facts to plan around:

| Version | Status in December 2026 |
|---|---|
| v20 | Out of support since 28 November 2026 |
| v21 | LTS until about June 2027 |
| v22 (22.0.0 on 3 June 2026; 22.3.0 on 18 November 2026) | Active until about June 2027, then LTS until about June 2028 |
| v23 | Planned for around June 2027 |

From v22, Angular ships one major every 12 months with four to six minors, and each major gets 12 months of active support plus 12 months of LTS. Two consequences: there are fewer breaking-change windows to plan for, and each major may carry more change, so you need a proper process ([Chapter 17](#ng-migration)).

**The policy, as an ADR:**
1. **Support floor.** No production app on an unsupported major. Exceptions need Naina's sign-off, compensating controls and an end date.
2. **Major window.** The monorepo moves within one quarter of a new major, after the first patch releases, and well before the Black Friday change freeze.
3. **Minors and patches.** Weekly grouped dependency-bot PRs with a short release-age delay, merged when CI is green.
4. **Deprecations during the year.** `@typescript-eslint/no-deprecated` flags usages; the platform team runs Angular's migrations centrally (control flow, `inject()`, signal inputs and others; check `ng generate @angular/core:` for the current list). The major then becomes mostly mechanical.
5. **Next-version CI.** From the release-candidate phase, a nightly job builds and tests the monorepo against the next major, so blockers surface before release day.
6. **Compatibility matrix.** NgRx 22 requires Angular 22; Material and the CDK move in lockstep; Native Federation majors track Angular's. Each third-party library has an owner and a replacement plan if it stalls.
7. **Remotes follow the shell** within an agreed number of weeks (Q47).

```bash
# the yearly major, run by the platform crew on a short-lived branch
ng update @angular/core@23 @angular/cli@23
ng update @angular/material@23
npx nx affected -t lint test build e2e
```

Measure it: days behind the latest major, apps on a supported version (target 100%), deprecated-API usages, and people-days per upgrade.

**What great candidates add:**
- `ng update` moves one major at a time, so falling two majors behind more than doubles the work.
- The upgrade is planned against the business calendar: done before the peak freeze, never during it.

**Red flags:**
- "Each team upgrades when it's ready."
- "We'll skip a version to save time."
- Upgrading production on day one of a `.0` with no soak in CI.

**Follow-up:** *An acquired app is still on v20. Its team says upgrading isn't worth it because the app will be strangled within six months.*

**Answer:** It's out of support today, so no security fixes. Assess the exposure. Internal and behind the BFF, with WAF, strict CSP and dependency scanning, a written risk acceptance with an expiry date from Naina may be fine. Public-facing, it isn't: upgrade at least to a supported major, or speed up the strangling. Some vendors sell extended support for old Angular versions; evaluate that only if the dates truly can't move.

**Follow-up:** *v23 breaks 30% of your E2E tests in the release-candidate run. Black Friday is five months after release. Upgrade now or after the peak?*

**Answer:** There's no forced rush: v22 stays in active support until about June 2027 and LTS until about June 2028. The broken tests are a cost estimate, not a deadline. Spike the fixes now, then schedule the upgrade so it lands with a comfortable margin before the peak freeze. If it can't land by then, it waits until after Black Friday. What you never do is let the upgrade and the peak overlap.

---

## How to practise this page

- **One question a day.** Answer out loud in five minutes using the answer shape, then attempt every follow-up before reading the model answer.
- **Draw the diagram.** If you can't sketch the hydration sequence or the strangler routing from memory, you can't explain it under pressure.
- **Say a number.** Every answer should end with the metric that proves it worked.
- Then move on to [live coding, debugging and frontend system design](#ng-interview-practical).

| Questions | Go deeper in |
|---|---|
| Q41–Q43 | [Chapter 5](#ng-signals), [Chapter 11](#ng-change-detection) |
| Q44–Q45 | [Chapter 12](#ng-ssr), [Chapter 16](#ng-azure-deploy) |
| Q46–Q47 | [Chapter 15](#ng-micro-frontends) |
| Q48–Q49 | [Chapter 13](#ng-a11y-i18n) |
| Q50 | [Chapter 10](#ng-state) |
| Q51–Q54 | [Chapter 12](#ng-ssr), [Chapter 9](#ng-http), [Chapter 14](#ng-testing), [observability](#services-observability) |
| Q55–Q58 | [Chapter 16](#ng-azure-deploy), [Chapter 17](#ng-migration), [deployments](#services-deployments) |

## Sources

- angular.dev guides: *Zoneless* (https://angular.dev/guide/zoneless), *Signals* (https://angular.dev/guide/signals), *Hydration* (https://angular.dev/guide/hydration), *Incremental hydration* (https://angular.dev/guide/incremental-hydration), *Server-side and hybrid rendering* (https://angular.dev/guide/ssr), *Internationalization* (https://angular.dev/guide/i18n), *Security* (https://angular.dev/best-practices/security), *Releases and versioning* (https://angular.dev/reference/releases), the *Update guide* (https://angular.dev/update-guide), the *Error reference*, *Angular Aria* and the *CDK* (https://angular.dev).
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
- Microsoft Learn (https://learn.microsoft.com/azure/): Azure Front Door caching and rules engine; Application Insights JavaScript SDK and source map support; Azure Static Web Apps configuration; App Service deployment slots; Container Apps revisions; Azure App Configuration feature flags; Azure Load Testing.
