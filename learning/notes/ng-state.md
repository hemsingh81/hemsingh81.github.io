---
title: Chapter 10 · State management architecture
track: Angular
date: 2026-12-01
summary: Why QuickCart's cart badge, cart page and mini-cart showed three different numbers. The fix in Angular 22 used kinds of state, a single source of truth, service-with-signals, NgRx SignalStore, classic NgRx, optimistic updates, cross-tab sync and the URL as state.
---

*"Your cart said 2, then 1, then 3. Which one is real?"* Geeta sends this question to QuickCart's support, with three screenshots. It's a fair question, and nobody in the building can answer it at once. After this page, you can say for every value on a screen who owns it, who may change it, and where it should live.

## Learning objectives

After reading this page, you'll be able to:

- Explain the five kinds of state and where each one lives
- Keep one source of truth that many screens read
- Build shared state with a service and signals
- Choose between a signal service, NgRx SignalStore and classic NgRx
- Update the screen early and undo safely when the server says no

## In short

State bugs are rarely caused by the *library*. They come from two questions: **how many copies of the truth do you keep, and who may change them?**

State is what the app remembers right now. It comes in five kinds, and each kind gets its own home.

You'll see three ways to share state:

- a **service with signals**;
- an **NgRx SignalStore**;
- **classic NgRx Store**, only where it really helps.

It also covers:

- optimistic updates (show the result first) that undo safely;
- saving data in the browser in a way that works with SSR (server-side rendering);
- keeping browser tabs in step;
- normalised entities (each item stored once);
- the URL, a very useful place for state that people often forget.

## Words you need

| Word | Simple meaning |
|---|---|
| State | What the app remembers right now |
| Signal | A value that tells Angular when it changes |
| `computed` | A value worked out from other signals |
| Store | One object that holds state and controls changes to it |
| Single source of truth | One copy of each fact, with one owner |
| Immutable | You never edit the data. You make a new copy. |
| `OnPush` | A component is checked only when something it uses changes |
| Facade | One front door to several stores |
| Cache | A saved copy of data from somewhere else |
| Optimistic update | Show success now, and undo it if the server says no |
| Rollback | Undoing a change that failed |
| Normalised | Each item is stored once, under its id |
| SSR | The server builds the page HTML before the browser gets it |
| Effect | Code that runs again when a signal it reads changes |

## The crisis

While you read, count with Pooja: in how many places does this one cart live?

### Saturday 10:12, year 3: three numbers, one cart

It is the first weekend of the EU launch sale. Geeta is one of QuickCart's most loyal customers. She adds a USB-C cable from the product page. The **header badge says 2**. She adds another from the "Frequently bought together" box. Then she opens the **mini-cart drawer: 1**. She clicks **View cart: 3**.

She still checks out and pays for three cables. Then she emails support three screenshots: *"Your cart said 2, then 1, then 3. Which one is real?"*

By Monday, support has marked **190 tickets** as "cart count wrong". Seema, the CFO (finance head), sees another problem. Cart abandonment (people leaving without buying) on the EU sale is **11 points** higher than at home.

Anjali leads payments. She tells Seema, "We charged correctly. Only the cart page showed the truth. The other two screens were guessing."

### Four copies, four bugs

Pooja leads the Storefront team. She spends Monday morning finding the cause. There are four reasons, and none is a spelling mistake:

