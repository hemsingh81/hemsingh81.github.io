---
title: Chapter 4 · Dependency injection in depth
track: Angular
date: 2026-12-01
summary: How one line in a component's providers array split QuickCart's cart in two, and how injector hierarchies, inject(), InjectionToken, provider recipes, multi providers, initialisers, route-level injectors and the injection context fix it, with region config, feature flags, analytics sinks, a swappable payment provider and tests that override them.
---

## In short

**Dependency injection (DI)** means a class *asks* for what it needs instead of building it. Angular answers by walking a **tree of injectors**, and where you register something in that tree decides **how many instances exist and who shares them**. Register the cart in the root and everyone shares one cart. Register it on a component and that component gets its own private cart. This chapter is about choosing the right place on purpose, every time.

## The crisis

### Year 2, Friday evening: a green test

It's Friday, a few minutes past six. Half the desks are empty, someone has ordered pizza for the release crew, and Yash Saxena has one red test between him and the weekend.

QuickCart is in its second year. The storefront is busy, QuickCart Admin is about to launch, and Yash has been asked to add tests to the cart page.

**18:12.** The new `cart-page.spec.ts` fails straight away:

```text
NullInjectorError: R3InjectorError(Standalone[CartPage])
  [CartService -> CartService]:
  NullInjectorError: No provider for CartService!
```

`CartService` was written in launch month as `@Injectable()` with no `providedIn`, and registered in the `providers` list of `app.config.ts`. The test doesn't load the app config, so the test can't find it.

**18:25.** Yash finds the quickest fix. He adds one line to the component:

```ts
@Component({
  selector: 'qc-cart-page',
  templateUrl: './cart-page.html',
  providers: [CartService], // "fixes" NullInjectorError in the spec
})
export class CartPage { /* … */ }
```

The test passes. The cart page's Storybook story starts working too. **18:40:** the PR is approved and merged. CI is green.

### Saturday: the cart that emptied itself

**10:14.** The first support chat: "I changed the quantity on the cart page to 2 and the little number at the top still says 1."

**10:52.** Ishita is on the cart page with a new phone in her basket. Under "Frequently bought together" she adds a charger, a case and a screen protector. The cart page now lists **4 items**. The badge in the header still says **1**. She clicks **Checkout** and sees:

> **Your cart has 1 item.** Total: the phone, on its own.

She goes back to the cart page. Now *it* shows 1 item too. The charger, case and screen protector are gone from the screen, although (as Vivek Chauhan later confirms) they're sitting safely in the server-side cart. A full page refresh would have shown all four. Almost nobody refreshes.

**Saturday and Sunday.** **1,140** support contacts. Cart-to-checkout conversion drops from **41% to 33%**. Hema Wadhwa, the CFO, later puts the lost orders at roughly 6% of the week's revenue. Engineers who try to reproduce it refresh the page first, see four items, and close the ticket.

**Sunday, 21:30.** Riya Malhotra reproduces it on a local development build, this time without refreshing. In Angular DevTools she selects the header badge, then the cart page, and compares the `CartService` each one received. They are **two different objects**. She reverts Yash's line at **21:48**.

### Monday: the review finds more

Naina Oberoi, the CTO, opens the post-mortem with her usual question: "What happens at 3 a.m.?" This time the answer is worse than "nobody notices". It's "**nothing can notice**", because no test checks that the header and the cart page share a cart.

Then the team looks at why tests are so hard to write in the first place. Here is `CheckoutService`, from year 1:

```ts
@Injectable()
export class CheckoutService {
  private payGate = new PayGateClient(environment.payGateUrl);
  private analytics = new AnalyticsClient(environment.analyticsKey);
  private storage = window.localStorage;

  constructor(private http: HttpClient) {}
  // …
}
```

It **builds its own dependencies** with `new`. A test can't swap `PayGateClient` for a fake, so the checkout spec talks to PayGate's sandbox for real. It takes **9 minutes**, fails whenever the sandbox is slow, and last month's CI runs created **212 sandbox payments**. Pallavi Shah, the payments lead, is blunt: "I don't want a test anywhere near a payment endpoint. Sandbox or not." And `window.localStorage` means the service crashes the moment anyone tries server-side rendering.

Finally, Naina shares the roadmap: **EU and US launches next year**. Riya runs a search:

```bash
grep -rl "environment.region" src | wc -l
# 63
```

Sixty-three files with `if (environment.region === 'eu')`. The EU needs VAT-inclusive prices, consent before analytics, euros and its own API host. Today each difference means a different build. "So when the EU API host moves at 3 a.m.," Naina asks, "we rebuild and redeploy the whole storefront?"

Riya writes one question on the whiteboard:

> **Who creates things, and how many of each exist?**

That question has a name: **dependency injection**. That's this chapter.

## How it works in plain English

### What DI is, and why you want it

**In plain English:** dependency injection means a piece of code lists what it needs, and something else hands those things over. The code never builds its own helpers, so you can swap them (a fake for a test, a different config for the EU) without touching it.

Think about a **lamp**. It doesn't contain a power station. It has a **plug** of a standard shape, and the **wall socket** supplies electricity. The lamp doesn't care whether the power comes from a coal plant, solar panels or a test bench in a lab. That's DI:

- The **plug shape** is a **token**: what you ask for (`CartService`, `PaymentProvider`, `REGION_CONFIG`).
- The **wiring behind the wall** is a **provider**: the recipe for making the thing ("use this class", "use this value", "call this function").
- The **socket** is an **injector**: it holds the recipes, makes each thing **once**, caches it, and hands it to whoever asks.

Or think of a restaurant kitchen. The chef shouts "stock!" and the pass hands over stock. The chef doesn't raise cows. If the restaurant changes supplier, the chef's recipe doesn't change. In tests, you swap the supplier for a fake; in the EU, you swap the config. The code that **uses** the dependency stays exactly the same.

Where the analogy breaks: a wall socket gives every lamp its own fresh current, but an injector hands every asker the **same cached object**. That sharing is the whole point, and it's also why Saturday's bug was possible.

Here's the plug, the socket and the wiring as Angular sees them:

```mermaid
flowchart LR
  badge["CartBadge<br/>inject CartService"] -->|"asks with a token"| inj["Injector<br/>the socket"]
  page["CartPage<br/>inject CartService"] -->|"asks with the same token"| inj
  inj -->|"on the first request"| prov["Provider<br/>the recipe: a class, a value,<br/>a factory or an alias"]
  prov -->|"makes it once"| inst["One CartService instance<br/>cached in the injector"]
  inst -.->|"handed to every asker"| badge
  inst -.->|"handed to every asker"| page
  swap["Tests and region config"] -.->|"swap the recipe,<br/>not the code"| prov
```

In Angular you ask with one function:

```ts
export class CartBadge {
  private readonly cart = inject(CartService);
}
```

> **Aha!** `CheckoutService` broke the rule the lamp follows: it built its own power station (`new PayGateClient(...)`). Nothing outside it could swap that for a fake. DI is mostly about **who gets to decide**. With DI, the app's configuration decides, not the class.

> **Boundary check:** DI decides **who builds** a thing and **how many exist**. It doesn't make shared state safe, and it isn't needed for everything: a pure helper such as `formatMinorUnits()` is a plain import, not a service. Inject things that have dependencies, state or more than one implementation.

### The injector tree

**In plain English:** Angular keeps many small "supply cupboards", arranged like a family tree. Each part of the page has its own cupboard, and each cupboard knows which one sits above it.

**The everyday analogy:** a hospital. Each ward has a supply cupboard, the hospital has a pharmacy, and the region has a central depot. A nurse checks the ward cupboard first, then the pharmacy, then the depot. Element injectors are the wards; route, root and platform injectors are the pharmacy and the depot.

Angular doesn't have one injector. It has a **tree** of them, in two layers.

**Environment injectors** hold app-wide and feature-wide services:

1. The **platform injector**: shared by every Angular app on the page. You rarely touch it.
2. The **root environment injector**: created by `bootstrapApplication`. It holds everything in `app.config.ts` and every `@Injectable({ providedIn: 'root' })` service.
3. **Route environment injectors**: a route with its own `providers` gets a child injector, created when that route is first used. Perfect for lazy features like checkout.
4. Above them all sits the **NullInjector**, whose only job is to throw `NG0201: No provider for X`.

**Element injectors** (also called node injectors) belong to elements in your templates. Each component or directive that lists `providers` or `viewProviders` adds them to its element's injector, and it can also inject things that only make sense for one element: `ElementRef`, `ChangeDetectorRef`, `ViewContainerRef`, `TemplateRef`.

```mermaid
flowchart TB
  NULL["NullInjector<br/>throws NG0201 No provider"]
  PLAT["Platform injector<br/>shared by every app on the page"]
  ROOT["Root environment injector<br/>app.config and providedIn root"]
  ROUTE["Route environment injector<br/>checkout route providers"]
  subgraph ELEMENTS["Element injectors"]
    APP["qc-app"]
    PAGE["qc-checkout-page<br/>providers: CheckoutFlow"]
    FORM["qc-payment-form"]
  end
  PLAT --> NULL
  ROOT --> PLAT
  ROUTE --> ROOT
  FORM --> PAGE
  PAGE --> APP
  APP -.->|"not found on any element,<br/>switch to the environment"| ROUTE
```

Each arrow means "if I don't have it, I ask my parent".

**Edge cases and exceptions:**

- **Dialogs and overlays.** A component opened in a dialog sits under `<body>` in the DOM, but its injector parent is whatever the dialog service was given. Pass a `viewContainerRef` or `injector` in the dialog config on purpose, or the dialog may not see the feature's route providers.
- **The tree follows where a component is created, not where its class lives.** Importing `CartPage` into another file changes nothing; rendering it under a different route changes everything.

### The resolution walk

When `qc-payment-form` calls `inject(PaymentProvider)`, Angular walks the tree like someone looking for a stapler: **my desk**, then **my team's cupboard**, then **the floor's supply room**, then **reception**, and finally "sorry, we don't have one".

