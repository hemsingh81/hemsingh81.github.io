---
title: Chapter 10 · State management architecture
track: Angular
date: 2026-12-01
summary: Why QuickCart's cart badge, cart page and mini-cart showed three different numbers, and how kinds of state, a single source of truth, service-with-signals, NgRx SignalStore, classic NgRx, optimistic updates, cross-tab sync and the URL as state fixed it in Angular 22.
---

## In short

State bugs are rarely about the *library*. They're about **how many copies of the truth you keep, and who is allowed to change them**. This chapter sorts state into five kinds, gives each one a home, and builds QuickCart's cart three ways: a **service with signals**, an **NgRx SignalStore**, and (where it genuinely helps) **classic NgRx Store**. Along the way: optimistic updates that roll back safely, persistence that survives SSR, sync across tabs, normalised entities, and the most underrated state container in the browser, the URL.

## The crisis

### Saturday 10:12, year 3: three numbers, one cart

It's the first weekend of the EU launch sale. Ishita, one of QuickCart's most loyal customers, adds a USB-C cable from the product page. The **header badge says 2**. She adds another from the "Frequently bought together" widget, then opens the **mini-cart drawer: 1**. She clicks **View cart: 3**.

She checks out anyway, is charged for three cables, and emails support three screenshots: *"Your cart said 2, then 1, then 3. Which one is real?"*

By Monday, support has tagged **214 tickets** "cart count wrong", and Hema Wadhwa, the CFO, has noticed that cart abandonment on the EU sale is **11 points** higher than at home. "We charged correctly," Pallavi Shah, the payments lead, tells her. "The cart page was the only screen telling the truth. The other two were guessing."

### Four copies, four bugs

Riya Malhotra, the Storefront lead, spends Monday morning finding out why. There are four reasons, and none of them is a typo:

1. **The badge** reads `cartCount$`, a counter that the product card increments after it posts to the API. The "Frequently bought together" widget, built by another team, posts directly and never touches the counter.
2. **The mini-cart** is a new component, so in Angular 22 it's `OnPush` by default. Its parent pushes the new line into the *same* cart object and emits it again. Same reference, so the mini-cart decides nothing changed.
3. **The cart page** ignores all of that and fetches `/api/cart` itself. It's right, but only because it doesn't trust anyone.
4. **A second tab.** Ishita had the product open in another tab, and nothing tells one tab what the other did.

All of it flows through one service everyone calls "the god service":

```ts
// app-state.service.ts, year 3 (abridged: 40 subjects in total)
@Injectable({ providedIn: 'root' })
export class AppStateService {
  user$ = new BehaviorSubject<User | null>(null);
  cart$ = new BehaviorSubject<Cart>({ items: [] });
  cartCount$ = new BehaviorSubject<number>(0);
  miniCartOpen$ = new BehaviorSubject<boolean>(false);
  currency$ = new BehaviorSubject<string>('EUR');
  filters$ = new BehaviorSubject<Filters>({});
  selectedProduct$ = new BehaviorSubject<Product | null>(null);
  // ...33 more, every one public, so anyone can call .next()
}

// mini-cart's parent, the line that broke OnPush
const cart = this.appState.cart$.value;
cart.items.push(line);              // mutates the object every subscriber already holds
this.appState.cart$.next(cart);     // same reference: "nothing changed"
```

A search finds `.next(` called on this service from **61 files, 212 times**. Nobody can say who changed the currency to USD for one German shopper last Tuesday.

### Six levels of props

Meanwhile, Yash Saxena, the junior developer, has just shipped "loyalty price" on the category page. To get one boolean to the price tag, he added an input to five components that don't use it:

```text
StorefrontShell   currency, cart, isSignedIn, onAddToCart
`- CategoryPage   ...passes all four down, uses none
   `- ProductGrid ...passes all four down, uses none
      `- ProductRow    ...passes all four, uses none
         `- ProductCard  ...uses isSignedIn
            |- PriceTag         finally uses currency
            `- AddToCartButton  uses cart, onAddToCart
```

"It works," Yash says, "but I'm scared to rename anything." He's right to be. That's **prop drilling**: passing data through layers that only forward it.

### The whiteboard

Naina Oberoi, the CTO, asks one question: "How many places does the cart live?"

Riya counts on the whiteboard: `cartCount$`, `cart$`, the cart page's own field, the mini-cart's input copy, `localStorage`, and the server. **Six.**

"Which one is right?"

"The server."

"Then the browser keeps **one** copy of it, everyone reads that copy, and only that copy's owner changes it. What does it cost?"

"Three days for the cart," you say. "The pattern is the real fix. After that, every new feature asks the same question first: *what kind of state is this, and where does it live?*"

## How it works in plain English

### Five kinds of state

**In plain English:** "state" is what the app remembers. Different things have different owners, and each owner needs a different home.

**The everyday analogy:** a hotel stay. The booking system owns your reservation (server). Your curtains are up to you (client UI). The registration card is yours until you hand it in (form). The room number on your key card lets anyone find the room (URL). Your loyalty tier follows you all stay (session). Nobody stores the curtains in the booking system.

Most state arguments end once you notice that "state" is five different things, each with a different owner:

| Kind | QuickCart examples | Who owns the truth | Where it belongs |
|---|---|---|---|
| **Server state** | Products, cart, orders, stock | The backend | `httpResource` in a component, or a store wrapping an API |
| **Client UI state** | Mini-cart open, selected image, expanded rows | This browser tab | A signal in the component; a small service if shared |
| **Form state** | Checkout address, seller onboarding draft | The user, until submit | Signal Forms or reactive forms ([Chapter 8](#ng-forms)) |
| **URL state** | Category, search text, filters, sort, page | The address bar | Route and query params, bound to inputs |
| **Session state** | Signed-in user, currency, locale, feature flags | Auth and preferences | A root service with signals: set rarely, read everywhere |

The god service mixed all five. Filters are **URL state**: they belong in the address bar so they survive a refresh and can be shared. Only "is the mini-cart open?" was ever truly client state.

> **Aha!** The cart is **server state** wearing a client costume. The browser never *owns* it; it holds a *cache* of it. Once you see that, the question stops being "which store library?" and becomes "how do I keep one cache honest?"

> **Boundary check:** the five kinds are a thinking tool, not a law. Some state changes kind over its life: a checkout draft is form state until it's autosaved, and then it's server state with a draft flag. Ask the question again whenever the owner changes.

### Single source of truth: the departures board

**In plain English:** keep exactly one copy of each fact in the browser, give it one owner, and let every screen read that copy.

At an airport, the departures screens at gate 3, gate 40 and baggage claim never disagree. They don't each phone the airline. They all show **one system**, and only the airline's operations desk changes it.

That's a **single source of truth**: one owner per piece of state, many readers.

```mermaid
flowchart TB
  API["Cart API<br/>the real truth"] --> STORE["CartStore<br/>the one browser copy"]
  STORE --> BADGE["Header badge<br/>count"]
  STORE --> MINI["Mini-cart<br/>lines and subtotal"]
  STORE --> PAGE["Cart page<br/>steppers and remove"]
  STORE --> CHECK["Checkout summary"]
  TAB["Other tabs"] -.->|"version changed"| STORE
  STORE -.->|"snapshot"| LS["localStorage"]
```

Where the analogy breaks: airport screens may lag a few seconds; a badge that lags the cart page looks like a lie, so every reader must update in the same render.

> **Boundary check:** "single source of truth" is **per piece of state**, not "one global store": `CartStore`, `SessionStore` and `OrdersStore` each own their own facts. Across tabs and devices the browser copy is only a cache of the server.

### Unidirectional data flow

**In plain English:** data travels down to the screen; requests to change it travel back up to the one place allowed to change it. Never sideways.

**The everyday analogy:** a restaurant. Menus go out to the tables; orders come back through the waiter. Diners don't walk into the kitchen and adjust the soup, so the chef always knows what's on the stove.

Truth flows **one way**. State goes down to the templates as read-only signals. Events come back up as **calls to intention-revealing methods** (`add`, `setQuantity`, `remove`). Only those methods change state, and always by replacing it, never by editing it in place.

```mermaid
flowchart LR
  STATE["State<br/>private signals"] -->|"read-only signals"| VIEW["Templates"]
  VIEW -->|"user events<br/>click, input"| METHODS["Intention methods<br/>add, setQuantity, remove"]
  METHODS -->|"immutable update"| STATE
  METHODS -->|"HTTP"| SERVER["Server"]
  SERVER -->|"new cart"| METHODS