1. **The badge** reads `cartCount$`, a counter. The product card adds to it after it posts to the API. Another team built the "Frequently bought together" box. It posts directly and never changes the counter.
2. **The mini-cart** is a new component. So in Angular 22 it is `OnPush` by default. Its parent adds the new line into the *same* cart object and sends it again. The reference (the object's address in memory) is the same. So the mini-cart thinks nothing changed.
3. **The cart page** ignores all of that and calls `/api/cart` itself. It is correct, but only because it does not rely on the other copies.
4. **A second tab.** Geeta had the product open in another tab. Nothing tells one tab what the other tab did.

All of it goes through one service. Everyone calls it "the god service" (one service that does everything):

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

A search shows that **61 files** call `.next(` on this service, **212 times** in total. Nobody can say who changed the currency to USD for one German shopper last Tuesday.

### Six levels of props

At the same time, Rohan, the junior developer, has just released "loyalty price" on the category page. He had to get one true/false value to the price tag. To do that, he added an input to five components that do not use it:

```text
StorefrontShell   currency, cart, isSignedIn, onAddToCart
`- CategoryPage   ...passes all four down, uses none
   `- ProductGrid ...passes all four down, uses none
      `- ProductRow    ...passes all four, uses none
         `- ProductCard  ...uses isSignedIn
            |- PriceTag         finally uses currency
            `- AddToCartButton  uses cart, onAddToCart
```

Rohan says, "It works, but I am scared to rename anything." He is right to be scared. This is **prop drilling**: passing data through layers that only pass it on.

### The whiteboard

Meera, the CTO (technology head), asks one question: "How many places hold the cart?"

Pooja counts on the whiteboard: `cartCount$`, `cart$`, the cart page's own field, the mini-cart's input copy, `localStorage`, and the server. That is **six**.

"Which one is right?"

"The server."

"Then the browser keeps **one** copy of it. Everyone reads that copy. Only the owner of that copy changes it. What does it cost?"

"Three days for the cart," you say. "The pattern is the real fix. After that, every new feature asks one question first: *what kind of state is this, and where does it live?*"

## How it works in plain English

First comes the question that ends most arguments: what kind of state is this? The stores come later, and you need them less often than you think.

> [!IMPORTANT]
> Make a new copy instead of editing shared data in place. Then Angular can see that something changed.

### Five kinds of state

**In plain English:** "state" is what the app remembers. Different things have different owners. Each owner needs a different home.

**The everyday analogy:** a hotel stay.

- The booking system owns your reservation (server).
- You decide if your curtains are open (client UI).
- The registration card is yours until you hand it in (form).
- The room number on your key card helps anyone find the room (URL).
- Your loyalty level stays with you for the whole visit (session).

Nobody saves the curtains in the booking system.

Most arguments about state stop when you see that "state" means five different things. Each has a different owner:

| Kind | QuickCart examples | Who owns the truth | Where it belongs |
|---|---|---|---|
| **Server state** | Products, cart, orders, stock | The backend | `httpResource` in a component, or a store wrapping an API |
| **Client UI state** | Mini-cart open, selected image, opened rows | This browser tab | A signal in the component. A small service if shared. |
| **Form state** | Checkout address, draft of a new seller's form | The user, until they submit | Signal Forms or reactive forms ([Chapter 8](#ng-forms)) |
| **URL state** | Category, search text, filters, sort, page | The address bar | Route and query params, bound to inputs |
| **Session state** | Signed-in user, currency, locale (language and region), feature flags (on/off switches) | Login and preferences | A root service with signals: set rarely, read everywhere |

The god service mixed all five. Filters are **URL state**. They belong in the address bar. Then they survive a refresh and you can share them. For example, you send a friend the link to "TVs, cheapest first", and your friend sees the same list. Only "is the mini-cart open?" was ever really client state.

> **Aha!** The cart is **server state** that only looks like client state. The browser never *owns* it. It holds a *cache* (saved copy) of it. So do not ask "which store library?" Ask "how do I keep one copy correct?"

> **Boundary check:** the five kinds help you think. They are not a law. Some state changes kind during its life. A checkout draft is form state until it is autosaved. Then it is server state with a "draft" mark. Ask the question again when the owner changes.

### Single source of truth: the departures board

**In plain English:** keep exactly one copy of each fact in the browser. Give it one owner. Let every screen read that copy.

At an airport, the departure screens at gate 3, gate 40 and baggage claim never disagree. They do not each phone the airline. They all show **one system**. Only the airline's operations desk changes it.

That is a **single source of truth**: one owner for each piece of state, and many readers.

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

An airport screen may be a few seconds late, and nobody minds. But a badge that is later than the cart page looks like a lie. So every reader must update in the same render (screen update).

> **Boundary check:** "single source of truth" is **for each piece of state**. It does not mean "one global store". `CartStore`, `SessionStore` and `OrdersStore` each own their own facts. Across tabs and devices, the browser copy is only a cache of the server.

### Unidirectional data flow

**In plain English:** data goes down to the screen. Requests to change it go back up to the one place that may change it. They never go sideways.

**The everyday analogy:** a restaurant. Menus go out to the tables. Orders come back through the waiter. Guests do not walk into the kitchen and change the soup. So the chef always knows what is on the stove.

Truth flows **one way**:

- State goes down to the templates as read-only signals.
- Events come back up as **calls to methods with clear names** (`add`, `setQuantity`, `remove`).
- Only those methods change state. They always replace it. They never edit it where it is.

```mermaid
flowchart LR
  STATE["State<br/>private signals"] -->|"read-only signals"| VIEW["Templates"]
  VIEW -->|"user events<br/>click, input"| METHODS["Intention methods<br/>add, setQuantity, remove"]
  METHODS -->|"immutable update"| STATE
  METHODS -->|"HTTP"| SERVER["Server"]
  SERVER -->|"new cart"| METHODS
```

"And if I only need to change the count quickly?" asks Rohan.

"Then you ask the store," says Pooja. "There is no `setCart()` and no public `.next()`. To know who can change the cart, you read one file."

"One file," says Rohan. "Last week it was 61."

> **Boundary check:** one-way flow is about **shared** state. A text box can be two-way inside one component, using `model()` or a form control. Nothing else depends on it. If you move it into a store, it follows the one-way rules.

### Immutability: a new box, not a repacked box

**In plain English:** never edit shared data where it is. Make a new copy with the change, and put the new copy in its place.

Signals and `OnPush` both check "did it change?" by **reference** (`Object.is`). If you add an item into the old array, the reference is the same. So Angular thinks nothing happened. That is exactly the mini-cart bug. Always create a new object:

```ts
// Wrong: same box, repacked. Signals and OnPush see "no change".
cart.items.push(line);

// Right: a new box with new contents.
this.state.update((s) => ({ ...s, lines: [...s.lines, line] }));
```

Mark your models `readonly` (`readonly lines: readonly CartLine[]`). Then the compiler rejects the first version.

> **Boundary check:** immutability copies only the **path to the change**, not everything. `[...s.lines, line]` is a new array. The old lines keep their references. So `OnPush` line components skip them. This sharing keeps copying cheap.

> **Mini-challenge:** `cart.items.push(line); cart$.next(cart)` does not update an `OnPush` child. Why does the same mistake *seem* to work in an old `Eager` component?

<details><summary>Answer</summary>

An `OnPush` child checks itself again only in three cases:

- an input **reference** changes;
- a signal it reads changes;
- an event fires inside it.

The array after `push` has the same reference, so the child is skipped. An `Eager` (the old default) component is checked on every change-detection pass (Angular's check for changes). So it reads the changed array again and *looks* fine.

The bug was always there. The `OnPush` default in v22 only made you see it. [Chapter 11](#ng-change-detection) explains more.

</details>

### Start local

**In plain English:** if only one component needs a value, keep it inside that component.

**The everyday analogy:** keep your own pen in your pocket. If you put it in the office cupboard, you need a sign-out sheet. And there is an argument when it gets lost.

The cheapest state is state that nobody else can see. The selected image in the product gallery is a signal *in the gallery component*:

```ts
protected readonly selected = signal(0);
protected readonly current = computed(() => this.images()[this.selected()]);
```

Move state higher only when a **second** component needs it. Move it only as high as needed. "It might be shared one day" is not a reason.

> **Boundary check:** local state is deleted with its component. Usually that is what you want. But it is also how Admin's product manager lost 40 minutes of edits in [Chapter 7](#ng-routing). Data that must survive page changes belongs in a service, the URL or the server.

### Service with a signal: the shop counter

**In plain English:** a service owns one piece of shared state. It shows it to everyone. It can be changed only through a few named methods.

When several components need the same state, put it in a service. Build it like a shop counter:

- **The stockroom is private.** A `private readonly` writable signal. Only the service touches it.
- **The shelf is public and read-only.** Offer `asReadonly()` signals and `computed` values such as `count` and `subtotal`.
- **The till is the only way to change stock.** Public methods named after what you *want to do* (`add`, `remove`), not setters.
- **Every change is a new object**, through `update()`.

For example, the "Frequently bought together" box calls `add`. It can't reach the number on the badge, and it doesn't have to.

"That's all?" asks Rohan. "No library?"

"That's all," says Pooja. "For most Angular apps it's enough. It's easy to test, and it reads like plain TypeScript. Our `CartStore` below is built this way."

> **Legacy vs modern:** the old `BehaviorSubject` version of this pattern needed:
>
> - `asObservable()` to hide `.next()`;
> - `.value` to read the current value (which invites people to edit it);
> - `async` pipes or manual subscriptions;
> - `takeUntil(destroy$)` in `ngOnDestroy`.
>
> Signals give you `asReadonly()`, direct reads, automatic tracking in templates and no clean-up.

> **Boundary check:** the pattern is an agreement, not a guarantee. A teammate can still add `setCart()` next year. So make it a code review rule: no public writable signals or setters in stores.

**Edge cases and exceptions:**

- **A root store lives as long as the tab.** On the server there is one for each request, which is safe. In the browser, clean up anything it subscribes to, or limit the store to one page, as `OrdersStore` does.

### The facade: one reception desk

**In plain English:** a facade is one front door for a page. The page talks only to it. It talks to the stores behind it.

As features grow, one page may need the cart, the session and shipping options together. A **facade** is a service that gives the page one front door. It hides which stores are behind it:

```ts
@Injectable({ providedIn: 'root' })
export class CheckoutFacade {
  private readonly cart = inject(CartStore);
  private readonly session = inject(SessionStore);
  readonly canCheckout = computed(() => this.cart.count() > 0 && !this.cart.isSaving() && this.session.isSignedIn());
  placeOrder(): void { /* coordinates cart, payment and navigation */ }
}
```

Facades make migration (moving to new code) easy. You can change a service into a SignalStore behind a facade without touching any component. But keep **one facade per feature**. A facade for "the whole app" is the god service again, only more polite.

> **Boundary check:** a facade that only passes calls on one-to-one does no useful work. It is worth having when it **combines** stores (like `canCheckout`) or **coordinates** them (like `placeOrder`).

### DI kills prop drilling

**In plain English:** do not pass a value through five components that do not need it. Let the component that needs it ask for it directly.

**The everyday analogy:** a note passed through five pupils gets read and dirty on the way. The teacher's intercom reaches the one desk that needs the message.

Angular already has a way to give something to any component, however deep: **dependency injection** (DI: the component asks, Angular supplies) ([Chapter 4](#ng-di)). `PriceTag` does not need `currency` passed through five parents. It asks for the session, and the five parents never hear about it:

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

The rule: **use inputs for data that belongs to this instance (this one copy). Use injection for context (the surroundings).** Sometimes you need one store for each part of the page, such as one for each comparison panel. Then put the store in that component's `providers`. Every child inside gets the same instance.

"So I inject everything from now on?" asks Rohan. "No more inputs!"

"Look at two price tags on one page," says Pooja. "One belongs to a TV, one to a cable. Who tells them which product they show?"

"An input," says Rohan. "And the currency is the same for both, so they inject it."

> **Boundary check:** injection hides a dependency inside the component. That makes it harder to reuse where the store does not exist. Some components are shared with Admin, or shown alone in a component catalogue. These should usually take **inputs**. Components used only in this app can inject.

> **Mini-challenge:** The design system team wants a `PriceTag` that both the Storefront and Admin use. Admin has no `SessionStore`. Should the currency come by input or by inject?

<details><summary>Answer</summary>

Input. A shared component should not depend on one app's store. The Storefront injects `SessionStore` in its own component and passes the currency in. The shared part stays easy to move.

</details>

### NgRx SignalStore in depth

**In plain English:** this is the service-with-signals pattern, built from ready-made parts.

**The everyday analogy:** flat-pack furniture with standard parts. Every wardrobe has the same hinges and shelf pegs. So you can add a drawer unit without a carpenter. `withState`, `withEntities` and `withRequestStatus()` are those parts.

Hand-written services are great at first. Then you write the same "loading, error, entities, load with `switchMap`" code for the twentieth time. **NgRx SignalStore** (`@ngrx/signals`; NgRx 22 requires Angular 22) is the same service-with-signals idea. You build it from small **features** that fit together:

- **`signalStore(...)`** creates a class you can inject. Pass `{ providedIn: 'root' }` for one shared copy. Or list it in a component's `providers` for one copy per part of the page.
- **`withState({...})`** declares state. Each top-level key becomes a read-only signal (nested objects get signals inside them too).
- **`withComputed(store => ({...}))`** adds signals worked out from other signals.
- **`withMethods(store => ({...}))`** adds methods. You change state with **`patchState(store, partial or updater, ...)`**. It always makes new copies. Outside code cannot write the state unless you allow it.
- **`rxMethod<T>(pipe(...))`** (from `@ngrx/signals/rxjs-interop`) turns an RxJS pipeline into a method. You can call it with a value, a signal or an observable. Call it with a **signal** and it runs again whenever the signal changes.
- **`signalMethod<T>(fn)`** is the same idea without RxJS. Use it for simple side effects driven by a value or a signal.
- **`withEntities<T>()`** (from `@ngrx/signals/entities`) adds normalised `ids`, `entityMap` and `entities`. It has helpers such as `setAllEntities`, `setEntity`, `updateEntity` and `removeEntity`.
- **`withHooks({ onInit, onDestroy })`** runs code when the store is created or destroyed. The function form `withHooks(store => {...})` lets you call `inject()` first.
- **`withProps(() => ({...}))`** adds things that are not state, such as injected services. Names that start with `_` stay private to the store.
- **`withLinkedState`** makes state you can write, based on other state, like `linkedSignal`.
- **`signalStoreFeature(...)`** joins features into your own **custom feature**. So you write "request status" once and reuse it everywhere (`withRequestStatus()` below).
- **`getState(store)`** and **`watchState(store, fn)`** are useful for logging and debugging.
- **The Events plugin** (`@ngrx/signals/events`) adds Redux-style events and reducers to SignalStore. It first appeared as experimental in NgRx 19.2/20. Check its current status before your team depends on it.

You can look up every name in that list. What you can't look up is which operator belongs inside `rxMethod` ([Chapter 6](#ng-rxjs)). Read the middle row twice, because it has a story further down:

| Job | Operator | Why |
|---|---|---|
| Load, search, filter (latest wins) | `switchMap` | Cancels old reads |
| Add to cart, autosave | `mergeMap` or `concatMap` | Every write must reach the server. Cancelling does not take back a sent request. |
| Refund, pay | `exhaustMap` for each order, plus an idempotency key (stops doing it twice) | Ignores double clicks without losing other orders |

**A worked example.** By year 3, QuickCart has six SignalStores. Each one once had its own `loading` and `error` signals, with different names. `withRequestStatus()` replaced all six with one feature and one set of tests.

> **Boundary check:** SignalStore removes repeated code, not decisions. You still choose the operator for each method. You still decide what is server state, and keep stores small. A SignalStore with forty methods is a god service with better types.

**Edge cases and exceptions:**

- **If you call `rxMethod` with a signal, it keeps watching the signal** until its injector is destroyed. In a root store, that is the whole session. If watching should end with the page, call it from a component's injection context, or pass a plain value. Check the NgRx docs for the exact lifetime rules in your version.

### Classic NgRx: when you genuinely need it

**In plain English:** every change is first written down as a named event. The current state is then worked out from the list of events. You get a full history, but you write more code.

**The everyday analogy:** a bank's account book. Nobody edits the balance. Bank staff write entries, and the balance is worked out from them. An auditor can go through the day line by line. Store DevTools does the same.

Classic **NgRx Store** is Redux for Angular.

- Components **dispatch actions** (send events such as "Refund Requested").
- Pure **reducers** (functions with no side effects) work out the next state.
- **Selectors** read the state.
- **Effects** listen for actions, do async work and send new actions.

Every change is a named event that can be saved as text. This makes time travel (stepping back through changes) possible in **Store DevTools**.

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

You set it up with `provideStore()`, `provideState(...)`, `provideEffects(...)` and `provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() })`. Components read with `store.selectSignal(selector)`. **NgRx Entity** (`createEntityAdapter`) normalises lists of items.

You really need it when you have:

- **many teams** that need one strict pattern that everyone must follow;
- an **audit or event history**, where you must know "what happened, in what order" (Anjali would love that for refunds);
- **time-travel debugging** of complex flows;
- **many effects** across the app that react to the same events, such as analytics, undo/redo and websocket sync.

"Then let's use it everywhere," says Rohan. "One pattern for the whole company!"

"I need to know who refunded what, and in which order," says Anjali. "Do you need that for an open mini-cart?"

So QuickCart uses it for exactly one area: Admin's refunds and disputes process.

> **Boundary check:** the history is only as good as your actions. `Set Refund Status` says *how* the data changed, not *what happened*. It is useless to an auditor. Name actions as events, and keep them easy to save as text.

### Server state is a cache, not your state

**In plain English:** most of what you call "global state" is a copy of something the server knows. The questions are: how old may a copy get? When do you fetch a fresh one?

**The everyday analogy:** the morning newspaper is a saved copy of the world. It is fine at 9 a.m. and old by lunchtime. You cannot use it to check if a train is running right now.

Most "global state" is really a **cache of the server**. A cache needs extra work that you would otherwise write yourself:

- joining identical requests into one;
- *stale-while-revalidate* (show the saved data, and refresh it in the background);
- throwing away old copies after writes;
- retries and refetching in the background.

Angular's `httpResource` handles reads inside one component very well ([Chapter 9](#ng-http)). But it does not share a cache between components by key. When many screens read the same server data, you have three choices:

- a **store that wraps the API** (QuickCart does this for the cart and orders);
- the small HTTP cache interceptor from Chapter 9;
- a **query library**.

**TanStack Query for Angular** gives you `injectQuery` and `injectMutation`, with caching by key and clearing old data. Its Angular adapter was published for a long time as `@tanstack/angular-query-experimental`. So check its current status first.

```ts
// Shape only: check the TanStack Query Angular docs for your version.
protected readonly orders = injectQuery(() => ({
  queryKey: ['orders', 'mine'],
  queryFn: () => lastValueFrom(this.http.get<Order[]>('/api/orders/mine')),
  staleTime: 60_000,
}));
```

**A worked example.** With `staleTime: 60_000`, Pankaj's orders are fetched at 07:00:00. He returns at 07:00:40. The saved list shows at once, with no request. He returns at 07:01:30. The list shows at once, and a background request swaps in the new list.

> **Boundary check:** stale-while-revalidate shows old data on purpose. That is fine for a product list. It is not fine for the last item in stock, or a price at payment. The server must check those again.

**Edge case:** **after a write, mark the old data invalid.** When you mark an order as packed, refresh or update every saved list that contains it. If not, the list shows "picking" until its stale time ends. And somebody may go and look for a parcel that is already packed.

### Optimistic updates with rollback

**In plain English:** show the result of a change at once and assume it worked. If the server says no, quietly undo only that change.

**The everyday analogy:** a waiter writes your order on the kitchen board before the chef checks the fridge. If there is no more fish, the waiter removes **your fish**, not every order at the table.

Radha's phone takes 1.8 seconds to get an answer for add-to-cart. An **optimistic update** changes the screen *now*, expecting success. Then it matches the screen with the server's answer:

```mermaid
sequenceDiagram
  participant U as Geeta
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