1. **My element.** Does the form's own element injector have a provider? No.
2. **Up the elements.** Its parent element, then that element's parent, crossing component boundaries, all the way to the root component. `qc-checkout-page` has `CheckoutFlow`, not `PaymentProvider`. No luck.
3. **Switch to the environment.** Angular now asks the environment injector that this part of the page was created with. For a routed component, that's the **route's** injector. The checkout route provides `PaymentProvider`. Found.
4. If the route had nothing, Angular would try **root**, then **platform**, then the **NullInjector**, which throws.

```mermaid
sequenceDiagram
  participant F as qc-payment-form
  participant P as qc-checkout-page
  participant A as qc-app
  participant R as Checkout route injector
  participant Root as Root injector
  F->>F: own element, PaymentProvider? no
  F->>P: parent element? only CheckoutFlow here
  P->>A: root component element? no
  A->>R: switch to environment injectors
  R-->>F: found, create PayGatePaymentProvider once and cache it
  Note over R,Root: Root is asked only if the route has no provider
```

Two rules fall out of this walk, and they explain most DI bugs you'll ever see:

> **The first match wins.** A provider nearer the asker *shadows* one further up.
>
> **One instance per provider, per injector.** The same class registered in two injectors means two instances.

That's the Saturday bug in two sentences.

Saturday's numbers:

| Who asked | Where the walk stopped | Instance | Items it showed |
|---|---|---|---|
| `qc-cart-badge` in the header | Root injector | 1 | 1 |
| `qc-frequently-bought`, inside the cart page | `qc-cart-page`'s element injector | 2 | 4 |
| `qc-checkout-page` | Root injector | 1 | 1 |
| `qc-cart-page`, revisited | A fresh element injector | 3 | 1, until refreshed |

> **Boundary check:** the walk happens **once per `inject()` call, when the object is created**. It's not a live lookup. If a provider appears later (a lazy route loads, a parent re-renders), objects that already resolved keep what they got.

**Edge cases and exceptions:**

- **Projected content walks through the element where it was written**, not through the wrappers inside the component's own template. A `<div>` that wraps `<ng-content>` inside `qc-product-gallery` is not an ancestor of the projected badge. Put the provider on the host, or pass the value as an input.
- **`@defer` blocks keep their place in the tree.** A deferred `qc-reviews` still sees the product page's providers when it finally loads.

### `providedIn: 'root'` and tree-shaking

```ts
@Injectable({ providedIn: 'root' })
export class CartService { /* … */ }
```

This registers the service in the **root** injector without listing it anywhere. Three good things follow:

- **One instance for the whole app**, created **lazily** the first time someone injects it.
- **Tree-shakable.** If nothing ever injects it, the bundler leaves it out. If only a lazy route uses it, its code goes into that route's chunk.
- **Tests just work.** TestBed's root injector finds it with no setup, which would have fixed Yash's test with zero lines.

Listing a service in `app.config.ts` `providers` also puts it in root, but it's **always** bundled, and it's invisible to any test that doesn't load the app config. Prefer `providedIn: 'root'` for services; keep `app.config.ts` for library setup (`provideRouter`, `provideHttpClient`) and for config tokens.

**The everyday analogy:** the office printer. Nobody installs one per desk. It arrives the first time anyone presses Print, and from then on everyone shares it. If nobody ever prints, it's never bought. That's lazy creation and tree-shaking in one picture.

> **Boundary check:** "one per app" means one per **running app**, and a root service lives until the app is destroyed. In the browser that's the whole session, so a root service that subscribes to things or caches per-user data must clean up after itself, or it slowly fills Gopal's ten-hour tab.

**Edge cases and exceptions:**

- **Server-side rendering.** Each server request bootstraps its own app with its own root injector, so a root `CartService` is per request on the server, never shared between shoppers. A **module-level variable**, by contrast, is shared by every request the Node process serves. Keep request state in services, never in `let` at the top of a file.
- **Only a lazy route uses it.** The code moves into that route's chunk, but the instance still lives in root.

> **Legacy vs modern:** you may see `providedIn: 'any'` in older code (one instance per lazy module). It's deprecated. Use route-level `providers` instead. `providedIn: 'platform'` exists for sharing across several apps on one page, which almost nobody needs.

### Component `providers` vs `viewProviders`: where the second cart came from

Adding a service to a component's `providers` creates a **new instance for every instance of that component**, visible to the component, everything in its template, and any content projected into it. When the component is destroyed, so is the instance.

```mermaid
flowchart TB
  ROOT["Root injector<br/>CartService instance 1<br/>header and checkout use this"]
  subgraph PAGEVIEW["Element injectors on the cart route"]
    PAGE["qc-cart-page<br/>providers: CartService<br/>instance 2"]
    LINE["qc-cart-line<br/>quantity stepper"]
    FBT["qc-frequently-bought<br/>Add buttons"]
  end
  BADGE["qc-cart-badge<br/>in the header"]
  LINE -.->|"found on parent"| PAGE
  FBT -.->|"found on parent"| PAGE
  BADGE -.->|"nothing nearby, uses"| ROOT
```

Ishita's three extra items went into **instance 2**. The badge and the checkout page read **instance 1**. When she left the cart page, instance 2 was destroyed with it, so coming back created a fresh **instance 3** that hadn't loaded anything new. Two carts, then three, and no error anywhere.

> **Boundary check:** component providers give you **one instance per component instance**, which is exactly right for 48 product cards that each need their own `CardState`, and exactly wrong for anything the header must agree with. They also die with the component, so never put work there that must outlive the page, such as a pending save.

Component-level providers aren't bad. They're exactly right when **each instance needs its own copy**: a checkout visit's in-progress state, the selection in one data table, the open/closed state of one wizard. They're wrong for **app-wide state**.

`viewProviders` is a stricter version. Services listed there are visible to the component's **own template** but **not** to content projected in through `<ng-content>`:

```ts
@Component({
  selector: 'qc-product-gallery',
  viewProviders: [GalleryState],
  template: `
    <qc-gallery-stage />
    <qc-gallery-thumbs />
    <ng-content />
  `,
})
export class ProductGallery {}
```

`qc-gallery-stage` and `qc-gallery-thumbs` can inject `GalleryState`. A badge the product page projects into the gallery can't, so outsiders can't reach in and change the gallery's internals.

**Edge cases and exceptions:**

- **A directive and a component on the same element share one element injector.** A directive's `providers` are visible to the component on that element and to its children.
- **Rows in a `@for` multiply instances.** A `providers: [RowState]` on a row component in a 2,000-row table creates 2,000 `RowState` objects. That's fine for small objects and a problem for anything holding subscriptions.
- **`viewProviders` don't hide from your own template's children.** They hide only from content projected in from outside.

> **Mini-challenge:** The product page projects `<qc-sale-badge>` into `qc-product-gallery`, which lists `GalleryState` in `viewProviders`. The badge calls `inject(GalleryState, { optional: true })`. What does it get? And what if the gallery switched to `providers`?

<details><summary>Answer</summary>

With `viewProviders`, the badge gets `null`: projected content can't see view providers, so the walk skips the gallery's provider and finds nothing further up (with `optional: true` it returns `null` rather than throwing). With `providers`, the badge would get the gallery's own `GalleryState` instance and could change the gallery's internals. That's exactly the leak `viewProviders` exists to stop.

</details>

### Resolution options: `optional`, `self`, `skipSelf`, `host`

**In plain English:** these options change where the search for a dependency starts and stops, and what happens if nothing is found.

**The everyday analogy:** instructions to an office runner. "Only check my desk" is `self`. "Start at my manager's desk, not mine" is `skipSelf`. "Don't leave our department" is `host`. "If there isn't one, come back empty-handed instead of raising the alarm" is `optional`.

`inject()` takes options that change the walk:

| Option | Meaning | Typical use |
|---|---|---|
| `optional: true` | Return `null` instead of throwing | Optional plugins, optional config |
| `self: true` | Look **only** on this element | A directive that must sit next to a specific control |
| `skipSelf: true` | Start at the **parent** | Nested menus or accordions finding their parent |
| `host: true` | Stop at the **host component** | Don't let a child reach outside its component |

```ts
@Directive({ selector: '[qcMenu]' })
export class Menu {
  /** The menu this one is nested in, if any. skipSelf so it never finds itself. */
  readonly parent = inject(Menu, { optional: true, skipSelf: true });
}
```

Older code wrote the same thing with parameter decorators: `@Optional() @SkipSelf() parent: Menu`.

> **Boundary check:** `optional: true` turns a missing provider into `null`, which is a feature for genuine plugins and a trap for required config: you've swapped a loud startup error for a quiet `null` at 3 a.m. Use it only when "nothing" is a valid answer your code handles.

### `InjectionToken`: when the thing isn't a class

Classes work as tokens because they exist at runtime. **Interfaces don't**: TypeScript erases them. So for config objects, functions, signals and other non-class values, you create a token object:

```ts
export const REGION_CONFIG = new InjectionToken<RegionConfig>('REGION_CONFIG');

// A token can carry its own default, so providing it is optional:
export const PAGE_SIZE = new InjectionToken<number>('PAGE_SIZE', {
  providedIn: 'root',
  factory: () => 48,
});
```

The string is only a description for error messages; two tokens with the same description are still different tokens. The type parameter flows through, so `inject(REGION_CONFIG)` is typed `RegionConfig` with no casts. A token's `factory` can itself call `inject()` to build its value from other dependencies.

**The everyday analogy:** a locker key with a paper label. The label ("REGION_CONFIG") helps humans, but the lock only knows the **key**. Cut two keys with the same label and they still open different lockers.

**Edge cases and exceptions:**