```

There's no `setCart()` and no public `.next()`. If you want to know who can change the cart, you read one file.

> **Boundary check:** one-way flow is about **shared** state. A text box bound with `model()` or a form control inside one component can be two-way; nothing else depends on it. Lift it into a store and it plays by the one-way rules.

### Immutability: a new box, not a repacked box

**In plain English:** never edit shared data where it sits. Make a new copy with the change in it, and swap the copy in.

Signals and `OnPush` both decide "did it change?" by **reference** (`Object.is`). Push an item into the existing array and the reference is the same, so as far as Angular knows nothing happened. That's exactly the mini-cart bug. Always produce a new object:

```ts
// Wrong: same box, repacked. Signals and OnPush see "no change".
cart.items.push(line);

// Right: a new box with new contents.
this.state.update((s) => ({ ...s, lines: [...s.lines, line] }));
```

Mark your models `readonly` (`readonly lines: readonly CartLine[]`) and the compiler rejects the first version.

> **Boundary check:** immutability copies the **path to the change**, not everything. `[...s.lines, line]` is a new array, but existing lines keep their references, so `OnPush` line components skip them. That structural sharing keeps copying cheap.

> **Mini-challenge:** Why does `cart.items.push(line); cart$.next(cart)` fail to update an `OnPush` child, while the same mistake *seems* to work in an old `Eager` component?

<details><summary>Answer</summary>

An `OnPush` child re-checks only when an input **reference** changes (or a signal it reads changes, or an event fires inside it). The pushed array is the same reference, so it's skipped. An `Eager` (old default) component is checked on every change-detection pass anyway, so it re-reads the mutated array and *looks* fine. The bug was always there; v22's `OnPush` default just made it visible. [Chapter 11](#ng-change-detection) goes deeper.

</details>

### Start local

**In plain English:** if only one component cares about a value, keep it inside that component.

**The everyday analogy:** keep your own pen in your pocket. Put it in the office cupboard and you'll need a sign-out sheet and an argument when it goes missing.

The cheapest state is state nobody else can see. The product gallery's selected image is a signal *in the gallery component*:

```ts
protected readonly selected = signal(0);
protected readonly current = computed(() => this.images()[this.selected()]);
```

Lift state up only when a **second** component needs it, and lift it only as far as it needs to go. "Might be shared one day" isn't a reason.

> **Boundary check:** local state dies with its component. That's usually the point, but it's also how Admin's product manager lost 40 minutes of edits in [Chapter 7](#ng-routing). Anything that must survive navigation belongs in a service, the URL or the server.

### Service with a signal: the shop counter

**In plain English:** a service that owns one piece of shared state, shows it to everyone, and only lets it change through a few named methods.

When several components need the same state, put it in a service built like a shop counter:

- **The stockroom is private.** A `private readonly` writable signal that only the service touches.
- **The shelf is public and read-only.** Expose `asReadonly()` signals and `computed` values like `count` and `subtotal`.
- **The till is the only way to change stock.** Public methods named after *intentions* (`add`, `remove`), not setters.
- **Every change is a new object**, through `update()`.

That's the whole pattern, and for most Angular apps it's enough. It has no dependencies, it's easy to test, and it reads like plain TypeScript. The production code below builds QuickCart's `CartStore` this way.

> **Legacy vs modern:** The `BehaviorSubject` version of this pattern needed `asObservable()` to hide `.next()`, `.value` for snapshots (an open invitation to mutate), `async` pipes or manual subscriptions, and `takeUntil(destroy$)` in `ngOnDestroy`. Signals give you `asReadonly()`, synchronous reads, template tracking and no cleanup.

> **Boundary check:** the pattern is a convention, not a guarantee. Nothing stops a teammate adding `setCart()` next year, so make it a code-review rule: no public writable signals or setters in stores.

**Edge cases and exceptions:**

- **A root store lives as long as the tab.** On the server it's per request, which is safe. In the browser, anything it subscribes to must be cleaned up or scoped to a page, as `OrdersStore` is.

### The facade: one reception desk

**In plain English:** a facade is one front door for a page. The page talks only to it, and it talks to whichever stores sit behind.

As features grow, a page may need the cart, the session and shipping options together. A **facade** is a service that gives a page one front door and hides which stores sit behind it:

```ts
@Injectable({ providedIn: 'root' })
export class CheckoutFacade {
  private readonly cart = inject(CartStore);
  private readonly session = inject(SessionStore);
  readonly canCheckout = computed(() => this.cart.count() > 0 && !this.cart.isSaving() && this.session.isSignedIn());
  placeOrder(): void { /* coordinates cart, payment and navigation */ }
}
```

Facades make migrations painless, because you can swap a service for a SignalStore behind one without touching a single component. Keep them **per feature**, though. A facade for "the whole app" is the god service again, with better manners.

> **Boundary check:** a facade that only forwards calls one-to-one is a layer with no job. It earns its place when it **combines** stores (like `canCheckout`) or **coordinates** them (like `placeOrder`).

### DI kills prop drilling

**In plain English:** instead of passing a value hand to hand through five components that don't need it, let the one component that does need it ask for it directly.

**The everyday analogy:** a note passed through five pupils gets read and smudged on the way; the teacher's intercom reaches the one desk that needs it.

Angular already has a way to hand something to any component, however deep: **dependency injection** ([Chapter 4](#ng-di)). `PriceTag` doesn't need `currency` passed through five parents. It asks for the session:

```ts
@Component({
  selector: 'qc-price-tag',
  imports: [CurrencyPipe],
  template: `{{ amount() | currency: session.currency() }}`,
})
export class PriceTag {
  readonly amount = input.required<number>();          // data that's really about this tag
  protected readonly session = inject(SessionStore);   // context from far above
}
```

The rule: **inputs for data that belongs to this instance; injection for context.** Need one store instance per subtree, such as one comparison panel each? Put the store in that component's `providers`, and every child inside gets the same instance.

> **Boundary check:** injection hides a dependency inside the component, which makes it harder to reuse somewhere the store doesn't exist. Design-system components shared with Admin, or shown in isolation in a component catalogue, should usually take **inputs**; app-specific components can inject.

> **Mini-challenge:** The design-system team wants a `PriceTag` that both the Storefront and Admin use. Admin has no `SessionStore`. Input or inject for the currency?

<details><summary>Answer</summary>

Input. A shared component shouldn't depend on one app's store. The Storefront injects `SessionStore` at its edge and passes the currency in; the shared piece stays portable.

</details>

### NgRx SignalStore in depth

**In plain English:** the service-with-signals pattern, assembled from ready-made parts.

**The everyday analogy:** flat-pack furniture with standard fittings: the same hinges and shelf pegs in every wardrobe, so you add a drawer unit without a carpenter. `withState`, `withEntities` and `withRequestStatus()` are the fittings.

Hand-written services are great until you write the same "loading, error, entities, load with `switchMap`" code for the twentieth time. **NgRx SignalStore** (`@ngrx/signals`; NgRx 22 requires Angular 22) is the same service-with-signals idea, built from small composable **features**:

- **`signalStore(...)`** creates an injectable class. Pass `{ providedIn: 'root' }` for a singleton, or list it in a component's `providers` for one instance per subtree.
- **`withState({...})`** declares state. Each top-level key becomes a read-only signal (and nested objects get deep signals).
- **`withComputed(store => ({...}))`** adds derived signals.
- **`withMethods(store => ({...}))`** adds methods. State changes go through **`patchState(store, partial or updater, ...)`**, which is immutable by design; state isn't writable from outside unless you opt in.
- **`rxMethod<T>(pipe(...))`** (from `@ngrx/signals/rxjs-interop`) turns an RxJS pipeline into a method you can call with a value, a signal or an observable. Call it with a **signal** and it re-runs whenever the signal changes.
- **`signalMethod<T>(fn)`** is the same idea without RxJS, for simple side effects driven by a value or a signal.
- **`withEntities<T>()`** (from `@ngrx/signals/entities`) adds normalised `ids`, `entityMap` and `entities`, with updaters such as `setAllEntities`, `setEntity`, `updateEntity` and `removeEntity`.
- **`withHooks({ onInit, onDestroy })`** runs code when the store is created or destroyed. The factory form `withHooks(store => {...})` lets you call `inject()` first.
- **`withProps(() => ({...}))`** attaches non-state properties, such as injected services. Members whose names start with `_` stay private to the store.
- **`withLinkedState`** derives writable state from other state, like `linkedSignal`.
- **`signalStoreFeature(...)`** bundles features into your own **custom feature**, so "request status" is written once and reused everywhere (`withRequestStatus()` below).
- **`getState(store)`** and **`watchState(store, fn)`** are handy for logging and debugging.
- **The Events plugin** (`@ngrx/signals/events`) adds Redux-style events and reducers to SignalStore. It appeared as experimental in NgRx 19.2/20, so check its current status before betting a team on it.

Choosing the operator inside `rxMethod` is the real skill ([Chapter 6](#ng-rxjs)):

| Job | Operator | Why |
|---|---|---|
| Load, search, filter (latest wins) | `switchMap` | Cancels stale reads |
| Add to cart, autosave | `mergeMap` or `concatMap` | Every write must reach the server, and cancelling doesn't un-send a request |
| Refund, pay | `exhaustMap` per order, plus an idempotency key | Ignores double clicks without dropping other orders |

**A worked example.** By year 3, QuickCart has six SignalStores, each once with its own differently named `loading` and `error` signals. `withRequestStatus()` replaced all six with one feature and one set of tests.

> **Boundary check:** SignalStore removes boilerplate, not decisions. You still choose the operator per method, decide what's server state, and keep stores small. A SignalStore with forty methods is a god service with better types.

**Edge cases and exceptions:**

- **`rxMethod` called with a signal keeps watching it** until its injector is destroyed. In a root store, that's the whole session, so call it from a component's injection context, or pass a plain value, when the watch should end with the page. Check the NgRx docs for the exact lifetime rules in your version.

### Classic NgRx: when you genuinely need it

**In plain English:** every change is written down as a named event first, and the current state is worked out from the list of events. You get a full history, at the cost of more code.

**The everyday analogy:** a bank ledger. Nobody edits the balance; tellers write entries, and the balance is calculated from them. An auditor can replay the day line by line, as Store DevTools does.

Classic **NgRx Store** is Redux for Angular. Components **dispatch actions** (events like "Refund Requested"), pure **reducers** compute the next state, **selectors** read it, and **effects** listen for actions to do async work and dispatch new ones. Every change is a named, serialisable event, which makes **Store DevTools** time travel possible.

```mermaid
flowchart LR
  C["Component"] -->|"dispatch"| A["Action<br/>Refund Requested"]
  A --> R["Reducer<br/>pure function"]
  R --> S["Store<br/>one state tree"]
  S -->|"selectors"| C
  A --> E["Effect"]
  E -->|"HTTP"| API["Refund API"]
  API --> E
  E -->|"new action"| A2["Refund Succeeded<br/>or Refund Failed"]
  A2 --> R
  S -.->|"every action recorded"| D["Store DevTools<br/>time travel"]