Two small points separate a demo from real production code:

1. **Undo by doing the opposite, not by restoring an old copy.** Restoring "the cart before this add" also removes a *second* add made in the meantime. For example, the cable fails and the charger works, but the old copy knows neither of them. Undo *only this change* (subtract the quantity you added). Then undo stays correct even when changes overlap.
2. **Do not jump to an old server answer.** Two adds are on the way, and the first answer arrives. It does not include the second add yet. If you show the server's cart now, the badge jumps 3, 2, 3. Instead, **count the writes still on the way**. Keep the newest server cart (by `version`). Apply it when the count reaches zero.

**A worked example**, using `settle` from the production code. Geeta's cart is version 17 with one cable. She taps Add twice, quickly.

| Event | Badge | In flight | Newest server cart |
|---|---|---|---|
| Tap 1: begin | 2 | 1 | none |
| Tap 2: begin | 3 | 2 | none |
| Tap 1 succeeds: server cart v18, 2 cables | 3 (saved for later, no jump) | 1 | v18 |
| Tap 2 succeeds: server cart v19, 3 cables | 3 (changes to v19) | 0 | none |

> **Boundary check:** show success early only for changes that almost always work and are cheap to undo, like cart quantities. It is wrong for payments and refunds. Anjali wants "processing" until the money has really moved.