- **Two copies of the same library.** If a micro-frontend bundles its own copy of the file that defines `REGION_CONFIG`, it has a different token object, and `inject()` fails with `NG0201` even though "the same" token is provided. Share the library as a singleton ([Chapter 15](#ng-micro-frontends)).
- **A token with a `factory` default** is silently shadowed by any provider nearer the asker. That's how tests override it, and also how a stray provider in a feature can change a value nobody expected to change.

### Provider recipes

A provider is `{ provide: token, use…: recipe }`. There are four recipes:

| Recipe | Example | Use it for |
|---|---|---|
| `useClass` | `{ provide: PaymentProvider, useClass: PayGatePaymentProvider }` | Choosing an implementation |
| `useValue` | `{ provide: REGION_CONFIG, useValue: euConfig }` | Constants, config, simple test doubles |
| `useFactory` | `{ provide: FEATURE_FLAGS, useFactory: () => inject(FlagStore).flags }` | Values built from other dependencies |
| `useExisting` | `{ provide: PaymentProvider, useExisting: FakePaymentProvider }` | An alias: two tokens, **one** instance |

Writing just `CartService` in a `providers` array is shorthand for `{ provide: CartService, useClass: CartService }`. Older factories listed their dependencies in a `deps` array; modern factories simply call `inject()` inside.

> **Watch out!** `useClass` and `useExisting` look alike but behave differently. If you provide `FakePaymentProvider` and also `{ provide: PaymentProvider, useClass: FakePaymentProvider }`, you get **two** fakes: the test inspects one while the code charges the other. `useExisting` makes `PaymentProvider` point at the **same** instance.

> **Boundary check:** `useValue` hands out **the very object you gave it**. Mutate it anywhere and everyone sees the change, so type config as `Readonly`. `useFactory` runs **once per injector**, not once per `inject()` call, so it's not a way to get a fresh object per caller.

> **Mini-challenge:** A test provides `FakePaymentProvider` and `{ provide: PaymentProvider, useClass: FakePaymentProvider }`, then asserts that `TestBed.inject(FakePaymentProvider).requests` has length 1 after one checkout. Predict the result.

<details><summary>Answer</summary>

It fails with length 0. `useClass` builds a second `FakePaymentProvider` for the `PaymentProvider` token. `CheckoutFlow` charged that one; the test inspected the other. Switch to `useExisting: FakePaymentProvider` and both tokens resolve to one instance, which is what the production spec does.

</details>

### Abstract classes as tokens

An abstract class is a neat trick: it exists at runtime, so it can be a **token**, and it describes methods, so it's also the **contract**.

```ts
export abstract class PaymentProvider {
  abstract charge(request: PaymentRequest): Promise<PaymentResult>;
}
```

Components inject `PaymentProvider`; the app config or route decides whether that means PayGate, a fake, or next year's second provider. Use an `InjectionToken` when the thing isn't a class (a config object, a function, a signal); use an abstract class when you want swappable **implementations** with no extra token.

> **Boundary check:** an abstract class is a contract the **compiler** checks, not the runtime. A plain object with a `charge` method passed through `useValue` satisfies the token without extending anything, so a test double can be tiny. Nothing stops a wrong-shaped object provided with an `as` cast, though; keep casts out of provider lists.

### Multi providers: many answers to one question

Normally a second provider for the same token **replaces** the first. With `multi: true`, Angular **collects** them into an array instead:

```ts
{ provide: ANALYTICS_SINKS, useClass: BeaconSink, multi: true },
{ provide: ANALYTICS_SINKS, useClass: ConsoleSink, multi: true },
// inject(ANALYTICS_SINKS) → [BeaconSink instance, ConsoleSink instance]
```

That's how a plugin list works: "every analytics sink", "every validator", "every startup task". Angular itself used this pattern for years (`HTTP_INTERCEPTORS`, `APP_INITIALIZER`).

**The everyday analogy:** a potluck. Normally the host serves one dish per course, and the last one brought replaces the first. With `multi: true`, every guest's dish goes on the same table. Where the analogy breaks: a potluck in the back garden (a child injector) starts a fresh table, and nobody carries dishes between them.

**A real-life example:** the Admin route adds `{ provide: ANALYTICS_SINKS, useClass: AuditSink, multi: true }`. Components under Admin that inject `ANALYTICS_SINKS` get a **one-item** list, `[AuditSink]`, not three sinks: the child list starts empty, it doesn't inherit the root's two. The root `Analytics` service still sends to `BeaconSink` and `ConsoleSink` only.

> **Watch out!** Two traps. Mixing `multi` and non-`multi` providers for the same token is an error. And a multi provider in a **child** injector starts a **new** list there; it doesn't append to the parent's list. A route that adds a sink won't affect a root service that injected the root's list.

### Initialisers: work before, or while, an injector starts

Sometimes you need to run code as part of startup.

- **`provideAppInitializer(fn)`** runs `fn` during bootstrap. If it returns a Promise or Observable, Angular **waits** for it before rendering the app. It replaced the `APP_INITIALIZER` multi token.
- **`provideEnvironmentInitializer(fn)`** runs `fn` when an environment injector is created: at startup for root, or the first time a route with `providers` is used. It replaced `ENVIRONMENT_INITIALIZER`.

Both functions run in an **injection context**, so they can call `inject()`:

```ts
provideAppInitializer(() => inject(FlagStore).load('/api/flags')),
provideEnvironmentInitializer(() => inject(Analytics).track('checkout_loaded')),
```

> **Watch out!** An app initialiser that waits on the network **holds the whole app hostage**: nothing renders until it settles. Always add a timeout and a safe default. "What happens at 3 a.m. when the flags service is down?" should have the answer "the app starts with every flag off", not "a white screen".

> **Boundary check:** an initialiser is for **small, essential** work. Everything it awaits adds directly to the time before first render, for every visitor, and on the server for every request.

**Edge cases and exceptions:**

- **Initialisers don't wait for each other.** Angular starts them all, then waits for all of them. If the flags request needs the region, don't split it across two initialisers; load runtime config before bootstrap, as `main.ts` does below.
- **A rejected promise stops the app.** If an initialiser throws, bootstrap fails and the page stays blank. Catch inside the initialiser and fall back, as `FlagStore.load` does.
- **On the server**, a 1.5-second timeout is 1.5 seconds added to the time to first byte when the flags service is slow. Give server-side calls a tighter budget, or read flags from server config.

### Provider functions with `makeEnvironmentProviders`

Angular's own libraries are configured with functions: `provideRouter()`, `provideHttpClient()`. You can write your own, which bundles a feature's whole setup behind one call:

```ts
export function provideQuickCartAnalytics(options: AnalyticsOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([ /* sinks, initialisers, config */ ]);
}
```

The return type, `EnvironmentProviders`, is a safety feature. It can go in `app.config.ts` or a route's `providers`, but **not** in a component's `providers`; TypeScript rejects it. App-wide setup can't accidentally end up scoped to one component, which is precisely the mistake from Saturday.

> **Boundary check:** `EnvironmentProviders` stops one mistake (setup in a component), not every mistake. Calling `provideQuickCartAnalytics()` both in `app.config.ts` and in a route still creates a second set of sinks in the route's injector.

### The injection context

**In plain English:** `inject()` only works while Angular is in the middle of building something. Outside that moment, it doesn't know which injector you mean, so it refuses.

**The everyday analogy:** a hotel's room service line only works from inside a room. While you're checking in (construction), you can order anything. Once you've left for the day (a callback, a timer, the far side of an `await`), the phone can't tell which room you're in, so it won't take the order. `runInInjectionContext` is giving the front desk your room number.

`inject()` is only allowed while Angular is **creating something**. That window is called the **injection context**, and it's open in:

- constructors and field initialisers of classes Angular creates (components, directives, pipes, services);
- provider factories and `InjectionToken` factories;
- functional guards, resolvers and interceptors ([Chapters 7](#ng-routing) and [9](#ng-http));
- initialiser functions;
- anything you run with `runInInjectionContext(injector, fn)`.

It is **closed** in lifecycle hooks like `ngOnInit`, in event handlers, in `setTimeout` callbacks and after an `await`. Calling `inject()` there throws `NG0203`.

The same rule as a lifecycle:

```mermaid
stateDiagram-v2
  state "Open, inject works" as Open
  state "Closed, inject throws NG0203" as Closed
  [*] --> Open: Angular creates a class, a factory, a guard or an initialiser
  Open --> Closed: the code returns, or reaches its first await
  Closed --> Open: runInInjectionContext with a kept Injector
  Closed --> [*]
```

```ts
export const productResolver: ResolveFn<Product> = async (route) => {
  const api = inject(ProductApi); // OK: still synchronous, the context is open
  const product = await api.load(route.paramMap.get('id') ?? '');
  // inject(Analytics) here would throw NG0203: the context closed at the first await.
  return product;
};
```

When you genuinely need DI later, keep an `Injector` and reopen the context, or pass it to APIs that accept one (`effect`, `toSignal` and the render hooks all take an `injector` option):

```ts
export class ProductPage {
  private readonly injector = inject(Injector);

  protected openReviews(): void {
    runInInjectionContext(this.injector, () => {
      inject(Analytics).track('reviews_opened');
    });
  }
}
```

If you write your own `injectSomething()` helper, start it with `assertInInjectionContext(injectSomething)`. Callers who use it in the wrong place get a clear error naming your function instead of a confusing one from deep inside.

**Edge cases and exceptions:**

- **`computed()` and `effect()` callbacks run later**, outside the context. Inject in a field first, then use the value inside the callback.
- **`toSignal()` and `takeUntilDestroyed()`** need the context, or an explicit `injector` or `DestroyRef`. In `ngOnInit` they throw `NG0203`; move them to a field initialiser.

> **Mini-challenge:** spot the bug. `ngOnInit() { this.items = toSignal(inject(OrdersApi).list$); }`

<details><summary>Answer</summary>

Two calls need the injection context, and `ngOnInit` is outside it: `inject(OrdersApi)` throws `NG0203` before `toSignal` even runs. Move both to field initialisers (`private readonly api = inject(OrdersApi); protected readonly items = toSignal(this.api.list$);`), which run during construction.

</details>

### `DestroyRef`: every injector knows when it dies

Every injector, element or environment, offers a `DestroyRef`. `destroyRef.onDestroy(callback)` runs the callback when that injector is destroyed and returns a function to unregister it.

- In a **component** or **directive**: when it's removed from the page.
- In a **component-provided** service: when that component is destroyed.
- In a **root** service: when the app is destroyed (which also happens between tests).

```ts
@Injectable() // provided by Gopal's dashboard component, so it dies with it
export class LiveOrderFeed {
  private readonly source = new EventSource('/api/admin/orders/stream');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.source.close());
  }
}
```

> **Boundary check:** a root service's `DestroyRef` fires only when the whole app is destroyed. In a browser that's effectively never, so it's not a cleanup hook for anything per-page. Registering a callback on an injector that's already destroyed throws, so don't register cleanup from a late async callback without checking.

It replaces the `ngOnDestroy` plus `Subject` dance (though `ngOnDestroy` still works), and it's what `takeUntilDestroyed()` uses under the hood ([Chapter 6](#ng-rxjs)).

### `EnvironmentInjector` and `createEnvironmentInjector`

Sometimes you need a scope that isn't a component or a route: a dynamically opened panel with its own services, or a plugin that brings its own HTTP setup. `createEnvironmentInjector(providers, parent)` makes one, and you destroy it when you're done:

```ts
export class CompareLauncher {
  private readonly environment = inject(EnvironmentInjector);
  private readonly outlet = viewChild.required('outlet', { read: ViewContainerRef });

  protected open(): void {
    const scope = createEnvironmentInjector([CompareStore], this.environment, 'compare-drawer');
    const drawer = this.outlet().createComponent(CompareDrawer, { environmentInjector: scope });
    drawer.onDestroy(() => scope.destroy()); // runs every DestroyRef callback in the scope
  }
}
```

For most cases a component-level provider on `CompareDrawer` does the same job more simply. Reach for an environment injector when the scope must hold environment-only providers (things returned by `makeEnvironmentProviders`) or must be shared by several dynamically created components.

> **Boundary check:** you created the injector, so you own its destruction. Forget `scope.destroy()` and every service in it, plus every `DestroyRef` callback it would have run, stays alive.

### Route-level providers for lazy features

```ts
{
  path: 'checkout',
  loadChildren: () => import('./checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES),
}
// inside CHECKOUT_ROUTES:
{ path: '', providers: [{ provide: PaymentProvider, useClass: PayGatePaymentProvider }], children: [ /* … */ ] }
```

A route's `providers` create an environment injector for that route and all its children. The services' code ships in the lazy chunk, and every component under `/checkout` shares one instance.

**The everyday analogy:** a festival's VIP area with its own bar. Guests in the area use that bar; everyone else uses the main bar. It opens when the first VIP arrives and, in current versions, stays open after they've all gone home.

Two things to know:

- **Root can't see down.** A root service that injects `PaymentProvider` won't find the checkout route's provider. Lookups go **up** the tree, never down.
- **Lifetime.** In current versions a route's injector is created the first time the route is used and is **not** destroyed when you navigate away; check the docs for your version. So don't keep **per-visit** state in route-scoped services, or the second checkout of the day starts with the first one's leftovers. Per-visit state belongs to a component-level provider on the page.

**A real-life example:** with `PaymentProvider` and a `CheckoutDraft` both scoped to the checkout route, Ishita checks out at 10:00 and abandons a second checkout at 14:00 with a different address. At 18:00 she opens checkout again. `PaymentProvider` being shared is harmless; it holds no state. `CheckoutDraft` still holds the 14:00 address, and she nearly ships a parcel to her office. That's why `CheckoutFlow` lives on the page component. [Chapter 7](#ng-routing/h-route-level-providers-a-floor-with-its-own-facilities) shows the same scope from the router's side.

**Edge cases and exceptions:**

- **Two routes, two injectors.** The same `providers` array on two sibling route objects creates two instances, one per route. Put shared providers on a common parent route.
- **Lifetime keeps changing between versions.** Recent router versions have been adding opt-in cleanup for unused route injectors; check the router docs for your version before relying on either behaviour.

### Config per region: one build, many markets

The 63 `if (environment.region === 'eu')` checks were a symptom: code was **asking where it was** instead of being **told what to do**. The DI version:

1. Describe everything that differs as a typed `RegionConfig`.
2. Expose it through a `REGION_CONFIG` token.
3. Provide it once, at startup, from **runtime** configuration that the hosting environment serves (so the same build runs in every region; [Chapter 16](#ng-azure-deploy) covers runtime config on Azure).
4. Code injects `REGION_CONFIG` and reads `currency`, `pricesIncludeTax` or `apiBaseUrl`, with no `if`.

Moving the EU API host at 3 a.m. becomes a config change, not a rebuild. And a test for the EU's VAT display is one provider: `provideRegion('eu')`.

**A real-life example:** the same bundle, two shoppers.

| | Manoj in Paris | Harish in Ohio |
|---|---|---|
| `runtime-config.json` says | `region: eu` | `region: us` |
| `REGION_CONFIG.currency` | `EUR` | `USD` |
| Product tile for the headphones | The price in euros, "VAT included" | The price in dollars, "plus tax at checkout" |
| Analytics before the cookie banner | Only essential sinks | All sinks |

No `if` anywhere in the tile; it reads `pricesIncludeTax` and `currency` from the token.

> **Boundary check:** runtime config is served to every browser, so it's **public**. API hosts and flag names are fine; secrets never go there. And one build per region still makes sense when regions need genuinely different **code** (a different payment SDK, say), not just different values.

### `inject()` vs constructor injection

Both work, and Angular still supports constructor injection. The style guide prefers `inject()`, for concrete reasons:

```ts
// Constructor injection: every subclass repeats its parent's dependencies.
class BaseListPage {
  constructor(protected router: Router, protected analytics: Analytics) {}
}
class OrdersPage extends BaseListPage {
  constructor(router: Router, analytics: Analytics, private orders: OrdersApi) {
    super(router, analytics);
  }
}

// inject(): the parent's fields come along for free.
abstract class BaseListPageModern {
  protected readonly router = inject(Router);
  protected readonly analytics = inject(Analytics);
}
class OrdersPageModern extends BaseListPageModern {
  private readonly orders = inject(OrdersApi);
}
```

- **Inheritance** without `super(a, b, c)` chains.
- **Field initialisers** can use injected values directly, as `CartService` does below when it builds its API URL from `inject(REGION_CONFIG).apiBaseUrl` in a field.
- **Functions** can inject: guards, interceptors, resolvers and your own `injectFlag()` helpers. Constructors can't help there.
- **Types** come from the token: `inject(REGION_CONFIG)` is `RegionConfig`, where the constructor version needed `@Inject(REGION_CONFIG)` plus a manual type.

The CLI has a migration: `ng generate @angular/core:inject` (check `ng generate @angular/core:` for the current list).

> **Watch out!** Field initialisers run top to bottom. TypeScript flags a field that reads `this.region` above the `region = inject(REGION_CONFIG)` line, but not one that reaches it through a method call; that one sees `undefined` at runtime. Declare injected fields first.

### How React and Vue do it

| | Angular DI | React Context | Vue `provide`/`inject` |
|---|---|---|---|
| What you provide | Recipes (class, value, factory, alias) keyed by a token | A value | A value, often reactive |
| Scope | Element tree plus environment tree | Nearest `Provider` above | Nearest ancestor, plus `app.provide` |
| Created | Lazily, on first `inject()` | By you, before providing | By you, before providing |
| Usable outside components | Services, guards, interceptors, factories | Only in components and hooks | In `setup`, or via `app.runWithContext` |
| Typing | The token carries the type | `createContext` with a type | An `InjectionKey` with a type |
| Change propagation | Not DI's job: use signals | Changing the value re-renders consumers | Reactive refs |
| Test overrides | TestBed providers | Wrap in a test `Provider` | `provide` in mount options |

The big difference: React Context and Vue's `provide` hand down **values** you made yourself. Angular's injectors hold **recipes** and make, cache and destroy the objects themselves, at every level of the tree. That's more machinery, and it's why one misplaced recipe can create a second cart.

> **Mini-challenge:** `CartService` is `providedIn: 'root'`. A developer adds `providers: [CartService]` to the **checkout route** (not a component). What do the header badge and the checkout page each see now?

<details><summary>Answer</summary>

Two carts again. The header lives outside the checkout route, so it walks up to root and gets the root instance. The checkout page lives under the route, so the route injector's provider shadows root and it gets a second instance. The route version is even sneakier than Saturday's, because that instance is **not** destroyed when you leave the route, so the two carts drift apart for the rest of the session. Fix: never re-provide app-wide singletons below root, and add the "same instance" test from the production code.

</details>

## Modern vs legacy, and the trade-offs

### Side by side

| Job | Legacy Angular | Modern Angular |
|---|---|---|
| App-wide service | `@NgModule({ providers: [X] })` | `@Injectable({ providedIn: 'root' })` |
| Library setup | `HttpClientModule`, `RouterModule.forRoot()` | `provideHttpClient()`, `provideRouter()` |
| Your own setup bundle | `ModuleWithProviders` and `forRoot()` | `makeEnvironmentProviders()` and `provideX()` |
| Ask for a dependency | Constructor parameter | `inject()` |
| Ask for a token | `@Inject(REGION_CONFIG) config: RegionConfig` | `inject(REGION_CONFIG)` |
| Change the walk | `@Optional() @Self() @SkipSelf() @Host()` | `inject(X, { optional, self, skipSelf, host })` |
| Startup work | `APP_INITIALIZER` multi provider | `provideAppInitializer()` |
| Per-injector setup | `ENVIRONMENT_INITIALIZER` | `provideEnvironmentInitializer()` |
| Feature scope | Lazy NgModule providers, `providedIn: 'any'` (deprecated) | Route `providers` |
| Dynamic components | `ComponentFactoryResolver` (removed in v22) | `ViewContainerRef.createComponent` with `environmentInjector` |
| Cleanup | `ngOnDestroy` plus a `Subject` | `DestroyRef.onDestroy` |
| Per-environment config | `environment.eu.ts` and a build per region | Runtime config into an `InjectionToken` |

### Why, when, pros and cons

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `providedIn: 'root'` | One shared, lazy, tree-shakable instance | App-wide state and services: cart, auth, API clients | Per-instance state | Zero setup, tests just work | Easy to reach for everything; root services live forever |
| Component `providers` | One instance per component instance | Per-visit or per-widget state | App-wide state (Saturday's bug) | Lifetime matches the UI | Silent shadowing of root |
| `viewProviders` | Hide internals from projected content | Composite widgets with private state | When projected children legitimately need it | Encapsulation | Surprising if you don't know the rule |
| Route `providers` | Feature scope in the lazy chunk | Feature-wide services: checkout's payment provider | Per-visit state; anything root code needs | Code-split, shared across the feature | Not destroyed on leave; root can't see it |
| `InjectionToken` | DI for non-class values | Config, flags, functions, signals | When a class would do | Typed, swappable, can carry a default | One more symbol to import |
| Abstract class token | Contract plus token in one | Swappable implementations | Plain config | No extra token; works with `useClass` | Only methods and fields, no runtime checks |
| Multi providers | Plugin lists | Sinks, validators, startup tasks | Single answers | Open for extension | Child lists don't merge with parents |
| App initialisers | Work before first render | Small, fast, essential config | Anything slow or optional | Simple, ordered | Blocks rendering; needs a timeout |
| `inject()` | DI in fields and functions | Everywhere | Outside an injection context | Inheritance-friendly, typed | `NG0203` after `await` or in hooks |

> **Mini-challenge:** choose the scope. QuickCart Admin needs: (a) the signed-in user's session, (b) the selected rows in one orders table, (c) the refund API client used only under `/admin/refunds`, (d) the state of one open "compare products" drawer. Where does each provider go?

<details><summary>Answer</summary>

(a) `providedIn: 'root'`: one session for the whole app, and a "same instance" test to guard it. (b) A component provider on the table: each table has its own selection, destroyed with it. (c) The `/admin/refunds` route's `providers`: feature-wide, in the lazy chunk, invisible elsewhere. (d) A component provider on the drawer, or a `createEnvironmentInjector` scope if the drawer needs environment-only providers; either way, destroyed when the drawer closes.

</details>

### How to choose

> **Default to `providedIn: 'root'`.** Narrow the scope only when you need **more than one instance** or a **shorter life**: a route for a feature, a component for per-instance state. Use an **`InjectionToken`** for anything that isn't a class, an **abstract class** for swappable implementations, **`multi`** for plugin lists, and a **`provideX()` function** for every app-wide setup. And whenever you type `providers: [`, ask Riya's whiteboard question: *how many of these will exist, and who shares them?*

## The production code

All code targets Angular 22 with strict TypeScript, standalone components (the default since v19) and the CLI's v20+ file naming (`cart-service.ts`, `checkout-page.ts`); older projects use `cart.service.ts` and `checkout-page.component.ts`. QuickCart's apps are zoneless, the default for new apps since v21. Nothing here is secret: API hosts and flags are public by nature, and anything secret stays on the server ([`#services-security`](#services-security)).

### 1. Region config: a token and a provider function

**`src/app/core/region/region-config.ts`**

```ts
import {
  DEFAULT_CURRENCY_CODE,
  EnvironmentProviders,
  InjectionToken,
  makeEnvironmentProviders,
} from '@angular/core';

export type RegionCode = 'eu' | 'us';

export interface RegionConfig {
  readonly code: RegionCode;
  readonly apiBaseUrl: string;
  readonly currency: 'EUR' | 'USD';
  /** The EU shows VAT-inclusive prices; the US adds sales tax at checkout. */
  readonly pricesIncludeTax: boolean;
  /** The EU needs consent before any non-essential analytics. */
  readonly analyticsNeedsConsent: boolean;
  readonly supportEmail: string;
}

/** No default on purpose: an app that forgets its region should fail loudly at startup. */
export const REGION_CONFIG = new InjectionToken<RegionConfig>('REGION_CONFIG');

const REGIONS: Readonly<Record<RegionCode, RegionConfig>> = {
  eu: {
    code: 'eu',
    apiBaseUrl: 'https://api.eu.quickcart.example',
    currency: 'EUR',
    pricesIncludeTax: true,
    analyticsNeedsConsent: true,
    supportEmail: 'help-eu@quickcart.example',
  },
  us: {
    code: 'us',
    apiBaseUrl: 'https://api.us.quickcart.example',
    currency: 'USD',
    pricesIncludeTax: false,
    analyticsNeedsConsent: false,
    supportEmail: 'help-us@quickcart.example',
  },
};

export function isRegionCode(value: unknown): value is RegionCode {
  return value === 'eu' || value === 'us';
}

export function provideRegion(code: RegionCode): EnvironmentProviders {
  const region = REGIONS[code];
  return makeEnvironmentProviders([
    { provide: REGION_CONFIG, useValue: region },
    // Built-in tokens are just tokens: the currency pipe now defaults to the region's currency.
    { provide: DEFAULT_CURRENCY_CODE, useValue: region.currency },
  ]);
}
```

`LOCALE_ID` (language and number formats) is a separate decision from region, covered with translations in [Chapter 13](#ng-a11y-i18n).

### 2. Runtime config and bootstrap: one build for every region

**`src/app/core/runtime-config.ts`**

```ts
import { RegionCode, isRegionCode } from './region/region-config';

export interface RuntimeConfig {
  readonly region: RegionCode;
  readonly flagsUrl: string;
  readonly analyticsDebug: boolean;
}

/** Served per environment by the host, not baked into the bundle (see Chapter 16). */
export async function loadRuntimeConfig(url = '/runtime-config.json'): Promise<RuntimeConfig> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Runtime config failed with HTTP ${response.status}`);
  }
  return parseRuntimeConfig(await response.json());
}

function parseRuntimeConfig(raw: unknown): RuntimeConfig {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Runtime config is not an object');
  }
  const value = raw as Record<string, unknown>;
  const region = value['region'];
  if (!isRegionCode(region)) {
    throw new Error(`Unknown region in runtime config: ${String(region)}`);
  }
  return {
    region,
    flagsUrl: typeof value['flagsUrl'] === 'string' ? value['flagsUrl'] : '/api/flags',
    analyticsDebug: value['analyticsDebug'] === true,
  };
}
```

**`src/main.ts`**

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { createAppConfig } from './app/app.config';
import { loadRuntimeConfig } from './app/core/runtime-config';

loadRuntimeConfig()
  .then((runtime) => bootstrapApplication(App, createAppConfig(runtime)))
  .catch((error: unknown) => console.error('QuickCart failed to start', error));
```

**`src/app/app.config.ts`**

```ts
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { RuntimeConfig } from './core/runtime-config';
import { provideRegion } from './core/region/region-config';
import { provideRemoteFeatureFlags } from './core/flags/feature-flags';
import { provideQuickCartAnalytics } from './core/analytics/provide-analytics';

export function createAppConfig(runtime: RuntimeConfig): ApplicationConfig {
  return {
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(),
      provideRegion(runtime.region),
      provideRemoteFeatureFlags(runtime.flagsUrl),
      provideQuickCartAnalytics({ debug: runtime.analyticsDebug }),
    ],
  };
}
```

Loading config **before** bootstrap means every token has its final value from the first `inject()`, with no "config not loaded yet" states. The server-rendered storefront gets its runtime config from environment variables instead; [Chapter 16](#ng-azure-deploy) shows both sides.

> **Boundary check:** if `runtime-config.json` is missing or malformed, nothing bootstraps and `main.ts` only logs an error. Ship a plain-HTML fallback message in `index.html` that the app replaces when it starts, so a config mistake shows "We're having trouble, please refresh" rather than a white page.

Here's the whole browser start-up in order, including the flags initialiser from section 4:

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as main.ts
  participant H as Host
  participant A as Angular
  participant F as FlagStore
  participant API as Flags endpoint
  B->>M: runs the bundle, the same build in every region
  M->>H: fetch /runtime-config.json with no-store
  H-->>M: region eu, flagsUrl, analyticsDebug
  M->>A: bootstrapApplication with createAppConfig
  A->>A: root injector gets REGION_CONFIG for eu and DEFAULT_CURRENCY_CODE EUR
  A->>F: the app initialiser calls load with flagsUrl
  F->>API: GET the flags
  alt answers within 1.5 s
    API-->>F: remote flags, merged over the defaults
  else slow or failing
    F->>F: timeout or error, every flag stays off
  end
  F-->>A: the initialiser settles
  A-->>B: first render
```

### 3. The CartService fix

**`src/app/cart/cart-service.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { REGION_CONFIG } from '../core/region/region-config';

export interface CartLine {
  readonly sku: string;
  readonly name: string;
  readonly quantity: number;
  readonly unitPriceMinor: number;
}

interface CartResponse {
  readonly lines: readonly CartLine[];
}

/**
 * One cart for the whole app: a lazy, tree-shakable root singleton.
 * Never list it in a component's or route's providers; that creates a second cart.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly api = `${inject(REGION_CONFIG).apiBaseUrl}/cart`;

  private readonly _lines = signal<readonly CartLine[]>([]);
  readonly lines = this._lines.asReadonly();
  readonly count = computed(() => this._lines().reduce((total, line) => total + line.quantity, 0));

  async refresh(): Promise<void> {
    this.replace(await firstValueFrom(this.http.get<CartResponse>(this.api)));
  }

  async add(sku: string, quantity = 1): Promise<void> {
    this.replace(
      await firstValueFrom(this.http.post<CartResponse>(`${this.api}/lines`, { sku, quantity })),
    );
  }

  async setQuantity(sku: string, quantity: number): Promise<void> {
    const url = `${this.api}/lines/${encodeURIComponent(sku)}`;
    this.replace(await firstValueFrom(this.http.put<CartResponse>(url, { quantity })));
  }

  private replace(cart: CartResponse): void {
    this._lines.set(cart.lines);
  }
}
```

**`src/app/cart/cart-page.ts`**

```ts
import { Component, inject } from '@angular/core';
import { CartService } from './cart-service';

@Component({
  selector: 'qc-cart-page',
  templateUrl: './cart-page.html',
  // No providers. The cart is app-wide state and lives in the root injector.
})
export class CartPage {
  protected readonly cart = inject(CartService);
}
```

**`src/app/layout/cart-badge.ts`**

```ts
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../cart/cart-service';

@Component({
  selector: 'qc-cart-badge',
  imports: [RouterLink],
  template: `
    <a routerLink="/cart" class="qc-cart-badge" [attr.aria-label]="label()">
      {{ cart.count() }}
    </a>
  `,
})
export class CartBadge {
  protected readonly cart = inject(CartService);
  protected readonly label = computed(() => `Cart, ${this.cart.count()} items`);
}
```

The test that started the whole mess now needs **no provider for `CartService` at all**, because TestBed's root injector finds it. ([Chapter 10](#ng-state) grows this into a full cart store.)

### 4. Feature flags: a token with a safe default

**`src/app/core/flags/feature-flags.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import {
  EnvironmentProviders,
  Injectable,
  InjectionToken,
  Signal,
  assertInInjectionContext,
  computed,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
  signal,
} from '@angular/core';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';

export interface FeatureFlags {
  readonly newCheckout: boolean;
  readonly compareDrawer: boolean;
  readonly euVatBreakdown: boolean;
}

export const DEFAULT_FLAGS: FeatureFlags = {
  newCheckout: false,
  compareDrawer: false,
  euVatBreakdown: false,
};

/** Read-only flags. If nobody provides anything, every flag is off. */
export const FEATURE_FLAGS = new InjectionToken<Signal<FeatureFlags>>('FEATURE_FLAGS', {
  providedIn: 'root',
  factory: () => signal(DEFAULT_FLAGS).asReadonly(),
});

@Injectable({ providedIn: 'root' })
export class FlagStore {
  private readonly http = inject(HttpClient);
  private readonly _flags = signal<FeatureFlags>(DEFAULT_FLAGS);
  readonly flags = this._flags.asReadonly();

  /** Never blocks startup for more than 1.5 s, and never fails it. */
  async load(url: string): Promise<void> {
    const remote = await firstValueFrom(
      this.http.get<Partial<FeatureFlags>>(url).pipe(
        timeout(1500),
        catchError(() => of<Partial<FeatureFlags>>({})),
      ),
    );
    this._flags.set({ ...DEFAULT_FLAGS, ...remote });
  }
}

/** Production: flags come from the BFF, which reads them from Azure App Configuration. */
export function provideRemoteFeatureFlags(url: string): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: FEATURE_FLAGS, useFactory: () => inject(FlagStore).flags },
    provideAppInitializer(() => inject(FlagStore).load(url)),
  ]);
}

/** Tests and Storybook: fixed flags, no HTTP. */
export function provideFeatureFlagsForTest(
  overrides: Partial<FeatureFlags> = {},
): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: FEATURE_FLAGS, useValue: signal({ ...DEFAULT_FLAGS, ...overrides }).asReadonly() },
  ]);
}

