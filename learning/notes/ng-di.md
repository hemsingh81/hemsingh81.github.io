---
title: Chapter 4 · Dependency injection in depth
track: Angular
date: 2026-12-01
summary: How one line in a component's providers array split QuickCart's cart in two, and how injector hierarchies, inject(), InjectionToken, provider recipes, multi providers, initialisers, route-level injectors and the injection context fix it, with region config, feature flags, analytics sinks, a swappable payment provider and tests that override them.
---

It's Friday evening, and one test is still red. Rohan adds one line. The test is green, a colleague approves it, and there's pizza. After this chapter, you can say what such a line really changes: how many copies of a service exist, and who shares them.

## Learning objectives

After reading this page, you'll be able to:

- Explain what dependency injection does and why it helps
- Follow how Angular searches the injector tree
- Choose where to register a service
- Use tokens and provider recipes for values that are not classes
- Replace a dependency in a test

## In short

**Dependency injection (DI)** means a class *asks* for what it needs. It does not build it. Angular finds the answer in a **tree of injectors** (objects that create and hold services). The place where you register something in that tree decides **how many copies exist and who shares them**.

- Register the cart in the root, and everyone shares one cart.
- Register it on a component, and that component gets its own private cart.

This chapter is about choosing the right place on purpose, every time.

## Words you need

| Word | Simple meaning |
|---|---|
| Dependency | Something a class needs to do its work, such as a service |
| Injector | An object that creates, keeps and hands out dependencies |
| Token | The name you use to ask for a dependency |
| Provider | The recipe that says how to make it |
| Instance | One real object made from a class |
| Singleton | Exactly one instance, shared by everyone |
| Root injector | The one app-wide injector |
| Scope | The part of the app that shares an instance |
| Shadow | A nearer provider hides one that is further up |
| Bootstrap | Starting the app |
| Lazy | Created or loaded only when first needed |
| Tree-shaking | The build removes code that nothing uses |
| Lazy chunk | A separate file of code, downloaded only when needed |
| Injection context | The short time when `inject()` is allowed |

## The crisis

Read the next part as if you were the reviewer. Would you approve it?

### Year 2, Friday evening: a green test

It is Friday, a few minutes after six. Half the desks are empty. Someone has ordered pizza for the release team. Rohan has one failing test left before the weekend.

QuickCart is in its second year. The online shop is busy, and QuickCart Admin is about to launch. Rohan has been asked to add tests to the cart page.

**18:12.** The new `cart-page.spec.ts` fails straight away:

```text
NullInjectorError: R3InjectorError(Standalone[CartPage])
  [CartService -> CartService]:
  NullInjectorError: No provider for CartService!
```

`CartService` was written in launch month as `@Injectable()` with no `providedIn`. It was registered in the `providers` list of `app.config.ts`. The test does not load the app config, so it cannot find the service.

**18:25.** Rohan finds the quickest fix. He adds one line to the component:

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

**10:14.** The first support chat: "I changed the number of items on the cart page to 2. The little number at the top still says 1."

**10:52.** Geeta is on the cart page with a new phone in her basket. Under "Frequently bought together" she adds a charger, a case and a screen protector. The cart page now lists **4 items**. The badge (the small number) in the header still says **1**. She clicks **Checkout** and sees:

> **Your cart has 1 item.** Total: the phone, on its own.

She goes back to the cart page. Now *it* also shows 1 item. The charger, case and screen protector are gone from the screen. But Vivek later confirms that they are safe in the cart on the server. A full page refresh would show all four. Almost nobody refreshes.

**Saturday and Sunday.** There are **1,140** support contacts. Cart-to-checkout conversion (the share of carts that reach checkout) drops from **41% to 33%**. Seema, the CFO, later says the lost orders were about 6% of the week's revenue.

Engineers who try to repeat the bug refresh the page first. They see four items and close the ticket.

**Sunday, 21:30.** Pooja repeats the bug on a development build on her own machine, this time without refreshing. In Angular DevTools she selects the header badge, then the cart page. She compares the `CartService` each one received. They are **two different objects**. She removes Rohan's line at **21:48**.

### Monday: the review finds more

Meera, the CTO, opens the post-mortem (the review after a failure) with her usual question: "What happens at 3 a.m.?"
This time the answer is worse than "nobody notices". It is "**nothing can notice**". No test checks that the header and the cart page share one cart.

Then the team looks at why tests are so hard to write. Here is `CheckoutService`, from year 1:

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

It **builds its own dependencies** with `new`. So a test cannot replace `PayGateClient` with a fake (a stand-in used in tests).

- The checkout test talks to PayGate's sandbox (test system) for real.
- It takes **9 minutes**, and it fails when the sandbox is slow.
- Last month's CI runs (automatic test runs) created **212 sandbox payments**.

Anjali, the payments lead, is direct: "I don't want a test anywhere near a payment endpoint. Sandbox or not." Also, because of `window.localStorage`, the service will crash when anyone tries server-side rendering (building the page on the server).

Finally, Meera shares the plan: **launches in the EU and the US next year**. Pooja runs a search:

```bash
grep -rl "environment.region" src | wc -l
# 63
```

Sixty-three files contain `if (environment.region === 'eu')`. The EU needs prices that include VAT (a sales tax), consent before analytics, euros and its own API host. Today, each difference means a different build. Meera asks: "So when the EU API host moves at 3 a.m., we rebuild and redeploy the whole shop?"

Pooja writes one question on the whiteboard:

> **Who creates things, and how many of each exist?**

The name for the answer is **dependency injection**. That is this chapter.

## How it works in plain English

The tree comes first. Without it, the tools after it look like magic.

### What DI is, and why you want it

**In plain English:** dependency injection means a piece of code lists what it needs, and something else gives it those things. The code never builds its own helpers. So you can swap them without changing the code. For example, a fake for a test, or a different config for the EU.

Think about a **lamp**. It does not contain a power station. It has a **plug** with a standard shape, and the **wall socket** gives electricity. The lamp does not care where the power comes from: coal, solar panels or a test bench in a lab. That is DI:

- The **plug shape** is a **token**: what you ask for (`CartService`, `PaymentProvider`, `REGION_CONFIG`).
- The **wiring behind the wall** is a **provider**: the recipe for making the thing ("use this class", "use this value", "call this function").
- The **socket** is an **injector**. It holds the recipes. It makes each thing **once**, keeps it, and gives it to whoever asks.