```

```ts
export const RefundActions = createActionGroup({
  source: 'Refunds',
  events: {
    'Refund Requested': props<{ orderId: string; amount: number; idempotencyKey: string }>(),
    'Refund Succeeded': props<{ orderId: string }>(),
    'Refund Failed': props<{ orderId: string; reason: string }>(),
  },
});

export const requestRefund = createEffect(
  (actions$ = inject(Actions), api = inject(RefundApi)) =>
    actions$.pipe(
      ofType(RefundActions.refundRequested),
      concatMap(({ orderId, amount, idempotencyKey }) =>       // one at a time, none dropped
        api.refund(orderId, amount, idempotencyKey).pipe(
          map(() => RefundActions.refundSucceeded({ orderId })),
          catchError(() => of(RefundActions.refundFailed({ orderId, reason: 'Refund failed' }))),
        ),
      ),
    ),
  { functional: true },
);
```

You wire it up with `provideStore()`, `provideState(...)`, `provideEffects(...)` and `provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() })`, and components read with `store.selectSignal(selector)`. **NgRx Entity** (`createEntityAdapter`) normalises collections.

You genuinely need it when you have:

- **many teams** that need one strict, enforced pattern;
- an **audit or event history** where "what happened, in what order" is a requirement (Pallavi would love that for refunds);
- **time-travel debugging** of complex flows;
- **many cross-cutting effects** reacting to the same events, such as analytics, undo/redo and websocket sync.

QuickCart uses it for exactly one area: Admin's refunds and disputes workflow.

> **Boundary check:** the history is only as good as your actions. `Set Refund Status` describes *how*, not *what happened*, and is useless to an auditor. Name actions as events, and keep them serialisable.

### Server state is a cache, not your state

**In plain English:** most of what you call "global state" is a copy of something the server knows. The questions are how old a copy may get and when to fetch a fresh one.

**The everyday analogy:** the morning newspaper is a cache of the world: fine at 9 a.m., stale by lunchtime, and useless for checking whether a train is running right now.

Here's the uncomfortable truth: most "global state" is a **cache of the server**. Caches need things you'd otherwise hand-write: de-duplicating identical requests, *stale-while-revalidate* (show cached data, refresh in the background), invalidation after writes, retries and background refetch.

Angular's `httpResource` covers per-component reads beautifully ([Chapter 9](#ng-http)), but it doesn't share a cache between components by key. When many screens read the same server data, you have three choices: a **store that wraps the API** (what QuickCart does for the cart and orders); the small HTTP cache interceptor from Chapter 9; or a **query library**. **TanStack Query for Angular** brings `injectQuery` and `injectMutation`, with keyed caching and invalidation. Its Angular adapter has long been published as `@tanstack/angular-query-experimental`, so check its current status first.

```ts
// Shape only: check the TanStack Query Angular docs for your version.
protected readonly orders = injectQuery(() => ({
  queryKey: ['orders', 'mine'],
  queryFn: () => lastValueFrom(this.http.get<Order[]>('/api/orders/mine')),
  staleTime: 60_000,
}));
```

**A worked example.** With `staleTime: 60_000`, Gopal's orders are fetched at 07:00:00. Back at 07:00:40, the cached list shows instantly with no request. Back at 07:01:30, it shows instantly and a background refetch swaps in the new list.

> **Boundary check:** stale-while-revalidate shows old data on purpose. Fine for a product list; not for the last unit in stock or a price at payment, which the server must re-check.

**Edge case:** **after a write, invalidate.** Marking an order packed should refresh or patch every cached list that contains it, or the list shows "picking" until its stale time runs out.

### Optimistic updates with rollback

**In plain English:** show the result of a change straight away, assume it worked, and quietly undo just that change if the server says no.

**The everyday analogy:** a waiter writes your order on the kitchen board before the chef has checked the fridge. If the fish has run out, the waiter rubs out **your fish**, not every order at the table.

Asha's phone takes 1.8 seconds to answer an add-to-cart. An **optimistic update** changes the screen *now*, assuming success, then reconciles with the server's answer:

```mermaid
sequenceDiagram
  participant U as Ishita
  participant B as Add to cart button
  participant S as CartStore
  participant API as Cart API
  U->>B: tap
  B->>S: add cable, 1
  S->>S: apply now, badge shows 3
  S->>API: POST /api/cart/lines
  alt success
    API-->>S: cart version 18
    S->>S: snap to server truth once nothing else is in flight
  else failure
    API-->>S: 503
    S->>S: undo exactly this change, badge back to 2
    S-->>U: toast, your cart has not changed
  end
