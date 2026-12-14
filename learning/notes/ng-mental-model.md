---
title: Chapter 1 · The modern Angular mental model
track: Angular
date: 2026-12-01
summary: How Tarun's prototype storefront with one giant AppModule, a 140-declaration SharedModule, strict mode off and a 4-minute webpack build became a standalone, strictly typed, esbuild-built Angular 22 app, plus the four-tree mental model that makes the rest of Angular make sense.
---

## In short

Angular isn't a library you sprinkle on a page. It's a **platform**: the router, forms, HTTP, dependency injection, testing, server-side rendering and i18n all come in the box, versioned together. Modern Angular (v22) is **standalone by default**, **zoneless by default** for new apps, **OnPush by default**, strictly typed, and built with **esbuild and Vite**. This chapter gives you the mental model behind all of that, **four trees**, and walks QuickCart's first storefront from a tangle of NgModules to a clean skeleton you can copy.

## The crisis

### Monday, launch month, 09:05

Riya Malhotra has been QuickCart's first frontend hire for exactly five minutes. Laptop open, coffee in hand, repository cloned. On the whiteboard behind her, someone has written **LAUNCH** and a date, and circled it twice.

The storefront is Tarun Bhatia's work. Tarun is engineer #1, a .NET developer at heart, and over three weeks he built the first storefront prototype himself by following an old Angular tutorial step by step. It works. Customers in QuickCart's first city will see it in **seven days**, and marketing has already paid for about forty thousand of their visits.

"It's not pretty inside," Tarun says. "But it runs."

**09:20.** Riya runs `npm install`, then `ng serve`. A progress spinner appears. It keeps appearing.

**09:24.** The first build finishes: **4 minutes 12 seconds**. She changes one word in a heading to test the reload. The rebuild takes **31 seconds**.

**10:40.** Her first real task: show the discounted price on the product tile. A pipe for that already exists, called `discountedPrice`. She adds it to the template:

```html
<!-- product-tile.component.html -->
<span class="price">{{ product | discountedPrice }}</span>
```

The build fails:

```text
error NG8004: No pipe found with name 'discountedPrice'.
```

But the pipe is right there, in `src/app/pricing/discounted-price.pipe.ts`. She can open it. She can read it. Angular insists it doesn't exist.

**11:15.** Detective work begins. `ProductTileComponent` lives in the `catalog` folder, but it isn't declared in `CatalogModule`. It's declared in `SharedModule`, a file with **140 declarations** and an `exports` array almost as long. `DiscountedPricePipe` is declared in `PricingModule`. And `PricingModule` imports `SharedModule`, so `SharedModule` can't import `PricingModule` back without a circular import.

Someone has been here before. In `catalog.module.ts` she finds this:

```ts
// ProductTileComponent,  // "is part of the declarations of 2 modules" ?? removed, ask Tarun
```

**12:50.** She "fixes" it by moving the pipe into `SharedModule`, which now has 141 declarations. It took **2 hours 10 minutes** to add one pipe to one template, and she knows the fix is wrong.

**14:50.** Hema Wadhwa, the CFO, forwards a screenshot from the soft-launch catalogue review. The tile for a pair of wireless earbuds reads **Price: NaN**.

"Is NaN a currency?" Hema writes. "Because we have **300 products** priced in it."

**15:30.** Riya finds the cause. Of the 1,100 products in the catalogue, 300 come in sizes or colours, and the API puts their price on each **variant**, not on the product. The tile computes a sale price like this:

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

For a variant product, `this.product.price` is `undefined`. `undefined * 0.9` is `NaN`. And `NaN.toFixed(2)` is the perfectly valid string `"NaN"`, which the template prints with total confidence.

Nothing warned anyone, because `tsconfig.json` says `"strict": false` and the Angular compiler options say `"strictTemplates": false`.

"The tutorial's code had red squiggles everywhere," Tarun admits, "until I switched those off."

**16:30.** Riya presents to Naina Oberoi, the CTO, to Tarun and to you.

Naina asks her usual question. "What does it cost to fix, and what does it cost *not* to fix?"

"Fixing it: about a week, with Tarun's help," Riya says. "Not fixing it: every build is four minutes. Each of us builds about twenty-five times a day. With three of us, that's **about five hours a day** watching a spinner. Every new screen means another hunt through `SharedModule`. And the next NaN will be in the cart total, not on a tile."

Tarun winces. "So I built it wrong."

"You built it exactly the way that tutorial taught," Riya says. "It was the right way when the tutorial was written. Angular moved on."

You ask the question that matters in launch month: "What's the smallest set of changes that fixes the most?"

Riya writes four lines on the whiteboard:

1. **Standalone components** and `bootstrapApplication`: every component says what it uses, in its own file.
2. **Strict mode**, every flag, so the compiler catches the next NaN.
3. **The modern build**: the esbuild and Vite-based application builder.
4. **Folders by feature**, not a `shared` dumping ground.

That's this chapter.

Here's Riya's first Monday at a glance, with each step scored by how it felt (5 is best):

```mermaid
journey
  title Riya's first Monday in launch month
  section Morning
    Clone and run ng serve: 3: Riya
    First build, 4 min 12 s: 2: Riya
    One-word rebuild, 31 s: 2: Riya
  section Midday
    NG8004, pipe not found: 1: Riya
    Hunt through SharedModule: 1: Riya
    Pipe moved, now 141: 2: Riya
  section Afternoon
    300 prices say NaN: 1: Riya, Hema
    Trace it to variant prices: 3: Riya, Tarun
    Four fixes for Naina: 4: Riya, Naina
```

> **Mini-challenge:** Suppose Riya had switched on `"strict": true` but left the tile exactly as it was, with `@Input() product: any`. Would the NaN have been caught?

<details><summary>Answer</summary>

No. `noImplicitAny` only complains about an `any` the compiler had to *guess*. An `any` you write yourself switches type-checking off for that value, so `this.product.price * 0.9` compiles happily. Strict mode needs honest types to work on: a real `Product` model is half of the fix.

</details>

## How it works in plain English

### Angular is a platform, not a library

A library is a power drill: brilliant at one job, and you pick the rest of the toolbox yourself. Angular is the whole fitted workshop: drill, saw, workbench, safety rules and one manual that covers all of it.

Here's what comes in the box:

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