Or think of a restaurant kitchen. The chef asks for stock (soup base), and the kitchen staff bring it. The chef does not raise cows.

If the restaurant changes supplier, the chef's recipe does not change. In tests, you swap the supplier for a fake. In the EU, you swap the config.

The code that **uses** the dependency stays exactly the same.

But a wall socket gives every lamp its own fresh current. An injector gives everyone who asks the **same saved object**. That sharing is the main point of DI. It is also why Saturday's bug could happen.

This is how Angular sees the plug, the socket and the wiring:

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

> **Key idea:** `CheckoutService` did not follow the lamp's rule. It built its own power station (`new PayGateClient(...)`). Nothing outside it could replace that with a fake. DI is mostly about **who decides**. With DI, the app's configuration decides, not the class.

> **Limits:** DI decides **who builds** a thing and **how many exist**. It does not make shared state safe. You also do not need it for everything. A pure helper such as `formatMinorUnits()` is a normal import, not a service. Use injection for things that have dependencies, state or more than one version.

### The injector tree

**In plain English:** Angular keeps many small "supply cupboards", arranged like a family tree. Each part of the page has its own cupboard. Each cupboard knows which cupboard is above it.

**The everyday example:** a hospital. Each ward has a supply cupboard, the hospital has a pharmacy, and the region has a central store. A nurse checks the ward cupboard first, then the pharmacy, then the store. Element injectors are the wards. Route, root and platform injectors are the pharmacy and the store.

Angular does not have one injector. It has a **tree** of them, in two layers.

**Environment injectors** hold services for the whole app or a whole feature:

1. The **platform injector**: shared by every Angular app on the page. You almost never use it.
2. The **root environment injector**: created by `bootstrapApplication`. It holds everything in `app.config.ts` and every `@Injectable({ providedIn: 'root' })` service.
3. **Route environment injectors**: a route with its own `providers` gets a child injector. It is created the first time that route is used. This is very good for lazy features like checkout.
4. Above all of them is the **NullInjector**. Its only job is to throw the error `NG0201: No provider for X`.

**Element injectors** (also called node injectors) belong to elements in your templates. Each component or directive that lists `providers` or `viewProviders` adds them to the injector of its element. It can also inject things that only make sense for one element: `ElementRef`, `ChangeDetectorRef`, `ViewContainerRef`, `TemplateRef`.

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

Each arrow means "if I do not have it, I ask my parent".

**Special cases:**

- **Dialogs and overlays.** A component opened in a dialog sits under `<body>` in the DOM. Its injector parent is whatever the dialog service was given. Pass a `viewContainerRef` or `injector` in the dialog config on purpose. If you do not, the dialog may not see the feature's route providers.
- **The tree follows where a component is created, not where its class is written.** Importing `CartPage` into another file changes nothing. Showing it under a different route changes everything.

### The resolution walk

When `qc-payment-form` calls `inject(PaymentProvider)`, Angular searches the tree. It is like someone looking for a stapler. First **my desk**, then **my team's cupboard**, then **the floor's supply room**, then **reception**. Finally they say "sorry, we do not have one".

1. **My element.** Does the form's own element injector have a provider? No.
2. **Up the elements.** Then the parent element, then that element's parent. The search crosses component borders, up to the root component. `qc-checkout-page` has `CheckoutFlow`, not `PaymentProvider`. Not found.
3. **Switch to the environment.** Angular now asks the environment injector that was used to create this part of the page. For a routed component, that is the **route's** injector. The checkout route provides `PaymentProvider`. Found.
4. If the route had nothing, Angular would try **root**, then **platform**, then the **NullInjector**, which throws an error.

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

This search gives two rules. They explain most DI bugs that you will see:

> **The first match wins.** A provider nearer to the asker *shadows* (hides) one further up.
>
> **One instance per provider, per injector.** The same class registered in two injectors means two instances.

These two sentences explain the Saturday bug.

What happened on Saturday:

| Who asked | Where the search stopped | Instance | Items it showed |
|---|---|---|---|
| `qc-cart-badge` in the header | Root injector | 1 | 1 |
| `qc-frequently-bought`, inside the cart page | `qc-cart-page`'s element injector | 2 | 4 |
| `qc-checkout-page` | Root injector | 1 | 1 |
| `qc-cart-page`, opened again | A new element injector | 3 | 1, until refreshed |

> **Limits:** the search happens **once for each `inject()` call, when the object is created**. It does not keep watching. A provider may appear later, for example when a lazy route loads or a parent is drawn again. Objects that already have their answer keep it. For example, the badge asked once, when the header was created. Whatever the cart page provides later, the badge never hears about it.

**Special cases:**

- **Projected content (content passed into a component) searches from where it was written.** It does not search through the wrappers inside the component's own template. A `<div>` around `<ng-content>` inside `qc-product-gallery` is not a parent of the passed-in badge. Put the provider on the host element, or pass the value as an input.
- **`@defer` blocks keep their place in the tree.** A `qc-reviews` that loads later still sees the product page's providers.

### `providedIn: 'root'` and tree-shaking

```ts
@Injectable({ providedIn: 'root' })
export class CartService { /* … */ }
```

This registers the service in the **root** injector without listing it anywhere. It gives three good results:

- **One instance for the whole app.** It is created **lazily**, the first time someone injects it.
- **Tree-shakable.** If nothing ever injects it, the build leaves it out. If only a lazy route uses it, its code goes into that route's chunk (file).
- **Tests just work.** TestBed's root injector finds it with no setup. This would have fixed Rohan's test with zero new lines.

"Zero lines," says Rohan. "And I added one."

"The service never said where it lives," says Pooja. "So every page had to say it. One line in the service ends that."

You can also list a service in the `providers` of `app.config.ts`. That puts it in root too. But then it is **always** included in the build. Also, a test that does not load the app config cannot see it. So:

- Use `providedIn: 'root'` for services.
- Use `app.config.ts` for library setup (`provideRouter`, `provideHttpClient`) and for config tokens.

