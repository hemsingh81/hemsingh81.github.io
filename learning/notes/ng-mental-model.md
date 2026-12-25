---
title: Chapter 1 · The modern Angular mental model
track: Angular
date: 2026-12-01
summary: Amit's first storefront had one giant AppModule, a SharedModule with 140 declarations, strict mode off and a 4-minute build. This chapter turns it into a standalone, strictly typed Angular 22 app, and teaches the four-tree picture that explains the rest of Angular.
---

Pooja can open the file. She can read every line of it. And Angular says that it does not exist. After this chapter, you know where to look when Angular and your own eyes disagree. And you can set up a new app where the answer stands in the file in front of you.

## Learning objectives

After reading this page, you'll be able to:

- Explain what modern Angular 22 gives you by default
- Describe the four trees that exist while an app runs
- Compare standalone components with NgModules
- Set up a strict, standalone app with a clear folder structure

## In short

Angular is not a small library that you add to a page. It is a **platform** (a full set of tools that work together). The router, forms, HTTP, dependency injection, testing, server-side rendering and i18n (many languages) are all included. They share one version number.

Modern Angular (v22) is:

- **standalone by default**;
- **zoneless by default** for new apps;
- **OnPush by default**;
- strictly typed;
- built with **esbuild and Vite**.

This chapter gives you a simple picture that explains all of this: **four trees**. It also turns QuickCart's first storefront from a mess of NgModules into a clean starting app that you can copy.

## Words you need

| Word | Simple meaning |
|---|---|
| Component | One piece of the screen, with its own class and HTML |
| Template | The HTML part of a component |
| Pipe | A small function that changes how a value is shown |
| Declare | To list a component or pipe inside an NgModule |
| NgModule | The old way to group components and services |
| Standalone | A component that lists what it needs by itself |
| Injector | The object that gives services to components |
| Signal | A value that tells its readers when it changes |
| Compiler | The tool that turns your code into JavaScript |
| Build | Making the final files that the browser runs |
| Bundle | A JavaScript file that the browser downloads |
| Strict mode | Extra compiler checks that catch mistakes early |
| Zoneless | Updating the screen without the Zone.js library |
| LTS | Long-term support: only security and serious fixes |

## The crisis

In seven days, the first customers come.

### Monday, launch month, 09:05

Pooja has been QuickCart's first frontend hire for exactly five minutes. Her laptop is open, she has coffee, and she has copied the code. On the whiteboard behind her, someone has written **LAUNCH** and a date, with two circles around it.

Amit wrote the storefront. Amit is engineer #1, and mainly a .NET developer. In three weeks, he built the first storefront prototype by following an old Angular tutorial step by step.

It works. Customers in QuickCart's first city will see it in **seven days**. Marketing has already paid for about forty thousand of their visits.

"The inside is not pretty," Amit says. "But it runs."

**09:20.** Pooja runs `npm install`, then `ng serve`. A loading spinner appears. It stays there for a long time.

**09:24.** The first build finishes: **4 minutes 12 seconds**. To test the reload, she changes one word in a heading. The rebuild takes **31 seconds**.

**10:40.** Her first real task: show the discounted price on the product tile (card). A pipe for this already exists. It is called `discountedPrice`. She adds it to the template:

```html
<!-- product-tile.component.html -->
<span class="price">{{ product | discountedPrice }}</span>
```

The build fails:

```text
error NG8004: No pipe found with name 'discountedPrice'.
```

But the pipe file exists: `src/app/pricing/discounted-price.pipe.ts`. She can open it and read it. Angular still says it does not exist.

**11:15.** She starts to investigate.

- `ProductTileComponent` is in the `catalog` folder, but `CatalogModule` does not declare it.
- `SharedModule` declares it. That file has **140 declarations**, and its `exports` list is almost as long.
- `PricingModule` declares `DiscountedPricePipe`.
- `PricingModule` imports `SharedModule`. So `SharedModule` cannot import `PricingModule`, because that makes a circular import (A needs B and B needs A).

Someone had this problem before. In `catalog.module.ts` she finds this:

```ts
// ProductTileComponent,  // "is part of the declarations of 2 modules" ?? removed, ask Amit
```

**12:50.** She "fixes" it by moving the pipe into `SharedModule`. Now that file has 141 declarations. Adding one pipe to one template took **2 hours 10 minutes**, and she knows the fix is wrong.

**14:50.** Seema, the CFO, forwards a screenshot from a review of the product list before launch. The tile for wireless earbuds says **Price: NaN** (not a number).

"Is NaN a currency?" Seema writes. "Because we have **300 products** priced in it."

**15:30.** Pooja finds the cause. The catalogue has 1,100 products. 300 of them come in sizes or colours. For these, the API puts the price on each **variant** (size or colour), not on the product. The tile calculates a sale price like this:

```ts
// product-tile.component.ts, as it was
@Component({ selector: 'app-product-tile', templateUrl: './product-tile.component.html' })
export class ProductTileComponent {
  @Input() product: any;

  get salePrice() {
    return (this.product.price * (1 - this.product.discountPercent / 100)).toFixed(2);
  }
}
```

For a variant product, `this.product.price` is `undefined`. `undefined * 0.9` is `NaN`. `NaN.toFixed(2)` is the normal string `"NaN"`, and the template prints it.

Nothing gave a warning. `tsconfig.json` says `"strict": false`, and the Angular compiler options say `"strictTemplates": false`.

"The tutorial's code showed red error lines everywhere," Amit admits, "until I switched those checks off."

**16:30.** Pooja explains the problem to Meera (the CTO), to Amit and to you.

Meera asks her usual question. "What does it cost to fix it? And what does it cost if we do *not* fix it?"

"Fixing it takes about a week, with Amit's help," Pooja says. "If we do not fix it:

- Every build takes four minutes. Each of us builds about twenty-five times a day. With three of us, we watch a spinner for **about five hours a day**.
- For every new screen, we search through `SharedModule` again.
- The next NaN will be in the cart total, not on a tile."

Amit looks uncomfortable. "So I built it wrong."

"You built it exactly the way that tutorial taught," Pooja says. "It was the right way when the tutorial was written. Angular has changed since then."

You ask the most important question in launch month: "What is the smallest set of changes that fixes the most?"

Pooja writes four lines on the whiteboard:

1. **Standalone components** and `bootstrapApplication`: every component says what it uses, in its own file.
2. **Strict mode**, with every option on, so the compiler catches the next NaN.
3. **The modern build**: the application builder, based on esbuild and Vite.
4. **Folders by feature**, not one `shared` folder where everything is thrown.

That's this chapter.

This is Pooja's first Monday. Each step has a score for how it felt (5 is best):

```mermaid
journey
  title Pooja's first Monday in launch month
  section Morning
    Clone and run ng serve: 3: Pooja
    First build, 4 min 12 s: 2: Pooja
    One-word rebuild, 31 s: 2: Pooja
  section Midday
    NG8004, pipe not found: 1: Pooja
    Hunt through SharedModule: 1: Pooja
    Pipe moved, now 141: 2: Pooja
  section Afternoon
    300 prices say NaN: 1: Pooja, Seema
    Trace it to variant prices: 3: Pooja, Amit
    Four fixes for Meera: 4: Pooja, Meera
```

> **Mini-challenge:** Pooja switches on `"strict": true` but does not change the tile. It still has `@Input() product: any`. Is the NaN caught?

<details><summary>Answer</summary>

No. `noImplicitAny` only complains about an `any` that the compiler had to *guess*. When you write `any` yourself, type checking is off for that value. So `this.product.price * 0.9` compiles with no error. Strict mode needs honest types. A real `Product` model is half of the fix.

</details>

## How it works in plain English

If you keep only one thing from this part, keep the four trees.

### Angular is a platform, not a library

A library is like a power drill. It does one job very well, and you choose the other tools yourself. Angular is like a full workshop: drill, saw, table, safety rules and one manual for all of it.

Without Angular, you'd look for each of these yourself:

| You need | Angular's answer | Package |
|---|---|---|
| Components, templates, signals | The core framework | `@angular/core` |
| Dependency injection | Built into the core | `@angular/core` |
| Routing | Router with lazy loading, guards and resolvers | `@angular/router` |
| Forms | Reactive forms, template-driven forms and Signal Forms | `@angular/forms` |
| HTTP | `HttpClient` with interceptors | `@angular/common/http` |
| Formatting | Pipes such as `CurrencyPipe` and `DatePipe` | `@angular/common` |
| Server rendering | SSR, prerendering and hydration | `@angular/ssr` |
| Translation | Build-time i18n | `@angular/localize` |
| Testing | TestBed, component harnesses, a Vitest runner in the CLI | `@angular/core/testing` and the CLI |
| UI building blocks | CDK, Angular Material, Angular Aria | `@angular/cdk`, `@angular/material` and Angular Aria |
| Offline and PWA | Service worker | `@angular/service-worker` |
| Tooling | CLI, language service, DevTools, MCP server | `@angular/cli` and friends |

For an architect, two results are important:

- **One answer to common questions.** There is one router, one HTTP client and one DI system. A new person can find their way in any Angular code.
- **Everything moves together.** All `@angular/*` packages share one version number. `ng update` upgrades them together and runs **migrations** (small programs that rewrite your code when an API changes) ([Chapter 17](#ng-migration)).

But some tools are missing in this workshop. You still choose state libraries, UI kits other than Material, charts and analytics. Each of these upgrades on its own schedule.

**A worked example: one upgrade, one command.** In month 9, QuickCart moves to a newer minor version.

- Pooja runs `ng update @angular/core @angular/cli`.
- Every `@angular/*` package moves to the same version in one commit.
- Any migrations for that release rewrite the code they affect.

If you build your own set of tools, you upgrade the router, forms library, HTTP client and test runner one by one. Each has its own list of changes and its own supported versions.

> **Boundary check:** (where this rule stops) "everything moves together" is true only for `@angular/*`. A third-party library may require the previous major version (a peer dependency). This can block `ng update`. If you force past the warning, you install a mix that nobody has tested.

**Edge cases and exceptions:**

- **Mixed versions.** `@angular/core` 22 with `@angular/router` 21 is not supported. The errors look unrelated (injection failures, strange template errors). `ng version` shows the mix. Fix it before you debug anything else.
- **A slow library.** A component library may not yet support the new major version. Then you wait, copy and change it (fork), or replace it. Check the peer dependencies of your top five libraries *before* you choose an upgrade date.

> **Aha!** "Angular is heavy" usually means "Angular has opinions" (it makes choices for you). That is the benefit: your team does not need to argue about them. The download size is a different question. The compiler only ships the parts your app really uses.

### The four trees: the mental model for everything else

When an Angular app runs, four structures exist at the same time. Almost every confusing Angular bug is a surprise in one of them. So learn them from the first day.

```mermaid
flowchart LR
  subgraph CT["1 · Component tree"]
    A["App"] --> H["Header"]
    A --> CP["CategoryPage"]
    CP --> PC["ProductCard x 48"]
  end
  subgraph IT["2 · Injector tree"]
    PI["Platform injector"] --> RI["Root environment injector<br/>HttpClient, Router, CartStore"]
    RI --> EI["Element injectors<br/>one per component or directive"]
  end
  subgraph SG["3 · Signal graph"]
    S1["cart lines signal"] --> C1["count computed"]
    C1 --> T1["Header template<br/>a reactive consumer"]
  end
  subgraph DG["4 · Rendered DOM"]
    D1["qc-root element"] --> D2["header, main, ul, li, img"]
  end
  CT -.->|"renders into"| DG
  IT -.->|"supplies services to"| CT
  SG -.->|"marks views to refresh"| CT
```

"Four trees?" asks Amit. "I see one page."

"The customer sees only that too," says Pooja. "The floor plan and the wires are behind the wall."

So think of QuickCart's storefront as a large department store.

**1. The component tree is the floor plan.** `App` contains `Header` and the page that the router shows. `CategoryPage` contains 48 `ProductCard`s. It shows who contains whom, as you wrote in your templates.

**2. The injector tree is the supply chain.** A component asks for a service with `inject(CartStore)`. Angular asks the nearest supplier first, then moves up:

- the component's own **element injector**;
- its parents' element injectors;
- the **environment injectors** (first a route's injector, then the root, then the platform).

It is like asking your team lead for a stapler, then the floor manager, then head office. The first one who answers wins. So one `providers` entry in the wrong place can give a component its *own private* cart. [Chapter 4](#ng-di) is all about this tree.

**3. The signal graph is the light wiring.** A **signal** is a value that tells its readers when it changes. Signals are like switches. `computed` values are circuits built from switches. Templates are light bulbs. When you press a switch, only the bulbs wired to it turn on. For example, the quantity in the cart is a switch, the total is a circuit, and the price that you read is a bulb.

This is **fine-grained reactivity**. It is how modern Angular knows exactly which views to update. [Chapter 5](#ng-signals) explains it fully.

**4. The rendered DOM is the shop floor.** It is what the customer really sees. It usually matches the component tree, but not always:

- `ng-container` creates no element at all.
- `@if` leaves hidden comment nodes as bookmarks.
- **Content projection** shows a parent's content inside a child's layout ([Chapter 2](#ng-templates)).
- A CDK overlay such as a dialog belongs to your component, but sits near the end of `body`.

> **Aha!** When you name the right tree, the bug is half solved.
>
> - "The badge says 1 but the cart page says 4" is an **injector tree** problem.
> - "Every row flickers on click" is a **component tree versus DOM** problem.
> - "This total does not update" is a **signal graph** problem.
> - "It updates on click but not on a timer" is a **change detection** problem ([Chapter 11](#ng-change-detection)).

**A worked example: naming the tree.** The cart badge shows 1, but the cart page shows 4.

1. Ask one question first: "Which tree?"
2. The DOM matches what Angular drew, and the signals are connected.
3. So open the injector view in DevTools.
4. The cause: `CartPage` lists `CartStore` in its own `providers` array. So its element injector creates a second, private `CartStore`. The header asks the root and gets the first one.
5. Deleting one line fixes it ([Chapter 4](#ng-di/h-the-injector-tree) has a real bug of the same family).

When a bug report arrives, the same question gives a quick first check:

```mermaid
flowchart TB
  bug["A screen shows the wrong thing"] --> q1{"Do two places show<br/>different copies of one fact?"}
  q1 -->|"yes"| inj["Injector tree<br/>look for a second provider"]
  q1 -->|"no"| q2{"Is the value right in<br/>DevTools but stale on screen?"}
  q2 -->|"yes"| q3{"Is the value a signal<br/>read by the template?"}
  q3 -->|"no"| sig["Signal graph<br/>a plain field changed silently"]
  q3 -->|"yes"| cd["Change detection<br/>Chapter 11"]
  q2 -->|"no"| dom["Component tree versus DOM<br/>projection, @if, overlays"]
```

**Edge cases and exceptions:**

- **Projected content keeps its own injector.** The parent's template creates the content that is passed into a child. So it gets services from where it was *written*, not from where it *appears*. The child's `providers` do not reach it.
- **Dialogs live in two places.** A CDK dialog's DOM sits near the end of `body`. Its injector depends on how you open it. Without a `viewContainerRef` or `injector` in the config, it may not see services of the component that opened it (check the CDK dialog docs for your version).
- **Comment nodes are real.** `@if` and `@for` leave comment markers in the DOM. A test that counts `childNodes` instead of elements counts them too.

> **Boundary check:** the four trees are a picture that helps you debug. They are not an API. Angular has other internal structures too (views, the scheduler, hydration data). This picture says nothing about speed.

> **Mini-challenge:** Name the tree for each problem:
> (a) a product dialog cannot find `CartStore`;
> (b) a `total` built with `computed()` still shows the old value after a quantity changes;
> (c) a `ProductCard` appears in DevTools but its `<img>` is not on the page.

<details><summary>Answer</summary>

- (a) The **injector tree**. The dialog gets services from a different injector than the component that opened it.
- (b) The **signal graph**. The quantity is probably a plain field, not a signal. So the computed never learns that it changed.
- (c) The **component tree versus the DOM**. The component exists, but an `@if` or a `@defer` block has not drawn that part of its template yet.

</details>

### NgModules: what they did, and why they confused everyone

When Angular 2 came out in 2016, every component had to belong to exactly one **NgModule**. An NgModule is a class with an `@NgModule` decorator (a label that adds settings). It did three jobs at once:

1. **Compilation scope**: which components, directives and pipes a template may use.
2. **Provider configuration**: which services exist, and where.
3. **Lazy loading**: the unit that the router loaded when needed.

The first job caused Pooja's lost morning. Think of each NgModule as a **party with a guest list**. A template can only "see" the guests at the party where its component is *declared*. These are the module's own declarations, plus everything its imported modules *export*.

The problem: the guest list is in a different file from the component. To answer "can `product-tile.component.html` use `discountedPrice`?" you must:

1. find which module declares `ProductTileComponent` (not obvious: it was `SharedModule`, in another folder);
2. read that module's `imports`;
3. read the `exports` of each imported module, and then what those export again, all the way down.

This is **compilation scope at a distance**. The answer about one file is in three other files.

```mermaid
flowchart TB
  subgraph OLD["NgModule world: scope lives elsewhere"]
    PT["ProductTile"] -.->|"declared in"| SM["SharedModule<br/>140 declarations"]
    SM -->|"imports"| CM["CommonModule, FormsModule"]
    PM["PricingModule<br/>declares discountedPrice"] -->|"imports"| SM
  end
  subgraph NEW["Standalone world: scope lives in the component"]
    PC["ProductCard<br/>imports its own pipes"] --> DP["DiscountedPricePipe"]
    PC --> CU["CurrencyPipe"]
  end
```

Tests make it worse. The app can compile with no errors, but a unit test fails while running with an error like `NG0302: The pipe 'discountedPrice' could not be found`. The test's module setup is a *different* party with a *different* guest list.

**Standalone components** fix this. The guest list moves into the component itself:

```ts
@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, DiscountedPricePipe], // everything this template uses, right here
  templateUrl: './product-card.html',
})
export class ProductCard { /* ... */ }
```

Pooja's 2-hour bug becomes a one-line change in the file she already has open.

These are the real dates:

| Version | What happened to standalone |
|---|---|
| v14 (2022) | Standalone components appear as a developer preview (early trial) |
| v15 | Standalone APIs become stable |
| v17 (2023) | `ng new` creates standalone apps by default |
| v19 | `standalone: true` becomes the default, so you no longer write it |
| v22 (today) | Standalone is just the normal way to write Angular. NgModules still work, and libraries may still ship them |

**Why standalone became the default:**

- **Locality.** Angular's compiler, **Ivy** (default since v9), follows a *locality principle*: it compiles each component by looking only at the component and the things it imports directly. For example, for `ProductCard` it needs that one file and its imports, not a list with 140 names. NgModules worked against this. Standalone fits it. Rebuilds get faster and tools get simpler.
- **A simpler picture.** There is one idea (the component) instead of two (the component and a module that controls it from outside).
- **Cleaner lazy loading.** The router can lazy-load one component with `loadComponent`, with no module around it.
- **Easier tree-shaking (removing unused code) and code splitting.** Every dependency is a clear `import`. So the bundler sees exactly what each lazy chunk (separately loaded file) needs.

> **Watch out!** Many people believe that a `SharedModule` with 140 entries puts all 140 components into every bundle. This is mostly not true. In a production AOT build, Ivy only refers to the components and pipes that a template *really uses*.
>
> The real costs of giant shared modules were:
>
> - confusion about what is visible where;
> - **providers** loaded early by mistake;
> - shared code moved into the wrong lazy chunk.
>
> Standalone fixes all three. The result is the same, but explain it correctly in a design review.

> **Boundary check:** standalone removes scope at a distance. It does not remove the injector tree. A `providers` array in the wrong component still gives you a second cart. A library's `forRoot()` must still be called exactly once. In a standalone app, you usually do that with its `provideX()` function or `importProvidersFrom(...)`.

**Edge cases and exceptions:**

- **`CUSTOM_ELEMENTS_SCHEMA` hides mistakes.** Teams added it to stop "not a known element" errors. It also hides real errors. A wrong spelling such as `<qc-product-crad>` shows nothing and gives no error. Use it only for real web components.
- **Libraries that still ship modules.** Put the NgModule into the component's `imports`, or its providers into `appConfig` with `importProvidersFrom(...)`. Both work. Neither needs your own module.
- **The test setup is another party.** With standalone, `TestBed.configureTestingModule({ imports: [ProductCard] })` brings the component's own imports with it. So NG0302 test failures mostly disappear.

> **Mini-challenge:** An NgModule did three jobs. Name what replaces each one with standalone.

<details><summary>Answer</summary>

- **Compilation scope** moved into each component's `imports`.
- **Provider configuration** moved to `provideX()` functions in `app.config.ts`, to `providedIn: 'root'`, and to route-level `providers`.
- **Lazy loading** moved to the router: `loadComponent` for one page, `loadChildren` for a routes file.

</details>

> **Legacy vs modern:** NgModules are not removed. You can import an NgModule into a standalone component's `imports` (many libraries still export one). You can also migrate a big app step by step. [Chapter 17](#ng-migration) explains the full migration.

### Bootstrapping: from main.ts to the first pixel

Every Angular app starts in `main.ts` with one call:

```ts
bootstrapApplication(App, appConfig);
```

This is what happens, in order.

**An everyday example:** opening a shop in the morning.

- The building has power (the platform).
- The store room is filled (the root injector).
- The doors open (the root component is drawn).
- The floor manager takes the first customer to the right department (the router's first navigation).

If the delivery to the store room is late, the doors stay closed.

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as main.ts
  participant A as Angular runtime
  participant R as Router
  participant C as CategoryPage chunk
  B->>M: loads and runs the main bundle
  M->>A: bootstrapApplication with App and appConfig
  A->>A: builds the root environment injector from providers
  A->>A: creates App and renders its template
  A->>R: starts the initial navigation to /c/featured
  R->>C: lazy-loads the chunk
  C-->>R: returns the CategoryPage class
  R->>A: creates CategoryPage inside the router outlet
  A-->>B: the page is on screen
```

The interesting part is `appConfig`, in `app.config.ts`. It is an `ApplicationConfig` object with one important field, `providers`. Each entry is usually a **`provideX()` function** that returns a set of ready services:

```ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
  ],
};
```

- `provideRouter(routes, ...features)` sets up the router. You add optional `withX()` features only if you use them. `withComponentInputBinding()` passes route values such as `:slug` to component inputs ([Chapter 7](#ng-routing)).
- `provideHttpClient()` sets up `HttpClient`. It uses `fetch` by default in v22, so you no longer need `withFetch()` ([Chapter 9](#ng-http)).
- `provideClientHydration()` is added when the app is **server-rendered**. Then the browser reuses the server's HTML instead of drawing it again. Incremental hydration is on by default in v22 ([Chapter 12](#ng-ssr)).
- Recent CLI versions also add `provideBrowserGlobalErrorListeners()`. It sends errors that escape Angular to its `ErrorHandler`. Check what your generated file contains.

**Edge cases and exceptions:**

- **A crash before Angular exists.** If a provider throws an error during startup, there is no `ErrorHandler` yet. The only record is the `.catch` in `main.ts`, and the shopper sees a white page. Send that error to your monitoring, not only to the console.
- **Slow startup tasks.** Work added with `provideAppInitializer` (for example, loading runtime config) blocks the first screen until it ends. If a config request takes eight seconds on Radha's phone, she sees a white screen for eight seconds ([Chapter 4](#ng-di/h-initialisers-work-before-or-while-an-injector-starts)).
- **Two providers for one token (key).** The last one wins, with no warning. Keep one `app.config.ts`. Let provider functions such as `provideHttpClient(...)` hold their own settings.

> **Boundary check:** "the page is on screen" means Angular has drawn it. It does not mean the data has arrived. Without SSR, the shopper first sees your loading states. That is why Chapter 12 matters for a shop.

> **Legacy vs modern:** The old way was `imports: [HttpClientModule, RouterModule.forRoot(routes)]` in an `AppModule`, started with `platformBrowserDynamic().bootstrapModule(AppModule)`. The `provideX()` functions replace the `XModule.forRoot()` pattern. `HttpClientModule` is deprecated (to be removed). Use `provideHttpClient()`.

#### Zoneless: who tells Angular to refresh?

For most of Angular's life, **Zone.js** changed every browser async API (timers, promises, events, XHR). This told Angular "something may have changed", and Angular checked the whole tree again. It was like a motion sensor that turns on every light in a building when anyone moves.

**New apps are zoneless by default since v21**. There is no `zone.js` in the polyfills. Angular updates the screen only when something *tells* it about a change:

- a signal that a template reads changes;
- a template or host listener runs;
- the `AsyncPipe` gives a new value;
- code calls `markForCheck()`.

Your `app.config.ts` may list `provideZonelessChangeDetection()` or use the default, depending on the CLI version. Both mean zoneless. `provideZoneChangeDetection()` switches back to Zone.js.

Since v22, components that do not set `changeDetection` are also **OnPush** by default. [Chapter 11](#ng-change-detection) explains both. For now: **keep the data that the template shows in signals**, and Angular keeps the screen correct.

**A worked example.** A Black Friday countdown in a tile changes a plain field every second with `setInterval`.

- With Zone.js, the timer itself started a check, so it looked fine.
- In a zoneless app, nothing tells Angular. The number stops until the shopper clicks something.
- Fix: keep the remaining seconds in a `signal` and call `set` in the timer. Then only that piece of text updates, once a second.

**Edge cases and exceptions:**

- **Libraries made for Zone.js** may change their own fields inside callbacks and expect Angular to notice. Put their outputs into signals, or call `markForCheck()` in the callback. Test the screen, not only the data.
- **Tests that waited for zones.** Zoneless tests wait with `await fixture.whenStable()`, not with Zone-based helpers ([Chapter 14](#ng-testing/h-zoneless-testbed-and-whenstable)).

> **Boundary check:** zoneless alone does not make an app faster. It removes the motion sensor. You must still connect the right bulbs. A template that calls a slow method still runs it on every check ([Chapter 11](#ng-change-detection/h-zoneless-who-rings-the-bell-now)).

### Lifecycle hooks when you use signals

A **lifecycle hook** is a method that Angular calls at a fixed moment in a component's life. It might be after the inputs arrive, or just before the component is removed. Hooks still work. Signals simply take over many of the jobs you once gave them.

The reason is that a signal value updates itself. With a `@Input` field, you had to wait for `ngOnChanges` and recalculate by hand. Forget one path, and the screen shows an old total.

This table shows where each job usually goes now.

| Job | Older habit | With signals |
|---|---|---|
| Work out a value from inputs | `ngOnChanges` | `computed()` |
| Update something outside Angular | a hook or setter | `effect()` |
| Find a child element | `ngAfterViewInit` | `viewChild()` |
| Measure or change the DOM | `ngAfterViewInit` | `afterNextRender()` |
| Clean up | `ngOnDestroy` | `DestroyRef.onDestroy()` |

A small QuickCart price line needs no hook at all:

```typescript
export class LineTotal {
  readonly price = input.required<number>();
  readonly quantity = input(1);
  readonly total = computed(() => this.price() * this.quantity());
}
```

Call `inject()` and `afterNextRender()` while the component is being created, for example in the constructor. `afterNextRender` runs only in the browser, never on the server, so it is safe for DOM work in a server-rendered app. For an RxJS stream, `takeUntilDestroyed()` ends the subscription for you.

`ngOnInit` is still fine for one-off start work that needs the inputs. The common mistake is to use `effect()` to copy one signal into another. Use `computed()` for that.

### What `ng new` gives you in v22

Run `ng new quickcart-storefront` and answer the questions (stylesheet type, SSR, and in recent versions which AI tools to set up). The questions change between versions. You get roughly this:

```plaintext
quickcart-storefront/
├── angular.json          workspace and build configuration
├── package.json
├── tsconfig.json         TypeScript and Angular compiler options, strict by default
├── tsconfig.app.json
├── tsconfig.spec.json
├── public/               static files copied as-is, such as favicon.ico
└── src/
    ├── index.html
    ├── main.ts           bootstrapApplication lives here
    ├── styles.scss       global styles
    └── app/
        ├── app.ts        the root component, class App
        ├── app.html
        ├── app.scss
        ├── app.spec.ts   a Vitest test
        ├── app.config.ts providers
        └── app.routes.ts routes
```

Look at the file names. Since v20, the official style guide and the CLI removed the type endings.

- The root component is `app.ts` with a class `App`, not `app.component.ts` with `AppComponent`.
- `ng generate service catalog/product-api` creates `product-api.ts` with a class `ProductApi`.

"So I have to rename all my files?" asks Amit.

"No," says Pooja. "Older projects use `.component.ts`, `.service.ts` and so on. Both work. But choose one style for each repository and keep it."

> **Boundary check:** `ng new` gives a good default for **one** app. It does not choose your folder structure, state management, design system or deployment. Its questions change between versions. So create projects with a script that uses a fixed CLI version, not from wiki screenshots.

> **Try this yourself:** Run `ng new scratch` in a temporary folder. Open `src/app/app.config.ts` and `tsconfig.json`. Before you read on, guess which strict options are already on. Then compare with the table in the strict mode section below.

### Where files go: folders by feature, not by type

Amit's prototype grouped files **by type**: `components/`, `services/`, `pipes/`, `models/`, plus `core/` and `shared/`. It looks neat. But it is like a supermarket: milk in one aisle, bread in another. To cook one dish, you walk the whole shop.

**In plain English:** put files that change together in the same folder. Name the folder with the business word for that area: catalog, cart, checkout.

Feature folders are like **meal kits**: everything for one dish in one box. The Angular style guide says the same: organise by feature area. Avoid folders named after the *type* of code, such as `components/` or `services/`.

```plaintext
src/app/
├── app.ts  app.html  app.config.ts  app.routes.ts
├── catalog/                 one business domain = one folder
│   ├── category-page.ts     routed page
│   ├── category-page.html
│   ├── product-page.ts
│   ├── product-card.ts      domain component
│   ├── product-card.html
│   ├── product-api.ts       HTTP for this domain
│   └── product.ts           types and pure helpers
├── cart/
│   ├── cart-page.ts
│   ├── cart-store.ts
│   └── mini-cart.ts
├── checkout/
├── account/
├── layout/                  header, footer, not-found
└── ui/                      design-system primitives only
    ├── card.ts
    ├── quantity-stepper.ts
    └── button.ts
```

Four rules keep it clean:

1. **Dependencies go one way.** Features may use `ui/`. `ui/` never imports a feature, never calls HTTP and never knows what a "product" is.
2. **Features do not use each other's private code.** If `checkout` needs something from `cart`, it uses `cart`'s public parts (its store, its routes). It does not use a private helper inside a component.
3. **No dumping folders.** A folder called `shared`, `common` or `utils` with no owner and no rule will grow to 140 declarations. Ask: "which feature is this really for?"
4. **Split a folder when it causes pain**, not before. A dozen files in `catalog/` is fine. When it reaches thirty, make sub-folders such as `catalog/search/` and `catalog/reviews/`.

When QuickCart has nine teams, these folders become libraries with enforced boundaries ([Chapter 15](#ng-micro-frontends)). If you start by feature, that change is cheap.

But some ingredients belong in every box. Catalog, cart and checkout all need QuickCart's `Money` type and its formatting helper. This is not a dumping folder. It is a small **domain** (business area) folder, `pricing/`, with an owner and a clear purpose. That is different from `utils/`.

**Edge cases and exceptions:**

- **"Two features use it" is not enough reason to move code.** Copying a 10-line helper is often cheaper than a shared folder with two owners. Move it when three features use it, or when a bug fix must reach every copy.
- **Routing gives you a free check.** Each feature is lazy-loaded. If one feature imports another's private code, that code often appears in the wrong chunk. Check the build's chunk list after big code changes.

> **Mini-challenge:** Pooja needs a `PriceTag` component that shows "From" prices on tiles, on the product page and in the cart. Where should it go: `ui/`, `catalog/`, or somewhere else?

<details><summary>Answer</summary>

Not `ui/`, because it knows what a product's starting price is. That is business knowledge. Not `catalog/`, because the cart uses it too. Put it in a small `pricing/` folder next to `Money` and `startingPrice`. The team that owns prices owns it. `ui/` can provide its visual parts, such as a badge.

</details>

> **Aha!** A good test of a folder structure: delete one feature folder. A healthy structure shows build errors only in the router and in code that uses the folder directly. If errors appear in forty unrelated files, you have a dumping folder.

### Strict mode: let the compiler be your first code reviewer

TypeScript's **strict mode** is a group of compiler checks. Angular adds its own strict checks for templates and DI. New CLI projects turn most of them on. Amit's old tutorial settings had them off.

**An everyday example:** a pilot's checklist before a flight. It feels slow the first time. A pilot who has used it never wants to fly without it. Each compiler option is one line on the checklist. Turning it off does not make the plane safer. It only makes take-off faster.

| Flag | Where it lives | What it catches |
|---|---|---|
| `strict` | `compilerOptions` | The whole strict group. It includes `strictNullChecks` (no hidden `undefined`), `noImplicitAny`, `strictPropertyInitialization` and `useUnknownInCatchVariables` |
| `noImplicitOverride` | `compilerOptions` | A child class method that replaces a parent method without the `override` keyword. So a rename cannot silently break it |
| `noPropertyAccessFromIndexSignature` | `compilerOptions` | `prices.sku123` on a dictionary type (key-value list). You must write `prices['sku123']`, so it is clear the key may not exist |
| `noImplicitReturns` | `compilerOptions` | A function where some paths forget to return a value |
| `noFallthroughCasesInSwitch` | `compilerOptions` | A `case` that falls into the next one because a `break` is missing |
| `noUncheckedIndexedAccess` (optional) | `compilerOptions` | Array and dictionary lookups. `variants[0]` may be undefined, so TypeScript makes you check |
| `strictTemplates` | `angularCompilerOptions` | Full type checks inside templates: input types, `$event` types, null checks, pipe arguments |
| `strictInjectionParameters` | `angularCompilerOptions` | A constructor parameter with an unknown injection token becomes an error, not a warning |
| `strictInputAccessModifiers` | `angularCompilerOptions` | Templates must respect `private`, `protected` and `readonly` on decorator `@Input()` properties |

Now try the NaN bug again with strict mode on. Step one is to describe the data truthfully. That afternoon, Amit adds a `kind` field to the API. Pooja writes the model as a **discriminated union**. This is a type that is "one of these shapes", with a field that says which one.

```ts
interface ProductBase {
  readonly id: string;
  readonly name: string;
}
export interface SimpleProduct extends ProductBase {
  readonly kind: 'simple';
  readonly price: Money;
}
export interface VariantProduct extends ProductBase {
  readonly kind: 'variant';
  readonly variants: readonly ProductVariant[];
}
export type Product = SimpleProduct | VariantProduct;
```

Now the old code does not compile:

```ts
function salePrice(product: Product): number {
  return product.price.amount * 0.9;
  //             ~~~~~ Property 'price' does not exist on type 'VariantProduct'.
}
```

A tired developer may try a "quick fix". `noUncheckedIndexedAccess` catches that too:

```ts
function salePrice(product: VariantProduct): number {
  return product.variants[0].price.amount * 0.9;
  //     ~~~~~~~~~~~~~~~~~~~ Object is possibly 'undefined'.
}
```

With `strictTemplates`, the same checks run in templates. If a template writes `{{ product.price.amount }}` for a value of type `Product`, the build fails with the same error. You must handle both shapes. The business had to make exactly this decision: variant products show "From" and the lowest variant price.

> **Aha!** Strict mode cannot catch a false type. Suppose the model says `price: number`, but the API sometimes leaves it out. The compiler believes the model. Strict mode **enforces what you write down**. So describe the data honestly, and check it where JSON enters your app ([Chapter 9](#ng-http)).

> **Boundary check:** strict mode checks your code against your types at **build time**. It cannot see the JSON that arrives while the app runs. It believes every `as` cast and `!` assertion (your own promise about a type) that you write. It says nothing about wrong logic that has correct types. For example, somebody writes `0.09` instead of `0.9`. The earbuds are almost free, and the compiler is happy.

**Edge cases and exceptions:**

- **Turning it on in old code.** `strictNullChecks` alone may give hundreds of errors. Turn options on one at a time and fix properly. If you must, keep a short list of files that skip the check, with a date to remove it.
- **Extra work from `noUncheckedIndexedAccess`.** Loops with an index (`for (let i = 0; ...)`) now need a check on every `items[i]`. Use `for...of` and array methods. They do not add the extra `undefined`.
- **Third-party types.** A library typed with `any` makes a hole in your strict code. Wrap it once in a small typed function and use that everywhere.

> **Mini-challenge:** QuickCart keeps price changes for regions in `const overrides: Record<string, number>`. Which option forces you to write `overrides['qcSku1']` instead of `overrides.qcSku1`? Which option makes the result type include "may be undefined"?

<details><summary>Answer</summary>

- `noPropertyAccessFromIndexSignature` forces brackets on index types such as `Record<string, number>`. A reader can see that the lookup is dynamic.
- `noUncheckedIndexedAccess` makes the result "number or undefined", so you must handle a missing key.

Together they turn "the SKU is not in the table" from a NaN while running into a decision you make at build time.

</details>

### The compiler: AOT, Ivy, template type-checking and tree-shaking

Browsers do not understand Angular templates. Something must turn `{{ product.name }}` into JavaScript. That is the **Angular compiler**. It works on top of the TypeScript compiler.

**An everyday example:** a theatre translates the script before the first show (AOT). It does not pay a translator to translate live during every show (JIT). The audience gets a faster show, and mistakes are found in practice, not on stage.

```mermaid
flowchart LR
  SRC["Your code<br/>TS classes and templates"] --> NGC["Angular compiler<br/>wraps tsc"]
  NGC --> TC["Template type-check<br/>strictTemplates"]
  NGC --> IVY["Ivy output<br/>component definitions<br/>and template functions"]
  IVY --> ESB["esbuild<br/>bundle, tree-shake, minify"]
  ESB --> OUT["dist/app/browser<br/>hashed JS and CSS chunks"]
  TC -.->|"errors stop the build"| SRC
```

**AOT (ahead-of-time) compilation** means templates are compiled at **build time**, not in the browser.

- The browser never downloads the template compiler.
- The app starts faster.
- Template mistakes become **build errors**, not surprises while running.

AOT has been the default since v9.

"Like my C# code," says Amit. "The build finds the mistake, not the customer."

"Yes," says Pooja. "And the customer doesn't have to download our compiler."

**Ivy** is the name of Angular's compiler and drawing engine. Ivy turns each template into a small function with two passes. The **creation** pass builds the DOM once. The **update** pass refreshes the values. For example, a product gets a new name. Its heading is already on the page, so only the second pass runs and writes the new text. In a simple, illustrative form:

```ts
// Illustrative only. Roughly what the compiler emits for: <h2>{{ name() }}</h2>
function ProductCard_Template(rf, ctx) {
  if (rf & 1) {            // creation pass: build the DOM once
    ɵɵelementStart(0, 'h2');
    ɵɵtext(1);
    ɵɵelementEnd();
  }
  if (rf & 2) {            // update pass: refresh the bindings
    ɵɵadvance(1);
    ɵɵtextInterpolate(ctx.name());
  }
}
```

The engine is a set of small instruction functions. So a bundler can remove the ones your app never calls. This is **tree-shaking**: shake the tree, and dead code falls off.

**Template type-checking** creates hidden TypeScript code, called **type-check blocks**, that copies each template. TypeScript then checks this code like any other. That is why template errors look like TypeScript errors: they *are* TypeScript errors.

**Edge cases and exceptions:**

- **No compiler while running.** Templates are compiled at build time, so you cannot build a component from an HTML string in production. This is a safety feature: a seller's description can never become a template.
- **The `ɵ` functions are private.** The compiled code uses internal instructions. Their names and forms change between versions. Never import them in app code.
- **Tree-shaking has limits.** A service with `providedIn: 'root'` that nothing uses is removed. The same service in `appConfig.providers` is kept, used or not. A library import with side effects (it does something just by loading) also stays in the bundle.

> **Mini-challenge:** QuickCart has an `AnalyticsService` marked `providedIn: 'root'`. After a redesign, nothing uses it. Is it still in the production bundle? What if it is also listed in `appConfig.providers`?

<details><summary>Answer</summary>

With only `providedIn: 'root'`, it can be tree-shaken: nothing refers to it, so the bundler removes it. In `appConfig.providers`, the list itself refers to the class. So it stays in the bundle, although nothing uses it.

</details>

### The build: from webpack to esbuild and Vite

Amit's `angular.json` was copied from the tutorial. So it still used the old **webpack-based** builder, `@angular-devkit/build-angular:browser`. Webpack worked well for Angular for years. But it is written in JavaScript and does much work on every rebuild.

**An everyday example:** the old builder is like a print shop that sets up the whole machine again for every spelling mistake. The new one keeps the setup and changes only the wrong word.

The modern **application builder**, `@angular/build:application`, is the default for new projects since v17:

- **esbuild** builds the bundles. It is written in Go and uses many CPU cores at once.
- **Vite** runs `ng serve`. The dev server prepares your dependencies once and serves your code as native ES modules (the browser's own module format).
- **Hot module replacement (HMR)** puts changed styles and templates into the open page without a full reload. This works in recent versions (check the build guide for what your version covers).
- The same builder does **SSR and prerendering** when you add them.

QuickCart's numbers after the change (illustrative, measured on Pooja's laptop):

| Task | Webpack builder | Application builder |
|---|---|---|
| Production build | 4 min 12 s | 41 s |
| Dev server cold start | 2 min 5 s | 7 s |
| Rebuild after a template edit | 31 s | about 1 s, without a full page reload |

Here is Pooja's whiteboard calculation again, with the new numbers.

- Before: 4 minutes × 25 builds × 3 developers = **300 minutes** of waiting a day.
- After: 41 × 25 × 3 = 3,075 seconds, about **51 minutes** a day.

Also, most edits now need only the one-second rebuild. That gives a three-person team about four hours a day back in launch week.

"Four hours a day!" says Meera. "And what does it cost?"

"About an hour of work," says Pooja. "And one path in the deploy script. If we forget that path, we have no website."

> **Watch out!** The application builder writes browser files to `dist/<project>/browser`, not directly to `dist/<project>`. A deploy script that copies `dist/quickcart-storefront` uploads a folder with a `browser` folder inside, and the site shows 404 (page not found). Change the path in the same pull request as the builder. One of the war stories below is about this.

For an existing project, the CLI has an optional `ng update` migration. The angular.dev build-system migration guide lists the renamed options (for example, `main` becomes `browser`). For a small app like Amit's, changing the `builder` lines by hand and fixing a few warnings takes an hour.

> **Boundary check:** a faster build changes how fast *you* see results. It does not change how fast the shop is for Radha. Bundle size, image size and server rendering decide that. The build's budget (size limit) warnings show problems there.

**Edge cases and exceptions:**

- **CommonJS dependencies.** esbuild warns when a package has only CommonJS (the older module format), because it cannot tree-shake it well. Choose an ES module package instead. `allowedCommonJsDependencies` hides the warning but not the cost.
- **Your own webpack settings.** Webpack plugins and loaders do not move over. Most uses (environment replacement, SVG imports, bundle analysis) now have a builder option or a separate tool. List each one and find its replacement before you switch.

### Your toolbox: the CLI, DevTools and the MCP server

**The Angular CLI** does much more than create files:

| Command | What it does |
|---|---|
| `ng new my-app` | Creates a workspace and app |
| `ng serve` | Runs the Vite-based dev server |
| `ng build` | Builds for production (production is the default configuration) |
| `ng test` | Runs unit tests (Vitest by default for new projects) |
| `ng generate component catalog/product-card` | Creates a component in its own folder; add `--flat` to skip the folder |
| `ng generate service catalog/product-api` | Creates `product-api.ts` with an `@Injectable` class |
| `ng generate @angular/core:standalone` | Runs the standalone migration |
| `ng add @angular/ssr` | Adds a package and runs its setup, here server-side rendering |
| `ng add angular-eslint` | Adds linting, so `ng lint` works |
| `ng update` | Upgrades Angular packages and runs their code migrations |
| `ng version` | Prints exact versions, which you'll paste into every bug report |

**Angular DevTools** is a browser extension for Chrome and Firefox. It shows:

- the live **component tree**, with each component's inputs and state;
- a **profiler** (speed recorder) that records change detection and shows which components took time;
- an injector view to debug the injector tree.

For example, the badge shows 1 and the cart page shows 4. In the injector view, you find `CartStore` in two places. Now you know what to delete.

Recent versions add more views (signals, router). Check the DevTools guide for your version. You will use the profiler a lot in [Chapter 11](#ng-change-detection).

**The Angular CLI MCP server** gives AI coding assistants tools that know Angular. (MCP, the Model Context Protocol, is a standard way for an assistant to call outside tools.) It runs with `npx @angular/cli mcp`. Add it to your editor's MCP settings. The file name and place depend on the editor:

```json
{
  "mcpServers": {
    "angular-cli": {
      "command": "npx",
      "args": ["-y", "@angular/cli", "mcp"]
    }
  }
}
```

Its tools include `get_best_practices` (current Angular advice, so the assistant stops suggesting `*ngIf`), `search_documentation`, `list_projects` and `onpush_zoneless_migration`. Check the angular.dev AI guide for the current tools and options.

> **Aha!** AI assistants learned Angular from years of old NgModule code on the internet, like Amit's tutorial. The MCP server's best-practices tool is the cheapest way to stop an assistant from writing 2019 Angular in a 2026 codebase.

> **Boundary check:** the MCP server makes an assistant's advice newer. It does not make it correct. Review, strict build and test its code like anyone's code. An MCP server runs on your machine with your permissions, so add only servers you trust.

### Release rhythm and support windows

From v22, Angular releases **one major version every 12 months**, with 4 to 6 minor releases in between. (Before v22, it was every 6 months.) Each major version gets **12 months of active support plus 12 months of long-term support (LTS)**. LTS means only serious fixes and security patches.

**An everyday example:** a phone's operating system. A new version comes once a year. The old one gets security updates for a while. Then one day it stops, and the banking app will not install.

"And what happens in our shop on the day the support ends?" asks Meera.

"Nothing at all," says Pooja. "That's the problem. We'd notice it at the first security attack after that day."

| Version | Released | Status in December 2026 |
|---|---|---|
| v20 | May 2025 | **Out of support** since 28 November 2026 |
| v21 | November 2025 | LTS until June 2027 |
| v22 | 3 June 2026 (v22.3 on 18 November 2026) | Active until June 2027, LTS until June 2028 |
| v23 | Planned for around June 2027 | |

The same support periods on a calendar:

```mermaid
gantt
  title Angular support windows, as of December 2026
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  todayMarker off
  section v20
    Active, then LTS until 28 Nov 2026 :done, t20, 2025-05-01, 2026-11-28
  section v21
    Active, then LTS until June 2027 :t21, 2025-11-01, 2027-06-01
  section v22
    Active support :active, t22a, 2026-06-03, 2027-06-01
    LTS, security and critical fixes :t22l, 2027-06-01, 2028-06-01
  section v23
    Expected around June 2027 :milestone, t23, 2027-06-01, 0d
  section Today
    December 2026 :milestone, tnow, 2026-12-01, 0d
```

Pooja writes this rule in the README: **stay on a supported major version, upgrade once a year, one major at a time, with `ng update`**. For the lowest TypeScript and Node versions, check the version compatibility table on angular.dev. v22 works with TypeScript 6.

**A worked example: QuickCart's upgrade calendar.**

- The Storefront is on v22, in active support until June 2027.
- Pooja plans the v23 upgrade for the sprint after v23 comes out. So the team always has a year of LTS left as a safety margin.
- A partner team still on v20 lost support on 28 November 2026: no more security patches.
- Its path is v20 to v21 to v22, one `ng update` per major. Each step is merged and released before the next one. ([Chapter 17](#ng-migration) does this from Angular 8 for NorthStar's portal.)

> **Boundary check:** LTS means **only serious fixes and security patches**. There are no new features. It also says nothing about your third-party libraries. They may stop supporting an old version earlier.

**An important exception:** `ng update` does not support skipping major versions. Its migrations are written for one step at a time. If you jump from v20 to v22, you skip the v21 migrations that your code needs.

### Choose a framework from the work and people

Neither Angular nor React wins on its own. The right choice depends on the job, the team and the rules you can keep.

**The everyday analogy:** a furnished flat or an empty one. The first gets you living quickly in the owner's style. The second is free, but you must choose everything.

Ask these first:

- What are we building: forms and workflows, or a public site where first load matters?
- What do the teams know, and whom can you hire?
- How many teams will work on it, and for how many years?
- What already exists, such as a component library?

The table shows how the answers lean.

| Angular fits well when | React fits well when |
|---|---|
| Many teams must work in one way | Teams want to pick their own libraries |
| Forms, routing and HTTP should be built in | You already have a strong React platform |
| You want guided upgrades | You need one of its frameworks or mobile with React Native |

React has a smaller core, so **you** must set the rules: router, forms, data loading and folder shape. Without them, ten teams make ten styles.

Say what would change your answer. For example: "I'd choose React if most of the teams already ship it well."

Then build one real screen with the hardest form before you commit.

**The mistake:** you choose by personal taste, then argue with speed charts.

## Modern vs legacy, and the trade-offs

Each choice below has a price. Read the row **Cons** first, while you're still critical.

### Standalone components versus NgModules

| | Detail |
|---|---|
| **Why** | Each component lists its own dependencies, so you can see them in one place, and tools can too. `bootstrapApplication` with `provideX()` functions replaces `AppModule` and `forRoot()` |
| **When to use** | All new code and apps, and any component you touch during normal work |
| **When NOT to use** | Do not stop building features to convert a huge app all at once. Migrate step by step. A library may keep exporting an NgModule for older users |
| **Pros** | No errors from far-away scope. Simpler tests. `loadComponent`. Clearer lazy-loading limits |
| **Cons** | `imports` lists repeat in many components. Old answers online still show `forRoot()` and modules |

### Strict mode versus loose mode

| | Detail |
|---|---|
| **Why** | Moves whole groups of bugs (null, undefined, wrong types in templates) from production to build time |
| **When to use** | Always, from the first day. In old code, turn options on one at a time |
| **When NOT to use** | Never turn it off to hide errors. If an option gives too many errors now, plan it for later. Do not delete it |
| **Pros** | Catches bugs like NaN. Makes code changes safe. Makes the data model honest |
| **Cons** | Many errors at once when you turn it on for old code. You must handle "may be missing" values more |

### The application builder versus the webpack builder

| | Detail |
|---|---|
| **Why** | Much faster builds and dev server. HMR. One builder for browser, SSR and prerender |
| **When to use** | Every new project (it is the default) and every project you can migrate |
| **When NOT to use** | If you need a custom webpack setup or plugin with nothing similar. Plan its replacement first |
| **Pros** | Minutes become seconds. Modern output. Actively developed |
| **Cons** | Custom webpack tricks do not move over. The output folder moves to `browser/` |

### Feature folders versus `core/` and `shared/`

| | Detail |
|---|---|
| **Why** | Code that changes together stays together. Ownership is clear |
| **When to use** | Any app with more than a few screens |
| **When NOT to use** | A tiny prototype or demo. Three files do not need a system |
| **Pros** | Easy to delete and change code. Natural lines for libraries and teams later |
| **Cons** | You must decide where shared pieces go. You need rules (or lint) to stop features using each other's private code |

[Chapter 11](#ng-change-detection) compares zoneless and Zone.js in the same way. For a new app, keep the default.

### Angular versus React, Vue and Svelte project setup

| | Angular | React | Vue | Svelte |
|---|---|---|---|---|
| Start a project | `ng new` | A framework such as Next.js or React Router, or a Vite template | `npm create vue@latest` | `npx sv create` (SvelteKit) |
| Routing | Built in | Chosen per project or framework | Official Vue Router | SvelteKit file-based routing |
| Forms | Built in, three styles | Community libraries | `v-model` plus libraries | Bindings plus SvelteKit form actions |
| HTTP | `HttpClient` with interceptors | `fetch` or a data library | `fetch` or a library | `fetch` and SvelteKit `load` |
| Dependency injection | Built in, hierarchical | Context | `provide` and `inject` | Context |
| SSR | `@angular/ssr` | Via a framework such as Next.js | Nuxt | SvelteKit |
| Upgrades | `ng update` with code migrations | Per library | Per library | Per library, with migration tools |

(Commands for other frameworks change. Check their official docs.)

"So which column wins?" asks Meera.

"None of them wins every time," says Pooja. "React gives a very good core and freedom to choose the rest. Angular gives the full set, and everything works the same way."

QuickCart has a .NET backend team that likes one way of doing things, many future developers and a long-life admin app full of forms. So the platform wins.

> **Mini-challenge:** A partner team has a two-year-old Angular app: NgModules, `strict: false`, the webpack builder and a `shared/` folder. They have two days of budget. Which change do you make first, and why?

<details><summary>Answer</summary>

Measure first. The change that saves the most hours each week wins, the same as with Amit's prototype.

- Usually that is the **builder change**. It is mechanical, it helps every developer every day, and it does not touch business logic.
- Strict options come next, one at a time.
- The standalone migration and folder moves can happen during normal feature work.

</details>

> **Boundary check:** this compares project setup and built-in parts. It does not say which framework draws faster, or where it is easier to hire in your city. Those depend on your app and your market. So measure and ask locally. Do not trust a table.

> **How to choose:** Start every new Angular app with the defaults: standalone, zoneless, OnPush, strict mode with every option including `noUncheckedIndexedAccess`, the application builder and feature folders. In an old app, first fix the thing that costs the most hours each week. For Amit's prototype, that was the 4-minute build, then strict mode, then standalone.

Pooja makes one more clear decision in launch month: **no SSR yet**. The shop opens in one city with a small product list, and she prefers to ship. This is a fair trade-off. [Chapter 12](#ng-ssr) shows what it costs QuickCart two years later.

## The production code

This is the QuickCart storefront starting app after Pooja's week: a strict, standalone, zoneless Angular 22 app. File names use the v20+ style (`product-card.ts`, not `product-card.component.ts`). No component sets `changeDetection`, because OnPush is the v22 default.

Before you read the files, follow the arrows once, from the URL to the cart badge:

```mermaid
flowchart LR
  r1["Route c/:slug"] -->|"slug input"| cat["CategoryPage"]
  r2["Route p/:slug"] -->|"slug input"| pp["ProductPage"]
  cat -->|"rxResource"| api["ProductApi"]
  pp -->|"rxResource"| api
  api -->|"HttpClient GET"| be["/api/catalog<br/>the ASP.NET Core API"]
  cat -->|"product input"| card["ProductCard"]
  card -.->|"addToCart output"| cat
  cat -->|"cart.add"| store["CartStore<br/>lines signal, count computed"]
  pp -->|"cart.add"| store
  store -.->|"count"| app["App header<br/>the cart badge"]
```

**`src/main.ts`**

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

bootstrapApplication(App, appConfig).catch((error: unknown) => console.error(error));
```

**`src/app/app.config.ts`**

```ts
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // Errors that escape Angular (unhandled rejections, window errors) go to ErrorHandler.
    provideBrowserGlobalErrorListeners(),
    // Already the default for new apps; listed so nobody has to remember.
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(), // :slug arrives as an input on the routed component
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    // FetchBackend is the default in v22, so withFetch() is not needed.
    provideHttpClient(),
    // provideClientHydration() joins this list when the storefront gets SSR (Chapter 12).
  ],
};
```

**`src/app/app.routes.ts`**

```ts
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'c/featured' },
  {
    path: 'c/:slug',
    title: 'Shop | QuickCart',
    loadComponent: () => import('./catalog/category-page').then((m) => m.CategoryPage),
  },
  {
    path: 'p/:slug',
    title: 'Product | QuickCart',
    loadComponent: () => import('./catalog/product-page').then((m) => m.ProductPage),
  },
  {
    path: '**',
    title: 'Page not found | QuickCart',
    loadComponent: () => import('./layout/not-found').then((m) => m.NotFound),
  },
];
```

**`src/app/app.ts`**

```ts
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartStore } from './cart/cart-store';

interface NavCategory {
  readonly slug: string;
  readonly label: string;
}

@Component({
  selector: 'qc-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly cart = inject(CartStore);

  protected readonly categories: readonly NavCategory[] = [
    { slug: 'featured', label: 'Featured' },
    { slug: 'audio', label: 'Audio' },
    { slug: 'kitchen', label: 'Kitchen' },
  ];
}
```

**`src/app/app.html`**

```html
<header class="site-header">
  <a routerLink="/" class="logo">QuickCart</a>
  <nav aria-label="Categories">
    <ul role="list">
      @for (category of categories; track category.slug) {
        <li>
          <a
            [routerLink]="['/c', category.slug]"
            routerLinkActive="is-active"
            ariaCurrentWhenActive="page"
          >{{ category.label }}</a>
        </li>
      }
    </ul>
  </nav>
  <span class="cart-badge" aria-live="polite">Cart: {{ cart.count() }}</span>
</header>

<main id="main">
  <router-outlet />
</main>
```

**`src/app/catalog/product.ts`**: honest types and simple helper functions, with no Angular imports at all.

```ts
export type CurrencyCode = 'EUR' | 'GBP' | 'INR' | 'JPY' | 'USD';

export interface Money {
  readonly amount: number;
  readonly currency: CurrencyCode;
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder';

export interface Stock {
  readonly status: StockStatus;
  readonly available: number;
}

interface ProductBase {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly imageUrl: string;
  readonly stock: Stock;
}

export interface ProductVariant {
  readonly sku: string;
  readonly label: string;
  readonly price: Money;
}

export interface SimpleProduct extends ProductBase {
  readonly kind: 'simple';
  readonly price: Money;
}

export interface VariantProduct extends ProductBase {
  readonly kind: 'variant';
  readonly variants: readonly ProductVariant[];
}

export type Product = SimpleProduct | VariantProduct;

export interface ProductPage {
  readonly items: readonly Product[];
  readonly total: number;
}

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}

/** The lowest price a shopper can pay, or undefined when a variant product has no variants yet. */
export function startingPrice(product: Product): Money | undefined {
  switch (product.kind) {
    case 'simple':
      return product.price;
    case 'variant': {
      let lowest: Money | undefined;
      for (const variant of product.variants) {
        if (lowest === undefined || variant.price.amount < lowest.amount) {
          lowest = variant.price;
        }
      }
      return lowest;
    }
    default:
      return assertNever(product);
  }
}
```

If someone adds a third `kind` later, `assertNever` makes every `switch` that forgot it fail to compile.

**`src/app/catalog/product-api.ts`**

```ts
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Product, ProductPage } from './product';

@Injectable({ providedIn: 'root' })
export class ProductApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/catalog'; // proxied to the ASP.NET Core API in development

  listByCategory(slug: string, page = 1, pageSize = 48): Observable<ProductPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<ProductPage>(
      `${this.baseUrl}/categories/${encodeURIComponent(slug)}/products`,
      { params },
    );
  }

  getBySlug(slug: string): Observable<Product> {
    return this.http.get<Product>(`${this.baseUrl}/products/${encodeURIComponent(slug)}`);
  }
}
```

> **Watch out!** `http.get<Product>()` is a type *assertion* (a promise to the compiler), not a check. It says what to expect. It does not check the JSON. The full fix is strict types inside the app plus a check of the data while running, at this entry point. [Chapter 9](#ng-http) adds it.

**`src/app/cart/cart-store.ts`**: a very small store based on signals, on purpose. [Chapter 5](#ng-signals) explains signals, and [Chapter 10](#ng-state) grows this into a real store.

```ts
import { Injectable, computed, signal } from '@angular/core';

export interface CartLine {
  readonly itemId: string; // a product id, or a variant SKU
  readonly name: string;
  readonly quantity: number;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly lines = signal<readonly CartLine[]>([]);

  readonly items = this.lines.asReadonly();
  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));

  add(itemId: string, name: string, quantity = 1): void {
    this.lines.update((lines) =>
      lines.some((line) => line.itemId === itemId)
        ? lines.map((line) =>
            line.itemId === itemId ? { ...line, quantity: line.quantity + quantity } : line,
          )
        : [...lines, { itemId, name, quantity }],
    );
  }
}
```

**`src/app/catalog/product-card.ts`**

```ts
import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product, SimpleProduct, startingPrice } from './product';

@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './product-card.html',
  host: { class: 'product-card' },
})
export class ProductCard {
  readonly product = input.required<Product>();
  readonly addToCart = output<SimpleProduct>();

  protected readonly price = computed(() => startingPrice(this.product()));
  protected readonly soldOut = computed(() => this.product().stock.status === 'out_of_stock');
}
```

**`src/app/catalog/product-card.html`**

```html
@let p = product();
<img [src]="p.imageUrl" [alt]="p.name" width="320" height="320" loading="lazy" />
<h2 class="product-card__name">
  <a [routerLink]="['/p', p.slug]">{{ p.name }}</a>
</h2>

@if (price(); as money) {
  <p class="product-card__price">
    @if (p.kind === 'variant') { <span>From</span> }
    {{ money.amount | currency: money.currency }}
  </p>
} @else {
  <p class="product-card__price product-card__price--missing">Price coming soon</p>
}

@if (p.kind === 'simple') {
  <button type="button" [disabled]="soldOut()" (click)="addToCart.emit(p)">
    {{ soldOut() ? 'Sold out' : 'Add to cart' }}
  </button>
} @else {
  <a class="button" [routerLink]="['/p', p.slug]">Choose options</a>
}
```

Look at `@if (p.kind === 'simple')`. It **narrows** the type: inside that block, the compiler knows that `p` is a `SimpleProduct`. So `addToCart.emit(p)` passes the type check.

> **Mini-challenge:** A free sample product arrives with `price: { amount: 0, currency: 'GBP' }`. Does the card show "Price coming soon"?

<details><summary>Answer</summary>

No. `@if (price(); as money)` tests the `Money` **object**. An object counts as true even when its amount is 0.

So the card shows a price of zero. If `startingPrice` returned a plain number, `@if` would treat 0 as false and hide a real price. Returning an object (or comparing with `!== undefined`) avoids this trap.

</details>

**`src/app/catalog/category-page.ts`**

```ts
import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CartStore } from '../cart/cart-store';
import { SimpleProduct } from './product';
import { ProductApi } from './product-api';
import { ProductCard } from './product-card';

@Component({
  selector: 'qc-category-page',
  imports: [ProductCard],
  templateUrl: './category-page.html',
})
export class CategoryPage {
  private readonly api = inject(ProductApi);
  private readonly cart = inject(CartStore);

  /** Bound from the :slug route parameter by withComponentInputBinding(). */
  readonly slug = input.required<string>();

  // Shape only: Chapter 6 explains resources properly.
  protected readonly page = rxResource({
    params: () => ({ slug: this.slug() }),
    stream: ({ params }) => this.api.listByCategory(params.slug),
  });

  protected add(product: SimpleProduct): void {
    this.cart.add(product.id, product.name);
  }
}
```

**`src/app/catalog/category-page.html`**

```html
<h1 class="page-title">{{ slug() }}</h1>

@if (page.hasValue()) {
  @let result = page.value();
  <p class="result-count">{{ result.total }} products</p>
  <ul class="product-grid" role="list">
    @for (product of result.items; track product.id) {
      <li><qc-product-card [product]="product" (addToCart)="add($event)" /></li>
    } @empty {
      <li>No products in this category yet.</li>
    }
  </ul>
} @else if (page.error()) {
  <p role="alert">
    We couldn't load this category.
    <button type="button" (click)="page.reload()">Try again</button>
  </p>
} @else {
  <p aria-live="polite">Loading products…</p>
}
```

**`src/app/catalog/product-page.ts`**

```ts
import { CurrencyPipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CartStore } from '../cart/cart-store';
import { Product, ProductVariant } from './product';
import { ProductApi } from './product-api';

@Component({
  selector: 'qc-product-page',
  imports: [CurrencyPipe],
  template: `
    @if (product.hasValue()) {
      @let p = product.value();
      <h1>{{ p.name }}</h1>
      <img [src]="p.imageUrl" [alt]="p.name" width="640" height="640" />
      @if (p.kind === 'simple') {
        <p class="price">{{ p.price.amount | currency: p.price.currency }}</p>
        <button type="button" (click)="cart.add(p.id, p.name)">Add to cart</button>
      } @else {
        <ul role="list">
          @for (variant of p.variants; track variant.sku) {
            <li>
              {{ variant.label }}: {{ variant.price.amount | currency: variant.price.currency }}
              <button type="button" (click)="addVariant(p, variant)">Add</button>
            </li>
          }
        </ul>
      }
    } @else if (product.error()) {
      <p role="alert">We couldn't load this product.</p>
    } @else {
      <p aria-live="polite">Loading…</p>
    }
  `,
})
export class ProductPage {
  private readonly api = inject(ProductApi);
  protected readonly cart = inject(CartStore);

  readonly slug = input.required<string>();

  protected readonly product = rxResource({
    params: () => ({ slug: this.slug() }),
    stream: ({ params }) => this.api.getBySlug(params.slug),
  });

  protected addVariant(product: Product, variant: ProductVariant): void {
    this.cart.add(variant.sku, `${product.name} · ${variant.label}`);
  }
}
```

**`src/app/layout/not-found.ts`**

```ts
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'qc-not-found',
  imports: [RouterLink],
  template: `
    <h1>We couldn't find that page</h1>
    <p><a routerLink="/">Back to the shop</a></p>
  `,
})
export class NotFound {}
```

**`tsconfig.json`** (the strict parts; your generated file contains more)

```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitOverride": true,
    "noPropertyAccessFromIndexSignature": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true
  },
  "angularCompilerOptions": {
    "strictInjectionParameters": true,
    "strictInputAccessModifiers": true,
    "strictTemplates": true
  }
}
```

**`angular.json`** (the builder lines; Amit's said `@angular-devkit/build-angular:browser` with a `main` option)

```json
{
  "build": {
    "builder": "@angular/build:application",
    "options": { "browser": "src/main.ts" }
  },
  "serve": { "builder": "@angular/build:dev-server" },
  "test": { "builder": "@angular/build:unit-test" }
}
```

### Before and after: AppModule to standalone

**Before** (Amit's prototype, shortened):

```ts
// main.ts
platformBrowserDynamic().bootstrapModule(AppModule).catch((err) => console.error(err));

// app.module.ts
@NgModule({
  declarations: [AppComponent, HeaderComponent, FooterComponent],
  imports: [BrowserModule, HttpClientModule, AppRoutingModule, SharedModule, CatalogModule, CartModule],
  providers: [CartService],
  bootstrap: [AppComponent],
})
export class AppModule {}

// shared.module.ts
@NgModule({
  declarations: [ProductTileComponent, StarRatingComponent /* ...138 more */],
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  exports: [CommonModule, FormsModule, ProductTileComponent, StarRatingComponent /* ... */],
})
export class SharedModule {}
```

**After**: `main.ts` and `app.config.ts` as shown above, and every component lists its own dependencies:

```ts
@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, RouterLink, StarRating],
  templateUrl: './product-card.html',
})
export class ProductCard { /* ... */ }
```

Pooja ran the standalone migration in its three modes, in order, and committed after each one:

```bash
ng generate @angular/core:standalone
# 1. Convert all components, directives and pipes to standalone
# 2. Remove unnecessary NgModule classes
# 3. Bootstrap the project using standalone APIs
```

The schematic (automatic code tool) did about 80% of the work. The rest needed human decisions:

- `SharedModule`'s 140 declarations became 23 basic parts in `ui/`.
- About 80 components moved into the feature that really used them.
- **31 were used nowhere**, so they were deleted.

[Chapter 17](#ng-migration) has the full migration plan for much older apps, including NorthStar's.

### Production guardrails

- [ ] `strict: true` plus `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch` and `noUncheckedIndexedAccess`.
- [ ] `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers` on in `angularCompilerOptions`.
- [ ] No `any` in models. Use `unknown` where data enters and narrow it (check its type).
- [ ] Discriminated unions for "one of these shapes" data, with `assertNever` in every `switch`.
- [ ] The application builder (`@angular/build:application`). Deploy scripts point to `dist/<project>/browser`.
- [ ] No new NgModules in app code. `imports` on every component.
- [ ] `inject()` instead of constructor injection. `protected` for members that only the template uses. `readonly` for inputs, outputs and queries.
- [ ] Only built-in control flow (`@if`, `@for`, `@switch`). `*ngIf` and similar are deprecated since v20.
- [ ] Feature folders. `ui/` has no HTTP and no business knowledge. No `shared/` or `utils/` without an owner.
- [ ] Every route lazy-loads its page with `loadComponent`.
- [ ] `ng build` runs in CI (automatic checks) on every pull request, and type errors fail the build.
- [ ] On a supported Angular major version. `ng update` once a year, one major at a time.
- [ ] Everyone has Angular DevTools. Anyone who uses an AI assistant has the CLI MCP server set up.

## War stories

Three good ideas. Each of them broke something that nobody was watching.

> [!IMPORTANT]
> A change to the build tool can also change the deploy. Test the deploy, not only the build.

> **Production war story:** *The builder change that deleted the website.* (QuickCart, launch month.) Pooja's builder pull request passed every check. But the deploy script still copied `dist/quickcart-storefront`. That folder now held a `browser` folder and no `index.html` at the top. Staging (the test site) returned 404 for eleven minutes. The lesson: a change to the build tool also changes the **deploy**. So test the deploy, not only the build ([Chapter 16](#ng-azure-deploy)).

> **Production war story:** *Strict mode in one huge pull request.* (A common public pattern.) A team turns on every strict option at once. They get a couple of thousand errors. They "fix" them with `!` assertions, `as any` and `// @ts-ignore`. The build passes, but the code is *less* safe, because the false types are now permanent. Pooja's way: **one option at a time**. Fix properly, merge, repeat, and use lint to ban new `@ts-ignore`.

> **Production war story:** *Two carts.* (A common pattern from the NgModule time.) A `CartService` is in the `providers` of a shared module. Each lazy-loaded module that imports it gets a **separate instance**, because each lazy module creates a child injector. The header and the cart page show different carts. QuickCart meets a similar bug in [Chapter 4](#ng-di).

## Interview corner

Practise saying these answers out loud. Start with the main point, then give the reason. For example, an interviewer asks about standalone components. Your first word is "Locality". Then tell them about the pipe that Pooja could read and Angular couldn't find.

**Q: Why did Angular make standalone components the default?**
Locality. An NgModule decided what a component could use, from a different file. This caused "not a known element" and "pipe not found" errors far from the cause, confusing tests and providers loaded early by mistake. Standalone components list their own `imports`. This matches Ivy's locality principle, makes lazy loading simpler with `loadComponent`, and shows the bundler each dependency clearly. More in [Tier 1](#ng-interview-tier1).

**Q: What does `strictTemplates` actually do?**
It checks types in templates as strictly as in TypeScript code. This covers input binding types, `$event` types, null and undefined access, pipe arguments and type narrowing in `@if`. The compiler creates type-check blocks (hidden TypeScript that copies the template). Then it runs TypeScript on them.

**Q: Walk me through what happens when an Angular app boots.**
`bootstrapApplication(App, appConfig)` builds the root environment injector from `appConfig.providers`. It creates and draws the root component. Then the router runs the first navigation and lazy-loads the matching page. With SSR, `provideClientHydration()` reuses the server's DOM instead of drawing it again.

**Q: AOT versus JIT, and what's Ivy?**
AOT compiles templates at build time. So the browser never downloads the compiler, and template errors fail the build. JIT compiles in the browser. Ivy (default since v9) compiles each component on its own into creation and update functions. Its engine can be tree-shaken.

**Q: How would you structure a large Angular application?**
Organise by feature, not by file type. Keep basic parts in a `ui` area with no HTTP or business logic. Dependencies go one way. Every shared folder has an owner. Each feature has lazy routes. Later, make libraries with enforced boundaries. The architect-level answer is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. Pooja's template says `{{ product | discountedPrice }}`. The build fails with NG8004, but the pipe file exists. In an NgModule app, where do you look first?

<details><summary>Answer</summary>

Look at the module that **declares** the component. Then look at that module's imports and what they export. The pipe must be visible in the component's compilation scope, which is in another file. In a standalone app, you just add the pipe to the component's `imports`.

</details>

2. The header badge and the cart page show different cart counts. Which tree is involved?

<details><summary>Answer</summary>

The injector tree. There are two `CartStore` instances, usually because one component lists it in its own `providers`.

</details>

3. `"strict": true` is on. The model says `price: number`, but the API sometimes leaves out `price`. What does the compiler do?

<details><summary>Answer</summary>

Nothing. It believes the model. Strict mode enforces what you write down. So describe the data honestly (a discriminated union) and check the JSON where it enters.

</details>

4. You change to the application builder and the build passes. What else must change in the same pull request?

<details><summary>Answer</summary>

The deploy path. Output now goes to `dist/<project>/browser`. Test the deploy, not only the build.

</details>

5. In a zoneless app, a countdown changes a plain field in `setInterval`. What does the shopper see, and what is the fix?

<details><summary>Answer</summary>

The number does not move until something else causes a screen update. Keep the value in a signal. Setting it plans the update.

</details>

6. It is December 2026 and an app is on v20. Can you `ng update` straight to v22?

<details><summary>Answer</summary>

No. Go one major at a time: v20 to v21 to v22, so each version's migrations run. And hurry: v20 lost support on 28 November 2026.

</details>

## Key takeaways

- Angular is a **platform**: router, forms, HTTP, DI, testing, SSR and i18n come together, with one version number, and `ng update` upgrades them together.
- Remember **four trees**: components, injectors, the signal graph and the DOM. Most bugs are a surprise in one of them.
- NgModules decided a component's scope from another file. **Standalone** puts the scope in the component. That is why it is the default.
- `bootstrapApplication` plus `app.config.ts` with `provideX()` functions replaces `AppModule`. New apps are **zoneless**, and components are **OnPush** by default.
- **Strict mode enforces what you write down.** Describe data honestly (discriminated unions), turn on every option, and bugs like NaN become build errors.
- The **application builder** (esbuild and Vite) turns minutes into seconds. Remember that output moves to `dist/<project>/browser`.
- Organise **by feature**. A folder named `shared` with no owner will become a module with 140 declarations.
- Angular now releases **one major version a year**, with 12 months of active support plus 12 months of LTS. v20 is already out of support.

## Next steps

- [Chapter 2 · Templates, control flow and component communication](#ng-templates)
- [Chapter 4 · Dependency injection in depth](#ng-di)
- [Chapter 17 · Migrating a legacy Angular app](#ng-migration)

## Sources

- angular.dev, Components guide: https://angular.dev/guide/components
- angular.dev, Angular coding style guide: https://angular.dev/style-guide
- angular.dev, Workspace file structure: https://angular.dev/reference/configs/file-structure
- angular.dev, Standalone migration: https://angular.dev/reference/migrations/standalone
- angular.dev, Template type checking: https://angular.dev/tools/cli/template-typecheck
- angular.dev, Angular compiler options: https://angular.dev/reference/configs/angular-compiler-options
- angular.dev, Building Angular apps: https://angular.dev/tools/cli/build
- angular.dev, Migrating to the new build system: https://angular.dev/tools/cli/build-system-migration
- angular.dev, CLI reference: https://angular.dev/cli
- angular.dev, Angular DevTools: https://angular.dev/tools/devtools
- angular.dev, AI and the Angular CLI MCP server: https://angular.dev/ai/mcp
- angular.dev, Release schedule and support policy: https://angular.dev/reference/releases
- angular.dev, Version compatibility: https://angular.dev/reference/versions
- The Angular blog: https://blog.angular.dev
- TypeScript, TSConfig reference: https://www.typescriptlang.org/tsconfig/
- esbuild: https://esbuild.github.io
- Vite: https://vite.dev
- React, Creating a React app: https://react.dev/learn/creating-a-react-app
- Vue, Quick start: https://vuejs.org/guide/quick-start.html
- Svelte docs: https://svelte.dev/docs