**Edge case:** **editing a line that does not exist on the server yet.** A temporary `tmp-` line has no server id. So the cart page disables its buttons until the server answers. Without that, "remove" would send a `DELETE` for an id the server has never seen.

> **Mini-challenge:** same start (version 17, one cable, two quick taps). This time tap 1 **fails** after tap 2 has started. Then tap 2 succeeds with server cart v18, 2 cables. What does the badge show after each event?

<details><summary>Answer</summary>

2, then 3 after the two taps start. Tap 1 fails: `settle` applies the undo, so the badge goes down to 2. One write is still on the way.

Tap 2 succeeds with v18. Nothing else is on the way, so the store changes to v18 and the badge stays at 2. The failed add was undone without touching the good one. Restoring an old copy would have removed both.

</details>

### Persistence and cross-tab sync

**In plain English:** remember the cart between visits, so the badge shows at once. Tell other open tabs that something changed, so they can catch up.

**The everyday analogy:** a note on the fridge says "bought milk". The note does not contain the milk. It tells the next person to go and look. A version number message is that note.

QuickCart keeps a copy of the cart in `localStorage`. So the badge shows at once on the next visit. Then it checks again with the server. Four rules:

- **Never on the server.** SSR has no `localStorage`. Check the platform. Node even has a global `BroadcastChannel`, so checking for the feature alone is not enough.
- **Restore after the first render** (`afterNextRender`). Then the first browser render matches the server's HTML ([Chapter 12](#ng-ssr)).
- **Save with an `effect`** (effects exist to keep a non-signal API in step). But its first run must not save the empty cart over the copy you have not restored yet.
- **Never trust saved prices.** The server calculates them again at checkout.