**The everyday example:** the office printer. Nobody installs one on each desk. It arrives the first time someone presses Print, and then everyone shares it. If nobody ever prints, it is never bought. This shows lazy creation and tree-shaking together.

> **Limits:** "one per app" means one per **running app**. A root service lives until the app is destroyed. In the browser, that is the whole session. So a root service that subscribes to things, or keeps data for one user, must clean up after itself. If not, it slowly fills the memory of Pankaj's ten-hour browser tab.

**Special cases:**

- **Server-side rendering.** Each server request starts its own app with its own root injector. So a root `CartService` is new for each request on the server. Shoppers never share it. But a **module-level variable** (one declared at the top of a file) is shared by every request that the Node process serves. Keep request data in services, never in `let` at the top of a file.
- **Only a lazy route uses it.** The code moves into that route's chunk, but the instance still lives in root.

> **Old vs new:** you may see `providedIn: 'any'` in older code (one instance for each lazy module). It is deprecated (no longer recommended). Use `providers` on a route instead. `providedIn: 'platform'` shares one instance across several apps on one page. Almost nobody needs it.

### Component `providers` vs `viewProviders`: where the second cart came from

When you add a service to a component's `providers`, **each copy of that component gets a new instance**. The component, everything in its template and any content passed into it can see it. When the component is destroyed, the instance is destroyed too.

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

"I put four things on that page," Geeta writes to the support team. "Why can I only buy one?"

The other three went into **instance 2**. The badge and the checkout page read **instance 1**. When she left the cart page, instance 2 was destroyed with it.

So when she came back, a new **instance 3** was created, and it had not loaded anything new. First two carts, then three, and no error anywhere.

> **Limits:** component providers give you **one instance for each copy of the component**. That is exactly right for 48 product cards that each need their own `CardState`. It is exactly wrong for anything that must match the header. These instances also die with the component. So never put work there that must continue after the page closes, such as a save that is not finished.

Component providers are not bad. They are right when **each copy needs its own data**. Examples are the progress of one checkout visit, or the selected rows in one table. Another is the open or closed state of one step-by-step form. They are wrong for **data the whole app shares**.

`viewProviders` is a stricter form. The component's **own template** can see these services. Content passed in through `<ng-content>` **cannot**:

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

`qc-gallery-stage` and `qc-gallery-thumbs` can inject `GalleryState`. A badge that the product page passes into the gallery cannot. So code from outside cannot change the gallery's internal data.

**Special cases:**

- **A directive and a component on the same element share one element injector.** The component on that element, and its children, can see the directive's `providers`.
- **Rows in a `@for` loop create many instances.** A row component with `providers: [RowState]`, in a 2,000-row table, creates 2,000 `RowState` objects. That is fine for small objects. It is a problem for objects that hold subscriptions.
- **`viewProviders` do not hide from the children in your own template.** They hide only from content passed in from outside.

> **Small test:** The product page passes `<qc-sale-badge>` into `qc-product-gallery`, which lists `GalleryState` in `viewProviders`. The badge calls `inject(GalleryState, { optional: true })`. What does it get? And what if the gallery used `providers` instead?

<details><summary>Answer</summary>

With `viewProviders`, the badge gets `null`. Passed-in content cannot see view providers. So the search skips the gallery's provider and finds nothing higher up.

Because of `optional: true`, it returns `null` and does not throw an error. With `providers`, the badge would get the gallery's own `GalleryState` instance and could change the gallery's internal data. `viewProviders` exists to stop exactly that.

</details>

### Resolution options: `optional`, `self`, `skipSelf`, `host`

**In plain English:** these options change where the search for a dependency starts and stops, and what happens if nothing is found.

**The everyday example:** instructions to an office assistant.

- "Only check my desk" is `self`.
- "Start at my manager's desk, not mine" is `skipSelf`.
- "Do not leave our department" is `host`.
- "If there is none, come back with nothing and do not sound the alarm" is `optional`.

`inject()` accepts options that change the search:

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

Older code wrote the same thing with decorators (the `@` marks) on the parameters: `@Optional() @SkipSelf() parent: Menu`.

> **Limits:** `optional: true` turns a missing provider into `null`. This is useful for real optional plugins. It is a trap for required config. A clear error at startup becomes a silent `null` at 3 a.m. Use it only when "nothing" is a valid answer that your code handles.

### `InjectionToken`: when the thing isn't a class

A class can be a token because it still exists when the app runs. **Interfaces do not**: TypeScript removes them. So for config objects, functions, signals and other values that are not classes, you create a token object:

```ts
export const REGION_CONFIG = new InjectionToken<RegionConfig>('REGION_CONFIG');

// A token can carry its own default, so providing it is optional:
export const PAGE_SIZE = new InjectionToken<number>('PAGE_SIZE', {
  providedIn: 'root',
  factory: () => 48,
});
```

The string is only a description for error messages. Two tokens with the same description are still different tokens. The type in `<...>` is kept, so `inject(REGION_CONFIG)` has the type `RegionConfig` with no casts (manual type changes). A token's `factory` (the function that builds the value) can also call `inject()` to use other dependencies.

**The everyday example:** a locker key with a paper label. The label ("REGION_CONFIG") helps people, but the lock only knows the **key**. Two keys with the same label still open different lockers.

**Special cases:**