Two consequences matter for an architect. **One answer to common questions**: one router, one HTTP client, one DI system, so a new hire can find their way around any Angular codebase. And **everything moves together**: all `@angular/*` packages share one version number, and `ng update` upgrades them together and runs **migrations**, small programs that rewrite your code when an API changes ([Chapter 17](#ng-migration)).

Where the workshop analogy breaks: a fitted workshop comes with one brand of every tool, and Angular doesn't. State libraries, UI kits beyond Material, charting and analytics are still yours to choose, and those choices upgrade on their own schedules.

**A worked example: one upgrade, one command.** In month 9, QuickCart moves a minor version. Riya runs `ng update @angular/core @angular/cli`. Every `@angular/*` package moves to the same version in one commit, and any migrations for that release rewrite the affected code. The same job in a hand-assembled stack means separate upgrades for the router, the forms library, the HTTP client and the test runner, each with its own changelog and its own idea of which versions it supports.

> **Boundary check:** "everything moves together" covers only `@angular/*`. A third-party library that declares a peer dependency on the previous major can block `ng update`, and forcing past that warning installs a combination nobody has tested.

**Edge cases and exceptions:**

- **Mixed versions.** `@angular/core` 22 with `@angular/router` 21 is unsupported, and the errors it causes look unrelated (injection failures, odd template errors). `ng version` shows the mix; fix it before debugging anything else.
- **A library that lags.** If a component library hasn't released for the new major, you wait, fork or replace it. Check the peer dependencies of your top five libraries *before* planning an upgrade date.

> **Aha!** "Angular is heavy" usually means "Angular has opinions". The opinions are the point: they're decisions your team doesn't have to argue about. The bytes are a separate question, and the compiler only ships the parts your app actually uses.

### The four trees: the mental model for everything else

When an Angular app runs, four structures exist side by side. Almost every confusing Angular bug turns out to be a surprise in one of them, so it pays to see them clearly from day one.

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

Think of QuickCart's storefront as a department store.

**1. The component tree is the floor plan.** `App` contains `Header` and whatever page the router shows. `CategoryPage` contains 48 `ProductCard`s. It's the *logical* structure: who contains whom, as written in your templates.

**2. The injector tree is the supply chain.** When a component asks for a service with `inject(CartStore)`, Angular asks the nearest supplier first and walks upwards: the component's own **element injector**, then its parents', then the **environment injectors** (a route's injector, then the root, then the platform). It's like asking your team lead for a stapler, then the floor manager, then head office. Whoever answers first wins. That's why one misplaced `providers` entry can give a component its *own private* cart. [Chapter 4](#ng-di) is entirely about this tree.

**3. The signal graph is the light wiring.** A **signal** is a value that tells its readers when it changes. Signals are switches; `computed` values are circuits built from switches; templates are bulbs. Flip a switch and only the bulbs wired to it light up. That's **fine-grained reactivity**, and it's how modern Angular knows exactly which views need refreshing. [Chapter 5](#ng-signals) goes deep.

**4. The rendered DOM is the shop floor.** It's what the customer actually sees. It usually mirrors the component tree, but not always: `ng-container` creates no element at all, `@if` leaves invisible comment nodes as bookmarks, **content projection** shows a parent's content inside a child's layout ([Chapter 2](#ng-templates)), and a CDK overlay such as a dialog is logically inside your component but physically attached near the end of `body`.

> **Aha!** Name the tree and you've half-solved the bug. "The badge says 0 but the cart page says 3" is an **injector tree** problem. "Every row flickers on click" is a **component tree versus DOM** problem. "This total doesn't update" is a **signal graph** problem. "It updates on click but not on a timer" is a **change detection** problem ([Chapter 11](#ng-change-detection)).

**A worked example: naming the tree.** Suppose the cart badge reads 0 while the cart page shows 3. Ask one question first: "Which tree?" The DOM is correct for what Angular rendered and the signal graph is wired, so open the injector view in DevTools. There it is: `CartPage` lists `CartStore` in its own `providers` array, so its element injector creates a second, private `CartStore`, while the header asks the root and gets the first. One deleted line fixes it ([Chapter 4](#ng-di/h-the-injector-tree) meets a cousin of this bug for real).

When a bug report arrives, the same question becomes a quick triage:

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

- **Projected content keeps its own injector.** Content projected into a child is created by the parent's template, so it resolves services from where it was *written*, not from where it *appears*. A child's `providers` don't reach it.
- **Dialogs live in two places.** A CDK dialog's DOM sits near the end of `body`, and its injector depends on how you open it. Without a `viewContainerRef` or `injector` in the config, it may not see services provided by the component that opened it (check the CDK dialog docs for your version).
- **Comment nodes are real.** `@if` and `@for` leave comment anchors in the DOM. A test that counts `childNodes` instead of elements will count them too.

> **Boundary check:** the four trees are a model for debugging, not an API. Angular has internal structures besides these (views, the scheduler, hydration data), and the model says nothing about performance by itself.

> **Mini-challenge:** For each symptom, name the tree: (a) a product dialog can't find `CartStore`; (b) a `total` built with `computed()` still shows the old value after a quantity changes; (c) a `ProductCard` appears in DevTools but its `<img>` isn't in the page.

<details><summary>Answer</summary>

(a) The **injector tree**: the dialog resolves services from a different injector than the component that opened it. (b) The **signal graph**: probably the quantity it reads is a plain field, not a signal, so the computed never learns it changed. (c) The **component tree versus the DOM**: the component exists, but an `@if` or a `@defer` block hasn't rendered that part of its template yet.

</details>

### NgModules: what they did, and why they confused everyone

When Angular 2 shipped in 2016, every component had to belong to exactly one **NgModule**: a class with an `@NgModule` decorator. An NgModule did three different jobs at once:

1. **Compilation scope**: which components, directives and pipes a template is allowed to use.
2. **Provider configuration**: which services exist, and where.
3. **Lazy loading**: the unit the router loaded on demand.

The first job is the one that ate Riya's morning. Think of each NgModule as a **party with a guest list**. A component's template can only "see" the guests at the party where the component is *declared*: that module's own declarations, plus whatever its imported modules *export*.

The catch is that the guest list lives in a different file from the component. To answer "can `product-tile.component.html` use `discountedPrice`?" you must:

1. find which module declares `ProductTileComponent` (not obvious; it was `SharedModule`, in another folder);
2. read that module's `imports`;
3. read each imported module's `exports`, and their re-exports, recursively.

That's **compilation scope at a distance**. The answer to a question about one file lives in three others.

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

It gets worse in tests. The app can compile perfectly while a unit test fails at runtime with an error like `NG0302: The pipe 'discountedPrice' could not be found`, because the test's module setup is a *different* party with a *different* guest list.

**Standalone components** fix this by moving the guest list into the component itself:

```ts
@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, DiscountedPricePipe], // everything this template uses, right here
  templateUrl: './product-card.html',
})
export class ProductCard { /* ... */ }
```

Riya's 2-hour bug becomes a one-line change in the file she's already looking at.

The timeline, as real-world facts:

| Version | What happened to standalone |
|---|---|
| v14 (2022) | Standalone components arrive as a developer preview |
| v15 | Standalone APIs become stable |
| v17 (2023) | `ng new` generates standalone apps by default |
| v19 | `standalone: true` becomes the default, so you no longer write it |
| v22 (today) | Standalone is simply how Angular is written. NgModules still work, and libraries may still ship them |

**Why standalone became the default:**

- **Locality.** Angular's compiler, **Ivy** (default since v9), was designed around a *locality principle*: compile each component by looking only at the component and the things it directly imports. NgModules fought that principle; standalone matches it. Incremental builds get faster and tools get simpler.
- **A simpler mental model.** There's one concept (the component) instead of two (the component and the module that secretly governs it).
- **Cleaner lazy loading.** The router can lazy-load a single component with `loadComponent`, with no module wrapper.
- **Easier tree-shaking and code splitting.** When every dependency is an explicit `import`, the bundler can see exactly what each lazy chunk needs.

> **Watch out!** A popular myth says a 140-entry `SharedModule` puts all 140 components into every bundle. In a production AOT build, Ivy references only the components and pipes a template *actually uses*, so it's mostly not true. The real costs of giant shared modules were the scope-at-a-distance confusion, accidental eager **providers**, and shared code being hoisted into the wrong lazy chunk. Standalone fixes all three, so the conclusion is the same, but say it accurately in a design review.

> **Boundary check:** standalone removes compilation scope at a distance; it doesn't remove the injector tree. A `providers` array in the wrong component still gives you a second cart, and a library's `forRoot()` still has to be called exactly once (in a standalone app, usually through its `provideX()` function or `importProvidersFrom(...)`).

**Edge cases and exceptions:**

- **`CUSTOM_ELEMENTS_SCHEMA` hides mistakes.** Teams added it to silence "not a known element" errors. It also silences the real ones: a misspelled `<qc-product-crad>` renders nothing and fails nothing. Use it only for genuine web components.
- **Libraries that still ship modules.** Import the NgModule into the component's `imports`, or its providers into `appConfig` with `importProvidersFrom(...)`. Both work; neither needs a module of your own.
- **The test bed is another party.** In a standalone world, `TestBed.configureTestingModule({ imports: [ProductCard] })` brings the component's own imports with it, which is why the NG0302 class of test failures mostly disappears.

> **Mini-challenge:** An NgModule did three jobs. Name the standalone replacement for each.

<details><summary>Answer</summary>

**Compilation scope** moved into each component's `imports`. **Provider configuration** moved to `provideX()` functions in `app.config.ts`, `providedIn: 'root'`, and route-level `providers`. **Lazy loading** moved to the router: `loadComponent` for one page, `loadChildren` for a routes file.

</details>

> **Legacy vs modern:** NgModules are not removed. You can import an NgModule into a standalone component's `imports` (many libraries still export one), and you can migrate a big app gradually. [Chapter 17](#ng-migration) covers the full migration.

### Bootstrapping: from main.ts to the first pixel

Every Angular app starts in `main.ts` with one call:

```ts
bootstrapApplication(App, appConfig);
```

Here's what happens, in order:

**The everyday analogy:** opening a shop in the morning. The building has power (the platform), the stockroom is filled (the root injector), the doors open (the root component renders), and the floor manager walks the first customer to the right department (the router's first navigation). If the stockroom delivery is late, the doors stay shut.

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

The interesting part is `appConfig`, which lives in `app.config.ts`. It's an `ApplicationConfig` object with one important field, `providers`. Each entry is usually a **`provideX()` function** that returns a bundle of configured services:

```ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
  ],
};
```

- `provideRouter(routes, ...features)` registers the router; optional `withX()` features mean you only pay for what you use. `withComponentInputBinding()` hands route parameters like `:slug` to component inputs ([Chapter 7](#ng-routing)).
- `provideHttpClient()` registers `HttpClient`, which uses `fetch` by default in v22, so `withFetch()` is no longer needed ([Chapter 9](#ng-http)).
- `provideClientHydration()` is added when the app is **server-rendered**, so the browser reuses the server's HTML instead of redrawing it; incremental hydration is on by default in v22 ([Chapter 12](#ng-ssr)).
- Recent CLI versions also generate `provideBrowserGlobalErrorListeners()`, which forwards errors that escape Angular to its `ErrorHandler`. Check what your generated file contains.

**Edge cases and exceptions:**

- **A crash before Angular exists.** If a provider throws during bootstrap, there's no `ErrorHandler` yet. The only trace is the `.catch` in `main.ts`, and the shopper sees a white page. Log that catch to your monitoring, not just the console.
- **Slow initialisers.** Work registered with `provideAppInitializer` (for example, loading runtime config) blocks the first render until it finishes. A config endpoint that takes eight seconds on Asha's phone is an eight-second white screen ([Chapter 4](#ng-di/h-initialisers-work-before-or-while-an-injector-starts)).
- **Two providers for one token.** The last one registered wins, silently. Keep one `app.config.ts`, and let provider functions such as `provideHttpClient(...)` own their own configuration.

> **Boundary check:** "the page is on screen" means Angular has rendered, not that the data has arrived. Without SSR, the shopper first sees whatever your loading states show, which is why Chapter 12 matters for a shop.

> **Legacy vs modern:** The old world wrote `imports: [HttpClientModule, RouterModule.forRoot(routes)]` in an `AppModule` and bootstrapped with `platformBrowserDynamic().bootstrapModule(AppModule)`. The `provideX()` functions replace the `XModule.forRoot()` pattern, and `HttpClientModule` is deprecated in favour of `provideHttpClient()`.

#### Zoneless: who tells Angular to refresh?

For most of Angular's life, **Zone.js** patched every browser async API (timers, promises, events, XHR) so Angular would know "something might have changed" and re-check the tree: a motion sensor that switches on every light in the building whenever anyone moves.

**New apps are zoneless by default since v21**, with no `zone.js` in the polyfills. Angular refreshes when it's *told* something changed: a signal read by a template changes, a template or host listener fires, the `AsyncPipe` emits, or code calls `markForCheck()`. Your generated `app.config.ts` may list `provideZonelessChangeDetection()` or rely on the default, depending on CLI version; both mean zoneless. `provideZoneChangeDetection()` opts back into Zone.js.

Since v22, components that don't set `changeDetection` are also **OnPush** by default. [Chapter 11](#ng-change-detection) explains both. For now: **keep state the template shows in signals**, and Angular keeps the screen right.

**A worked example.** A Black Friday countdown in a tile updates a plain field every second with `setInterval`. Under Zone.js, the timer itself triggered a check, so it looked fine. In a zoneless app, nothing tells Angular, and the number freezes until the shopper happens to click something. Store the remaining seconds in a `signal` and call `set` in the timer, and only that text node refreshes, once a second.

**Edge cases and exceptions:**

- **Libraries written for Zone.js** may update their own fields inside callbacks and expect Angular to notice. Wrap their outputs in signals, or call `markForCheck()` in the callback, and test the screen, not just the data.
- **Tests that waited for zones.** Zoneless tests wait with `await fixture.whenStable()` rather than relying on Zone-based helpers ([Chapter 14](#ng-testing/h-zoneless-testbed-and-whenstable)).

> **Boundary check:** zoneless doesn't make an app faster by itself. It removes the motion sensor; you still have to wire the right bulbs, and a template that calls an expensive method still runs it on every check ([Chapter 11](#ng-change-detection/h-zoneless-who-rings-the-bell-now)).

### What `ng new` gives you in v22

Run `ng new quickcart-storefront` and answer the prompts (stylesheet format, SSR, and in recent versions which AI tools to configure; the prompts change between versions). You get roughly this:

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

Notice the file names. Since v20, the official style guide and the CLI dropped the type suffixes: the root component is `app.ts` with a class called `App`, not `app.component.ts` with `AppComponent`. A service generated with `ng generate service catalog/product-api` becomes `product-api.ts` with a class `ProductApi`. **Older projects use `.component.ts`, `.service.ts` and so on**; both work, and you don't need to rename a large codebase just for this. Pick one style per repository and stick to it.

> **Boundary check:** `ng new` gives you a good default for **one** app. It doesn't decide your folder structure, state management, design system or deployment, and its prompts change between versions, so script your project creation from a pinned CLI version rather than a wiki page of screenshots.

> **Try this yourself:** Run `ng new scratch` in a temporary folder and open `src/app/app.config.ts` and `tsconfig.json`. Before reading on, predict which strict flags are already on. Then compare with the table in the strict mode section below.

### Where files go: folders by feature, not by type

Tarun's prototype was organised **by type**: `components/`, `services/`, `pipes/`, `models/`, plus `core/` and `shared/`. It looks tidy. It's like a supermarket: dairy in one aisle, bakery in another. To cook one recipe you walk the whole shop.

**In plain English:** put the files that change together in the same folder, named after what the business calls that area: catalog, cart, checkout.

Feature folders are **meal kits**: everything one dish needs, in one box. The Angular style guide says the same thing: organise by feature area, and avoid folders named after the *type* of code, such as `components/` or `services/`.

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

1. **Dependencies point one way.** Features may use `ui/`. `ui/` never imports a feature, never calls HTTP and never knows what a "product" is.
2. **Features don't reach into each other's internals.** If `checkout` needs something from `cart`, it uses `cart`'s public pieces (its store, its routes), not a private helper buried in a component.
3. **No dumping grounds.** A folder called `shared`, `common` or `utils` without an owner and an entry rule will grow to 140 declarations. Ask: "which feature is this really for?"
4. **Split a folder when it hurts**, not before. A dozen files in `catalog/` is fine. When it reaches thirty, group into sub-folders such as `catalog/search/` and `catalog/reviews/`.

When QuickCart grows to nine teams, these folders become libraries with enforced boundaries ([Chapter 15](#ng-micro-frontends)). Starting by feature makes that move cheap.

Where the meal-kit analogy breaks: some ingredients really are shared. QuickCart's `Money` type and its formatting helper are needed by catalog, cart and checkout. That's not a dumping ground; it's a small **domain** folder (`pricing/`) with an owner and a clear purpose, which is different from `utils/`.

**Edge cases and exceptions:**

- **"Used by two features" isn't enough to move code.** Copying a 10-line helper is often cheaper than a shared folder with two owners. Move it when it's used by three, or when a bug fix must reach every copy.
- **Routing gives you a free check.** If each feature is lazy-loaded, an accidental import from another feature's internals often shows up as that feature's code being pulled into the wrong chunk. Watch the build's chunk list after big refactors.

> **Mini-challenge:** Riya needs a `PriceTag` component that shows "From" prices on tiles, on the product page and in the cart. Where should it live: `ui/`, `catalog/`, or somewhere else?

<details><summary>Answer</summary>

Not `ui/`, because it knows what a product's starting price is, which is domain knowledge. Not `catalog/`, because the cart uses it too. Put it in a small `pricing/` folder next to `Money` and `startingPrice`, owned by the team that owns prices. `ui/` can supply the visual pieces it uses, such as a badge.

</details>

> **Aha!** A good test of a folder structure: delete a feature folder. If the build errors appear only in the router and in that folder's direct consumers, the structure is healthy. If errors appear in forty unrelated files, you have a dumping ground.

### Strict mode: let the compiler be your first code reviewer

TypeScript's **strict mode** is a family of compiler checks. Angular adds its own strict checks for templates and DI. New CLI projects turn most of them on; Tarun's tutorial-era config had them off.

**The everyday analogy:** a pilot's pre-flight checklist. It feels slow on the first flight, and nobody who has flown with one wants to take off without it. Each flag is one line on the checklist, and switching it off doesn't make the plane safer, only the take-off quicker.

| Flag | Where it lives | What it catches |
|---|---|---|
| `strict` | `compilerOptions` | The whole strict family, including `strictNullChecks` (no silent `undefined`), `noImplicitAny`, `strictPropertyInitialization` and `useUnknownInCatchVariables` |
| `noImplicitOverride` | `compilerOptions` | A subclass method that overrides a base method without the `override` keyword, so renames can't silently break overriding |
| `noPropertyAccessFromIndexSignature` | `compilerOptions` | `prices.sku123` on a dictionary type; forces `prices['sku123']` so "this key might not exist" is visible |
| `noImplicitReturns` | `compilerOptions` | A function where some paths forget to return |
| `noFallthroughCasesInSwitch` | `compilerOptions` | A `case` that falls into the next one because a `break` is missing |
| `noUncheckedIndexedAccess` (optional) | `compilerOptions` | Array and dictionary lookups: `variants[0]` might be undefined, so TypeScript makes you check |
| `strictTemplates` | `angularCompilerOptions` | Full type-checking inside templates: input types, `$event` types, null checks, pipe arguments |
| `strictInjectionParameters` | `angularCompilerOptions` | A constructor parameter whose injection token can't be determined becomes an error, not a warning |
| `strictInputAccessModifiers` | `angularCompilerOptions` | Honours `private`, `protected` and `readonly` on decorator-based `@Input()` properties when a template binds to them |

Now replay the NaN bug with strict mode on. Step one is to tell the truth about the data. Tarun adds a `kind` field to the API that afternoon, and Riya writes the model as a **discriminated union**: a type that is "one of these shapes", with a field that says which.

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

Now the old code simply doesn't compile:

```ts
function salePrice(product: Product): number {
  return product.price.amount * 0.9;
  //             ~~~~~ Property 'price' does not exist on type 'VariantProduct'.
}
```

And the "quick fix" a tired developer reaches for gets caught too, by `noUncheckedIndexedAccess`:

```ts
function salePrice(product: VariantProduct): number {
  return product.variants[0].price.amount * 0.9;
  //     ~~~~~~~~~~~~~~~~~~~ Object is possibly 'undefined'.
}
```

The same checks run in templates with `strictTemplates`. If a template writes `{{ product.price.amount }}` for something typed `Product`, the build fails with the same error. The compiler forces you to handle both shapes, which is exactly the decision the business needed to make: variant products show "From" and the lowest variant price.

> **Aha!** Strict mode can't catch a lie. If the model had said `price: number` while the API sometimes omitted it, the compiler would have trusted the model. Strict mode **enforces the truth you write down**, so model the data honestly, and validate it at the boundary where JSON enters your app ([Chapter 9](#ng-http)).

> **Boundary check:** strict mode checks your code against your types at **build time**. It can't see the JSON that arrives at runtime, it believes every `as` cast and `!` assertion you write, and it says nothing about logic that is well-typed and wrong.

**Edge cases and exceptions:**

- **Turning it on in an old codebase.** Expect hundreds of errors from `strictNullChecks` alone. Turn flags on one at a time, fix properly, and keep a short list of files under an override if you must, with a date to remove it.
- **`noUncheckedIndexedAccess` noise.** Indexed loops (`for (let i = 0; ...)`) now need a check on every `items[i]`. Prefer `for...of` and array methods, which don't produce the extra `undefined`.
- **Third-party types.** A library typed with `any` punches a hole straight through your strict code. Wrap it once in a small typed function and use that everywhere.

> **Mini-challenge:** QuickCart keeps regional price overrides in `const overrides: Record<string, number>`. Which flag forces bracket access like `overrides['qcSku1']` instead of `overrides.qcSku1`, and which flag makes the result's type include "might be undefined"?

<details><summary>Answer</summary>

`noPropertyAccessFromIndexSignature` forces bracket access on index-signature types such as `Record<string, number>`, so a reader can see it's a dynamic lookup. `noUncheckedIndexedAccess` makes the result type "number or undefined", so you must handle the missing key. Together they turn "the SKU isn't in the table" from a runtime NaN into a compile-time decision.

</details>

### The compiler: AOT, Ivy, template type-checking and tree-shaking

Browsers don't understand Angular templates. Something has to turn `{{ product.name }}` into JavaScript. That something is the **Angular compiler**, which wraps the TypeScript compiler.

**The everyday analogy:** a theatre company translates the script before opening night (AOT) instead of hiring an interpreter to translate live during every performance (JIT). The audience gets a faster show, and the translator's mistakes are found in rehearsal, not on stage.

```mermaid
flowchart LR
  SRC["Your code<br/>TS classes and templates"] --> NGC["Angular compiler<br/>wraps tsc"]
  NGC --> TC["Template type-check<br/>strictTemplates"]
  NGC --> IVY["Ivy output<br/>component definitions<br/>and template functions"]
  IVY --> ESB["esbuild<br/>bundle, tree-shake, minify"]
  ESB --> OUT["dist/app/browser<br/>hashed JS and CSS chunks"]
  TC -.->|"errors stop the build"| SRC
```

**AOT (ahead-of-time) compilation** means templates are compiled at **build time**, not in the browser. The browser never downloads the template compiler, start-up is faster, and template mistakes become **build errors** instead of runtime surprises. AOT has been the default since v9.

**Ivy** is the name of Angular's compiler and rendering runtime. Ivy turns each template into a small function with two passes: a **creation** pass that builds the DOM once, and an **update** pass that refreshes bindings. A simplified, illustrative shape:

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

Because the runtime is a set of small instruction functions, a bundler can drop the ones your app never calls. That's **tree-shaking**: shaking the dependency tree so dead code falls out.

**Template type-checking** works by generating hidden TypeScript code called **type-check blocks** that mirror each template. TypeScript then checks that code like any other. That's why template errors look exactly like TypeScript errors: they *are* TypeScript errors.

**Edge cases and exceptions:**

- **No compiler at runtime.** Because templates are compiled at build time, you can't build a component from an HTML string in production. That's a security feature: a seller description can never become a template.
- **The `ɵ` functions are private.** The compiled output uses internal instructions whose names and shapes change between versions. Never import them in app code.
- **Tree-shaking has limits.** A service with `providedIn: 'root'` that nothing injects is dropped. The same service listed in `appConfig.providers` is kept, used or not, and a library import with side effects stays in the bundle too.

> **Mini-challenge:** QuickCart has an `AnalyticsService` marked `providedIn: 'root'`. After a redesign, nothing injects it any more. Is it still in the production bundle? What if it were also listed in `appConfig.providers`?

<details><summary>Answer</summary>

With only `providedIn: 'root'`, it's a tree-shakable provider: nothing references it, so the bundler drops it. Listed in `appConfig.providers`, the array itself references the class, so it stays in the bundle even though nothing uses it.

</details>

### The build: from webpack to esbuild and Vite

Tarun's `angular.json` was copied from the tutorial, so it still used the old **webpack-based** builder, `@angular-devkit/build-angular:browser`. Webpack served Angular well for years, but it's written in JavaScript and does a lot of work on every rebuild.

**The everyday analogy:** the old builder is a print shop that resets the whole press for every typo. The new one keeps the type set and swaps only the changed word.

The modern **application builder**, `@angular/build:application`, has been the default for new projects since v17:

- **esbuild** does the bundling. It's written in Go and runs in parallel across CPU cores.
- **Vite** powers `ng serve`. The dev server pre-bundles your dependencies once and serves your code as native ES modules.
- **Hot module replacement (HMR)** swaps changed styles and templates into the running page without a full reload in recent versions (check the build guide for what your version covers).
- The same builder handles **SSR and prerendering** when you add them.

QuickCart's numbers after the switch (illustrative, measured on Riya's laptop):

| Task | Webpack builder | Application builder |
|---|---|---|
| Production build | 4 min 12 s | 41 s |
| Dev server cold start | 2 min 5 s | 7 s |
| Rebuild after a template edit | 31 s | about 1 s, without a full page reload |

Riya's whiteboard arithmetic, redone with the new numbers: 4 minutes × 25 builds × 3 developers was **300 minutes** a day of waiting. At 41 seconds a build it's 41 × 25 × 3 = 3,075 seconds, about **51 minutes**, and most edits now need only the one-second rebuild. That's roughly four hours a day handed back to a three-person team in launch week.

> **Watch out!** The application builder writes the browser files to `dist/<project>/browser`, not straight into `dist/<project>`. Deployment scripts that copy `dist/quickcart-storefront` will upload a folder that contains a `browser` folder, and the site will 404. Update the path in the same pull request as the builder switch. It's in the war stories below for a reason.

To migrate an existing project, the CLI has an optional `ng update` migration, and the angular.dev build-system migration guide lists the option renames (for example, `main` becomes `browser`). For a small app like Tarun's, changing the `builder` lines by hand and fixing the handful of warnings takes an hour.

> **Boundary check:** a faster build changes how quickly *you* get feedback, not how fast the shop is for Asha. Bundle size, image weight and server rendering decide that, and the build's budget warnings are where you'll see them.

**Edge cases and exceptions:**

- **CommonJS dependencies.** esbuild warns when a package ships only CommonJS, because it can't tree-shake it well. Prefer an ES-module alternative; `allowedCommonJsDependencies` silences the warning but not the cost.
- **Custom webpack configuration.** Plugins and loaders don't carry over. Most uses (environment replacement, SVG imports, bundle analysis) have a builder option or a separate tool now; list each one and find its replacement before switching.

### Your toolbox: the CLI, DevTools and the MCP server

**The Angular CLI** does far more than scaffolding:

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

**Angular DevTools** is a browser extension for Chrome and Firefox. It shows the live **component tree** with each component's inputs and state, a **profiler** that records change detection and shows which components took time, and an injector view for debugging the injector tree. Recent versions add more views (signals, router); check the DevTools guide for your version. You'll use the profiler heavily in [Chapter 11](#ng-change-detection).

**The Angular CLI MCP server** gives AI coding assistants Angular-aware tools. (MCP, the Model Context Protocol, is a standard way for an assistant to call external tools.) It runs with `npx @angular/cli mcp`; register it in your editor's MCP configuration, whose file name and location depend on the editor:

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

Its tools include `get_best_practices` (current Angular guidance, so the assistant stops suggesting `*ngIf`), `search_documentation`, `list_projects` and `onpush_zoneless_migration`. Check the angular.dev AI guide for the current tool list and options.

> **Aha!** AI assistants learned Angular from years of NgModule-era code on the internet, just like Tarun's tutorial. The MCP server's best-practices tool is the cheapest way to stop an assistant from writing 2019 Angular in a 2026 codebase.

> **Boundary check:** the MCP server makes an assistant's suggestions more current; it doesn't make them correct. Assistant-written code goes through the same review, strict build and tests as anyone else's, and an MCP server runs with your permissions on your machine, so add only servers you trust.

### Release rhythm and support windows

From v22, Angular ships **one major release every 12 months**, with 4 to 6 minor releases in between. (Until v22 it was every 6 months.) Each major gets **12 months of active support plus 12 months of long-term support (LTS)**, where LTS means critical fixes and security patches only.

**The everyday analogy:** a phone's operating system. A new version arrives once a year, the old one keeps getting security updates for a while, and then one day it doesn't, and the banking app stops installing. Nobody notices the day support ends; they notice the first breach after it.

| Version | Released | Status in December 2026 |
|---|---|---|
| v20 | May 2025 | **Out of support** since 28 November 2026 |
| v21 | November 2025 | LTS until June 2027 |
| v22 | 3 June 2026 (v22.3 on 18 November 2026) | Active until June 2027, LTS until June 2028 |
| v23 | Planned for around June 2027 | |

The same support windows on a calendar:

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

For QuickCart, Riya writes the policy into the README: **stay on a supported major, upgrade once a year, one major at a time, with `ng update`**. For minimum TypeScript and Node versions, check the version compatibility table on angular.dev; v22 works with TypeScript 6.

**A worked example: QuickCart's upgrade calendar.** The Storefront is on v22, in active support until June 2027. Riya books the v23 upgrade for the sprint after v23 ships, so the team always has a year of LTS behind it as a safety margin. A partner team still on v20 lost support on 28 November 2026: no more security patches. Its path is v20 to v21 to v22, one `ng update` per major, each merged and released before the next ([Chapter 17](#ng-migration) does this from Angular 8 for NorthStar's portal).

> **Boundary check:** LTS means **critical fixes and security patches only**. It doesn't bring new features, and it says nothing about your third-party libraries, which may drop support for an old major sooner.

**An exception worth knowing:** skipping majors isn't supported by `ng update`. Its migrations are written for one step at a time, so jumping from v20 straight to v22 skips the v21 migrations your code needs.

## Modern vs legacy, and the trade-offs

### Standalone components versus NgModules

| | Detail |
|---|---|
| **Why** | Each component declares its own dependencies, so scope is local, readable and tool-friendly. `bootstrapApplication` with `provideX()` functions replaces `AppModule` and `forRoot()` |
| **When to use** | All new code and apps, and any component you touch during normal work |
| **When NOT to use** | Don't stop shipping features to convert a huge app in one go; migrate gradually. A library may keep exporting an NgModule for older consumers |
| **Pros** | No scope-at-a-distance errors; simpler tests; `loadComponent`; clearer lazy-loading boundaries |
| **Cons** | `imports` arrays repeat across components; old answers online still show `forRoot()` and modules |

### Strict mode versus loose mode

| | Detail |
|---|---|
| **Why** | Moves whole classes of bugs (null, undefined, wrong types in templates) from production to build time |
| **When to use** | Always, from day one. In an old codebase, turn flags on one at a time |
| **When NOT to use** | Never turn it off to make errors go away. If a flag is too noisy right now, schedule it, don't delete it |
| **Pros** | Catches NaN-class bugs; makes refactors safe; makes the model honest |
| **Cons** | A burst of errors when enabling it on old code; more explicit handling of "maybe missing" values |

### The application builder versus the webpack builder

| | Detail |
|---|---|
| **Why** | Much faster builds and dev server; HMR; one builder for browser, SSR and prerender |
| **When to use** | Every new project (it's the default) and every project you can migrate |
| **When NOT to use** | If you depend on a custom webpack configuration or plugin with no equivalent; plan its replacement first |
| **Pros** | Minutes become seconds; modern output; actively developed |
| **Cons** | Custom webpack hacks don't carry over; the output folder moves to `browser/` |

### Feature folders versus `core/` and `shared/`

| | Detail |
|---|---|
| **Why** | Code that changes together lives together; ownership is obvious |
| **When to use** | Any app with more than a handful of screens |
| **When NOT to use** | A tiny prototype or demo; three files don't need a taxonomy |
| **Pros** | Easy deletion and refactoring; natural seams for libraries and teams later |
| **Cons** | Needs judgement about where shared pieces go; needs rules (or lint) to stop cross-feature reaching |

Zoneless versus Zone.js gets the same treatment in [Chapter 11](#ng-change-detection); for a new app, just keep the default.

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

(Commands for other frameworks change; check their official docs.)

None of these is "better" in the abstract. React gives you a superb core and freedom to assemble the rest. Angular gives you the assembled whole and the consistency that comes with it. For QuickCart, with a .NET backend team that likes one way of doing things, many future developers and a long-lived admin app full of forms, the platform wins.

> **Mini-challenge:** A partner team has a two-year-old Angular app: NgModules, `strict: false`, the webpack builder and a `shared/` folder. They have two days of budget. Which one change would you make first, and why?

<details><summary>Answer</summary>

Measure first: the change that saves the most hours per week wins, exactly as with Tarun's prototype. Usually that's the **builder switch**: it's mechanical, it pays back every day for every developer, and it touches no business logic. Strict flags come next, one at a time; the standalone migration and folder moves can follow normal feature work.

</details>

> **Boundary check:** this comparison is about project setup and built-in pieces, not about which framework renders faster or which hires are easier where you live. Those depend on your app and your market, so measure and ask locally rather than trusting a table.

> **How to choose:** Start every new Angular app with the defaults: standalone, zoneless, OnPush, strict mode with every flag including `noUncheckedIndexedAccess`, the application builder and feature folders. In an old app, fix the thing that costs the most hours per week first. For Tarun's prototype that was the 4-minute build, then strict mode, then standalone.

Riya makes one more deliberate call in launch month: **no SSR yet**. The storefront launches in one city with a small catalogue, and she'd rather ship. It's a reasonable trade-off, and [Chapter 12](#ng-ssr) shows what it costs QuickCart two years later.

## The production code

Here's the QuickCart storefront skeleton after Riya's week: a strict, standalone, zoneless Angular 22 app. File names use the v20+ convention (`product-card.ts`, not `product-card.component.ts`). No component sets `changeDetection`, because OnPush is the v22 default.

Here's how the files below connect at runtime, from the URL to the cart badge:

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

**`src/app/catalog/product.ts`**: honest types and pure helpers, no Angular imports at all.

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

If someone adds a third `kind` later, `assertNever` turns every forgotten `switch` into a compile error.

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

> **Watch out!** `http.get<Product>()` is a type *assertion*, not a check. It tells the compiler what to expect; it doesn't verify the JSON. Strict types inside the app plus runtime validation at this boundary is the full fix, and [Chapter 9](#ng-http) adds it.

**`src/app/cart/cart-store.ts`**: a deliberately tiny signal-based store. [Chapter 5](#ng-signals) explains signals and [Chapter 10](#ng-state) grows this into a real store.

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

Notice how `@if (p.kind === 'simple')` **narrows** the type: inside that block, the compiler knows `p` is a `SimpleProduct`, so `addToCart.emit(p)` type-checks.

> **Mini-challenge:** A free sample product arrives with `price: { amount: 0, currency: 'GBP' }`. Does the card show "Price coming soon"?

<details><summary>Answer</summary>

No. `@if (price(); as money)` tests the `Money` **object**, which is truthy even when its amount is 0, so the card shows a price of zero. Had `startingPrice` returned a bare number, `@if` would have treated 0 as false and hidden a real price. Returning an object (or comparing with `!== undefined`) avoids that trap.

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

**`angular.json`** (the builder lines; Tarun's said `@angular-devkit/build-angular:browser` with a `main` option)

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

**Before** (Tarun's prototype, abridged):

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

**After**: `main.ts` and `app.config.ts` as shown above, and every component names its own dependencies:

```ts
@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, RouterLink, StarRating],
  templateUrl: './product-card.html',
})
export class ProductCard { /* ... */ }
```

Riya ran the standalone migration in its three modes, in order, committing after each:

```bash
ng generate @angular/core:standalone
# 1. Convert all components, directives and pipes to standalone
# 2. Remove unnecessary NgModule classes
# 3. Bootstrap the project using standalone APIs
```

The schematic did about 80% of the work. The rest was judgement: `SharedModule`'s 140 declarations became 23 primitives in `ui/`, about 80 components moved into the feature that actually used them, and **31 turned out to be used nowhere** and were deleted. [Chapter 17](#ng-migration) covers the full migration playbook for much older apps, including NorthStar's.

### Production guardrails

- [ ] `strict: true` plus `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch` and `noUncheckedIndexedAccess`.
- [ ] `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers` on in `angularCompilerOptions`.
- [ ] No `any` in models; use `unknown` at the edges and narrow it.
- [ ] Discriminated unions for "one of these shapes" data, with `assertNever` in every `switch`.
- [ ] The application builder (`@angular/build:application`); deploy scripts point at `dist/<project>/browser`.
- [ ] No new NgModules in app code; `imports` on every component.
- [ ] `inject()` instead of constructor injection; `protected` for template-only members; `readonly` for inputs, outputs and queries.
- [ ] Built-in control flow (`@if`, `@for`, `@switch`) only; `*ngIf` and friends are deprecated since v20.
- [ ] Feature folders; `ui/` has no HTTP and no domain knowledge; no `shared/` or `utils/` without an owner.
- [ ] Every route lazy-loads its page with `loadComponent`.
- [ ] `ng build` runs in CI on every pull request, with type errors failing the build.
- [ ] On a supported Angular major; `ng update` once a year, one major at a time.
- [ ] Angular DevTools installed for everyone; the CLI MCP server configured for anyone using an AI assistant.

## War stories

> **Production war story:** *The builder switch that deleted the website.* (QuickCart, launch month.) Riya's builder pull request passed every check, but the deploy script still copied `dist/quickcart-storefront`, which now held a `browser` folder and no top-level `index.html`. Staging returned 404 for eleven minutes. The lesson: a build-tool change is also a **deploy** change, so test the deploy, not just the build ([Chapter 16](#ng-azure-deploy)).

> **Production war story:** *Strict mode in one heroic pull request.* (A common public pattern.) A team flips every strict flag at once, gets a couple of thousand errors, and "fixes" them with `!` assertions, `as any` and `// @ts-ignore`. The build goes green and the code is *less* safe, because the lies are now permanent. Riya's way: **one flag at a time**, fix properly, merge, repeat, and ban new `@ts-ignore` in lint.

> **Production war story:** *Two carts.* (A classic NgModule-era pattern.) A `CartService` in a shared module's `providers` gets a **separate instance in every lazy-loaded module** that imports it, because each lazy module creates a child injector. The header and the cart page show different carts. QuickCart meets a cousin of this bug in [Chapter 4](#ng-di).

## Interview corner

**Q: Why did Angular make standalone components the default?**
Locality. An NgModule decided a component's compilation scope from a different file, which caused "not a known element" and "pipe not found" errors at a distance, confusing tests and accidental eager providers. Standalone components list their own `imports`, which matches Ivy's locality principle, simplifies lazy loading with `loadComponent` and makes dependencies explicit to the bundler. More in [Tier 1](#ng-interview-tier1).

**Q: What does `strictTemplates` actually do?**
It type-checks templates as strictly as TypeScript code: input binding types, `$event` types, null and undefined access, pipe arguments and narrowing in `@if`. The compiler generates type-check blocks (hidden TypeScript that mirrors the template) and runs TypeScript over them.

**Q: Walk me through what happens when an Angular app boots.**
`bootstrapApplication(App, appConfig)` builds the root environment injector from `appConfig.providers`, creates and renders the root component, and the router runs the initial navigation, lazy-loading the matching page. With SSR, `provideClientHydration()` reuses the server's DOM instead of redrawing it.

**Q: AOT versus JIT, and what's Ivy?**
AOT compiles templates at build time, so the browser never downloads the compiler and template errors fail the build; JIT compiles in the browser. Ivy (default since v9) compiles each component locally into creation and update functions, and its runtime is tree-shakable.

**Q: How would you structure a large Angular application?**
By feature, not by file type: primitives in a `ui` area with no HTTP or business logic, one-way dependencies, an owner for every shared folder, lazy routes per feature, and later libraries with enforced boundaries. The architect-level version is in [Tier 3](#ng-interview-tier3).

## Check your understanding

1. Riya's template says `{{ product | discountedPrice }}` and the build fails with NG8004, yet the pipe file exists. In an NgModule app, where do you look first?

<details><summary>Answer</summary>

At the module that **declares** the component, then that module's imports and their exports. The pipe has to be visible in the component's compilation scope, which lives in another file. In a standalone app, you'd just add the pipe to the component's `imports`.

</details>

2. Which tree is involved when the header badge and the cart page show different cart counts?

<details><summary>Answer</summary>

The injector tree: two `CartStore` instances, usually because one component lists it in its own `providers`.

</details>

3. With `"strict": true`, a model says `price: number`, but the API sometimes omits `price`. What does the compiler do?

<details><summary>Answer</summary>

Nothing. It trusts the model. Strict mode enforces the truth you write down, so model the data honestly (a discriminated union) and validate JSON at the boundary.

</details>

4. You switch to the application builder and the build passes. What else must change in the same pull request?

<details><summary>Answer</summary>

The deploy path: output now goes to `dist/<project>/browser`. Test the deploy, not just the build.

</details>

5. A zoneless app's countdown updates a plain field in `setInterval`. What does the shopper see, and what's the fix?

<details><summary>Answer</summary>

A frozen number until something else triggers a refresh. Keep the value in a signal; setting it schedules the update.

</details>

6. It's December 2026 and an app is on v20. Can you `ng update` straight to v22?

<details><summary>Answer</summary>

No. Go one major at a time, v20 to v21 to v22, so each major's migrations run. And hurry: v20 left support on 28 November 2026.

</details>

## Key takeaways

- Angular is a **platform**: router, forms, HTTP, DI, testing, SSR and i18n come together, versioned together, upgraded together with `ng update`.
- Keep **four trees** in your head: components, injectors, the signal graph and the DOM. Most bugs are a surprise in one of them.
- NgModules decided a component's scope from another file. **Standalone** puts the scope in the component, which is why it's the default.
- `bootstrapApplication` plus `app.config.ts` with `provideX()` functions replaces `AppModule`. New apps are **zoneless** and components are **OnPush** by default.
- **Strict mode enforces the truth you write down.** Model data honestly (discriminated unions), turn on every flag, and the NaN class of bugs becomes a build error.
- The **application builder** (esbuild and Vite) turns minutes into seconds. Remember that output moves to `dist/<project>/browser`.
- Organise **by feature**. A folder named `shared` without an owner is a future 140-declaration module.
- Angular now ships **one major a year**, with 12 months active support plus 12 months LTS. v20 is already out of support.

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