For other tabs, the **`BroadcastChannel`** API lets tabs from the same origin (same website address) send messages. The `storage` event is a backup. It fires in *other* tabs when `localStorage` changes.

Send a **hint, not data**: "cart is now version 18". A tab that is behind reloads from the server. Versions make repeated messages harmless.

Tab B reloads to 18 and announces 18. Tab A ignores it, because it is not newer.

> **Boundary check:** `BroadcastChannel` only reaches tabs of the **same origin in the same browser profile**. Geeta's phone and laptop never hear each other. Only the server keeps devices in step.

**Edge case:** **the tab that writes `localStorage` does not get its own `storage` event.** Only other tabs get it. That is right for keeping tabs in step, but it confuses people who test in one tab.

### Normalisation: one copy of each thing

**In plain English:** store each real thing once, under its id. Everything else points to it by id.

**The everyday analogy:** the contacts in your phone. Messages do not each save a copy of your friend's name. They keep a link to the contact. Rename the contact once, and every chat shows the new name.

Pankaj, an operations manager, watches Admin's live orders screen for ten hours a day. The same customer and the same product appear in dozens of orders. For example, one TV stands in 40 of them, and somebody corrects its name.

- If you store them **nested** (one inside another), updating a product's stock means searching every order.
- If you store them **normalised** (each item once, by ID), an update changes one place:

```text
Nested: copies everywhere
orders: [
  { id: QC-20417,
    customer: { name: 'Geeta' },
    lines: [ { product: {...} } ] } ]

Normalised: one copy, look up by id
orders:    { QC-20417: { customerId: c-7,
                         lineIds: [l1, l2] } }
customers: { c-7: { name: 'Geeta' } }
products:  { p-42: { name: 'USB-C cable',
                     stock: 18 } }
```

"So how many places do I change for that TV?" asks Rohan.

"With nested orders, 40," says Pooja. "With this, one. And `withEntities` gives it to you for each list."

But do not normalise without thinking. Sometimes the server returns data shaped for one screen, and nothing else shares it. Then keep it as it is.

**Edge case:** **ids that point to nothing.** If you remove a customer, an order may still point at `c-7`. That now points at nothing. Handle the `undefined` where your `computed` joins the data. Or remove the dependent items in the same update.

### The URL is state

**In plain English:** put in the address bar anything a user may want to bookmark, share or get back with the Back button.

**The everyday analogy:** a page number in a recipe book. Tell a friend "page 112" and they see exactly what you see. If you only remember your place in your head, it is lost when you close the book.

Filters, sort order, search text and page number belong in the **URL**. Then refresh keeps them, Back works, and search engines can see them.

"I sent a customer our TV page, already sorted by price," says a support agent. "The customer saw something else."

"Your link only said 'TVs'," says Pooja. "The sorting stayed behind in your browser tab."