- **Two copies of the same library.** A micro-frontend (a separately built part of the app) may include its own copy of the file that defines `REGION_CONFIG`. That copy has a different token object. Then `inject()` fails with `NG0201`, even though "the same" token is provided. Share the library as a singleton ([Chapter 15](#ng-micro-frontends)).
- **A token with a `factory` default** is silently hidden by any provider nearer to the asker. Tests use this to replace it. But a provider added by mistake in a feature can also change a value that nobody expected to change.

### Provider recipes

A provider is `{ provide: token, use…: recipe }`. There are four kinds of recipe:

| Recipe | Example | Use it for |
|---|---|---|
| `useClass` | `{ provide: PaymentProvider, useClass: PayGatePaymentProvider }` | Choosing an implementation |
| `useValue` | `{ provide: REGION_CONFIG, useValue: euConfig }` | Constants, config, simple test doubles |
| `useFactory` | `{ provide: FEATURE_FLAGS, useFactory: () => inject(FlagStore).flags }` | Values built from other dependencies |
| `useExisting` | `{ provide: PaymentProvider, useExisting: FakePaymentProvider }` | An alias: two tokens, **one** instance |

Writing only `CartService` in a `providers` array is a short form of `{ provide: CartService, useClass: CartService }`. Older factories listed their dependencies in a `deps` array. Modern factories just call `inject()` inside.

> **Watch out!** `useClass` and `useExisting` look similar but work differently. Suppose you provide `FakePaymentProvider` and also `{ provide: PaymentProvider, useClass: FakePaymentProvider }`. You get **two** fakes. The test checks one while the code charges the other. `useExisting` makes `PaymentProvider` point to the **same** instance. For example, a person with a nickname has two names, but is one person. That's `useExisting`. With `useClass`, you get twins.

> **Limits:** `useValue` gives out **the exact object you passed in**. If anyone changes it, everyone sees the change, so give config the type `Readonly`. `useFactory` runs **once for each injector**, not once for each `inject()` call. So it cannot give each caller a new object.

> **Small test:** A test provides `FakePaymentProvider` and `{ provide: PaymentProvider, useClass: FakePaymentProvider }`. After one checkout, it expects `TestBed.inject(FakePaymentProvider).requests` to have length 1. What is the result?

<details><summary>Answer</summary>

The test fails with length 0. `useClass` builds a second `FakePaymentProvider` for the `PaymentProvider` token. `CheckoutFlow` charged that one. The test checked the other one. Use `useExisting: FakePaymentProvider` instead. Then both tokens give one instance, which is what the real test file does.

</details>

### Abstract classes as tokens

An abstract class (a class you cannot create directly) is very useful here. It exists when the app runs, so it can be a **token**. It also describes methods, so it is the **contract** (the agreed list of methods) too.

```ts
export abstract class PaymentProvider {
  abstract charge(request: PaymentRequest): Promise<PaymentResult>;
}
```

Components inject `PaymentProvider`. The app config or the route decides what that means: PayGate, a fake, or a second provider next year.

- Use an `InjectionToken` when the thing is not a class (a config object, a function, a signal).
- Use an abstract class when you want **versions** that you can swap, with no extra token.

> **Limits:** the **compiler** checks an abstract class contract. The running app does not. A plain object with a `charge` method, passed with `useValue`, is accepted without extending anything. So a test fake can be very small. But nothing stops an object with the wrong shape if you force it with an `as` cast. Keep casts out of provider lists.

### Multi providers: many answers to one question

Normally, a second provider for the same token **replaces** the first. With `multi: true`, Angular **collects** all of them into an array:

```ts
{ provide: ANALYTICS_SINKS, useClass: BeaconSink, multi: true },
{ provide: ANALYTICS_SINKS, useClass: ConsoleSink, multi: true },
// inject(ANALYTICS_SINKS) → [BeaconSink instance, ConsoleSink instance]
```

This is how a list of plugins works: "every analytics sink (a place events are sent)", "every validator", "every startup task". Angular itself used this pattern for years (`HTTP_INTERCEPTORS`, `APP_INITIALIZER`).

**The everyday example:** a shared dinner where guests bring food. Normally only one dish is served for each course, and the last dish brought replaces the first. With `multi: true`, every guest's dish goes on the same table.

But a dinner in the back garden (a child injector) starts with an empty table, and nobody carries dishes from one table to the other.

**A real example:** the Admin route adds `{ provide: ANALYTICS_SINKS, useClass: AuditSink, multi: true }`. Components under Admin that inject `ANALYTICS_SINKS` get a list with **one item**, `[AuditSink]`, not three sinks. The child list starts empty. It does not receive the root's two. The root `Analytics` service still sends only to `BeaconSink` and `ConsoleSink`.

> **Watch out!** There are two traps. First, mixing `multi` and normal providers for the same token is an error. Second, a multi provider in a **child** injector starts a **new** list there. It does not add to the parent's list. A route that adds a sink does not change a root service that already has the root's list.

### Initialisers: work before, or while, an injector starts

Sometimes you need to run code while the app starts.

- **`provideAppInitializer(fn)`** runs `fn` during bootstrap (app start). If it returns a Promise or Observable, Angular **waits** for it before it draws the app. It replaced the `APP_INITIALIZER` multi token.
- **`provideEnvironmentInitializer(fn)`** runs `fn` when an environment injector is created. For root, that is at startup. For a route with `providers`, that is the first time the route is used. It replaced `ENVIRONMENT_INITIALIZER`.

Both functions run in an **injection context** (explained below), so they can call `inject()`:

```ts
provideAppInitializer(() => inject(FlagStore).load('/api/flags')),
provideEnvironmentInitializer(() => inject(Analytics).track('checkout_loaded')),
```

> **Watch out!** An app initialiser that waits for the network **blocks the whole app**. Nothing is shown until it finishes. Always add a timeout and a safe default. Ask: "What happens at 3 a.m. when the flags service is down?" The answer should be "the app starts with every flag off", not "a white screen".

> **Limits:** an initialiser is for **small, essential** work. Everything it waits for adds to the time before the first screen appears. That happens for every visitor, and on the server for every request. For example, if the flags take 300 ms, Geeta waits 300 ms longer, even on a page without a single flag.

**Special cases:**

- **Initialisers do not wait for each other.** Angular starts them all, then waits for all of them. If the flags request needs the region, do not split them into two initialisers. Load the runtime config before bootstrap, as `main.ts` does below.
- **A failed promise stops the app.** If an initialiser throws an error, bootstrap fails and the page stays empty. Catch the error inside the initialiser and use a fallback, as `FlagStore.load` does.
- **On the server**, the flags service may be slow. A 1.5-second timeout then adds 1.5 seconds to the time to first byte (the wait before the page starts to arrive). Give server calls a shorter limit, or read flags from server config.

### Provider functions with `makeEnvironmentProviders`

Angular's own libraries are set up with functions: `provideRouter()`, `provideHttpClient()`. You can write your own. It puts the whole setup of a feature behind one call:

```ts
export function provideQuickCartAnalytics(options: AnalyticsOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([ /* sinks, initialisers, config */ ]);
}
```

The return type, `EnvironmentProviders`, gives safety. You can put it in `app.config.ts` or in a route's `providers`. You **cannot** put it in a component's `providers`, because TypeScript rejects it. So app-wide setup cannot be limited to one component by mistake. That was exactly Saturday's mistake.

> **Limits:** `EnvironmentProviders` stops one mistake (setup in a component), not every mistake. If you call `provideQuickCartAnalytics()` in `app.config.ts` and also in a route, the route's injector still gets a second set of sinks.

### The injection context

**In plain English:** `inject()` only works while Angular is building something. At other times, Angular does not know which injector you mean, so it refuses.

**The everyday example:** hotel room service that you can only call from inside your room.

- While you are settling in (construction), you can order anything.
- After you have left for the day (a callback, a timer, code after an `await`), the phone cannot tell which room you are in. So it will not take the order.
- `runInInjectionContext` is like giving the front desk your room number.

`inject()` is only allowed while Angular is **creating something**. That time is called the **injection context**. It is open in:

- constructors and field starting values of classes that Angular creates (components, directives, pipes, services);
- provider factories and `InjectionToken` factories;
- functional guards, resolvers and interceptors ([Chapters 7](#ng-routing) and [9](#ng-http));
- initialiser functions;
- anything you run with `runInInjectionContext(injector, fn)`.

It is **closed** in lifecycle hooks like `ngOnInit`, in event handlers, in `setTimeout` callbacks and after an `await`. If you call `inject()` there, it throws the error `NG0203`.

"Why doesn't Angular just remember who I am?" asks Rohan.

"The timer rings, and there are 48 cards on the page," says Pooja. "Which one of them is asking?"

The same rule as a diagram:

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

When you really need DI later, keep an `Injector` and open the context again. Or pass the `Injector` to APIs that accept one (`effect`, `toSignal` and the render hooks all have an `injector` option):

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

If you write your own `injectSomething()` helper, start it with `assertInInjectionContext(injectSomething)`. If someone uses it in the wrong place, they get a clear error with your function's name. Without it, the error comes from deep inside and is confusing.

**Special cases:**

- **`computed()` and `effect()` callbacks run later**, outside the context. Inject into a field first, then use the value inside the callback.
- **`toSignal()` and `takeUntilDestroyed()`** need the context, or an `injector` or `DestroyRef` that you pass in. In `ngOnInit` they throw `NG0203`. Move them to a field starting value.

> **Small test:** find the bug. `ngOnInit() { this.items = toSignal(inject(OrdersApi).list$); }`

<details><summary>Answer</summary>

Two calls need the injection context, and `ngOnInit` is outside it. `inject(OrdersApi)` throws `NG0203` before `toSignal` even runs. Move both to field starting values (`private readonly api = inject(OrdersApi); protected readonly items = toSignal(this.api.list$);`). These run during construction.

</details>

### `DestroyRef`: every injector knows when it dies

Every injector, element or environment, has a `DestroyRef`. `destroyRef.onDestroy(callback)` runs the callback when that injector is destroyed. It also returns a function that cancels the registration.

- In a **component** or **directive**: when it is removed from the page.
- In a service **provided by a component**: when that component is destroyed.
- In a **root** service: when the app is destroyed (this also happens between tests).

```ts
@Injectable() // provided by Pankaj's dashboard component, so it dies with it
export class LiveOrderFeed {
  private readonly source = new EventSource('/api/admin/orders/stream');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.source.close());
  }
}
```

For example, Pankaj leaves the dashboard at noon. The live order feed closes at noon too, and not at the end of his shift.

> **Limits:** the `DestroyRef` of a root service runs only when the whole app is destroyed. In a browser, that almost never happens. So do not use it to clean up things for one page. Registering a callback on an injector that is already destroyed throws an error. So do not register cleanup from a late async callback without checking.

It replaces the old pattern of `ngOnDestroy` plus a `Subject` (`ngOnDestroy` still works). `takeUntilDestroyed()` uses `DestroyRef` inside ([Chapter 6](#ng-rxjs)).

### `EnvironmentInjector` and `createEnvironmentInjector`

Sometimes you need a scope that is not a component or a route. For example, a panel opened by code with its own services, or a plugin with its own HTTP setup. `createEnvironmentInjector(providers, parent)` creates one. You destroy it when you finish:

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

In most cases, a provider on the `CompareDrawer` component does the same job more simply. Use an environment injector when:

- the scope must hold providers that only work in environment injectors (things returned by `makeEnvironmentProviders`), or
- several components created by code must share it.

> **Limits:** you created the injector, so you must destroy it. If you forget `scope.destroy()`, every service in it stays in memory. So does every `DestroyRef` callback that it should have run.

### Route-level providers for lazy features

```ts
{
  path: 'checkout',
  loadChildren: () => import('./checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES),
}
// inside CHECKOUT_ROUTES:
{ path: '', providers: [{ provide: PaymentProvider, useClass: PayGatePaymentProvider }], children: [ /* … */ ] }
```

A route's `providers` create an environment injector for that route and all its child routes. The code of these services goes in the lazy chunk. Every component under `/checkout` shares one instance.

**The everyday example:** a VIP area at a festival with its own bar. Guests in the area use that bar. Everyone else uses the main bar. It opens when the first VIP arrives. In current versions, it stays open after all of them have gone home.

You need to know two things:

- **Root cannot see down.** A root service that injects `PaymentProvider` will not find the provider on the checkout route. The search goes **up** the tree, never down.
- **How long it lives.** In current versions, a route's injector is created the first time the route is used. It is **not** destroyed when you leave the route. Check the docs for your version. So do not keep data for **one visit** in route services. If you do, the second checkout of the day starts with old data from the first. Data for one visit belongs in a provider on the page component.

**A real example:** `PaymentProvider` and a `CheckoutDraft` are both provided on the checkout route.

- At 10:00 Geeta checks out.
- At 14:00 she starts a second checkout with a different address and does not finish it.
- At 18:00 she opens checkout again.

Sharing `PaymentProvider` causes no harm, because it keeps no data. But `CheckoutDraft` still holds the 14:00 address, and she almost sends a parcel to her office. That is why `CheckoutFlow` is on the page component. [Chapter 7](#ng-routing/h-route-level-providers-a-floor-with-its-own-facilities) shows the same scope from the router's side.

**Special cases:**

- **Two routes, two injectors.** The same `providers` array on two route objects side by side creates two instances, one for each route. Put shared providers on a common parent route.
- **The lifetime rules change between versions.** Recent router versions have been adding an optional cleanup for unused route injectors. Check the router docs for your version before you depend on either behaviour.

### Config per region: one build, many markets

The 63 `if (environment.region === 'eu')` checks showed a problem. The code was **asking where it was**. It should be **told what to do**. The DI version:

1. Describe everything that is different as a typed `RegionConfig`.
2. Make it available through a `REGION_CONFIG` token.
3. Provide it once, at startup, from **runtime** config (settings read when the app runs) that the hosting environment serves. So the same build runs in every region. [Chapter 16](#ng-azure-deploy) covers runtime config on Azure.
4. Code injects `REGION_CONFIG` and reads `currency`, `pricesIncludeTax` or `apiBaseUrl`, with no `if`.

Moving the EU API host at 3 a.m. is now a config change, not a rebuild. A test for how the EU shows VAT needs only one provider: `provideRegion('eu')`.

**A real example:** the same build, two shoppers.

| | Raju in Paris | Sonu in Ohio |
|---|---|---|
| `runtime-config.json` says | `region: eu` | `region: us` |
| `REGION_CONFIG.currency` | `EUR` | `USD` |
| Product tile for the headphones | The price in euros, "VAT included" | The price in dollars, "plus tax at checkout" |
| Analytics before the cookie banner | Only essential sinks | All sinks |

There is no `if` anywhere in the product tile. It reads `pricesIncludeTax` and `currency` from the token.

> **Limits:** every browser receives the runtime config, so it is **public**. API hosts and flag names are fine. Never put secrets there. One build for each region still makes sense when regions need different **code** (for example a different payment SDK), not only different values.

### `inject()` vs constructor injection

"My C# classes take everything in the constructor," says Amit. "Is that wrong here?"

"No, both work, and Angular still supports it," says Pooja. "But the style guide prefers `inject()`. Compare the last lines of the two halves."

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

With `inject()`, four things get easier:

- **Inheritance** (one class building on another) without long `super(a, b, c)` calls.
- **Field starting values** can use injected values directly. For example, `CartService` below builds its API URL from `inject(REGION_CONFIG).apiBaseUrl` in a field.
- **Functions** can inject: guards, interceptors, resolvers and your own `injectFlag()` helpers. Constructors cannot help there.
- **Types** come from the token: `inject(REGION_CONFIG)` is `RegionConfig`. The constructor form needed `@Inject(REGION_CONFIG)` and a type written by hand.

The CLI (command-line tool) can convert your code: `ng generate @angular/core:inject` (check `ng generate @angular/core:` for the current list).

> **Watch out!** Field starting values run from top to bottom. TypeScript reports a field that reads `this.region` above the `region = inject(REGION_CONFIG)` line. It does not report one that reads it through a method call. That one gets `undefined` when the app runs. Declare injected fields first.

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

The big difference: React Context and Vue's `provide` pass down **values** that you made yourself. Angular's injectors hold **recipes**. They make, keep and destroy the objects themselves, at every level of the tree. That is more complex. It is also why one recipe in the wrong place can create a second cart.

> **Small test:** `CartService` is `providedIn: 'root'`. A developer adds `providers: [CartService]` to the **checkout route** (not a component). What do the header badge and the checkout page each see now?

<details><summary>Answer</summary>

There are two carts again. The header is outside the checkout route, so its search goes up to root and gets the root instance. The checkout page is under the route.

The route injector's provider hides root, so the page gets a second instance. This is even harder to see than Saturday's bug. That instance is **not** destroyed when you leave the route, so the two carts become more and more different for the rest of the session.

Fix: never provide an app-wide singleton again below root. Add the "same instance" test shown in the production code.

</details>

## Modern vs legacy, and the trade-offs

> [!TIP]
> Use `providedIn: 'root'` by default. Make the scope smaller only when you need more instances or a shorter life.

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
| `providedIn: 'root'` | One shared instance, lazy and tree-shakable | App-wide state and services: cart, auth, API clients | Data for one copy of something | No setup, tests just work | Easy to use for everything; root services live forever |
| Component `providers` | One instance for each copy of the component | State for one visit or one widget | App-wide state (Saturday's bug) | Lives as long as the UI part | Silently hides the root one |
| `viewProviders` | Hide internal data from passed-in content | Widgets made of several parts, with private state | When passed-in children really need it | Keeps internals private | Surprising if you do not know the rule |
| Route `providers` | Feature scope in the lazy chunk | Services for a whole feature: checkout's payment provider | Data for one visit; anything root code needs | Code is split, and the feature shares it | Not destroyed when you leave; root cannot see it |
| `InjectionToken` | DI for values that are not classes | Config, flags, functions, signals | When a class would do | Typed, can be swapped, can have a default | One more name to import |
| Abstract class token | Contract and token in one | Versions you can swap | Plain config | No extra token; works with `useClass` | Only methods and fields, no checks when running |
| Multi providers | Lists of plugins | Sinks, validators, startup tasks | When there is one answer | Easy to add more | Child lists do not combine with parent lists |
| App initialisers | Work before the first screen | Small, fast, essential config | Anything slow or optional | Simple, done before the first screen | Blocks the screen; needs a timeout |
| `inject()` | DI in fields and functions | Everywhere | Outside an injection context | Works well with inheritance, typed | `NG0203` after `await` or in hooks |

> **Small test:** choose the scope. QuickCart Admin needs:
> (a) the signed-in user's session,
> (b) the selected rows in one orders table,
> (c) the refund API client used only under `/admin/refunds`,
> (d) the state of one open "compare products" drawer (side panel).
> Where does each provider go?

<details><summary>Answer</summary>

(a) `providedIn: 'root'`: one session for the whole app, plus a "same instance" test to protect it. (b) A component provider on the table. Each table has its own selection, destroyed with the table. (c) The `providers` of the `/admin/refunds` route: for the whole feature, in the lazy chunk, not visible elsewhere. (d) A component provider on the drawer.

Use a `createEnvironmentInjector` scope if the drawer needs providers that only work in environment injectors. Both are destroyed when the drawer closes.

</details>

### How to choose

> **Use `providedIn: 'root'` by default.** Make the scope smaller only when you need **more than one instance** or a **shorter life**:
>
> - a route for a feature;
> - a component for data that each copy owns.
>
> Use an **`InjectionToken`** for anything that is not a class. Use an **abstract class** for versions you can swap. Use **`multi`** for plugin lists. Use a **`provideX()` function** for every app-wide setup. And each time you type `providers: [`, ask Pooja's whiteboard question: *how many of these will exist, and who shares them?*

## The production code

Seven real jobs. At each `providers` line, stop and guess: how many copies does this make?

> [!IMPORTANT]
> Code that runs in the browser can be read by users. Feature flags hide unfinished work, but they don't protect it.

All code targets Angular 22 with strict TypeScript, standalone components (the default since v19) and the CLI's file names from v20 (`cart-service.ts`, `checkout-page.ts`). Older projects use `cart.service.ts` and `checkout-page.component.ts`. QuickCart's apps are zoneless (they do not use Zone.js), which is the default for new apps since v21.

Nothing here is secret: API hosts and flags are public anyway. Anything secret stays on the server ([`#services-security`](#services-security)).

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

`LOCALE_ID` (language and number formats) is a separate choice from region. It is covered with translations in [Chapter 13](#ng-a11y-i18n).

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

The config is loaded **before** bootstrap. So every token has its final value from the first `inject()`, and there is no "config not loaded yet" state. The server-rendered shop gets its runtime config from environment variables instead. [Chapter 16](#ng-azure-deploy) shows both sides.

> **Limits:** if `runtime-config.json` is missing or broken, the app does not start, and `main.ts` only logs an error. Put a plain HTML backup message in `index.html` that the app replaces when it starts. Then a config mistake shows "We're having trouble, please refresh", not a white page.

Here is the whole browser startup in order, including the flags initialiser from section 4:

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

The test that started the problem now needs **no provider for `CartService` at all**, because TestBed's root injector finds it. ([Chapter 10](#ng-state) turns this into a full cart store.)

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

> **Limits:** anyone who opens DevTools can see flags that run in the browser. Flags hide unfinished features. They do not protect them. The API must also refuse anything that a flag "turns off". This is the same rule as [Guards are UX; the API is security](#ng-routing/h-guards-are-ux-the-api-is-security). On the platform side, flags are stored in Azure App Configuration. See [Kubernetes · Feature flags from Azure App Configuration](#k8s-secrets-config/h-7-feature-flags-from-azure-app-configuration).

[`#services-deployments`](#services-deployments) explains how to release flags safely (percentages, kill switches, canaries (a small first group)). [Chapter 16](#ng-azure-deploy) explains the Azure setup.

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

To add a third sink next year, you add one more `multi: true` line inside `provideQuickCartAnalytics`. No code that uses it changes. It returns `EnvironmentProviders`, so nobody can put it in a component's `providers` by mistake.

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

Notice that `PayGatePaymentProvider` extends an abstract class without a constructor or a call to `super(http, config)`. This is a clear benefit of `inject()`.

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

QuickCart's backend uses the same idea, idempotency keys (a key that makes a repeated request safe), for messages. [`#messaging-delivery`](#messaging-delivery) explains why "exactly once" really means "at least once, with duplicates removed". [Chapter 6](#ng-rxjs) adds the RxJS side of double-click protection.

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

There are three scopes, each chosen on purpose:

- `CartService` in **root** (one cart for everyone).
- `PaymentProvider` on the **route** (one for the feature, lazy).
- `CheckoutFlow` on the **component** (one for each visit).

These are the contracts behind those scopes, and who injects what:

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

Vitest is the default test runner for new CLI projects. The examples import its functions by name.

**`src/app/cart/cart-scope.spec.ts`**: the test that would have caught Saturday's bug.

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

> **Limits:** TestBed builds a new root injector for each test, so root singletons do not carry over between tests. Module-level variables do. A counter declared at the top of a file keeps counting for the whole test run.

"And how many payments did your tests create this time?" asks Anjali.

"Zero," says Rohan. "And they take **1.8 seconds**, not 9 minutes."

When you need to replace a provider that a component declares itself, use `TestBed.overrideComponent` or `TestBed.overrideProvider`. [Chapter 14](#ng-testing) covers the full testing plan.

### Production guardrails

- [ ] **Services use `@Injectable({ providedIn: 'root' })` by default.** A service may be listed in a component's or route's `providers`. Then the pull request must explain why more than one instance should exist.
- [ ] **App-wide state is never provided again below root.** A "same instance" test (like `cart-scope.spec.ts`) protects each important singleton: cart, login session, consent.
- [ ] **State for one visit uses component providers.** Services for a whole feature use route providers. Never keep state for one visit in a route service, because route injectors live longer than the visit.
- [ ] **No `new` for anything with dependencies.** A class that builds its own `HttpClient`, client SDK or storage cannot be tested or swapped.
- [ ] **No browser globals in services.** Inject `DOCUMENT`, and check `PLATFORM_ID` ([Chapter 3](#ng-directives-pipes)).
- [ ] **Config comes through tokens.** It is loaded at runtime, typed and checked at startup. No `if (region === …)` in feature code.
- [ ] **A token with no safe default has no default.** Then a missing provider fails at startup (`NG0201`), not at 3 a.m. A token with a safe default (flags off) sets it in its `factory`.
- [ ] **App initialisers have a timeout and a fallback.** Startup never waits more than about 1.5 s for the network.
- [ ] **Setup groups are `provideX()` functions** that return `EnvironmentProviders`.
- [ ] **Call `inject()` before any `await`** in guards, resolvers and initialisers. Your own `injectX()` helpers call `assertInInjectionContext`.
- [ ] **Versions you can swap sit behind an abstract class**, with a fake for tests and demos. Connect test fakes with `useExisting` when the test needs to check them.
- [ ] **Watch for circular dependencies** (`NG0200`). When two services inject each other, a third, smaller service is usually missing.

## War stories

A login that forgot people, a white page, and an error that came only sometimes.

> **Production war story:** *The singleton that was not one.* This was common in older Angular apps. A lazy-loaded NgModule imported a shared module that listed `AuthService` in its `providers`. Each lazy module got its **own** child injector, and so its own `AuthService`. Users signed in on one page and appeared signed out on another. That is why `forRoot()` existed. **Lesson:** the place where a provider is **registered** decides the scope, not the place where the class is written. `providedIn: 'root'` removes the trap.

> **Production war story:** *The initialiser that blocked the whole app.* In year 2, QuickCart's first flags loader used an app initialiser with no timeout. One evening the flags endpoint took 40 seconds to answer. For those 40 seconds, every new visitor saw a white page. Suresh's dashboards showed a healthy API and a shop that was "up", because the HTML was served correctly. **Lesson:** anything that blocks startup needs a timeout and a default. Flags should fail **closed (off) and fast**, never slowly.

> **Production war story:** *`inject()` after `await`.* A developer changed a resolver to load the product first and then call `inject(Analytics)` to log the view. In production, product pages threw `NG0203`, but only when the data was not in the cache and the `await` really waited. **Lesson:** get all your dependencies at the top, before the first `await`. The injection context only lasts while the code runs without waiting.

## Interview corner

Practise explaining the search order aloud, one step at a time. For example, take the badge in the header. Where does it ask first, and where does its search end?

**Q: Explain step by step how Angular finds the answer for `inject(X)`.**
It starts at the injector of the element that asks. It goes up the element tree to the root component. If nothing matches, it switches to the environment injector that was used to create the view (for routed components, the route's injector). Then root, then platform. Finally the NullInjector throws `NG0201`. The first match wins, and each provider makes one instance for each injector. More in [Tier 2](#ng-interview-tier2).

**Q: `providers` vs `viewProviders` on a component?**
Both create one instance for each copy of the component. The component's template **and** content passed into it can see `providers`. Only the component's own template can see `viewProviders`, so passed-in content cannot reach internal state. Say that putting an app-wide service in either one creates a second instance that hides the root one. See [Tier 1](#ng-interview-tier1).

**Q: `providedIn: 'root'` vs listing a service in `app.config.ts`?**
Both give one root instance. `providedIn: 'root'` is lazy and tree-shakable, and tests need no setup. Providers in `app.config.ts` are always included in the build, and they only exist when that config is loaded. Use the config for library setup and tokens. See [Tier 1](#ng-interview-tier1).

**Q: What is the injection context, and how do you use `inject()` outside it?**
It is the time while Angular creates something. This means constructors, field starting values, factories, functional guards and interceptors, and initialisers. It is closed in lifecycle hooks, callbacks and after `await`. Outside it, keep an `Injector` and use `runInInjectionContext`. Or pass `{ injector }` to APIs like `effect` and `toSignal`. See [Tier 2](#ng-interview-tier2).

**Q: Design the config for an app that launches in the EU and the US without a separate build for each region.**
One build. A typed `RegionConfig` behind an `InjectionToken`. A `provideRegion()` function provides it, using runtime config loaded before bootstrap. Built-in tokens like `DEFAULT_CURRENCY_CODE` are set from it. Versions you can swap sit behind abstract classes. Tests choose a region with one provider. Also discuss what can fail: what if the config file is missing? This is a popular [Tier 3](#ng-interview-tier3) and [system design](#ng-interview-practical) question.

## Check your understanding

1. A service is `providedIn: 'root'` and is also listed in a component's `providers`. How many instances can exist?

<details><summary>Answer</summary>

One in root, plus one for each living copy of that component. The component and everything under it get the component's instance. Everyone else gets the root one.

</details>

2. Why does `inject(Analytics)` throw after an `await` in a resolver, but not before it?

<details><summary>Answer</summary>

The injection context is open only while Angular is running the resolver without waiting. The first `await` gives control back to the caller, and the context closes. The code after it runs later, outside any context. Inject everything at the top.

</details>

3. What happens on the server if a root service stores the current user in a module-level `let`?

<details><summary>Answer</summary>

Every request served by that Node process shares the variable. So one shopper's data can appear on another shopper's page. Root services are new for each request on the server. Module-level variables are not.

</details>

4. Which would you choose for QuickCart's PayGate client: `InjectionToken<PaymentProvider>` with an interface, or an abstract class? Why?

<details><summary>Answer</summary>

The abstract class. It is both the token and the contract. It exists when the app runs, and it works with `useClass` and `useExisting` with no extra name. Use an `InjectionToken` when the thing is not a class, like `RegionConfig`.

</details>

5. The flags endpoint takes 40 seconds to answer. What does each visitor see with no timeout, and with the 1.5-second timeout?

<details><summary>Answer</summary>

With no timeout, the visitor sees a white page for 40 seconds, because the app initialiser blocks the first screen. With the timeout, the app appears after at most 1.5 seconds with every flag off, which is the safe default.

</details>

## Key takeaways

1. **DI separates using a thing from choosing which thing.** Tokens are what you ask for, providers are recipes, and injectors make and keep instances.
2. **Injectors form a tree:** element injectors first, then the environment chain (route, root, platform, NullInjector). The first match wins.
3. **One instance for each provider in each injector.** Providing a root service again lower down silently creates a second one. That caused the two-cart weekend.
4. **Use `providedIn: 'root'` by default.** Use component providers for data that each copy owns, route providers for feature services, and `viewProviders` to hide internals.
5. **`InjectionToken` for values that are not classes, abstract classes for versions you can swap.** Use `useExisting` for a second name, and `multi` for plugin lists.
6. **Setup goes in `provideX()` functions** built with `makeEnvironmentProviders`. Startup work goes in `provideAppInitializer` (with a timeout) and `provideEnvironmentInitializer`.
7. **`inject()` works only in an injection context.** Inject before `await`. Later, use `runInInjectionContext` or an `injector` option.
8. **`DestroyRef` runs cleanup when the injector is destroyed**, and route injectors live longer than the visit.
9. **Config for each region is a token, not an `if`.** One build, runtime config, and tests that change region with one line.

Next: QuickCart Admin launches. Pankaj's live order dashboard checks 300 widgets on every mouse move, and this teaches the team why signals exist. Go to [Chapter 5: Signals, the new reactive core](#ng-signals).

## Next steps

- [Chapter 5 · Signals, the new reactive core](#ng-signals)
- [Chapter 10 · State management architecture](#ng-state)
- [Chapter 14 · Testing strategy](#ng-testing)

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