/** A custom inject function: `protected readonly vat = injectFlag('euVatBreakdown');` */
export function injectFlag(name: keyof FeatureFlags): Signal<boolean> {
  assertInInjectionContext(injectFlag);
  const flags = inject(FEATURE_FLAGS);
  return computed(() => flags()[name]);
}
```

> **Boundary check:** client-side flags are visible to anyone who opens DevTools. They hide unfinished features; they don't protect them. Anything a flag "turns off" must also be refused by the API, the same rule as [Guards are UX; the API is security](#ng-routing/h-guards-are-ux-the-api-is-security). On the platform side, flags live in Azure App Configuration; see [Kubernetes · Feature flags from Azure App Configuration](#k8s-secrets-config/h-7-feature-flags-from-azure-app-configuration).

How flags are rolled out safely (percentages, kill switches, canaries) is covered in [`#services-deployments`](#services-deployments) and, for the Azure wiring, [Chapter 16](#ng-azure-deploy).

### 5. Analytics: a multi provider behind `provideQuickCartAnalytics()`

**`src/app/core/analytics/analytics.ts`**

```ts
import { isPlatformBrowser } from '@angular/common';
import { Injectable, InjectionToken, PLATFORM_ID, inject, signal } from '@angular/core';
import { REGION_CONFIG } from '../region/region-config';

export interface AnalyticsEvent {
  readonly name: string;
  readonly properties?: Readonly<Record<string, string | number | boolean>>;
}

export interface AnalyticsSink {
  readonly id: string;
  /** Essential sinks (local debugging, fraud signals) run without consent. */
  readonly essential: boolean;
  send(event: AnalyticsEvent): void;
}

export const ANALYTICS_SINKS = new InjectionToken<readonly AnalyticsSink[]>('ANALYTICS_SINKS');

@Injectable({ providedIn: 'root' })
export class ConsentState {
  /** Set by the cookie banner. Chapter 13 builds the accessible banner. */
  readonly analyticsAllowed = signal(false);
}

@Injectable()
export class BeaconSink implements AnalyticsSink {
  readonly id = 'beacon';
  readonly essential = false;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly endpoint = `${inject(REGION_CONFIG).apiBaseUrl}/telemetry`;

  send(event: AnalyticsEvent): void {
    if (this.isBrowser) {
      navigator.sendBeacon(this.endpoint, JSON.stringify(event));
    }
  }
}

@Injectable()
export class ConsoleSink implements AnalyticsSink {
  readonly id = 'console';
  readonly essential = true; // never leaves the browser

  send(event: AnalyticsEvent): void {
    console.debug('[analytics]', event.name, event.properties ?? {});
  }
}

@Injectable({ providedIn: 'root' })
export class Analytics {
  private readonly sinks = inject(ANALYTICS_SINKS, { optional: true }) ?? [];
  private readonly consent = inject(ConsentState);
  private readonly region = inject(REGION_CONFIG);

  track(name: string, properties?: AnalyticsEvent['properties']): void {
    const event: AnalyticsEvent = { name, properties };
    const consented = !this.region.analyticsNeedsConsent || this.consent.analyticsAllowed();
    for (const sink of this.sinks) {
      if (!sink.essential && !consented) {
        continue;
      }
      try {
        sink.send(event);
      } catch {
        // Analytics must never break checkout. Chapter 16 reports these to Application Insights.
      }
    }
  }
}
```