```

Two subtleties separate a demo from production:

1. **Roll back with the inverse, not a snapshot.** Restoring "the cart before this add" also wipes out a *second* add that happened meanwhile. Undo *only this change* (subtract the quantity you added), and rollbacks stay correct even when changes overlap.
2. **Don't snap to a stale server answer.** If two adds are in flight and the first response arrives, it doesn't include the second add yet. Snap to the server's cart now and the badge flickers 3, 2, 3. Instead, **count in-flight writes**, keep the newest server cart (by `version`), and apply it when the count reaches zero.

**A worked example**, using `settle` from the production code. Ishita's cart is version 17 with one cable; she taps Add twice, quickly.

| Event | Badge | In flight | Newest server cart |
|---|---|---|---|
| Tap 1: begin | 2 | 1 | none |
| Tap 2: begin | 3 | 2 | none |
| Tap 1 succeeds: server cart v18, 2 cables | 3 (parked, no flicker) | 1 | v18 |
| Tap 2 succeeds: server cart v19, 3 cables | 3 (snaps to v19) | 0 | none |

> **Boundary check:** optimism suits changes that almost always succeed and are cheap to undo, like cart quantities. It's wrong for payments and refunds: Pallavi wants "processing" until the money has really moved.

**Edge case:** **editing a line that doesn't exist on the server yet.** A temporary `tmp-` line has no server id, so the cart page disables its buttons until the server answers. Without that, "remove" would send a `DELETE` for an id the server has never seen.

> **Mini-challenge:** same start (version 17, one cable, two quick taps), but tap 1 **fails** after tap 2 has started, and tap 2 then succeeds with server cart v18, 2 cables. Walk the badge through each event.

<details><summary>Answer</summary>

2, then 3 after the two begins. Tap 1 fails: `settle` applies the undo, so the badge drops to 2, with one write still in flight. Tap 2 succeeds with v18: nothing else is in flight, so the store snaps to v18 and the badge stays at 2. The failed add was undone without touching the successful one, which a snapshot restore would have wiped out.

</details>

### Persistence and cross-tab sync

**In plain English:** remember the cart between visits so the badge appears instantly, and let other open tabs know something changed so they can catch up.

**The everyday analogy:** a note on the fridge saying "bought milk". It doesn't contain the milk; it tells the next person to go and look. A version-number message is that note.

QuickCart keeps a snapshot of the cart in `localStorage` so the badge appears instantly on the next visit, then revalidates from the server. Four rules:

- **Never on the server.** SSR has no `localStorage`. Check the platform; Node even has a global `BroadcastChannel`, so feature detection alone isn't enough.
- **Restore after the first render** (`afterNextRender`), so the first client render matches the server's HTML ([Chapter 12](#ng-ssr)).
- **Persist with an `effect`** (syncing to a non-signal API is exactly what effects are for), but don't let its first run save the empty cart over the snapshot you haven't restored yet.
- **Never trust persisted prices.** The server recalculates at checkout.

For other tabs, the **`BroadcastChannel`** API lets same-origin tabs message each other (the `storage` event, which fires in *other* tabs when `localStorage` changes, is a fallback). Send a **hint, not data**: "cart is now version 18". A tab that's behind simply reloads from the server. Versions make echoes harmless: when tab B reloads to 18 and announces 18, tab A ignores it because it isn't newer.

> **Boundary check:** `BroadcastChannel` only reaches tabs of the **same origin in the same browser profile**. Ishita's phone and laptop never hear each other; the server is the only thing that syncs devices.

**Edge case:** **the tab that writes `localStorage` doesn't get its own `storage` event.** Only other tabs do, which is right for sync but confuses people testing in one tab.

### Normalisation: one copy of each thing

**In plain English:** store each real-world thing once, under its id, and have everything else point to it by id.

**The everyday analogy:** your phone's contacts. Messages don't each store a copy of your friend's name; they store a link to the contact. Rename the contact once and every conversation shows the new name.

Gopal, an operations manager, watches Admin's live orders dashboard for ten hours a day. The same customer and the same product appear in dozens of orders. Store them **nested**, and updating a product's stock means hunting through every order. Store them **normalised** (each entity once, by ID) and an update touches one place:

```text
Nested: copies everywhere
orders: [
  { id: QC-20417,
    customer: { name: 'Ishita' },
    lines: [ { product: {...} } ] } ]

Normalised: one copy, look up by id
orders:    { QC-20417: { customerId: c-7,
                         lineIds: [l1, l2] } }
customers: { c-7: { name: 'Ishita' } }
products:  { p-42: { name: 'USB-C cable',
                     stock: 18 } }
```

`withEntities` gives you this per collection. But don't normalise by reflex. If the server returns a view model shaped for one screen and nothing else shares it, keep it as it is.

**Edge case:** **dangling ids.** Remove a customer entity and any order still pointing at `c-7` now points at nothing. Handle the `undefined` in your `computed` joins, or remove dependents in the same update.

### The URL is state

**In plain English:** anything a user would want to bookmark, share or get back to with the Back button goes in the address bar.

**The everyday analogy:** a page number in a recipe book. Tell a friend "page 112" and they see exactly what you see. Keep your place in your head instead, and the moment you close the book it's gone.

Filters, sort order, search text and page number belong in the **URL**. Then refresh keeps them, Back works, links are shareable, and crawlers can see them. With `withComponentInputBinding()` ([Chapter 7](#ng-routing)), query params arrive as **signal inputs**. Feed those into `httpResource` and you have a complete, reactive search page **with no store at all**: URL to input, input to resource, resource to view. Change a filter by *navigating*, not by setting state.

> **Watch out!** With component input binding, a query param that's missing binds `undefined`, overriding your input's default. Type such inputs as optional, or normalise them with a `transform`.

> **Boundary check:** never put secrets or personal data in the URL. Addresses end up in browser history, server logs, analytics and the `Referer` header.

**Edge cases and exceptions:**

- **Hand-edited URLs.** `?sort=cheapest&page=-3` must not break the page. The `toSort` and `toPage` transforms in the production code turn nonsense into defaults.
- **Typing floods history.** Navigating on every keystroke in a search box adds a history entry per letter. Debounce, and pass `replaceUrl: true` for typing so Back goes to the previous page, not the previous letter.

> **Mini-challenge:** where does each live: (a) the sort order on the TVs category page; (b) whether the mini-cart drawer is open; (c) the shopper's chosen currency; (d) a half-filled seller onboarding form; (e) the list of the shopper's orders?

<details><summary>Answer</summary>

(a) The URL. (b) A local signal, or a small service if two components toggle it. (c) Session state in a root service. (d) Form state, autosaved if losing it would hurt. (e) Server state, behind `httpResource` or a store over the API.

</details>

## Modern vs legacy, and the trade-offs

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **Local signal** | Cheapest state | One component's UI | Shared data | Zero ceremony | Not shareable |
| **Service with signals** | One owner, readonly views | Most shared app state | Many teams needing a strict pattern | No dependencies, plain TypeScript | Conventions are on you |
| **Facade** | One door per feature | Pages that combine stores | As an app-wide "everything" service | Swap stores without touching components | Can grow back into a god service |
| **NgRx SignalStore** | Composable, typed features | Entities, async flows, shared custom features | Two signals and a method | Less boilerplate than Store; `rxMethod`, entities | A dependency and API to learn |
| **Classic NgRx Store** | Events, reducers, DevTools | Big teams, audit trails, time travel, many cross-cutting effects | Small or medium apps | Strict, traceable, great tooling | Most boilerplate; indirection |
| **Query library** | Server-cache features built in | Many screens reading the same server data | Mostly client state | Dedupe, stale-while-revalidate, invalidation | Another dependency; check maturity |
| **URL state** | Shareable, survives refresh | Filters, sort, search, paging | Secrets, large or private data | Back button and deep links for free | Strings only, so parse and validate |

| Legacy | Modern Angular 22 |
|---|---|
| Public `BehaviorSubject`s in a god service | Private writable signals, public readonly signals and `computed` |
| `cart$.value.items.push(...)` | `update()` with a new object; `readonly` models |
| `@Input()` drilled through six levels | Inputs for instance data; `inject()` for context |
| `subscribe` + `ngOnDestroy` + `Subject` | Signals in templates; `rxMethod` and `takeUntilDestroyed` clean up for you |
| `StoreModule.forRoot` / `EffectsModule` | `provideStore()`, `provideEffects()`, or SignalStore |
| Filters in a service | Query params bound to signal inputs |

| Other ecosystems | Closest Angular equivalent |
|---|---|
| **Redux Toolkit** (React): slices, actions, thunks; RTK Query for server data | Classic NgRx Store and Effects |
| **Zustand** (React): a tiny hook-based store with `set()` | Service with signals |
| **Pinia** (Vue): `defineStore` with state, getters, actions | NgRx SignalStore: `withState`, `withComputed`, `withMethods` |
| **TanStack Query** (React, Vue, Solid, Svelte) | `httpResource` per component, or TanStack Query's Angular adapter |
| **Svelte runes, Solid stores**: fine-grained signals | Angular signals themselves |

```mermaid
flowchart TB
  Q1["Who owns the truth?"] -->|"the server"| S1["Server state<br/>httpResource or a store over an API"]
  Q1 -->|"the address bar"| U1["URL state<br/>route and query params"]
  Q1 -->|"the user, until submit"| F1["Form state<br/>Signal Forms"]
  Q1 -->|"this browser"| Q2["How many components need it?"]
  Q2 -->|"one"| L1["Local signal"]
  Q2 -->|"a subtree"| L2["Store in component providers"]
  Q2 -->|"the whole app"| Q3["How complex is it?"]
  Q3 -->|"a few methods"| G1["Root service<br/>with signals"]
  Q3 -->|"entities and async flows"| G2["NgRx SignalStore"]
  Q3 -->|"many teams, audit, time travel"| G3["Classic NgRx Store"]