With `withComponentInputBinding()` ([Chapter 7](#ng-routing)), query params arrive as **signal inputs**. Pass those into `httpResource`. You then have a complete search page that reacts to changes, **with no store at all**: URL to input, input to resource, resource to view. Change a filter by *navigating*, not by setting state.

> **Watch out!** With component input binding, a missing query param binds `undefined`. That replaces your input's default value. Mark such inputs as optional, or fix the value with a `transform`.

> **Boundary check:** never put secrets or personal data in the URL. Addresses are kept in browser history, server logs, analytics and the `Referer` header.

**Edge cases and exceptions:**

- **URLs edited by hand.** `?sort=cheapest&page=-3` must not break the page. The `toSort` and `toPage` transforms in the production code turn bad values into defaults.
- **Typing fills the history.** If you navigate on every key press in a search box, each letter adds a history entry. Debounce (wait until typing pauses). Pass `replaceUrl: true` while typing, so Back goes to the previous page, not the previous letter.

> **Mini-challenge:** where does each one live?
>
> - (a) the sort order on the TVs category page;
> - (b) whether the mini-cart drawer is open;
> - (c) the shopper's chosen currency;
> - (d) a half-filled form for a new seller;
> - (e) the list of the shopper's orders.

<details><summary>Answer</summary>

(a) The URL. (b) A local signal, or a small service if two components open and close it. (c) Session state in a root service. (d) Form state, autosaved if losing it would hurt. (e) Server state, behind `httpResource` or a store over the API.

</details>

## Modern vs legacy, and the trade-offs

Start at the top and stop at the first row that works for you. Most people stop earlier than they expected.

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **Local signal** | Cheapest state | One component's UI | Shared data | No extra code | Cannot be shared |
| **Service with signals** | One owner, readonly views | Most shared app state | Many teams needing a strict pattern | No libraries, plain TypeScript | You must keep the rules yourself |
| **Facade** | One door per feature | Pages that combine stores | As one "everything" service for the app | Change stores without touching components | Can grow back into a god service |
| **NgRx SignalStore** | Typed features that fit together | Entities, async flows, shared custom features | Two signals and a method | Less repeated code than Store; `rxMethod`, entities | A library and API to learn |
| **Classic NgRx Store** | Events, reducers, DevTools | Big teams, audit history, time travel, many effects across the app | Small or medium apps | Strict, easy to trace, great tools | Most repeated code; extra layers |
| **Query library** | Server cache features built in | Many screens reading the same server data | Mostly client state | Joins duplicate requests, stale-while-revalidate, clears old data | Another library; check it is mature |
| **URL state** | Can be shared, survives refresh | Filters, sort, search, paging | Secrets, large or private data | Back button and direct links for free | Text only, so read and check the values |

| Legacy | Modern Angular 22 |
|---|---|
| Public `BehaviorSubject`s in a god service | Private writable signals, public readonly signals and `computed` |
| `cart$.value.items.push(...)` | `update()` with a new object; `readonly` models |
| `@Input()` passed down six levels | Inputs for instance data; `inject()` for context |
| `subscribe` + `ngOnDestroy` + `Subject` | Signals in templates; `rxMethod` and `takeUntilDestroyed` clean up for you |
| `StoreModule.forRoot` / `EffectsModule` | `provideStore()`, `provideEffects()`, or SignalStore |
| Filters in a service | Query params bound to signal inputs |

| Other ecosystems | Closest Angular equivalent |
|---|---|
| **Redux Toolkit** (React): slices, actions, thunks; RTK Query for server data | Classic NgRx Store and Effects |
| **Zustand** (React): a tiny store based on hooks, with `set()` | Service with signals |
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

> **How to choose:**
>
> 1. First ask *who owns the truth*.
> 2. The server's data is a cache. The URL's data lives in the URL. Forms own drafts.
> 3. For what is left, start with a local signal.
> 4. When it is shared, move it into a service with signals.
> 5. When the same patterns repeat, use SignalStore.
> 6. Choose classic NgRx Store only when you can name the audit, team or tool need for it.

> **Mini-challenge:** Admin's new "returns" screen needs a list of returns from the API, filters, a selected row and an "approve" button. Two developers will work on it. Which approach from the table would you use?

<details><summary>Answer</summary>

Put filters in the URL. Keep the selected row as a local signal or a `linkedSignal`. Put the list and "approve" in a SignalStore provided by the page, with `withEntities` and `withRequestStatus()`. That is the items-plus-async pattern it was built for. Classic Store needs a named reason, and "two developers" is not one.

</details>

## The production code

Look for two things: the rules stand in one file, and three screens read one source. The same cart comes as a service and as a SignalStore. File names use the CLI's v20+ style (`cart-store.ts`). Older projects use endings like `.service.ts` and `.component.ts`.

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

**`src/app/cart/cart-logic.ts`**: pure functions with no Angular. Both store versions share them, and they are very easy to test.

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

**`src/app/cart/cart-api.ts`**: every write returns the whole cart, so the browser can match it with the server.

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

**`src/app/shared/with-request-status.ts`**: a custom SignalStore feature. You write it once and every store reuses it.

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

**`src/app/cart/cart-signal-store.ts`**: version 2, the same cart as an NgRx SignalStore, built on the same pure functions. Pick one version for each app. The widgets below inject version 1. To swap, you change one line in each component (or none, if there is a facade).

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

**`src/app/admin/orders/orders-store.ts`**: Pankaj's live screen, with entities, `rxMethod`, `signalMethod` and a live feed. The orders page provides it. So leaving the page destroys the store and closes the feed. No more six-hour leaks.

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

**`src/app/cart/cart-sync.ts`**: saving the data and keeping tabs in step, safe for SSR.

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

A shopper comes back, and a second tab is open. Watch how the tabs talk to each other without an endless echo:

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

> **Try this yourself:** `cart-logic.ts` has no Angular in it. So you can test the hard cases without `TestBed`.
>
> 1. Start two adds of the same cable.
> 2. Settle the first with a server cart of quantity 1. Check that the count is still 2 (no jump).
> 3. Then fail the second add with its undo, settle the first, and check that the count is 1.
>
> Each test is five lines and runs in milliseconds ([Chapter 14](#ng-testing)).

> **Mini-challenge:** Rohan wants to "share it with the reports page". He changes `OrdersStore` to `signalStore({ providedIn: 'root' }, ...)`. Everything still works. What problem has quietly returned?

<details><summary>Answer</summary>

The six-hour leak. A root store is never destroyed. So the `EventSource` feed opened in `onInit` stays open for as long as the tab is open, long after Pankaj leaves the page. Keep it provided by the page, and give the reports page its own copy.

</details>

### Production guardrails

"Eleven boxes?" asks Meera. "Which one would have saved us those 190 tickets?"

"The first," says Pooja. "The cart had six homes and no owner. The second box keeps it that way."

- [ ] **Every piece of state has one owner.** Name the owner before writing code: server, client UI, form, URL or session.
- [ ] **No public writable state.** Private writable signals, public `asReadonly()` and `computed`. No `setX()` methods, no public subjects.
- [ ] **Immutable updates only**, with `readonly` models, so the compiler rejects `push`.
- [ ] **Inputs for instance data, `inject()` for context.** Passing through more than two levels is a warning sign.
- [ ] **Writes never use `switchMap`.** Use `mergeMap` or `concatMap`, plus idempotency keys. Use `exhaustMap` only per order, for payments and refunds.
- [ ] **Optimistic updates undo by doing the opposite.** Count the writes on the way, and match with the newest server version.
- [ ] **Saved data is for the browser only.** Restore it after the first render. Do not let the first run overwrite it. Give it a version and a size limit, wrap it in `try`/`catch`, and never trust it for prices.
- [ ] **Messages between tabs carry only a version number**, not data.
- [ ] **Filters, sort, search and paging live in the URL.** Paging uses links, not buttons.
- [ ] **A page provides its own feature store** when the store holds live subscriptions. Then it is destroyed when you leave.
- [ ] **Use classic NgRx Store only with a named reason**: team size, audit history, time travel or effects across the app.

## War stories

Two of these carts did exactly what the code said. That was the trouble.

> [!CAUTION]
> Don't use `switchMap` for add-to-cart or other writes. The server may already have handled the request.

> **Production war story:** *The cart that cancelled itself.* Before the rewrite, Rohan's first SignalStore draft used `switchMap` for add-to-cart. Geeta tapped "+" three times quickly. `switchMap` cancelled the first two requests in the browser. But the server had already received and handled them. The screen showed 1 and the server had 3. It was the same bug the chapter started with, in a new form. Rohan found it himself in the network tab, and the operator table above is his.
>
> **Lesson:** cancelling an HTTP request stops you *listening*. It does not take the request back. Writes use `mergeMap` or `concatMap`, and the browser matches its data with the server.

This is what Rohan saw in the network tab:

```mermaid
sequenceDiagram
  participant I as Geeta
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

> **Production war story:** *The effect that ate the cart.* The first version of `CartSync` saved the cart with a plain `effect(() => write(store.cart()))`. The effect first ran before the saved copy was restored. So it saved an empty cart over every returning shopper's saved one. Badges showed 0 until the API answered. On Radha's slow connection, she saw "your cart is empty" for three seconds.
>
> **Lesson:** effects run once at once. Only save after a `restored` signal is true. Read that signal *first*, so the effect tracks it.

> **Production war story:** *The store that became a database.* Many teams report this pattern. A Redux-style store grows to hold every server answer "so components can share it". Two years later it has hundreds of actions, a hand-made loading flag for each one, cache bugs everywhere, and a normalising layer that nobody fully understands. Teams that move away usually read server data with a query library or resources. The global store then shrinks to a small amount of real client state.
>
> **Lesson:** server state is a cache. Treat it like one. Keep your global store for what the server does not know.

## Interview corner

"Which store library do you like best?" asks the interviewer.

"First I'd like to know what kind of state it is," you say. "Maybe it needs no store at all."

Practise that order: name the kind of state first, then its home.

**Q: What are the different kinds of state in a frontend app, and where should each live?**
Server state is a cache: use resources, a store over the API, or a query library. The other kinds are client UI state (local signals) and form state (forms). Then there is URL state (route and query params) and session state (a root service). Most bugs come from storing one kind as if it were another. More in the [Tier 2 bank](#ng-interview-tier2).

**Q: Service with signals, NgRx SignalStore, or classic NgRx Store?**
Start with a service with signals: private writable, public read-only, methods with clear names, immutable updates. Move to SignalStore when you repeat the same item and async patterns and want ready features. Choose classic Store when you can name the need: many teams, audit history, time travel or many effects across the app. See the [Tier 3 bank](#ng-interview-tier3).

**Q: How do you implement an optimistic update safely?**
Show the change at once. Send the request with an idempotency key. If it fails, do the *opposite* of that one change. Do not restore an old copy. Count the writes on the way. Match with the newest server version only when none are left. Use `mergeMap` or `concatMap`, never `switchMap`. This is a good [live-coding exercise](#ng-interview-practical).

**Q: What's wrong with a service full of public `BehaviorSubject`s?**
Anyone can call `.next()` from anywhere. So there is no single owner, and you cannot trace who changed it. `.value` invites people to edit data where it is, which `OnPush` and signals cannot see. Every listener must also clean up by hand. Signals with private writers fix all three. See the [Tier 1 bank](#ng-interview-tier1).

**Q: Why should filters live in the URL?**
Refresh, Back, bookmarks, sharing and search engines all work for free. With component input binding, the filters become signal inputs that feed `httpResource` directly. You need no store.

## Check your understanding

1. The badge shows 2 and the cart page shows 3. What is the first question to ask?

<details><summary>Answer</summary>

"How many copies of the cart are there?" The fix is one copy with one owner, not better syncing.

</details>

2. Why can `switchMap` on add-to-cart leave the server with more items than the screen shows?

<details><summary>Answer</summary>

Cancelling only stops the browser **listening**. The server has already handled the earlier requests. Writes use `mergeMap` or `concatMap`.

</details>

3. An add fails while another add is still on the way. Why undo by doing the opposite, and not restore the copy from before the add?

<details><summary>Answer</summary>

That old copy was made before the second add too. Restoring it would remove a change that is still on its way to success.

</details>

4. Filters for Pankaj's order list: a signal in a service, or query params?

<details><summary>Answer</summary>

Query params. They survive a refresh, work with Back, can be shared with a colleague, and bind straight to signal inputs.

</details>

5. When would you pick classic NgRx Store over SignalStore?

<details><summary>Answer</summary>

When you can name the need: audit history, time travel, many teams needing one pattern, or many effects across the app. QuickCart's refunds process is the example.

</details>

## Key takeaways

1. **Ask "who owns the truth?" first.** Server, client UI, form, URL or session: each has a different home.
2. **One copy, one owner, many readers.** The badge, mini-cart and cart page read the same signals.
3. **State goes down, requests for change go up.** No public setters, no public subjects.
4. **Make a new copy, do not edit the old one.** Immutability lets signals and `OnPush` see changes.
5. **Start local. Move state up only when it is shared. Inject context instead of passing it down.**
6. **A service with signals is enough for most apps.** SignalStore adds ready features. Classic NgRx is worth it for audit, team size and tool needs.
7. **Pick the flattening operator by the job**: `switchMap` for reads, `mergeMap` or `concatMap` for writes.
8. **Optimistic updates undo by doing the opposite, and match by version.**
9. **Save only in the browser, after hydration, and never trust saved prices.** Keep tabs in step with version messages.
10. **The URL is state.** Filters in query params plus `httpResource` need no store at all.

Next: Black Friday arrives. The shop page refreshes every second, and a picture slider stops updating after the v22 upgrade. Go to [Chapter 11: Change detection internals and zoneless Angular](#ng-change-detection).

## Next steps

- [Chapter 5 · Signals, the new reactive core](#ng-signals)
- [Chapter 6 · RxJS mastery and signal interop](#ng-rxjs)
- [Chapter 11 · Change detection internals and zoneless Angular](#ng-change-detection)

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