**`src/app/core/analytics/provide-analytics.ts`**

```ts
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ANALYTICS_SINKS, Analytics, BeaconSink, ConsoleSink } from './analytics';

export interface AnalyticsOptions {
  readonly debug?: boolean;
}

export function provideQuickCartAnalytics(options: AnalyticsOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ANALYTICS_SINKS, useClass: BeaconSink, multi: true },
    options.debug ? { provide: ANALYTICS_SINKS, useClass: ConsoleSink, multi: true } : [],

    // Page views, wired once when the root injector starts.
    provideEnvironmentInitializer(() => {
      const analytics = inject(Analytics);
      inject(Router)
        .events.pipe(
          filter((event): event is NavigationEnd => event instanceof NavigationEnd),
          takeUntilDestroyed(),
        )
        .subscribe((event) => {
          // Path only: query strings can carry emails, coupon codes or search terms.
          const path = event.urlAfterRedirects.split('?')[0] ?? '/';
          analytics.track('page_view', { path });
        });
    }),
  ]);
}
```

Adding a third sink next year is one more `multi: true` line inside `provideQuickCartAnalytics`; no consumer changes. Because it returns `EnvironmentProviders`, nobody can paste it into a component's `providers` by mistake.

### 6. A swappable PaymentProvider, scoped to the checkout route