```

> **How to choose:** First ask *who owns the truth*. The server's data is a cache, the URL's data lives in the URL, and forms own drafts. For what's left, start with a local signal, lift it into a service with signals when it's shared, reach for SignalStore when the same patterns repeat, and choose classic NgRx Store only when you can name the audit, team or tooling requirement that justifies it.

> **Mini-challenge:** Admin's new "returns" screen needs a list of returns from the API, filters, a selected row and an "approve" button. Two developers will work on it. Which approach from the table?

<details><summary>Answer</summary>

Filters in the URL; the selected row as a local signal or a `linkedSignal`; the list and "approve" in a page-provided SignalStore with `withEntities` and `withRequestStatus()`, because that's the entity-plus-async pattern it was built for. Classic Store would need a named reason, and two developers isn't one.

</details>

## The production code

The cart three ways, one shared set of rules, and three screens reading one source. File names use the CLI's v20+ style (`cart-store.ts`); older projects use suffixes like `.service.ts` and `.component.ts`.

**`src/app/cart/cart-models.ts`**

```ts
export interface CartLine {
  readonly id: string;              // server line id, or "tmp-<productId>" while optimistic
  readonly productId: string;
  readonly name: string;
  readonly unitPrice: number;       // for display: the server recalculates at checkout
  readonly quantity: number;
}

export interface Cart {
  readonly version: number;         // the server increments it on every change
  readonly currency: string;
  readonly lines: readonly CartLine[];
}

export interface ProductSummary { readonly id: string; readonly name: string; readonly price: number; }

export const EMPTY_CART: Cart = { version: 0, currency: 'EUR', lines: [] };
```

**`src/app/cart/cart-logic.ts`**: pure functions with no Angular, shared by both store versions and trivially testable.

```ts
import { Cart, CartLine, EMPTY_CART, ProductSummary } from './cart-models';

export interface CartState {
  readonly cart: Cart;              // what every screen shows: server truth plus optimistic changes
  readonly inFlight: number;        // writes waiting for the server
  readonly newest: Cart | null;     // newest server cart seen while writes were in flight
}
export const INITIAL_CART_STATE: CartState = { cart: EMPTY_CART, inFlight: 0, newest: null };

export const countOf = (c: Cart) => c.lines.reduce((n, l) => n + l.quantity, 0);
export const subtotalOf = (c: Cart) => c.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
export const isTemporary = (line: CartLine) => line.id.startsWith('tmp-');

export function addQuantity(cart: Cart, p: ProductSummary, quantity: number): Cart {
  const exists = cart.lines.some((l) => l.productId === p.id);
  return {
    ...cart,
    lines: exists
      ? cart.lines.map((l) => (l.productId === p.id ? { ...l, quantity: l.quantity + quantity } : l))
      : [...cart.lines, { id: `tmp-${p.id}`, productId: p.id, name: p.name, unitPrice: p.price, quantity }],
  };
}

/** The exact inverse of addQuantity, so rollbacks stay correct when changes overlap. */
export function removeQuantity(cart: Cart, productId: string, quantity: number): Cart {
  return {
    ...cart,
    lines: cart.lines
      .map((l) => (l.productId === productId ? { ...l, quantity: l.quantity - quantity } : l))
      .filter((l) => l.quantity > 0),
  };
}

export function withQuantity(cart: Cart, lineId: string, quantity: number): Cart {
  return { ...cart, lines: cart.lines.map((l) => (l.id === lineId ? { ...l, quantity } : l)).filter((l) => l.quantity > 0) };
}

export function restoreLine(cart: Cart, line: CartLine): Cart {
  const exists = cart.lines.some((l) => l.id === line.id);
  return { ...cart, lines: exists ? cart.lines.map((l) => (l.id === line.id ? line : l)) : [...cart.lines, line] };
}

const newer = (a: Cart | null, b: Cart | null) => (!a ? b : !b ? a : b.version > a.version ? b : a);

/** Start an optimistic write. */
export const begin = (s: CartState, change: (c: Cart) => Cart): CartState =>
  ({ ...s, cart: change(s.cart), inFlight: s.inFlight + 1 });

/** A write finished (server cart on success, undo on failure). Snap to the truth only when nothing else is in flight. */
export function settle(s: CartState, server: Cart | null, undo?: (c: Cart) => Cart): CartState {
  const newest = newer(s.newest, server);
  const inFlight = Math.max(0, s.inFlight - 1);
  if (inFlight === 0 && newest) return { cart: newest, inFlight: 0, newest: null };
  return { cart: undo ? undo(s.cart) : s.cart, inFlight, newest };
}

/** A fresh read arrived. While writes are in flight, park it; otherwise it wins. */
export const received = (s: CartState, server: Cart): CartState =>
  s.inFlight > 0 ? { ...s, newest: newer(s.newest, server) } : { ...s, cart: server };
```

**`src/app/cart/cart-api.ts`**: every write returns the whole cart, so the client can reconcile.

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Cart } from './cart-models';

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);
  get(): Observable<Cart> { return this.http.get<Cart>('/api/cart'); }
  addLine(productId: string, quantity: number): Observable<Cart> {
    return this.http.post<Cart>('/api/cart/lines', { productId, quantity },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } });   // safe if anything replays it
  }
  setQuantity(lineId: string, quantity: number): Observable<Cart> {
    return quantity > 0
      ? this.http.put<Cart>(`/api/cart/lines/${lineId}`, { quantity })
      : this.http.delete<Cart>(`/api/cart/lines/${lineId}`);
  }
}
```

**`src/app/cart/cart-store.ts`**: version 1, a service with signals.

```ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { Notifier } from '../core/notifier';
import { CartApi } from './cart-api';
import {
  CartState, INITIAL_CART_STATE, addQuantity, begin, countOf, received, removeQuantity,
  restoreLine, settle, subtotalOf, withQuantity,
} from './cart-logic';
import { Cart, CartLine, ProductSummary } from './cart-models';

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CartApi);
  private readonly notifier = inject(Notifier);

  // 1. The stockroom: private and writable. Only this class changes the cart.
  private readonly state = signal<CartState>(INITIAL_CART_STATE);
  private readonly loadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private loading: Subscription | null = null;

  // 2. The shelf: public and read-only. Every screen reads these.
  readonly cart = computed(() => this.state().cart);
  readonly lines = computed(() => this.cart().lines);
  readonly count = computed(() => countOf(this.cart()));
  readonly subtotal = computed(() => subtotalOf(this.cart()));
  readonly currency = computed(() => this.cart().currency);
  readonly version = computed(() => this.cart().version);
  readonly isSaving = computed(() => this.state().inFlight > 0);
  readonly status = this.loadState.asReadonly();

  // 3. The till: intention-revealing methods. There is no setCart().
  load(): void {
    this.loading?.unsubscribe();                                // latest read wins, like switchMap
    this.loadState.set('loading');
    this.loading = this.api.get().subscribe({
      next: (cart) => {
        this.state.update((s) => received(s, cart));
        this.loadState.set('ready');
      },
      error: () => this.loadState.set('error'),
    });
  }

  add(product: ProductSummary, quantity = 1): void {
    this.write((c) => addQuantity(c, product, quantity), this.api.addLine(product.id, quantity),
      (c) => removeQuantity(c, product.id, quantity), `We couldn't add ${product.name}. Your cart hasn't changed.`);
  }

  setQuantity(line: CartLine, quantity: number): void {
    if (quantity === line.quantity) return;
    this.write((c) => withQuantity(c, line.id, quantity), this.api.setQuantity(line.id, quantity),
      (c) => restoreLine(c, line), `We couldn't update ${line.name}. Please try again.`);
  }

  remove(line: CartLine): void { this.setQuantity(line, 0); }

  /** Another tab announced a version: treat it as a hint and re-read the truth. */
  refreshIfOlderThan(version: number): void { if (version > this.version()) this.load(); }

  /** A persisted snapshot: used only if nothing fresher has arrived yet. */
  restoreSnapshot(cart: Cart): void {
    this.state.update((s) => (s.inFlight === 0 && s.cart.version === 0 ? { ...s, cart } : s));
  }

  private write(change: (c: Cart) => Cart, request$: Observable<Cart>, undo: (c: Cart) => Cart, failure: string): void {
    this.state.update((s) => begin(s, change));                 // optimistic: the badge moves now
    request$.subscribe({
      next: (server) => this.state.update((s) => settle(s, server)),
      error: () => {
        this.state.update((s) => settle(s, null, undo));        // undo only this change
        this.notifier.error(failure);
      },
    });
  }
}
```

**`src/app/shared/with-request-status.ts`**: a custom SignalStore feature, written once and reused by every store.

```ts
import { computed } from '@angular/core';
import { signalStoreFeature, withComputed, withState } from '@ngrx/signals';