**`src/app/checkout/payment-provider.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { REGION_CONFIG } from '../core/region/region-config';

export interface PaymentRequest {
  /** What the shopper saw. The BFF recomputes the real amount from the server-side cart. */
  readonly amountMinor: number;
  readonly currency: string;
  /** Same key for retries of one attempt, so PayGate charges at most once. */
  readonly idempotencyKey: string;
}

export type PaymentResult =
  | { readonly status: 'authorised'; readonly paymentId: string }
  | { readonly status: 'declined'; readonly reason: string };

/** The token AND the contract. Abstract classes exist at runtime; interfaces don't. */
export abstract class PaymentProvider {
  abstract charge(request: PaymentRequest): Promise<PaymentResult>;
}

/** Talks to our BFF, which talks to PayGate. PayGate secrets never reach the browser. */
@Injectable()
export class PayGatePaymentProvider extends PaymentProvider {
  private readonly http = inject(HttpClient);
  private readonly api = `${inject(REGION_CONFIG).apiBaseUrl}/checkout/payments`;

  charge(request: PaymentRequest): Promise<PaymentResult> {
    return firstValueFrom(
      this.http.post<PaymentResult>(this.api, request, {
        headers: { 'Idempotency-Key': request.idempotencyKey },
      }),
    );
  }
}

/** For tests, Storybook and local demos. Records every call, charges nobody. */
@Injectable()
export class FakePaymentProvider extends PaymentProvider {
  readonly requests: PaymentRequest[] = [];
  nextResult: PaymentResult = { status: 'authorised', paymentId: 'pay_fake_1' };

  charge(request: PaymentRequest): Promise<PaymentResult> {
    this.requests.push(request);
    return Promise.resolve(this.nextResult);
  }
}
```

Notice that `PayGatePaymentProvider` extends an abstract class without writing a constructor or calling `super(http, config)`. That's `inject()` paying for itself.

**`src/app/checkout/checkout-flow.ts`**

```ts
import { Injectable, inject, signal } from '@angular/core';
import { CartService } from '../cart/cart-service';
import { Analytics } from '../core/analytics/analytics';
import { REGION_CONFIG } from '../core/region/region-config';
import { PaymentProvider, PaymentResult } from './payment-provider';

export type CheckoutStatus = 'idle' | 'paying' | 'paid' | 'declined';

/** Per-visit state, so it's provided by CheckoutPage, not by the route. */
@Injectable()
export class CheckoutFlow {
  private readonly payments = inject(PaymentProvider);
  private readonly cart = inject(CartService);
  private readonly analytics = inject(Analytics);
  private readonly region = inject(REGION_CONFIG);

  private readonly _status = signal<CheckoutStatus>('idle');
  readonly status = this._status.asReadonly();

  private readonly inFlight = new Map<string, Promise<PaymentResult>>();

  /** A double-click gets the same promise; a retry after a network error reuses the key. */
  pay(idempotencyKey: string): Promise<PaymentResult> {
    const existing = this.inFlight.get(idempotencyKey);
    if (existing) {
      return existing;
    }
    const attempt = this.charge(idempotencyKey).finally(() =>
      this.inFlight.delete(idempotencyKey),
    );
    this.inFlight.set(idempotencyKey, attempt);
    return attempt;
  }

  private async charge(idempotencyKey: string): Promise<PaymentResult> {
    this._status.set('paying');
    try {
      const result = await this.payments.charge({
        amountMinor: this.totalMinor(),
        currency: this.region.currency,
        idempotencyKey,
      });
      this._status.set(result.status === 'authorised' ? 'paid' : 'declined');
      this.analytics.track('payment_result', { status: result.status });
      return result;
    } catch (error) {
      this._status.set('idle');
      throw error;
    }
  }

  private totalMinor(): number {
    return this.cart.lines().reduce((sum, line) => sum + line.quantity * line.unitPriceMinor, 0);
  }
}
```

Idempotency keys are the same idea QuickCart's backend uses for messages; [`#messaging-delivery`](#messaging-delivery) explains why "exactly once" really means "at least once, deduplicated". [Chapter 6](#ng-rxjs) adds the RxJS side of double-click protection.

**`src/app/checkout/checkout.routes.ts`**

```ts
import { inject, provideEnvironmentInitializer } from '@angular/core';
import { Routes } from '@angular/router';
import { Analytics } from '../core/analytics/analytics';
import { PayGatePaymentProvider, PaymentProvider } from './payment-provider';

export const CHECKOUT_ROUTES: Routes = [
  {
    path: '',
    // Feature-wide: one payment provider for everything under /checkout,
    // shipped in this lazy chunk, invisible to the rest of the app.
    providers: [
      { provide: PaymentProvider, useClass: PayGatePaymentProvider },
      provideEnvironmentInitializer(() => inject(Analytics).track('checkout_loaded')),
    ],
    children: [
      { path: '', loadComponent: () => import('./checkout-page').then((m) => m.CheckoutPage) },
      {
        path: 'done/:orderId',
        loadComponent: () => import('./order-confirmation').then((m) => m.OrderConfirmation),
      },
    ],
  },
];
```

**`src/app/app.routes.ts`** (excerpt)

```ts
{
  path: 'checkout',
  loadChildren: () => import('./checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES),
},
```

**`src/app/checkout/checkout-page.ts`**

```ts
import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { CartService } from '../cart/cart-service';
import { injectFlag } from '../core/flags/feature-flags';
import { REGION_CONFIG } from '../core/region/region-config';
import { CheckoutFlow } from './checkout-flow';

@Component({
  selector: 'qc-checkout-page',
  templateUrl: './checkout-page.html',
  imports: [CurrencyPipe],
  // Per visit: a fresh CheckoutFlow every time this page is created, shared by its children.
  providers: [CheckoutFlow],
})
export class CheckoutPage {
  protected readonly flow = inject(CheckoutFlow);
  protected readonly cart = inject(CartService);
  protected readonly region = inject(REGION_CONFIG);
  protected readonly showVatBreakdown = injectFlag('euVatBreakdown');

  /** One key per attempt: reused after a network error, renewed after a decline. */
  private paymentKey = crypto.randomUUID();

  protected async placeOrder(): Promise<void> {
    const result = await this.flow.pay(this.paymentKey);
    if (result.status === 'declined') {
      this.paymentKey = crypto.randomUUID();
    }
  }
}
```

Three scopes, each chosen on purpose: `CartService` in **root** (one cart for everyone), `PaymentProvider` on the **route** (one per feature, lazy), `CheckoutFlow` on the **component** (one per visit).

Here are the contracts behind those scopes, and who injects what:

```mermaid
classDiagram
  direction LR
  class CheckoutFlow {
    +status Signal
    +pay(idempotencyKey) Promise
  }
  class PaymentProvider {
    +charge(request)*
  }
  class PayGatePaymentProvider {
    +charge(request) Promise
  }
  class FakePaymentProvider {
    +requests
    +nextResult
    +charge(request) Promise
  }
  class CartService {
    +lines Signal
    +count Signal
  }
  class Analytics {
    +track(name, properties)
  }
  class AnalyticsSink {
    +id string
    +essential boolean
    +send(event)
  }
  class BeaconSink
  class ConsoleSink
  PayGatePaymentProvider --|> PaymentProvider : extends
  FakePaymentProvider --|> PaymentProvider : extends
  CheckoutFlow --> PaymentProvider : injects, provided on the route
  CheckoutFlow --> CartService : injects, root
  CheckoutFlow --> Analytics : injects, root
  Analytics --> AnalyticsSink : injects ANALYTICS_SINKS, a multi list
  BeaconSink ..|> AnalyticsSink : implements
  ConsoleSink ..|> AnalyticsSink : implements
```

### 7. Tests that override providers

Vitest is the default runner for new CLI projects; the examples import its functions explicitly.

**`src/app/cart/cart-scope.spec.ts`**: the regression test that would have caught Saturday.

```ts
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { provideRegion } from '../core/region/region-config';
import { CartBadge } from '../layout/cart-badge';
import { CartPage } from './cart-page';
import { CartService } from './cart-service';

describe('CartService scope', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideRegion('eu'),
      ],
    });
  });

  it('gives the header badge and the cart page the same cart', () => {
    const badge = TestBed.createComponent(CartBadge);
    const page = TestBed.createComponent(CartPage);

    const fromBadge = badge.debugElement.injector.get(CartService);
    const fromPage = page.debugElement.injector.get(CartService);

    expect(fromPage).toBe(fromBadge);
    expect(fromPage).toBe(TestBed.inject(CartService));
  });
});
```

**`src/app/checkout/checkout-flow.spec.ts`**: no PayGate, no network, no 9-minute suite.

```ts
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartLine, CartService } from '../cart/cart-service';
import {
  ANALYTICS_SINKS,
  AnalyticsEvent,
  AnalyticsSink,
} from '../core/analytics/analytics';
import { provideRegion } from '../core/region/region-config';
import { CheckoutFlow } from './checkout-flow';
import { FakePaymentProvider, PaymentProvider } from './payment-provider';

class RecordingSink implements AnalyticsSink {
  readonly id = 'recording';
  readonly essential = true;
  readonly events: AnalyticsEvent[] = [];
  send(event: AnalyticsEvent): void {
    this.events.push(event);
  }
}

describe('CheckoutFlow', () => {
  let payments: FakePaymentProvider;
  let sink: RecordingSink;

  beforeEach(() => {
    sink = new RecordingSink();
    const lines: readonly CartLine[] = [
      { sku: 'HP-200', name: 'Headphones', quantity: 2, unitPriceMinor: 8_950 },
    ];

    TestBed.configureTestingModule({
      providers: [
        CheckoutFlow,
        FakePaymentProvider,
        // useExisting: the code and the test see the SAME fake.
        { provide: PaymentProvider, useExisting: FakePaymentProvider },
        { provide: CartService, useValue: { lines: signal(lines) } },
        { provide: ANALYTICS_SINKS, useValue: sink, multi: true },
        provideRegion('eu'),
      ],
    });
    payments = TestBed.inject(FakePaymentProvider);
  });

  it('charges once when the button is double-clicked', async () => {
    const flow = TestBed.inject(CheckoutFlow);

    const [first, second] = await Promise.all([flow.pay('key-1'), flow.pay('key-1')]);

    expect(payments.requests).toHaveLength(1);
    expect(second).toBe(first);
    expect(payments.requests[0]).toMatchObject({
      amountMinor: 17_900,
      currency: 'EUR',
      idempotencyKey: 'key-1',
    });
  });

  it('reports a decline to analytics', async () => {
    payments.nextResult = { status: 'declined', reason: 'insufficient_funds' };

    await TestBed.inject(CheckoutFlow).pay('key-2');

    expect(TestBed.inject(CheckoutFlow).status()).toBe('declined');
    expect(sink.events.map((event) => event.name)).toContain('payment_result');
  });
});
```

**`src/app/core/flags/feature-flags.spec.ts`**: testing a custom inject function.

```ts
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { injectFlag, provideFeatureFlagsForTest } from './feature-flags';

describe('injectFlag', () => {
  it('reads a flag inside an injection context', () => {
    TestBed.configureTestingModule({
      providers: [provideFeatureFlagsForTest({ euVatBreakdown: true })],
    });

    const vat = TestBed.runInInjectionContext(() => injectFlag('euVatBreakdown'));

    expect(vat()).toBe(true);
  });

  it('throws a clear error outside one', () => {
    expect(() => injectFlag('euVatBreakdown')).toThrow();
  });
});
```