export type RequestStatus = 'idle' | 'pending' | 'fulfilled' | { readonly error: string };

export function withRequestStatus() {
  return signalStoreFeature(
    withState<{ requestStatus: RequestStatus }>({ requestStatus: 'idle' }),
    withComputed(({ requestStatus }) => ({
      isPending: computed(() => requestStatus() === 'pending'),
      error: computed(() => {
        const status = requestStatus();
        return typeof status === 'object' ? status.error : null;
      }),
    })),
  );
}

export const setPending = () => ({ requestStatus: 'pending' as const });
export const setFulfilled = () => ({ requestStatus: 'fulfilled' as const });
export const setError = (error: string) => ({ requestStatus: { error } });
```

**`src/app/cart/cart-signal-store.ts`**: version 2, the same cart as an NgRx SignalStore, built on the same pure functions. Pick one version per app; the widgets below inject version 1, and swapping is a one-line change per component (or none, behind a facade).

```ts
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, computed, inject } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withProps, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { mergeMap, pipe, switchMap, tap } from 'rxjs';
import { Notifier } from '../core/notifier';
import { setError, setFulfilled, setPending, withRequestStatus } from '../shared/with-request-status';
import { CartApi } from './cart-api';
import { CartState, INITIAL_CART_STATE, addQuantity, begin, countOf, received, removeQuantity, settle, subtotalOf } from './cart-logic';
import { ProductSummary } from './cart-models';

export const CartSignalStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>(INITIAL_CART_STATE),
  withRequestStatus(),
  withProps(() => ({ _api: inject(CartApi), _notifier: inject(Notifier) })),   // "_" keeps them private
  withComputed(({ cart, inFlight }) => ({
    lines: computed(() => cart().lines),
    count: computed(() => countOf(cart())),
    subtotal: computed(() => subtotalOf(cart())),
    isSaving: computed(() => inFlight() > 0),
  })),
  withMethods((store) => ({
    load: rxMethod<void>(pipe(
      tap(() => patchState(store, setPending())),
      switchMap(() => store._api.get().pipe(tapResponse({
        next: (cart) => patchState(store, (s) => received(s, cart), setFulfilled()),
        error: () => patchState(store, setError('We could not load your cart.')),
      }))),
    )),
    add: rxMethod<{ product: ProductSummary; quantity: number }>(pipe(
      tap(({ product, quantity }) => patchState(store, (s) => begin(s, (c) => addQuantity(c, product, quantity)))),
      mergeMap(({ product, quantity }) => store._api.addLine(product.id, quantity).pipe(tapResponse({
        next: (server) => patchState(store, (s) => settle(s, server)),
        error: () => {
          patchState(store, (s) => settle(s, null, (c) => removeQuantity(c, product.id, quantity)));
          store._notifier.error(`We couldn't add ${product.name}. Your cart hasn't changed.`);
        },
      }))),                                                     // mergeMap, never switchMap, for writes
    )),
  })),
  withHooks((store) => {
    const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    return { onInit: () => { if (isBrowser) store.load(); } };
  }),
);
```

**`src/app/admin/orders/orders-store.ts`**: Gopal's live dashboard, with entities, `rxMethod`, `signalMethod` and a live feed. It's provided by the orders page, so leaving the page destroys the store and closes the feed. No more six-hour leaks.

```ts
import { computed, inject } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalMethod, signalStore, withComputed, withHooks, withMethods, withProps, withState } from '@ngrx/signals';
import { setAllEntities, setEntity, updateEntity, withEntities } from '@ngrx/signals/entities';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, debounceTime, map, pipe, switchMap, tap } from 'rxjs';
import { Notifier } from '../../core/notifier';
import { setError, setFulfilled, setPending, withRequestStatus } from '../../shared/with-request-status';
import { Order, OrderFeed, OrderFilter, OrderStatus, OrdersApi } from './orders-api';

export const OrdersStore = signalStore(
  withEntities<Order>(),
  withState<{ filter: OrderFilter; selectedId: string | null }>({ filter: { status: 'all', warehouse: 'all' }, selectedId: null }),
  withRequestStatus(),
  withProps(() => ({ _api: inject(OrdersApi), _feed: inject(OrderFeed), _notifier: inject(Notifier) })),
  withComputed(({ entities, entityMap, filter, selectedId }) => ({
    visible: computed(() => entities().filter((o) =>
      (filter().status === 'all' || o.status === filter().status) &&
      (filter().warehouse === 'all' || o.warehouse === filter().warehouse))),
    selected: computed(() => { const id = selectedId(); return id ? entityMap()[id] ?? null : null; }),
  })),
  withMethods((store) => ({
    setFilter: (change: Partial<OrderFilter>) => patchState(store, (s) => ({ filter: { ...s.filter, ...change } })),
    select: signalMethod<string | null>((id) => patchState(store, { selectedId: id })),
    load: rxMethod<OrderFilter>(pipe(
      debounceTime(250),
      tap(() => patchState(store, setPending())),
      switchMap((filter) => store._api.search(filter).pipe(tapResponse({
        next: (orders) => patchState(store, setAllEntities(orders), setFulfilled()),
        error: () => patchState(store, setError('Orders could not be loaded.')),
      }))),
    )),
    markPacked: rxMethod<string>(pipe(
      map((id): { id: string; previous: OrderStatus } => ({ id, previous: store.entityMap()[id]?.status ?? 'picking' })),
      tap(({ id }) => patchState(store, updateEntity({ id, changes: { status: 'packed' } }))),   // optimistic
      concatMap(({ id, previous }) => store._api.markPacked(id).pipe(tapResponse({
        next: (order) => patchState(store, setEntity(order)),
        error: () => {
          patchState(store, updateEntity({ id, changes: { status: previous } }));
          store._notifier.error(`Order ${id} couldn't be marked as packed.`);
        },
      }))),
    )),
    connectFeed: rxMethod<void>(pipe(
      switchMap(() => store._feed.updates()),
      tap((order) => patchState(store, setEntity(order))),      // live updates touch one entity
    )),
  })),
  withHooks({
    onInit(store) {
      store.load(store.filter);                                 // a signal: reloads whenever the filter changes
      store.connectFeed();
    },
  }),
);
```

**`src/app/admin/orders/orders-api.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type OrderStatus = 'placed' | 'picking' | 'packed' | 'shipped' | 'cancelled';
export interface Order {
  readonly id: string; readonly customerName: string; readonly status: OrderStatus;
  readonly total: number; readonly currency: string; readonly warehouse: string; readonly placedAt: string;
}
export interface OrderFilter { readonly status: OrderStatus | 'all'; readonly warehouse: string; }

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  search(f: OrderFilter): Observable<Order[]> { return this.http.get<Order[]>('/api/admin/orders', { params: { ...f } }); }
  markPacked(id: string): Observable<Order> { return this.http.post<Order>(`/api/admin/orders/${id}/packed`, null); }
}

/** Server-sent events: the browser reconnects automatically. Admin is client-rendered. */
@Injectable({ providedIn: 'root' })
export class OrderFeed {
  updates(): Observable<Order> {
    return new Observable<Order>((subscriber) => {
      const source = new EventSource('/api/admin/orders/stream');
      source.addEventListener('order', (e) => subscriber.next(JSON.parse((e as MessageEvent<string>).data) as Order));
      return () => source.close();                              // runs when the store is destroyed
    });
  }
}
```

**`src/app/cart/cart-sync.ts`**: persistence and cross-tab sync, SSR-safe.

```ts
import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, afterNextRender, effect, inject, signal } from '@angular/core';
import { Cart } from './cart-models';
import { CartStore } from './cart-store';