> **Boundary check:** TestBed builds a fresh root injector for each test, so root singletons don't leak between tests. Module-level variables do. A counter declared at the top of a file keeps counting across the whole test run.

Pallavi's verdict on the new checkout suite: **1.8 seconds**, zero sandbox payments. When you need to replace a provider that a component declares itself, `TestBed.overrideComponent` and `TestBed.overrideProvider` do that; [Chapter 14](#ng-testing) covers the full testing strategy.

### Production guardrails

- [ ] **Services default to `@Injectable({ providedIn: 'root' })`.** A review comment is required for any service listed in a component's or route's `providers`, stating why more than one instance should exist.
- [ ] **App-wide state is never re-provided below root.** A "same instance" test (like `cart-scope.spec.ts`) guards each critical singleton: cart, auth session, consent.
- [ ] **Per-visit state uses component providers**; feature-wide services use route providers. Never keep per-visit state in a route-scoped service: route injectors outlive the visit.
- [ ] **No `new` for anything with dependencies.** A class that builds its own `HttpClient`, client SDK or storage can't be tested or swapped.
- [ ] **No browser globals in services.** Inject `DOCUMENT`, check `PLATFORM_ID` ([Chapter 3](#ng-directives-pipes)).
- [ ] **Config arrives through tokens**, loaded at runtime, typed and validated at startup. No `if (region === …)` in feature code.
- [ ] **Tokens without a safe default have no default**, so a missing provider fails at startup (`NG0201`), not at 3 a.m. Tokens with a safe default (flags off) declare it in their `factory`.
- [ ] **App initialisers have a timeout and a fallback.** Startup never waits more than about 1.5 s on the network.
- [ ] **Setup bundles are `provideX()` functions** returning `EnvironmentProviders`.
- [ ] **`inject()` before any `await`** in guards, resolvers and initialisers. Custom `injectX()` helpers call `assertInInjectionContext`.
- [ ] **Swappable implementations sit behind an abstract class**, with a fake for tests and demos. Test doubles are wired with `useExisting` when the test needs to inspect them.
- [ ] **Watch for circular dependencies** (`NG0200`): two services injecting each other usually means a third, smaller service is missing.

## War stories

> **Production war story:** *The singleton that wasn't.* A common pattern in older Angular apps: a lazy-loaded NgModule imported a shared module that listed `AuthService` in its `providers`. Each lazy module got its **own** child injector and so its own `AuthService`. Users signed in on one page and appeared signed out on another. That's why `forRoot()` existed. **Lesson:** the scope is decided by where a provider is **registered**, not where the class is defined. `providedIn: 'root'` removes the trap.

> **Production war story:** *The initialiser that held the app hostage.* In year 2, QuickCart's first flags loader used an app initialiser with no timeout. One evening the flags endpoint took 40 seconds to answer, and for those 40 seconds every new visitor saw a white page. Chetan Mehta's dashboards showed the API healthy and the storefront "up", because the HTML was served fine. **Lesson:** anything that blocks bootstrap needs a timeout and a default. Flags should fail **closed and fast**, never slow.

> **Production war story:** *`inject()` after `await`.* A resolver was refactored to load the product first and then `inject(Analytics)` to log the view. Every product page threw `NG0203` in production, but only on paths where the cache missed and the `await` really waited. **Lesson:** collect all your dependencies at the top, before the first `await`. The injection context is synchronous.

## Interview corner

**Q: Walk me through how Angular resolves `inject(X)`.**
It starts at the requesting element's injector and walks up the element tree to the root component. If nothing matches, it switches to the environment injector the view was created with (a route's injector for routed components), then root, then platform, and finally the NullInjector throws `NG0201`. The first match wins, and each provider makes one instance per injector. More in [Tier 2](#ng-interview-tier2).

**Q: `providers` vs `viewProviders` on a component?**
Both create one instance per component instance. `providers` are visible to the component's template **and** to content projected into it; `viewProviders` only to its own template, which keeps projected content from reaching internal state. Mention that putting an app-wide service in either creates a second instance that shadows root. See [Tier 1](#ng-interview-tier1).

**Q: `providedIn: 'root'` vs listing a service in `app.config.ts`?**
Both give one root instance. `providedIn: 'root'` is lazy and tree-shakable and works in tests with no setup; `app.config.ts` providers are always bundled and only exist when that config is loaded. Use the config for library setup and tokens. See [Tier 1](#ng-interview-tier1).

**Q: What is the injection context, and how do you use `inject()` outside it?**
The window while Angular creates something: constructors, field initialisers, factories, functional guards and interceptors, initialisers. It closes in lifecycle hooks, callbacks and after `await`. Outside it, keep an `Injector` and use `runInInjectionContext`, or pass `{ injector }` to APIs like `effect` and `toSignal`. See [Tier 2](#ng-interview-tier2).

**Q: Design config for an app launching in the EU and the US without a build per region.**
One build. A typed `RegionConfig` behind an `InjectionToken`, provided by a `provideRegion()` function fed from runtime config loaded before bootstrap; built-in tokens like `DEFAULT_CURRENCY_CODE` set from it; swappable implementations behind abstract classes; tests choose a region with one provider. Discuss failure modes: what if the config file is missing? This is a [Tier 3](#ng-interview-tier3) and [system-design](#ng-interview-practical) favourite.

## Check your understanding

1. A service is `providedIn: 'root'` and also listed in a component's `providers`. How many instances can exist?

<details><summary>Answer</summary>

One in root, plus one per living instance of that component. The component and everything under it get the component's copy; everyone else gets root's.

</details>

2. Why does `inject(Analytics)` throw after an `await` in a resolver, but not before it?

<details><summary>Answer</summary>

The injection context is open only while Angular is synchronously running the resolver. The first `await` returns control to the caller, the context closes, and code after it runs later, outside any context. Inject everything at the top.

</details>

3. What happens on the server if a root service stores the current user in a module-level `let`?

<details><summary>Answer</summary>

Every request served by that Node process shares the variable, so one shopper's data can leak into another shopper's page. Root services are per request on the server; module-level variables are not.

</details>

4. Which would you choose for QuickCart's PayGate client: `InjectionToken<PaymentProvider>` with an interface, or an abstract class? Why?

<details><summary>Answer</summary>

The abstract class. It's both the token and the contract, exists at runtime, and works with `useClass` and `useExisting` without an extra symbol. Use an `InjectionToken` when the thing isn't a class, like `RegionConfig`.

</details>

5. The flags endpoint takes 40 seconds to answer. What does each visitor see with no timeout, and with the 1.5-second timeout?

<details><summary>Answer</summary>

With no timeout, a white page for 40 seconds, because the app initialiser blocks the first render. With the timeout, the app renders after at most 1.5 seconds with every flag off, the safe default.

</details>

## Key takeaways

1. **DI separates using a thing from deciding which thing.** Tokens are what you ask for, providers are recipes, injectors make and cache instances.
2. **Injectors form a tree:** element injectors first, then the environment chain (route, root, platform, NullInjector). The first match wins.
3. **One instance per provider per injector.** Re-providing a root service lower down silently creates a second one. That was the two-cart weekend.
4. **Default to `providedIn: 'root'`**; use component providers for per-instance state, route providers for feature-wide services, `viewProviders` to hide internals.
5. **`InjectionToken` for non-class values, abstract classes for swappable implementations**, `useExisting` for aliases, `multi` for plugin lists.
6. **Setup lives in `provideX()` functions** built with `makeEnvironmentProviders`; startup work in `provideAppInitializer` (with a timeout) and `provideEnvironmentInitializer`.
7. **`inject()` works only in an injection context.** Inject before `await`; use `runInInjectionContext` or an `injector` option later.
8. **`DestroyRef` ties cleanup to the injector's lifetime**, and route injectors outlive the visit.
9. **Config per region is a token, not an `if`.** One build, runtime config, tests that switch region with one line.

Next: QuickCart Admin launches, and Gopal's live order dashboard, with 300 widgets checked on every mouse move, teaches the team why signals exist. On to [Chapter 5: Signals, the new reactive core](#ng-signals).

## Sources

- angular.dev: [Dependency injection overview](https://angular.dev/guide/di)
- angular.dev: [Creating an injectable service](https://angular.dev/guide/di/creating-injectable-service)
- angular.dev: [Configuring dependency providers](https://angular.dev/guide/di/dependency-injection-providers)
- angular.dev: [Injection context](https://angular.dev/guide/di/dependency-injection-context)
- angular.dev: [Hierarchical injectors](https://angular.dev/guide/di/hierarchical-dependency-injection)
- angular.dev: [Optimizing client application size with lightweight injection tokens](https://angular.dev/guide/di/lightweight-injection-tokens)
- angular.dev: [Routing guide](https://angular.dev/guide/routing), for route-level providers and lazy loading
- angular.dev: [Testing services](https://angular.dev/guide/testing/services)
- angular.dev API: [inject](https://angular.dev/api/core/inject), [InjectionToken](https://angular.dev/api/core/InjectionToken), [makeEnvironmentProviders](https://angular.dev/api/core/makeEnvironmentProviders), [provideAppInitializer](https://angular.dev/api/core/provideAppInitializer), [runInInjectionContext](https://angular.dev/api/core/runInInjectionContext), [DestroyRef](https://angular.dev/api/core/DestroyRef), [createEnvironmentInjector](https://angular.dev/api/core/createEnvironmentInjector)
- angular.dev: [Angular coding style guide](https://angular.dev/style-guide)
- angular.dev: [Angular DevTools](https://angular.dev/tools/devtools)
- React docs: [useContext](https://react.dev/reference/react/useContext)
- Vue docs: [Provide / Inject](https://vuejs.org/guide/components/provide-inject.html)
- MDN: [Navigator.sendBeacon](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon) and [Crypto.randomUUID](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID)
- Martin Fowler: [Inversion of Control Containers and the Dependency Injection pattern](https://martinfowler.com/articles/injection.html)