const KEY = 'qc.cart.v1';                                       // version the key, not just the data
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class CartSync {
  private readonly store = inject(CartStore);
  private readonly restored = signal(false);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;       // no storage or channels on the server

    afterNextRender(() => {                                     // after hydration: first render matches SSR
      const snapshot = read();
      if (snapshot) this.store.restoreSnapshot(snapshot);
      this.restored.set(true);
      this.store.load();                                        // then revalidate from the server
    });

    effect(() => {                                              // reading restored() first stops the first run
      if (this.restored()) write(this.store.cart());            // saving the empty cart over the snapshot
    });

    const channel = new BroadcastChannel('qc-cart');
    channel.onmessage = (e: MessageEvent<{ version: number }>) => this.store.refreshIfOlderThan(e.data.version);
    effect(() => {
      const version = this.store.version();                     // a hint, not data; versions stop echoes
      if (this.restored() && version > 0) channel.postMessage({ version });
    });
    inject(DestroyRef).onDestroy(() => channel.close());
  }
}

function read(): Cart | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { savedAt: number; cart: Cart } | null;
    return saved && Date.now() - saved.savedAt < MAX_AGE_MS ? saved.cart : null;
  } catch {
    return null;                                                // private mode, corrupt JSON: start empty
  }
}

function write(cart: Cart): void {
  try { localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), cart })); } catch { /* quota: a nicety */ }
}
```

Start it once in `app.config.ts`: `provideAppInitializer(() => { inject(CartSync); })`.

Here's what `CartSync` does when a shopper comes back, and how a second tab hears about it without an echo loop:

```mermaid
sequenceDiagram
  participant SV as SSR server
  participant TA as Tab A
  participant LS as localStorage
  participant API as Cart API
  participant TB as Tab B
  SV-->>TA: HTML rendered with no cart yet
  TA->>TA: hydrate, so the first render matches the server
  TA->>LS: afterNextRender reads qc.cart.v1
  LS-->>TA: snapshot under 24 hours old, the badge shows it
  TA->>API: load, revalidate from the server
  API-->>TA: cart version 18
  TA->>LS: effect saves the new snapshot
  TA->>TB: BroadcastChannel qc-cart says version 18
  TB->>API: load, because 18 is newer than its copy
  API-->>TB: cart version 18
  TB->>TA: version 18 announced back
  TA->>TA: ignored, not newer
```

**`src/app/layout/cart-badge.ts`**, **`mini-cart.ts`** and **`add-to-cart-button.ts`**: three widgets, one source.

```ts
import { CurrencyPipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isTemporary } from '../cart/cart-logic';
import { ProductSummary } from '../cart/cart-models';
import { CartStore } from '../cart/cart-store';

@Component({
  selector: 'qc-cart-badge',
  imports: [RouterLink],
  template: `
    <a routerLink="/cart" [attr.aria-label]="'Cart, ' + cart.count() + ' items'">
      <span class="icon-cart" aria-hidden="true"></span>
      @if (cart.count() > 0) { <span class="badge" aria-hidden="true">{{ cart.count() }}</span> }
    </a>
  `,
})
export class CartBadge {
  protected readonly cart = inject(CartStore);
}

@Component({
  selector: 'qc-mini-cart',
  imports: [CurrencyPipe, RouterLink],
  template: `
    <aside aria-labelledby="mini-cart-title">
      <h2 id="mini-cart-title">Your cart ({{ cart.count() }})</h2>
      @for (line of cart.lines(); track line.productId) {
        <p [class.pending]="isTemporary(line)">{{ line.quantity }} × {{ line.name }}</p>
      } @empty {
        <p>Your cart is empty.</p>
      }
      <p>Subtotal {{ cart.subtotal() | currency: cart.currency() }}</p>
      <a routerLink="/cart">View cart</a>
    </aside>
  `,
})
export class MiniCart {
  protected readonly cart = inject(CartStore);
  protected readonly isTemporary = isTemporary;
}

@Component({
  selector: 'qc-add-to-cart-button',
  template: `<button type="button" (click)="cart.add(product())">Add to cart</button>`,
})
export class AddToCartButton {
  readonly product = input.required<ProductSummary>();          // instance data: an input
  protected readonly cart = inject(CartStore);                  // context: injected, never drilled
}
```

**`src/app/cart/cart-page.html`** (its class is just `protected readonly cart = inject(CartStore)` plus `isTemporary`):

```html
<h1>Your cart</h1>
<p class="visually-hidden" aria-live="polite">{{ cart.count() }} items in your cart</p>

@if (cart.status() === 'error') {
  <p role="alert">We couldn't load your cart. <button type="button" (click)="cart.load()">Try again</button></p>
}

<ul>
  @for (line of cart.lines(); track line.productId) {
    <li>
      <span>{{ line.name }}</span>
      <button type="button" [disabled]="isTemporary(line)" (click)="cart.setQuantity(line, line.quantity - 1)"
              [attr.aria-label]="'One fewer ' + line.name">−</button>
      <span>{{ line.quantity }}</span>
      <button type="button" [disabled]="isTemporary(line)" (click)="cart.setQuantity(line, line.quantity + 1)"
              [attr.aria-label]="'One more ' + line.name">+</button>
      <button type="button" [disabled]="isTemporary(line)" (click)="cart.remove(line)">Remove</button>
    </li>
  } @empty {
    <li>Your cart is empty.</li>
  }
</ul>
<p>Subtotal: {{ cart.subtotal() | currency: cart.currency() }}</p>
```

**`src/app/catalog/category-page.ts`**: the URL as state. No store, no subscriptions.

```ts
import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, inject, input } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Page, Product } from './product-api';

type SortOrder = 'relevance' | 'price-asc' | 'price-desc';
const toSort = (v: string | undefined): SortOrder => (v === 'price-asc' || v === 'price-desc' ? v : 'relevance');
const toPage = (v: string | undefined): number => Math.max(1, Number(v) || 1);

@Component({
  selector: 'qc-category-page',
  imports: [CurrencyPipe, RouterLink],
  template: `
    <select #s [value]="sort()" (change)="setSort(s.value)" aria-label="Sort by">
      <option value="relevance">Relevance</option>
      <option value="price-asc">Price, low to high</option>
      <option value="price-desc">Price, high to low</option>
    </select>
    @if (results.hasValue()) {
      @for (p of results.value().items; track p.id) {
        <p>{{ p.name }}, {{ p.price | currency: p.currency }}</p>
      }
      <a routerLink="." [queryParams]="{ page: page() + 1 }" queryParamsHandling="merge">Next page</a>
    }
  `,
})
export class CategoryPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  // /c/:category?q=&sort=&page=  bound by withComponentInputBinding(). Missing params arrive as undefined.
  readonly category = input.required<string>();
  readonly q = input<string>();
  readonly sort = input<SortOrder, string | undefined>('relevance', { transform: toSort });
  readonly page = input<number, string | undefined>(1, { transform: toPage });

  protected readonly results = httpResource<Page<Product>>(() => ({
    url: '/api/catalog/products',
    params: { category: this.category(), q: this.q() ?? '', sort: this.sort(), page: this.page() },
  }));

  protected setSort(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sort: toSort(value), page: 1 },
      queryParamsHandling: 'merge',
    });
  }
}
```

> **Try this yourself:** Because `cart-logic.ts` has no Angular in it, you can test the hard cases without `TestBed`. Begin two adds of the same cable, settle the first with a server cart of quantity 1, and assert the count is still 2 (no flicker). Then fail the second add with its undo, settle the first, and assert the count is 1. Five lines each, run in milliseconds ([Chapter 14](#ng-testing)).

> **Mini-challenge:** to "share it with the reports page", Yash changes `OrdersStore` to `signalStore({ providedIn: 'root' }, ...)`. Everything still works. What has quietly come back?

<details><summary>Answer</summary>

The six-hour leak. A root store is never destroyed, so the `EventSource` feed opened in `onInit` stays open for the life of the tab, long after Gopal leaves the page. Keep it page-provided, and give the reports page its own instance.

</details>

### Production guardrails

- [ ] **Every piece of state has one owner.** Name it before writing code: server, client UI, form, URL or session.
- [ ] **No public writable state.** Private writable signals, public `asReadonly()` and `computed`; no `setX()` methods, no public subjects.
- [ ] **Immutable updates only**, with `readonly` models so the compiler rejects `push`.
- [ ] **Inputs for instance data, `inject()` for context.** More than two levels of pass-through is a smell.
- [ ] **Writes never use `switchMap`.** Use `mergeMap` or `concatMap`, plus idempotency keys; `exhaustMap` only per order for payments and refunds.
- [ ] **Optimistic updates roll back by inverse**, count in-flight writes, and reconcile with the newest server version.
- [ ] **Persistence is browser-only**, restored after first render, guarded against the first-run overwrite, versioned, size-capped, wrapped in `try`/`catch`, and never trusted for prices.
- [ ] **Cross-tab messages are version hints**, not data.
- [ ] **Filters, sort, search and paging live in the URL**; pagination uses links, not buttons.
- [ ] **Feature stores are provided by their page** when they hold live subscriptions, so they're destroyed on exit.
- [ ] **Classic NgRx Store only with a named reason**: team scale, audit history, time travel or cross-cutting effects.

## War stories

> **Production war story:** *The cart that cancelled itself.* Before the rewrite, Yash's first SignalStore draft used `switchMap` for add-to-cart. Ishita tapped "+" three times quickly; `switchMap` cancelled the first two requests in the browser, but the server had already received and processed them. The UI showed 1 and the server had 3, which was the same bug the chapter started with, in a new costume. Yash spotted it himself in the network tab, and the operator table above is his. **Lesson:** cancelling an HTTP request stops you *listening*; it doesn't un-send it. Writes use `mergeMap` or `concatMap`, and the client reconciles with the server.

Here's what Yash saw in the network tab:

```mermaid
sequenceDiagram
  participant I as Ishita
  participant S as Draft SignalStore
  participant API as Cart API
  I->>S: tap plus
  S->>API: POST add, request 1
  I->>S: tap plus
  S->>S: switchMap stops listening to request 1
  S->>API: POST add, request 2
  I->>S: tap plus
  S->>S: switchMap stops listening to request 2
  S->>API: POST add, request 3
  API->>API: all three requests already arrived and were processed
  Note over I,API: the UI shows 1, the server cart has 3
```

> **Production war story:** *The effect that ate the cart.* The first version of `CartSync` persisted with a plain `effect(() => write(store.cart()))`. Its first run happened before the snapshot was restored, so it saved an empty cart over every returning shopper's saved one. Badges showed 0 until the API answered, and on Asha's slow connection that was three seconds of "your cart is empty". **Lesson:** effects run once immediately. Gate persistence on a `restored` signal, and read the gate *first* so the effect tracks it.

> **Production war story:** *The store that became a database.* A pattern many teams report: a Redux-style store grows to hold every server response "so components can share it". Two years later it has hundreds of actions, hand-rolled loading flags for each, cache invalidation bugs everywhere, and a normalisation layer nobody fully understands. Teams that migrate usually move server data to a query library or resource-based reads, and the global store shrinks to a small slice of genuine client state. **Lesson:** server state is a cache. Treat it like one, and keep your global store for what the server doesn't know.

## Interview corner

**Q: What are the different kinds of state in a frontend app, and where should each live?**
Server state (a cache: resources, an API-backed store or a query library), client UI state (local signals), form state (forms), URL state (route and query params) and session state (a root service). Most bugs come from storing one kind as another. More in the [Tier 2 bank](#ng-interview-tier2).

**Q: Service with signals, NgRx SignalStore, or classic NgRx Store?**
Start with a service with signals: private writable, public readonly, intention methods, immutable updates. Move to SignalStore when you repeat entity and async patterns and want composable features. Choose classic Store when you can name the need: many teams, an audit trail, time travel or many cross-cutting effects. See the [Tier 3 bank](#ng-interview-tier3).

**Q: How do you implement an optimistic update safely?**
Apply the change immediately, send the request with an idempotency key, and on failure apply the *inverse* of that one change rather than restoring a snapshot. Count in-flight writes and reconcile with the newest server version only when none remain. Use `mergeMap` or `concatMap`, never `switchMap`. A good [live-coding exercise](#ng-interview-practical).

**Q: What's wrong with a service full of public `BehaviorSubject`s?**
Anyone can call `.next()` from anywhere, so there's no single owner and no traceability. `.value` invites in-place mutation that `OnPush` and signals can't see, and every subscriber needs manual cleanup. Signals with private writers fix all three. See the [Tier 1 bank](#ng-interview-tier1).

**Q: Why should filters live in the URL?**
Refresh, Back, bookmarks, sharing and crawlers all work for free, and with component input binding they become signal inputs that drive `httpResource` directly, with no store needed.

## Check your understanding

1. The badge shows 2 and the cart page 3. What's the first question to ask?

<details><summary>Answer</summary>

"How many copies of the cart are there?" The fix is one copy with one owner, not better syncing.

</details>

2. Why does a `switchMap` on add-to-cart leave the server with more items than the screen?

<details><summary>Answer</summary>

Cancelling stops the browser **listening**; the server has already processed the earlier requests. Writes use `mergeMap` or `concatMap`.

</details>

3. An add fails while another add is in flight. Why undo by inverse rather than restoring the snapshot from before the add?

<details><summary>Answer</summary>

The snapshot predates the second add too, so restoring it would wipe out a change that's still on its way to succeeding.

</details>

4. Filters for Gopal's order list: a service signal or query params?

<details><summary>Answer</summary>

Query params. They survive a refresh, work with Back and can be shared with a colleague, and they bind straight to signal inputs.

</details>

5. When would you pick classic NgRx Store over SignalStore?

<details><summary>Answer</summary>

When you can name the need: an audit trail, time travel, many teams needing one pattern, or many cross-cutting effects. QuickCart's refunds workflow is the example.

</details>

## Key takeaways

1. **Ask "who owns the truth?" first.** Server, client UI, form, URL or session: each has a different home.
2. **One copy, one owner, many readers.** The badge, mini-cart and cart page read the same signals.
3. **State flows down, intentions flow up.** No public setters, no public subjects.
4. **New box, not repacked box.** Immutability is what makes signals and `OnPush` see changes.
5. **Start local; lift only when shared; inject context instead of drilling it.**
6. **A service with signals is enough for most apps.** SignalStore adds composable features; classic NgRx earns its place with audit, scale and tooling needs.
7. **Pick the flattening operator by job**: `switchMap` for reads, `mergeMap` or `concatMap` for writes.
8. **Optimistic updates roll back by inverse and reconcile by version.**
9. **Persist in the browser only, after hydration, and never trust persisted prices.** Sync tabs with version hints.
10. **The URL is state.** Filters in query params plus `httpResource` need no store at all.

Next: Black Friday arrives, the storefront refreshes every second, and a carousel stops updating after the v22 upgrade. On to [Chapter 11: Change detection internals and zoneless Angular](#ng-change-detection).

## Sources

- angular.dev, **Signals** guide (`signal`, `computed`, `effect`, `linkedSignal`): https://angular.dev/guide/signals
- angular.dev, **Dependency injection** guide: https://angular.dev/guide/di
- angular.dev, **Routing** guide (component input binding, query params): https://angular.dev/guide/routing
- angular.dev, **HTTP client** guide (`httpResource`): https://angular.dev/guide/http
- angular.dev, **Style guide**: https://angular.dev/style-guide
- NgRx docs, **Signals** and **SignalStore** (state, computed, methods, hooks, props, entities, custom features, RxJS integration, events): https://ngrx.io/guide/signals
- NgRx docs, **Store**: https://ngrx.io/guide/store
- NgRx docs, **Effects**: https://ngrx.io/guide/effects
- NgRx docs, **Entity**: https://ngrx.io/guide/entity
- NgRx docs, **Store DevTools**: https://ngrx.io/guide/store-devtools
- ngrx-toolkit (community extensions such as Redux DevTools for SignalStore): https://github.com/angular-architects/ngrx-toolkit
- RxJS documentation (`switchMap`, `mergeMap`, `concatMap`, `exhaustMap`): https://rxjs.dev/
- TanStack Query (Angular adapter): https://tanstack.com/query/latest
- Redux Toolkit: https://redux-toolkit.js.org/
- Redux Style Guide: https://redux.js.org/style-guide/
- Zustand: https://github.com/pmndrs/zustand
- Pinia: https://pinia.vuejs.org/
- MDN, **BroadcastChannel**: https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel
- MDN, **Window: storage event**: https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
- MDN, **Web Storage API**: https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API
- MDN, **Server-sent events**: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events
