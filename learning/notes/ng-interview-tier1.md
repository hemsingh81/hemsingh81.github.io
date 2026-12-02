---
title: Interview bank · Tier 1, core Angular and TypeScript
track: Angular
date: 2026-12-01
summary: Eighteen core Angular and TypeScript interview questions, from standalone components and control flow to dependency injection, routing, forms, the compiler and security, each with a short answer, a full QuickCart answer, red flags and realistic follow-ups.
---

## In short

This is part 1 of the Angular interview bank: **Q1–Q18, core Angular and TypeScript**. These are the questions every Angular interview opens with, and the ones that quietly decide whether the interviewer trusts the rest of your answers. Each question gives you a short answer you can say in 20 seconds, a full answer anchored in QuickCart's real frontend, what great candidates add, the red flags interviewers listen for, and the follow-ups they will throw at you next.

> **Aha!** "Core" does not mean "easy". A senior interviewer can spend 15 minutes on "why does `@for` need `track`?" just to find out whether you understand identity, DOM reuse and change detection, or only the syntax.

## How to use this bank

### How answers are scored

Interviewers at this level rarely check whether you can recite a definition. They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first and only go deeper when asked. |
| **Mechanism** | You can say *how* Angular does it underneath: the compiler, the injector, the change detector. |
| **Modern vs legacy** | You answer in Angular 22 terms (standalone, signals, built-in control flow, `inject()`), and you know what the old way was and why it changed. |
| **Trade-offs and failure modes** | You say when you would not use it, and what breaks if you get it wrong. |
| **Real-world proof** | You can point at a real bug or design decision, not just the docs. |

### The answer framework

Use the same five beats for almost every question.

```mermaid
flowchart TB
  C["1 · Clarify<br/>What exactly is being asked? Which Angular version?"]
  M["2 · Mechanism<br/>What Angular does underneath, step by step"]
  L["3 · Modern vs legacy<br/>The v22 way, the old way, why it changed"]
  T["4 · Trade-offs and failure modes<br/>When not to use it, what breaks"]
  P["5 · Proof<br/>A real bug, decision or number from your work"]
  C --> M --> L --> T --> P
```

In this bank, "proof" is QuickCart: its public **Storefront** and its internal **Admin** app. The whole story is in [The QuickCart frontend story](#ng-story), and the one-page syntax reminder is the [Modern Angular cheat sheet](#ng-cheatsheet).

### The four pages of the bank

| Page | Questions | What it tests |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Core Angular and TypeScript every Angular developer should own |
| [Tier 2](#ng-interview-tier2) | Q19–Q40 | Signals, RxJS, forms and performance, where things go wrong |
| [Tier 3](#ng-interview-tier3) | Q41 onward | Principal and architect: design, scale, migration and leadership |
| [Practical](#ng-interview-practical) | Exercises | Live coding, debugging sessions and frontend system design |

> **Try this yourself:** cover the full answer, read only the question, and answer out loud with a timer running. Aim for 20 seconds on the short version and 2–3 minutes on the full one. Then answer each follow-up **before** you read its answer. The follow-ups are where interviews are won and lost.

---

## Angular in one breath

### Q1. What is Angular, and when would you choose it over React or Vue?

**Short answer:** Angular is a complete, opinionated TypeScript framework from Google. It gives you components with templates compiled ahead of time, a signal-based reactive core, dependency injection, and first-party router, forms, HTTP client, SSR, i18n and testing tools, all released and upgraded together. Choose it for long-lived apps built by many developers who benefit from one consistent way of working. Skip it for a tiny static site, or when your team and ecosystem are firmly invested elsewhere.

**Full answer:**

In QuickCart's launch month, Naina (the CTO) asked two questions about the frontend: "What does it cost us?" and "What happens at 3 a.m. in year 4, when the person who chose the libraries has left?" That second question is the real Angular argument.

1. **Batteries included, versioned together.** Router, forms, HTTP, animations, SSR, i18n and the CLI ship as one release train. One `ng update` moves them together. With a library-first stack you choose and upgrade a dozen independent packages yourself.
2. **Structure for many teams.** Dependency injection, a style guide, CLI generators and strict template type checking make nine teams' code look like one team's. QuickCart's backend is ASP.NET Core, and .NET developers like Tarun find DI, classes and TypeScript familiar on day one.
3. **A modern reactive core.** Signals give fine-grained updates. New apps have been zoneless by default since v21, and in v22 **OnPush is the default** change detection strategy. The "Angular re-checks everything on every click" reputation is out of date.
4. **Rendering options.** SSR, prerendering, hydration (incremental hydration is on by default in v22) and `@defer` for lazy parts of a page. That matters for the SEO-critical Storefront.
5. **A predictable lifecycle.** From v22, Angular ships one major release every 12 months, and each major gets 12 months of active support plus 12 months of LTS.

| | Angular | React | Vue |
|---|---|---|---|
| What it is | Full framework | UI library plus an ecosystem you assemble | Progressive framework with official router and state |
| Language | TypeScript first | JavaScript or TypeScript | JavaScript or TypeScript |
| Reactivity | Signals plus RxJS interop | Re-render plus hooks | Proxies and refs |
| DI | Built in, hierarchical | Context, no real DI | provide/inject |
| Forms, router, HTTP | First party | Community choices | Router first party, rest community |

**When not to choose it:** a mostly static marketing page (a static site generator ships less), a team of React experts with an existing React design system, or a tiny widget embedded on other people's pages where every kilobyte counts.

**What great candidates add:**
- They talk about **modern** Angular (standalone, signals, built-in control flow, zoneless), not the Angular of 2018.
- They frame the choice as **team and lifetime cost**, not raw speed. All three frameworks are fast enough for almost everything.
- They mention the upgrade story: `ng update` with automatic migrations.

**Red flags:**
- Confusing Angular with **AngularJS** (the 1.x framework, whose support ended on 31 December 2021).
- "Angular is MVC" or "Angular is slow because of dirty checking", with no mention of signals or zoneless.
- Tribal answers ("React is better") with no context.

**Follow-up:** *Isn't Angular too heavy for a mobile-first storefront, like Asha's budget Android phone on patchy data?*

**Answer:** The framework baseline is real, but what Asha pays for is the JavaScript needed for the **first view**. Standalone components tree-shake well, zoneless drops zone.js, lazy routes and `@defer` push code out of the initial bundle, and SSR with incremental hydration shows content before most JavaScript runs. Set CLI budgets and measure LCP and INP on a real low-end device. If the numbers are bad, the cause is almost always your code and your images, not the framework. See [Chapter 12](#ng-ssr).

**Follow-up:** *What actually changed between AngularJS and Angular?*

**Answer:** Angular (2 and later) was a complete rewrite: TypeScript instead of plain JavaScript, components instead of controllers and `$scope`, a compiler instead of runtime template parsing, and hierarchical DI. There is no in-place upgrade from AngularJS; it's a migration. Anyone still running AngularJS is running unsupported software.

**Follow-up:** *How do you keep a large Angular app current?*

**Answer:** Upgrade one major at a time with `ng update`, which runs automatic code migrations. Budget an upgrade every year now that majors are annual, and never let an app fall out of support: v20 left LTS on 28 November 2026. Keep dependencies few, because third-party libraries are usually what blocks an upgrade. NorthStar's Angular 8 portal in [Chapter 17](#ng-migration) is the cautionary tale.

---

### Q2. Standalone components vs NgModules: what changed, and how does an app start without an `AppModule`?

**Short answer:** With NgModules, a component's template could use whatever its declaring module imported, so you had to read modules to know what a template could use. A standalone component lists its own dependencies in `imports`. Standalone is the default since v19, so you no longer write `standalone: true`. Apps start with `bootstrapApplication(App, appConfig)`, and app-wide providers live in `app.config.ts` as `provide*()` functions.

**Full answer:**

On Riya's first day, Tarun's prototype had one giant `AppModule` and a `SharedModule` with 140 declarations. A teammate's template failed with "pipe could not be found". The pipe existed, but it was declared in a module that the failing component's module didn't import. Riya spent the morning tracing module imports, the classic NgModule tax. See [Chapter 1](#ng-mental-model).

A standalone component **is its own compilation context**:

```ts
// product-card.ts (older CLI versions name this product-card.component.ts)
import { Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Product } from '../models/product';

@Component({
  selector: 'qc-product-card',
  imports: [CurrencyPipe, RouterLink],
  template: `
    <a [routerLink]="['/p', product().slug]">{{ product().name }}</a>
    <span class="price">{{ product().price | currency: 'EUR' }}</span>
  `,
})
export class ProductCard {
  readonly product = input.required<Product>();
}
```

The app starts from a component and a config, not a module:

```ts
// main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

bootstrapApplication(App, appConfig).catch((err: unknown) => console.error(err));
```

```ts
// app.config.ts
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { correlationIdInterceptor } from './core/correlation-id-interceptor';

// No zone.js here: new apps have been zoneless by default since v21.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([correlationIdInterceptor])),
  ],
};
```

Each `provide*()` function replaces a module you used to import (`RouterModule.forRoot`, `HttpClientModule`), and each feature you don't call is code that never ships.

**What great candidates add:**
- Standalone makes **lazy loading** a single component trivial (`loadComponent`), with no wrapper module.
- Dependencies become explicit and **greppable**: delete the import and the compiler tells you who used it.
- The migration exists: `ng generate @angular/core:standalone` (check `ng generate @angular/core:` for the current list of migrations).

**Red flags:**
- Writing `standalone: true` everywhere in v22 code (harmless but dated; it's been the default since v19).
- Believing standalone means "no DI" or "no shared code". You still share components; you just import them where you use them.

**Follow-up:** *Can standalone components and NgModules live in the same app?*

**Answer:** Yes, in both directions. A standalone component can put an NgModule in its `imports` (common with older libraries), and an NgModule can import a standalone component (in `imports`, not `declarations`). For a module that only exists to register providers, use `importProvidersFrom(SomeModule)` in `app.config.ts`. That's how NorthStar's old portal and QuickCart Admin coexisted during the migration.

**Follow-up:** *Are NgModules deprecated?*

**Answer:** No. They're still supported and many libraries still ship them. They're just no longer the recommended way to structure new code. Say "legacy but supported", not "removed".

**Follow-up:** *How would you load runtime configuration, such as the API base URL, before the app starts?*

**Answer:** Two common patterns. Fetch `config.json` in `main.ts` before calling `bootstrapApplication` and provide the result as a value; or register `provideAppInitializer(() => inject(ConfigLoader).load())`, which blocks bootstrap until the returned promise or observable completes. Either way, keep it fast, because nothing renders until it finishes, and decide what happens if the file fails to load. This is how QuickCart stopped rebuilding per environment in [Chapter 16](#ng-azure-deploy).

---

## Templates and components

### Q3. Explain property, attribute and event binding, and interpolation.

**Short answer:** Property binding `[prop]` sets a **DOM property** on an element or a component input. Attribute binding `[attr.name]` sets an **HTML attribute**, which you need when there's no matching property (such as `data-*` attributes). Event binding `(event)` listens to DOM events or component outputs. Interpolation `{{ }}` is a property binding to text: it converts the value to a string and Angular escapes it. Two-way binding `[(x)]` is sugar for `[x]` plus `(xChange)`.

**Full answer:**

```html
<!-- product-card.html -->
<article [class.sold-out]="soldOut()" [attr.data-sku]="product().sku">
  <img [src]="product().imageUrl" [alt]="product().name" />
  <h3>{{ product().name }}</h3>
  <p class="price">{{ product().price | currency: 'EUR' }}</p>
  <button type="button" [disabled]="soldOut()" (click)="addToCart()">Add to cart</button>
  <qc-qty-stepper [(qty)]="quantity" />
  <input type="text" aria-label="Gift message" (keydown.enter)="saveGiftMessage()" />
</article>
```

| Syntax | What Angular does | Example above |
|---|---|---|
| `[prop]="expr"` | Sets the DOM property or component input | `[src]`, `[disabled]` |
| `[attr.name]="expr"` | Calls `setAttribute`; `null` removes it | `[attr.data-sku]` |
| `[class.x]` / `[style.x]` | Toggles a class or sets one style | `[class.sold-out]` |
| `(event)="stmt"` | Adds a listener; `$event` is the payload | `(click)`, `(keydown.enter)` |
| `{{ expr }}` | Binds text; converts to string, escaped | product name |
| `[(x)]="sig"` | `[x]` in, `(xChange)` out | quantity stepper |

The key idea is that **attributes initialise, properties hold current state**. The `value` attribute of an input is its *starting* value; after Asha types, the `value` *property* changes and the attribute doesn't. Angular binds to properties by default because that's the live state.

Since v22 makes OnPush the default, template expressions run only when the component is checked, but they still run on every check. Keep them cheap: read signals and `computed` values, and don't call methods that filter 2,000 products. See [Chapter 2](#ng-templates).

**What great candidates add:**
- `(keydown.enter)` key filters, and that listeners in templates also trigger change detection in a zoneless app.
- Attribute binding to `null` or `undefined` **removes** the attribute, which is handy for optional ARIA attributes.
- Interpolation is safe text: `{{ '<b>hi</b>' }}` shows the tags literally. That's Angular's first XSS defence (Q18).

**Red flags:**
- Mixing syntaxes: `[src]="{{ url }}"` (a compile error).
- Saying property and attribute binding are the same thing.

**Follow-up:** *What's the difference between `disabled="false"` and `[disabled]="false"`?*

**Answer:** `disabled="false"` is a static HTML attribute, and for boolean attributes the mere *presence* of the attribute disables the button, whatever the text says. So the button is disabled. `[disabled]="false"` sets the `disabled` **property** to the boolean `false`, so the button is enabled. This is the classic property-vs-attribute trap.

**Follow-up:** *What does `[(qty)]="quantity"` compile to, when `quantity` is a signal?*

**Answer:** It binds `[qty]="quantity()"` into the child and listens to `(qtyChange)` to write back into the signal. Angular supports passing a `WritableSignal` straight into a two-way binding, so the parent's signal and the child's `model()` stay one source of truth. For it to work, the child must have an input `qty` and an output `qtyChange`, which `model()` creates for you.

**Follow-up:** *When must you use `[attr.x]` instead of `[x]`?*

**Answer:** When the element has no DOM property with that name. `data-*` attributes are the common case (they live under `dataset`, not as properties), along with some ARIA and SVG attributes. Angular gives a compile error like "Can't bind to 'x' since it isn't a known property" when you get it wrong, which is a feature. For ARIA in particular, recent versions have improved direct binding, so check the binding guide for your version, but `[attr.aria-*]` always works.

---

### Q4. Why does `@for` require `track`, and how does built-in control flow differ from `*ngIf` and `*ngFor`?

**Short answer:** `track` tells Angular how to identify each item so it can **reuse** the DOM for items that are still there and only create, move or remove what changed. Without good identity, every refresh destroys and re-creates rows, which loses images, focus, scroll position and input state. Built-in control flow (`@if`, `@for`, `@switch`) is part of the template language: no imports, better type narrowing, less runtime code. `*ngIf`, `*ngFor` and `*ngSwitch` have been deprecated since v20.

**Full answer:**

In month 3, a QuickCart category page showed 2,000 products. Every "Add to cart" made the store emit a **new array of new objects**. The old `*ngFor` had no `trackBy`, so it compared rows by object reference, found 2,000 "new" items, and rebuilt every row: images flickered and the scroll jumped. See [Chapter 2](#ng-templates).

```html
<!-- category-page.html -->
@if (products().length > 0) {
  @for (product of products(); track product.id; let i = $index) {
    <qc-product-card [product]="product" [position]="i + 1" />
  } @empty {
    <p>No products in this category yet.</p>
  }
} @else {
  <qc-skeleton-grid />
}

@switch (sort()) {
  @case ('price-asc') { <span>Lowest price first</span> }
  @case ('newest') { <span>Newest first</span> }
  @default { <span>Recommended</span> }
}
```

With `track product.id`, Angular keys each row by id. After "Add to cart", the ids are the same, so it reuses all 2,000 rows and just updates the bindings that changed. Contextual variables include `$index`, `$first`, `$last`, `$even`, `$odd` and `$count`, and `@empty` handles the empty case.

Making `track` **mandatory** was deliberate: `trackBy` was optional in `*ngFor`, and most teams forgot it until a performance bug like this one.

Here's what one "Add to cart" does to the 2,000 rows, with and without a stable key:

```mermaid
sequenceDiagram
  participant U as Shopper
  participant S as Cart store
  participant F as For block
  participant D as DOM
  U->>S: Add to cart
  S->>F: 2,000 new product objects
  alt track product.id
    F->>F: Same 2,000 ids, all matched
    F->>D: Reuse rows, update changed bindings
  else No trackBy, compared by reference
    F->>F: 2,000 unknown references
    F->>D: Destroy and re-create every row
    Note over D: Images flicker, scroll jumps
  end
```

**What great candidates add:**
- `@let` declares a read-only template variable, which helps both readability and type narrowing (Q13).
- The migration: `ng generate @angular/core:control-flow`.
- Angular warns in development when `track` keys are duplicated. Duplicate keys cause wrong DOM reuse.

**Red flags:**
- `track $index` everywhere "to make the error go away".
- Saying `*ngFor` was removed in v22. It's deprecated; plan the migration.

**Follow-up:** *When is `track $index` acceptable, and when is it wrong?*

**Answer:** It's fine for static lists that never reorder, insert or delete, like a fixed list of footer links. It's wrong for anything that changes order or has row state. If Riya deletes row 3 of a list tracked by index, every row after it is "the same row" with different data: an input Yash typed into stays at position 3 and now belongs to a different product, and focus lands on the wrong item.

**Follow-up:** *You track by the object itself (`track product`). Gopal's admin list polls the API every 10 seconds. What happens?*

**Answer:** Every poll returns brand-new objects, so no reference matches and Angular destroys and re-creates every row every 10 seconds, losing any expanded rows and selection. Track by a stable business key (`product.id`), or keep object identity stable in your store by merging updates instead of replacing objects.

**Follow-up:** *`@if` or `[hidden]`?*

**Answer:** `@if` removes the DOM and destroys the components inside, so their state is lost but nothing inside is checked while hidden. Use it for content that is hidden most of the time or is expensive. `[hidden]` keeps the DOM and the component state, so toggling is instant, but the hidden subtree is still change-detected, and a CSS rule that sets `display` can quietly override `hidden`. For a tab body the user flips back and forth with a half-filled form, `[hidden]` keeps their input. For a heavy chart nobody has opened yet, use `@if` or `@defer`.

---

### Q5. Compare `input()`, `output()` and `model()` with `@Input()` and `@Output()`.

**Short answer:** `input()` creates a read-only **signal** input, so you can derive from it with `computed` and react to it without `ngOnChanges`. `input.required()` makes the parent's binding mandatory at compile time. `output()` creates a lightweight event emitter. `model()` is a writable signal input with a matching `xChange` output, for two-way binding. The decorators still work, but signal APIs are the modern default, and migrations exist.

**Full answer:**

In month 3, Yash built a quantity stepper. It had an `@Input() qty`, a private `localQty` copy, an `ngOnChanges` to sync the copy, and an `@Output() qtyChange`. Under fast clicking, the copy and the parent's value drifted apart: two sources of truth. `model()` gives one.

```ts
// qty-stepper.ts
import { Component, computed, input, model, numberAttribute, output } from '@angular/core';

@Component({
  selector: 'qc-qty-stepper',
  template: `
    <button type="button" (click)="step(-1)" [disabled]="atMin()" aria-label="Decrease quantity">−</button>
    <output aria-live="polite">{{ qty() }}</output>
    <button type="button" (click)="step(1)" [disabled]="atMax()" aria-label="Increase quantity">+</button>
  `,
})
export class QtyStepper {
  readonly qty = model(1);
  readonly max = input(10, { transform: numberAttribute });
  readonly limitReached = output<number>();

  protected readonly atMin = computed(() => this.qty() <= 1);
  protected readonly atMax = computed(() => this.qty() >= this.max());

  protected step(delta: number): void {
    const next = this.qty() + delta;
    if (next > this.max()) {
      this.limitReached.emit(this.max());
      return;
    }
    this.qty.set(Math.max(1, next));
  }
}
```

The parent writes `<qc-qty-stepper [(qty)]="quantity" max="5" (limitReached)="showLimit($event)" />`. The `numberAttribute` transform turns the static string `"5"` into a number.

| | Decorators | Signal APIs |
|---|---|---|
| Input | `@Input() qty!: number` | `readonly qty = input<number>()` |
| Required | `@Input({ required: true })` | `input.required<Product>()` |
| React to change | `ngOnChanges`, setter | `computed`, `effect` |
| Output | `new EventEmitter<number>()` | `output<number>()` |
| Two-way | `@Input` + `@Output xChange` by hand | `model()` |

**What great candidates add:**
- Signal inputs make the component's data flow **visible**: every derived value is a `computed` you can read.
- Migrations: `ng generate @angular/core:signal-input-migration` and `@angular/core:output-migration`.
- `readonly` on inputs, outputs and models, `protected` on template-only members (the style guide's advice).

**Red flags:**
- Copying an input into a local field "so I can change it". That's the drift bug.
- Thinking `output()` returns an RxJS `Subject`.

**Follow-up:** *Can a child component set its own `input()`?*

**Answer:** No. `input()` returns an `InputSignal`, which has no `set`. Only the parent's binding changes it. If the child needs to edit the value and tell the parent, use `model()`. If the child needs a local, editable value that **resets** when the input changes (a draft quantity in a dialog), use `linkedSignal(() => this.qty())`.

**Follow-up:** *Yash reads a required input in the constructor and gets NG0950. Why?*

**Answer:** Inputs are set after the component is created, so in the constructor (and in field initializers) a required input has no value yet, and reading it throws "input is required but no value is available yet". Read it in a `computed`, an `effect`, the template, or `ngOnInit` or later. Creating a `computed` in a field initializer is fine; it's lazy and only reads the input when something reads the `computed`.

**Follow-up:** *Is `output()` an observable? How do you connect it to RxJS?*

**Answer:** No. It returns an `OutputEmitterRef` with `emit()`, and parents subscribe through template event binding. For interop, `@angular/core/rxjs-interop` provides `outputFromObservable()` (declare an output driven by an observable) and `outputToObservable()` (treat a component's output as an observable, handy in tests and in code that uses `ComponentRef`).

---

### Q6. When do you use content projection, and when `ngTemplateOutlet`?

**Short answer:** Content projection (`<ng-content>`) lets a parent pass ready-made markup into slots of a child, like a panel with a title slot and an actions slot. The parent **creates** that content, once. `ngTemplateOutlet` lets a child **render a template** the parent supplies, as many times as it wants, when it wants, with a context object, like a list that lets the parent decide how each row looks. Use projection for layout shells; use templates for repeated, conditional, lazy or context-aware rendering.

**Full answer:**

QuickCart Admin has a panel component used on 60 screens:

```html
<!-- panel.html -->
<section class="panel">
  <header><ng-content select="[panelTitle]"></ng-content></header>
  <ng-content></ng-content>
  <footer>
    <ng-content select="[panelActions]">No actions available</ng-content>
  </footer>
</section>
```

The parent writes `<qc-panel><h2 panelTitle>Refunds</h2> … </qc-panel>`. The text inside the last `<ng-content>` is **fallback content**, shown when nothing matches (supported since v18).

The Storefront's product list is different: the deals page wants a ranked row, the search page wants a compact row. The list owns the loop and the parent owns the row:

```ts
// product-list.ts
import { Component, TemplateRef, contentChild, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Product } from '../models/product';

@Component({
  selector: 'qc-product-list',
  imports: [NgTemplateOutlet],
  template: `
    @for (product of products(); track product.id) {
      <ng-container
        [ngTemplateOutlet]="rowTemplate() ?? defaultRow"
        [ngTemplateOutletContext]="{ $implicit: product, index: $index }"></ng-container>
    }
    <ng-template #defaultRow let-product>{{ product.name }}</ng-template>
  `,
})
export class ProductList {
  readonly products = input.required<Product[]>();
  protected readonly rowTemplate = contentChild(TemplateRef);
}
```

```html
<!-- deals-page.html -->
<qc-product-list [products]="deals()">
  <ng-template let-product let-i="index">
    <qc-deal-row [product]="product" [rank]="i + 1" />
  </ng-template>
</qc-product-list>
```

See [Chapter 2](#ng-templates).

The choice comes down to who creates the content, and how often and when it renders:

```mermaid
flowchart TB
  q1{"Must the child render it<br/>more than once, such as per row?"}
  q2{"Does it need data<br/>from the child?"}
  q3{"Should it be created lazily,<br/>only when shown?"}
  tpl["ng-template plus ngTemplateOutlet<br/>the child stamps it with a context"]
  proj["ng-content<br/>the parent creates it once"]
  q1 -->|"yes"| tpl
  q1 -->|"no"| q2
  q2 -->|"yes"| tpl
  q2 -->|"no"| q3
  q3 -->|"yes"| tpl
  q3 -->|"no"| proj
```

**What great candidates add:**
- Projected content belongs to the **parent's** view: it's created, change-detected and styled as part of the parent.
- `ngProjectAs` lets content match a slot selector it wouldn't otherwise match (handy when wrapping content in `<ng-container>`).
- This is the Angular version of React's "render props" pattern.

**Red flags:**
- Wrapping `<ng-content>` in `@if` and assuming the content isn't created.
- Not knowing that `let-x` reads the `$implicit` context value.

**Follow-up:** *The panel hides its actions slot with `@if (expanded())`. Why does the projected component's constructor still run when the panel is collapsed?*

**Answer:** Because the **parent** instantiates projected content as part of its own template, whether or not the child ever shows it. `@if` around `<ng-content>` only controls where it's *attached*. If the content should be created lazily, have the parent pass an `<ng-template>` and let the child render it with `ngTemplateOutlet` when needed. That's exactly what the CDK and Angular Material do for expansion panels with lazy content.

**Follow-up:** *Can you put `<ng-content>` inside `@for` to repeat projected content?*

**Answer:** No. Each piece of projected content is a single set of nodes and can only be in one place; you'd see it once. Repeating means rendering a template several times, so pass a template and use `ngTemplateOutlet` inside the loop.

**Follow-up:** *`let-product` is typed `any`. How do you type the template context?*

**Answer:** Put a tiny directive on the `<ng-template>`, for example `<ng-template qcRow let-product>`, whose class has a `static ngTemplateContextGuard(dir: QcRow, ctx: unknown): ctx is RowContext` method. The template type checker then knows `product` is a `Product`, and `strictTemplates` catches typos in the row template.

---

### Q7. How do lifecycle hooks work in a signals world?

**Short answer:** The hooks still exist and still work, but signals replace most of them. Derive values with `computed` instead of `ngOnChanges`. Use `effect` to sync to non-Angular APIs. Use signal queries (`viewChild()`, `contentChild()`) instead of waiting for `ngAfterViewInit`. Use `afterNextRender` for browser-only DOM work, because it never runs on the server. Use `DestroyRef` or `takeUntilDestroyed` for cleanup instead of `ngOnDestroy` plus a `Subject`.

**Full answer:**

| Classic hook | When it runs | Signals-era choice |
|---|---|---|
| constructor / field initializers | Creation, before inputs | `inject()`, create signals, `computed`, `effect` |
| `ngOnChanges` | Decorator inputs changed | `computed` or `effect` over signal inputs |
| `ngOnInit` | After first inputs | Still fine for one-off startup; often unneeded |
| `ngDoCheck` | Every check | Avoid |
| `ngAfterContentInit` | Projected content ready | `contentChild()` / `contentChildren()` signals |
| `ngAfterViewInit` | Own view ready | `viewChild()` signals; DOM work in `afterNextRender` |
| `ngAfterViewChecked` | After every check | `afterEveryRender` (rarely) |
| `ngOnDestroy` | Before removal | `DestroyRef.onDestroy`, `takeUntilDestroyed` |

```ts
// sticky-cart-bar.ts
import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal, viewChild } from '@angular/core';

@Component({
  selector: 'qc-sticky-cart-bar',
  host: { '[class.compact]': 'compact()' },
  template: `<div #bar class="bar">{{ count() }} items in your cart</div>`,
})
export class StickyCartBar {
  readonly count = input.required<number>();
  protected readonly compact = signal(false);
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // Browser only: never runs during SSR.
      const observer = new ResizeObserver((entries) => {
        this.compact.set((entries[0]?.contentRect.width ?? 0) < 360);
      });
      observer.observe(this.bar().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
```

Note the order: `inject()` and `afterNextRender` are called in the constructor (the **injection context**), the DOM is touched only after rendering, and cleanup is registered where the resource is created. See [Chapter 3](#ng-directives-pipes) and [Chapter 5](#ng-signals).

The same component's life in order, with the one step that never runs on the server:

```mermaid
stateDiagram-v2
  state "Inputs set" as InputsSet
  [*] --> Constructed: Angular creates the component
  Constructed --> InputsSet: parent bindings applied
  InputsSet --> Initialised: ngOnInit runs
  Initialised --> Rendered: first render
  Rendered --> Rendered: a read signal or input changes
  Rendered --> Destroyed: removed from the page
  Destroyed --> [*]
  note right of Constructed: inject and effects here, inputs not set yet
  note right of Rendered: afterNextRender runs, browser only
  note right of Destroyed: DestroyRef cleanup runs
```

**What great candidates add:**
- `afterNextRender` and `afterEveryRender` take phases (`earlyRead`, `write`, `mixedReadWrite`, `read`) so reads and writes batch and avoid layout thrashing.
- Effects are "the last API you reach for": they sync to the outside world; they don't move state around.
- Cleanup next to creation is easier to review than a far-away `ngOnDestroy`.

**Red flags:**
- Touching `document` or `window` in `ngOnInit` in an SSR app.
- Using `setTimeout` in `ngAfterViewInit` to "wait for the DOM".

**Follow-up:** *Why prefer `afterNextRender` over `ngAfterViewInit` for a chart library?*

**Answer:** `ngAfterViewInit` also runs during SSR, where there's no real DOM, so `new SomeChart(el)` crashes the server render. `afterNextRender` only runs in the browser, after the whole application has rendered, and with phases you can keep reads and writes separate. `ngAfterViewInit` is still fine for logic that doesn't touch browser APIs.

**Follow-up:** *`ngOnDestroy` or `DestroyRef`?*

**Answer:** Both work. `DestroyRef` is injectable, so it works in services, directives and plain functions called in the injection context, and several pieces of cleanup can register independently. `takeUntilDestroyed()` uses it under the hood. In a root service, `DestroyRef` fires when the application is destroyed, which matters in tests and micro-frontends.

**Follow-up:** *An `effect` that calls an analytics API runs once immediately, then on changes. Is that a problem?*

**Answer:** It's by design: an effect always runs at least once to discover which signals it reads. If you only want "on change", compare with the previous value yourself, or ask whether you need an effect at all. Often the analytics call belongs in the event handler that caused the change, which is easier to reason about than reacting to state.

---

## Directives, pipes and styling

### Q8. What kinds of directives are there, and when do you write each?

**Short answer:** Three kinds. **Components** are directives with a template. **Attribute directives** change the look or behaviour of an existing element (a zoom-on-hover effect, a tooltip). **Structural directives** add or remove DOM by rendering a template, written with `*` (a feature-flag directive). Since v15 you can also compose behaviour onto a component with `hostDirectives`.

**Full answer:**

In month 5, Yash wrote a "zoom on hover" directive that called `document.querySelector('.product-image')` and added event listeners it never removed. It zoomed the **first** image on the page, not the hovered one, leaked listeners on every navigation, and crashed the server render. See [Chapter 3](#ng-directives-pipes). The fix is an attribute directive that only touches its own host element through the `host` property:

```ts
// zoom-on-hover.ts
import { Directive, input, signal } from '@angular/core';

@Directive({
  selector: '[qcZoomOnHover]',
  host: {
    '(pointerenter)': 'zoomed.set(true)',
    '(pointerleave)': 'zoomed.set(false)',
    '[class.qc-zoomed]': 'zoomed()',
    '[style.--qc-zoom]': 'zoomScale()',
  },
})
export class ZoomOnHover {
  readonly zoomScale = input(1.5);
  protected readonly zoomed = signal(false);
}
```

Angular owns those listeners, so they're removed with the element, and nothing here touches `document`, so it's SSR-safe. A structural directive renders a template conditionally:

```ts
// if-feature.ts
import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { FeatureFlags } from '../core/feature-flags';

@Directive({ selector: '[qcIfFeature]' })
export class IfFeature {
  readonly qcIfFeature = input.required<string>();
  private readonly template = inject(TemplateRef);
  private readonly container = inject(ViewContainerRef);
  private readonly flags = inject(FeatureFlags);
  private hasView = false;

  constructor() {
    effect(() => {
      const show = this.flags.isOn(this.qcIfFeature());
      if (show && !this.hasView) {
        this.container.createEmbeddedView(this.template);
        this.hasView = true;
      } else if (!show && this.hasView) {
        this.container.clear();
        this.hasView = false;
      }
    });
  }
}
```

Here the effect is used properly: it syncs a signal to a non-signal API, the `ViewContainerRef`.

**What great candidates add:**
- Use the `host` property instead of `@HostBinding` and `@HostListener` (the style guide's recommendation).
- `Renderer2` for DOM changes you can't express as bindings, never `nativeElement.innerHTML`.
- With built-in control flow, you need far fewer custom structural directives than before.

**Red flags:**
- `document.querySelector` inside a directive.
- Thinking a component isn't a directive.

**Follow-up:** *What does `*qcIfFeature="'gift-wrap'"` desugar to?*

**Answer:** The `*` is shorthand. Angular wraps the element in an `<ng-template>` and moves the binding onto it: `<ng-template [qcIfFeature]="'gift-wrap'">` around the original element. The directive receives a `TemplateRef` for that template and a `ViewContainerRef` for where to stamp it. That's why only one `*` directive can sit on an element: there's only one wrapping template.

**Follow-up:** *When would you use `hostDirectives`?*

**Answer:** When you want to compose reusable behaviour onto a component without inheritance or wrapper elements. For example, QuickCart's design system adds a focus-ring directive and a tooltip directive to every button component through `hostDirectives`, and chooses explicitly which of their inputs and outputs the button exposes. Host directives must be standalone.

**Follow-up:** *Why is `ElementRef.nativeElement.style.transform = …` frowned on?*

**Answer:** It bypasses Angular's rendering abstraction, breaks if the code runs on the server, and is hard to test. A host binding like `[style.transform]` or a class toggle is declarative, SSR-safe and visible in the component definition. Reach for direct DOM access only for things bindings can't do (measuring, focusing, third-party widgets), and do it in `afterNextRender`.

---

### Q9. What is the difference between pure and impure pipes?

**Short answer:** A **pure** pipe (the default) re-runs only when its input values change: a new primitive value or a new object reference. Angular caches the last result per pipe usage. An **impure** pipe (`pure: false`) runs on **every** change detection pass of its component. Pure pipes are cheap and predictable; impure pipes are for rare cases like `AsyncPipe`, and are a classic performance trap.

**Full answer:**

In month 5, Yash's "discounted price" pipe was impure, because it read the active promotion from a service and he wanted it to "notice" promotion changes. On the 2,000-product category page it ran about **40,000 times a minute**. The fix is to make it pure and pass the discount in as an argument:

```ts
// discounted-price-pipe.ts
import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'discountedPrice' })
export class DiscountedPricePipe implements PipeTransform {
  transform(price: number, discountPercent: number | null | undefined): number {
    if (!discountPercent) {
      return price;
    }
    return Math.round(price * (100 - discountPercent)) / 100;
  }
}
```

```html
{{ product.price | discountedPrice: promo.activeDiscount() | currency: 'EUR' }}
```

Now the pipe only runs when the price or the discount actually changes. The promotion is a signal, so when it changes the template re-evaluates, the pipe sees a new argument, and it recomputes.

| | Pure | Impure |
|---|---|---|
| Runs when | An input or argument changes (by `===`) | Every check of the component |
| Caching | Last result per usage | None |
| Sees mutation inside an array | No | Yes |
| Typical use | Formatting, mapping | `AsyncPipe`, rare stateful cases |

What Angular decides for one pipe usage each time it checks the component:

```mermaid
flowchart TB
  cd["Angular checks the<br/>component's template"] --> pure{"Is the pipe pure?"}
  pure -->|"no, impure"| run["Run transform<br/>on every check"]
  pure -->|"yes"| changed{"Did the input or an argument<br/>change, by strict equality?"}
  changed -->|"yes"| recompute["Run transform<br/>and cache the result"]
  changed -->|"no"| cached["Return the cached result"]
  push["products.push keeps<br/>the same array reference"] -.->|"looks unchanged"| cached
```

**What great candidates add:**
- A pure pipe is a **memoised pure function** in the template; if it isn't a pure function, it shouldn't be a pure pipe.
- In a component that already uses signals, a `computed` often replaces a custom pipe, and it's easier to test.
- Locale-aware built-in pipes (`currency`, `date`, `number`) depend on `LOCALE_ID` ([Chapter 13](#ng-a11y-i18n)).

**Red flags:**
- Making a pipe impure to "fix" stale output caused by mutation.
- Injecting a service into a pure pipe and reading changing state from it.

**Follow-up:** *Your pure `sortByPrice` pipe stopped updating after Yash added a product with `products.push(newProduct)`. Why, and what's the fix?*

**Answer:** `push` mutates the same array, so the reference didn't change and the pure pipe returned its cached result. Don't make the pipe impure; stop mutating. Update immutably (`products.update((list) => [...list, newProduct])` with a signal) so the reference changes. Immutability is what makes pure pipes, OnPush and `computed` all work.

**Follow-up:** *Pipe, `computed`, or a method in the template?*

**Answer:** A **method** re-runs on every check, so only use it for trivial work. A **pipe** is best for reusable, presentation-level transforms used across many templates (currency, truncation). A **`computed`** is best for component-specific derived state, especially when it depends on several signals; it's memoised and testable without a template.

**Follow-up:** *`AsyncPipe` is impure. Is that a performance problem?*

**Answer:** No. It has to be impure because the value it shows changes without its input reference changing (the same observable emits new values). Its `transform` is cheap: it returns the latest value it has stored and calls `markForCheck` when a new value arrives. It also unsubscribes automatically when the view is destroyed, which is a big reason people liked it.

---

### Q10. How does view encapsulation work, and how do you style the host element?

**Short answer:** By default (`ViewEncapsulation.Emulated`), the compiler adds unique attributes to a component's elements and rewrites its CSS selectors to match only those attributes, so styles don't leak in or out. `ShadowDom` uses a real shadow root, and `None` makes styles global. `:host` styles the component's own element, `:host(.x)` styles it conditionally, and CSS custom properties are the clean way to theme across component boundaries.

**Full answer:**

```scss
/* product-card.scss */
:host {
  display: block; /* custom elements are inline by default */
  border-radius: var(--qc-radius-md);
  background: var(--qc-surface);
}

:host(.compact) .price {
  font-size: 0.875rem;
}

.price {
  color: var(--qc-price-colour);
}
```

Under **Emulated**, Angular gives the host element an attribute like `_nghost-…` and each element in the template an attribute like `_ngcontent-…`, and it rewrites `.price` to `.price[_ngcontent-…]`. So `.price` in the product card can't style a `.price` in the mini-cart, which is exactly what QuickCart needed once three teams were building components. See [Chapter 3](#ng-directives-pipes) and [Chapter 13](#ng-a11y-i18n).

| Mode | How | Leaks out? | Global styles get in? |
|---|---|---|---|
| `Emulated` (default) | Attribute rewriting | No | Yes |
| `ShadowDom` | Native shadow root | No | No, except inherited properties and custom properties |
| `None` | Plain global CSS | Yes | Yes |

Shreya's design tokens are CSS custom properties (`--qc-surface`, `--qc-radius-md`). Custom properties **inherit through** encapsulation, including shadow roots, which is why they're the right theming tool.

**What great candidates add:**
- Components are **inline** by default because they're unknown elements; `:host { display: block }` fixes most "zero height" bugs.
- `:host-context(.theme-dark)` styles a component based on an ancestor's class.
- Global styles (`styles.scss`) are still right for resets, typography and tokens.

**Red flags:**
- `ViewEncapsulation.None` on everything "because styles didn't apply".
- Reaching for `::ng-deep` as the first tool.

**Follow-up:** *Why don't the panel's styles apply to content projected into it?*

**Answer:** Projected elements belong to the **parent's** template, so they carry the parent's `_ngcontent` attribute, not the panel's. The panel's rewritten selectors don't match them. Options, in order of preference: style them in the parent; have the panel expose CSS custom properties the content can use; style only the slot wrapper in the panel; or, as a last resort, `:host ::ng-deep .x`.

**Follow-up:** *Is `::ng-deep` acceptable?*

**Answer:** It's deprecated but still supported, and it turns a scoped rule into a global one. If you must use it, always prefix it with `:host` so it only reaches into your own subtree, and leave a comment explaining why. It's acceptable for styling the internals of a third-party component you can't change; it's a smell anywhere else.

**Follow-up:** *Your design system uses `ShadowDom`. How do apps theme it?*

**Answer:** Through CSS custom properties, which inherit into shadow roots, and through `::part()` for parts the component deliberately exposes. Global class names can't reach inside a shadow root, which is the point. Document the tokens and parts as the component's styling API.

---

## Dependency injection

### Q11. How does dependency injection work in Angular, and what does `providedIn: 'root'` do?

**Short answer:** Instead of a class creating its dependencies with `new`, it asks for them with `inject()`, and an **injector** supplies an instance based on registered **providers**. `@Injectable({ providedIn: 'root' })` registers the service in the application's root injector: one shared instance, created lazily on first use, and tree-shaken away if nothing injects it. DI makes code swappable, configurable per environment, and testable.

**Full answer:**

In year 2, QuickCart's services created their own collaborators with `new` (`new PriceCalculator()`, `new CartApi()`) inside their constructors. Tests couldn't replace anything, and the EU and US builds needed different configuration. See [Chapter 4](#ng-di).

```ts
// app-config-token.ts
import { InjectionToken } from '@angular/core';

export interface AppConfig {
  readonly apiBaseUrl: string;
  readonly currency: 'EUR' | 'USD';
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');
```

```ts
// cart-store.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { APP_CONFIG } from './app-config-token';
import { CartLine } from '../models/cart';

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly lines = signal<readonly CartLine[]>([]);

  readonly count = computed(() => this.lines().reduce((sum, l) => sum + l.qty, 0));

  load(): void {
    this.http
      .get<CartLine[]>(`${this.config.apiBaseUrl}/cart`)
      .subscribe((lines) => this.lines.set(lines));
  }
}
```

In `app.config.ts`, the EU deployment provides `{ provide: APP_CONFIG, useValue: euConfig }`. In a test, you provide a fake value and `provideHttpClientTesting()`.

| Provider | Meaning | Example |
|---|---|---|
| `useClass` | Create this class instead | Swap a real payment client for a fake |
| `useValue` | Use this exact value | Config objects |
| `useFactory` | Call a function (it can `inject()`) | Choose a logger by environment |
| `useExisting` | Alias another token | Expose one service under two tokens |

**What great candidates add:**
- `inject()` only works in an **injection context**: constructors, field initializers, provider factories, and functional guards, resolvers and interceptors.
- `InjectionToken` for anything that isn't a class (config, feature flags, functions).
- Multi providers (`multi: true`) collect several values under one token, like interceptors used to.

**Red flags:**
- "DI is just singletons."
- Services that `new` their own collaborators.

**Follow-up:** *`inject()` or constructor injection?*

**Answer:** Same mechanism, same injector. `inject()` is the modern default because it works in functions (guards, interceptors, resolvers), works in field initializers so dependencies sit next to where they're used, and makes inheritance simpler (subclasses don't have to pass dependencies to `super`). There's a migration: `ng generate @angular/core:inject`.

**Follow-up:** *Yash calls `inject(CartStore)` inside a click handler and gets NG0203. Why?*

**Answer:** A click handler runs long after construction, outside any injection context, so there's no current injector to ask. Inject the dependency in a field initializer and use it in the handler. If you truly need to inject later, keep a reference to the `Injector` and use `runInInjectionContext(injector, () => inject(X))`, but that's rarely the right design.

**Follow-up:** *What's the difference between `providedIn: 'root'` and adding the class to the `providers` array in `app.config.ts`?*

**Answer:** Both give one app-wide instance. `providedIn: 'root'` is **tree-shakable**: if nothing injects the service, it's removed from the bundle. A provider listed in `app.config.ts` is always included. Use `providedIn: 'root'` for services, and `app.config.ts` for tokens, configuration and `provide*()` features.

---

### Q12. Explain hierarchical injectors using a real bug.

**Short answer:** Angular has a tree of injectors. **Element injectors** come from `providers` on components and directives, and follow the component tree. **Environment injectors** come from the root, from lazy routes with `providers`, and from the platform. A lookup walks up the element injectors first, then the environment injectors, and takes the **first** match. So listing a service in a component's `providers` gives that component (and its children) a **separate instance**.

**Full answer:**

**The QuickCart bug (year 2).** The header badge said "0 items" while the cart page listed 3. The cause: the cart page component had `providers: [CartService]` in its decorator, added by someone who thought that's how you "use" a service. The header injected the root instance; the cart page created its own private instance. Two carts, one customer. See [Chapter 4](#ng-di).

```mermaid
flowchart TB
  subgraph ENV["Environment injectors"]
    PLAT["Platform injector"]
    ROOT["Root injector<br/>CartService instance A"]
    LAZY["Checkout route injector<br/>route providers"]
  end
  subgraph ELEM["Element injectors, the component tree"]
    APP["App component"]
    HEADER["Header badge<br/>asks for CartService, gets A"]
    CART["Cart page<br/>lists CartService in providers<br/>creates instance B"]
    LINE["Cart line<br/>asks for CartService, gets B"]
  end
  APP --> HEADER
  APP --> CART --> LINE
  ROOT --> PLAT
  LAZY --> ROOT
  HEADER -.->|"no provider on the way up"| ROOT
  LINE -.->|"nearest provider wins"| CART
```

The lookup for `inject(CartService)` in the cart line goes: its own element injector, then its parents' element injectors up to the root component, and only then the environment injectors (route injector, root, platform). If nothing is found, you get NG0201 ("No provider found"). The first match wins, so the cart page's provider shadowed the root one.

The fix was one line: delete `providers: [CartService]` from the cart page. `@Injectable({ providedIn: 'root' })` already made it a singleton.

**What great candidates add:**
- `viewProviders` are visible to the component's own view but **not** to projected content.
- Lazy routes with `providers` get their own **environment injector**, so a service listed there is a separate instance for that route subtree.
- Resolution options: `inject(X, { optional: true })`, `self`, `skipSelf` and `host` change where the lookup starts and stops.

**Red flags:**
- "Every service is a singleton."
- Listing services in `providers` "to make them available" without knowing that creates new instances.

**Follow-up:** *When is a per-component instance exactly what you want?*

**Answer:** When state should live and die with one piece of UI. QuickCart Admin's data table provides a `TableState` service (sort, filters, selection) in the table component's `providers`, so two tables on one screen don't share a selection, and the state is destroyed with the table. A multi-step checkout wizard is another: its draft state belongs to that wizard instance.

**Follow-up:** *You removed the component provider, but checkout pages still show a different cart count. Where else would you look?*

**Answer:** At **route** providers. If the lazy checkout routes list `CartService` in their `providers`, they get their own environment injector with a second instance. Also check for an old NgModule that provides it and is imported by a lazy route, and for a micro-frontend that bootstraps its own app (and therefore its own root injector). A quick diagnosis: log an instance id in the service constructor and count how many times it runs. Angular DevTools also shows the injector tree.

**Follow-up:** *Give a real use of `skipSelf`.*

**Answer:** A nested-menu or nested-form-group directive that needs its **parent** of the same type: `inject(MenuGroup, { skipSelf: true, optional: true })` skips the element's own provider and finds the enclosing group, or `null` at the top level. Without `skipSelf`, it would inject itself.

---

## TypeScript for Angular

### Q13. Which TypeScript features matter most in Angular code?

**Short answer:** Strict mode (including `strictTemplates`) so `undefined` and typos are compile errors; interfaces and types for API shapes; generics for reusable code like `Page<T>` and `Signal<T>`; utility types (`Partial`, `Pick`, `Omit`, `Readonly`, `Record`); and **discriminated unions**, which model UI states that templates can narrow with `@switch`. Remember that types disappear at runtime, so data from the network still needs validation.

**Full answer:**

In launch month, Tarun's prototype ran with strict mode off. The API sometimes omitted `price`, the type said `price: any`, and 300 products showed "NaN". With strict mode and honest types, that's a compile error at the point where the template formats the price. See [Chapter 1](#ng-mental-model).

```ts
// models/product.ts
export interface Product {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly price: number;
  readonly compareAtPrice?: number;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly nextCursor: string | null;
}

export type ProductPatch = Partial<Pick<Product, 'name' | 'price'>>;

export type LoadState<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly data: T }
  | { readonly kind: 'error'; readonly message: string };
```

The template narrows the union:

```html
<!-- category-page.html -->
@let state = productsState();
@switch (state.kind) {
  @case ('loading') { <qc-skeleton-grid /> }
  @case ('loaded') {
    @for (product of state.data.items; track product.id) {
      <qc-product-card [product]="product" />
    }
  }
  @case ('error') { <qc-error-banner [message]="state.message" /> }
}
```

Inside `@case ('loaded')`, the template type checker knows `state` has `data`; inside `@case ('error')`, it knows `state` has `message`. Reaching for `state.data` in the error case is a compile error. A loading flag, a data field and an error field as three separate properties allow impossible combinations ("loading **and** error"); a union makes them unrepresentable.

The two models side by side:

```mermaid
flowchart LR
  subgraph flags["Three separate fields"]
    f1["loading flag<br/>optional data<br/>optional error"] --> f2["The type allows impossible mixes<br/>such as loading and error at once"]
  end
  subgraph union["Discriminated union"]
    k{"state.kind"} -->|"loading"| u1["Skeleton grid"]
    k -->|"loaded"| u2["state.data is typed<br/>and only exists here"]
    k -->|"error"| u3["state.message is typed<br/>and only exists here"]
  end
```

The CLI's new-project `tsconfig.json` turns on `strict` plus Angular's `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers`. Keep them on.

**What great candidates add:**
- An exhaustiveness check in TypeScript code: a `default` branch that assigns the value to `never`. Recent Angular versions also offer an exhaustiveness check for `@switch`; check the control flow guide for your version.
- `readonly` arrays and properties make accidental mutation (Q9) a compile error.
- `satisfies` checks an object against a type without widening it, which is handy for route and config objects.

**Red flags:**
- `any` to silence errors, or `!` (non-null assertion) sprinkled everywhere.
- Believing `http.get<Product>()` checks the response shape.

**Follow-up:** *`any` vs `unknown`?*

**Answer:** `any` turns type checking off for that value and everything it touches, and it spreads. `unknown` means "I don't know yet": you must narrow it (with `typeof`, a type guard or a schema) before using it. Use `unknown` for anything from outside your code (JSON, `catch` variables, `postMessage`), then validate.

**Follow-up:** *Why use `@let state = productsState()` instead of `@switch (productsState().kind)`?*

**Answer:** Calling `productsState()` is a function call, and TypeScript doesn't narrow the result of one call based on another call: each call could, in principle, return something different. Assigning the value to a `@let` (or an `as` alias) gives the type checker a single stable reference to narrow. It's also more readable.

**Follow-up:** *Types vanish at runtime. How do you protect the app from an API that changes shape?*

**Answer:** Validate at the boundary. Parse responses with a schema library such as Zod; `httpResource` accepts a `parse` option for exactly this. On a validation failure, log it with the request's correlation ID so the API team can trace it, and show an error state instead of rendering "NaN". Contract tests between Vivek's .NET API and the frontend catch it even earlier. See [Chapter 9](#ng-http).

---

## Routing, forms and HTTP

### Q14. How does routing work, and how do you lazy-load routes?

**Short answer:** You declare an array of `Routes` that map URL paths to components, register them with `provideRouter(routes)`, and render the matched component in a `<router-outlet>`. Navigation happens through `routerLink` or the `Router` service. Lazy loading uses `loadComponent` (one component) or `loadChildren` (a set of child routes) with a dynamic `import()`, so the code is split into a separate chunk and downloaded only when the route is first visited.

**Full answer:**

In year 2, QuickCart's main bundle was 4.8 MB because Admin and Storefront shipped as one app with everything loaded eagerly. Splitting them into separate apps and lazy-loading every feature route was the biggest single win. See [Chapter 7](#ng-routing).

```ts
// app.routes.ts
import { Routes } from '@angular/router';
import { isSignedIn } from './core/auth-guards';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./home/home').then((m) => m.Home) },
  {
    path: 'p/:slug',
    loadComponent: () => import('./product/product-page').then((m) => m.ProductPage),
  },
  { path: 'cart', loadComponent: () => import('./cart/cart-page').then((m) => m.CartPage) },
  {
    path: 'account',
    canMatch: [isSignedIn],
    loadChildren: () => import('./account/account.routes'),
  },
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
```

`account.routes.ts` must `export default` its routes array for that `loadChildren` form to work. With `withComponentInputBinding()` in `provideRouter`, the `:slug` parameter flows straight into `readonly slug = input.required<string>()` on the product page, with no `ActivatedRoute` plumbing.

Here's what happens the first time a shopper opens `/account`:

```mermaid
sequenceDiagram
  participant U as Shopper
  participant R as Router
  participant G as isSignedIn guard
  participant B as Browser
  participant O as router-outlet
  U->>R: Navigate to /account
  R->>R: Match routes in order, first match wins
  R->>G: canMatch
  alt Signed in
    G-->>R: true
    R->>B: Dynamic import of account.routes
    B-->>R: Account chunk downloaded, only now
    R->>O: Render the matched child component
  else Not signed in
    G-->>R: false
    R->>R: Try the next routes, the wildcard matches
    R->>O: Render NotFound, the account chunk never loads
  end
```

**What great candidates add:**
- Routes match **in order**, first match wins, and the `**` wildcard goes last.
- Route-level `providers` create an environment injector for that subtree (Q12).
- Preloading (`withPreloading(...)`) downloads lazy chunks in the background after the first page is interactive. Use it on fast networks; think twice for Asha's metered mobile data.

**Red flags:**
- Thinking lazy loading or a guard is a security boundary.
- Putting the wildcard route first.

**Follow-up:** *Why does `{ path: '', redirectTo: 'home' }` throw or loop, and what fixes it?*

**Answer:** An empty path is a **prefix** of every URL, so with the default `pathMatch: 'prefix'` it would match everything. Angular requires `pathMatch: 'full'` on an empty-path redirect, meaning "only when the whole remaining URL is empty".

**Follow-up:** *Lazy route or `@defer`?*

**Answer:** Lazy routes split code by **URL**: the chunk loads when the user navigates there. `@defer` splits code **within a page**: the reviews widget loads when it scrolls into view, the chat when the user interacts. QuickCart uses both: lazy routes for whole features, `@defer` for heavy below-the-fold parts of the product page. See [Chapter 7](#ng-routing) and Tier 2 Q32.

**Follow-up:** *A shopper typed `/admin/refunds` and the UI rendered, although the API refused the data. What went wrong, and what's the real fix?*

**Answer:** Two things. The admin routes lived in the Storefront app, and there was no `canMatch` guard, so the route matched and the chunk loaded. The fix is to split Admin into its own app and add `canMatch` guards for UX. But the **real** security boundary is the API, which did its job: Vivek's endpoints checked the role and returned 403. Anything shipped to the browser can be read; a guard decides what to show, not what's protected.

---

### Q15. Template-driven or reactive forms?

**Short answer:** Template-driven forms (`FormsModule`, `ngModel`) build the form model from the template; they're quick for small, simple forms but less explicit and harder to test. Reactive forms (`ReactiveFormsModule`, `FormGroup`, `FormControl`) build a **typed** model in TypeScript; they're explicit, synchronous and testable, and suit big or dynamic forms. In v22 there's a third option, **Signal Forms**, which is stable and covered in Tier 2 Q29.

**Full answer:**

QuickCart's newsletter box is two lines of template-driven form:

```ts
// newsletter.ts
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'qc-newsletter',
  imports: [FormsModule],
  template: `
    <form #f="ngForm" (ngSubmit)="subscribe(f.value.email)">
      <label for="nl-email">Email</label>
      <input id="nl-email" name="email" type="email" ngModel required email />
      <button type="submit" [disabled]="f.invalid">Subscribe</button>
    </form>
  `,
})
export class Newsletter {
  protected subscribe(email: string): void {
    // call the API
  }
}
```

The 60-field EU seller onboarding form in year 3 was a different animal: nested addresses, a VAT number, bank details and an async "store name taken" check. That's a reactive form:

```ts
// seller-onboarding.ts (excerpt)
private readonly fb = inject(NonNullableFormBuilder);

protected readonly form = this.fb.group({
  storeName: ['', [Validators.required, Validators.maxLength(60)]],
  email: ['', [Validators.required, Validators.email]],
  vatNumber: [''],
});
```

`form.value.storeName` is typed `string | undefined` and `form.getRawValue().storeName` is `string`, so a bug like "price sent as the string '1,299.00'" shows up at compile time. See [Chapter 8](#ng-forms).

| | Template-driven | Reactive |
|---|---|---|
| Model lives in | The template (directives) | TypeScript |
| Typing | Weak (`f.value` is `any`) | Strong (typed forms) |
| Timing | Controls created asynchronously | Synchronous, available immediately |
| Dynamic fields | Awkward | `FormArray`, add and remove controls |
| Testing | Needs the DOM | Test the model without a template |
| Best for | Small, static forms | Large, dynamic, validated forms |

**What great candidates add:**
- Typed reactive forms have existed since v14; `NonNullableFormBuilder` makes `reset()` go back to the initial value instead of `null`.
- Validation messages belong in a reusable component, not repeated per field.
- The server validates again, always.

**Red flags:**
- Mixing `ngModel` and `formControlName` on the same input.
- "Reactive forms because they're reactive", with no reason.

**Follow-up:** *What's the difference between `form.value` and `form.getRawValue()`?*

**Answer:** `value` **excludes disabled controls**; `getRawValue()` includes them. If Radhika's product form disables the SKU field after creation and you send `form.value` to the API, the SKU silently disappears from the payload. That's also why `value`'s type marks every field as possibly `undefined`.

**Follow-up:** *Yash reads `f.controls['email']` in `ngAfterViewInit` of a template-driven form and gets `undefined`. Why?*

**Answer:** Template-driven forms register their controls **asynchronously**, after the directives initialise, so they aren't there on the first pass. It's a classic source of timing bugs and one reason reactive forms (synchronous) are preferred for anything non-trivial.

**Follow-up:** *Which would you pick for a brand-new 60-field form in v22?*

**Answer:** Signal Forms or reactive forms. Signal Forms are stable in v22, fit a signal-first codebase naturally, and model the form as a signal. Reactive forms remain fully supported and are the safe choice in a codebase that already uses them, or where the team knows them well. Template-driven isn't the right tool for 60 fields. The comparison is Tier 2 Q29.

---

### Q16. How does `HttpClient` work, and what do you need to know about its observables?

**Short answer:** `HttpClient` methods return **cold** observables: nothing is sent until you subscribe, each subscription sends a **new** request, and the observable emits once and completes. Unsubscribing before the response aborts the request. Errors arrive as `HttpErrorResponse`. Register it with `provideHttpClient()`; in v22 the fetch-based backend is the default.

**Full answer:**

```ts
// catalog-api.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Page, Product } from '../models/product';

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);

  getCategory(slug: string, page = 1): Observable<Page<Product>> {
    const params = new HttpParams().set('page', page);
    return this.http.get<Page<Product>>(`/api/categories/${slug}/products`, { params });
  }
}
```

Calling `getCategory('headphones')` does **nothing** yet; it returns a description of a request. The request starts on `subscribe` (or when `AsyncPipe` or `toSignal` subscribes). That laziness is what lets operators like `switchMap` cancel stale requests (Tier 2 Q22).

| Situation | What you see |
|---|---|
| 2xx response | One `next` with the typed body, then `complete` |
| 4xx or 5xx | `error` with `HttpErrorResponse` and its `status` |
| Network down, CORS failure | `error` with `status` 0 |
| Unsubscribe before the response | The request is aborted |

For **reads** inside components, modern code often uses `httpResource()` instead, which gives you `value()`, `isLoading()` and `error()` as signals (Tier 2 Q26). For **mutations** (POST, PUT, DELETE), use `HttpClient` and think about double submits. See [Chapter 9](#ng-http).

**What great candidates add:**
- `HttpParams` and `HttpHeaders` are **immutable**: `set` returns a new object.
- Functional interceptors (`withInterceptors`) add auth headers, correlation IDs and retries in one place.
- The fetch backend can't report upload progress events; `withXhr()` keeps the XHR backend where you need them (shape only; check the HTTP guide).

**Red flags:**
- Nested subscribes.
- Assuming `get<Product>()` validates the response.

**Follow-up:** *The product page fires the same GET twice. What's the usual cause?*

**Answer:** Two subscriptions to the same cold observable: two `AsyncPipe`s on `product$` in the template, or a manual `subscribe` plus an `AsyncPipe`. Each subscription is a new request. Fixes: subscribe once (use `@let product = product$ | async` or `toSignal`), switch to `httpResource`, or share the result with `shareReplay({ bufferSize: 1, refCount: true })` when sharing is really what you want.

**Follow-up:** *Do you need to unsubscribe from `HttpClient` calls?*

**Answer:** Not to prevent a leak: the observable completes after one response, and the subscription closes itself. But unsubscribing when the component is destroyed still matters, because it **aborts** a slow request, so the callback doesn't run against a dead component and the browser stops downloading. `takeUntilDestroyed()`, `AsyncPipe`, `toSignal` and `httpResource` all handle it.

**Follow-up:** *How would you retry a failed GET on Asha's flaky network?*

**Answer:** `retry({ count: 2, delay: (_, attempt) => timer(attempt * 500) })` with backoff, only for idempotent reads and only for network errors and 5xx responses, never for 4xx. Never blindly retry a POST that charges money; that needs an idempotency key on the server, which is Pallavi's rule. The full pattern, with jitter and interceptors, is in [Chapter 9](#ng-http) and on the [retries and backoff](#sd-resilience) page.

---

## Under the hood, and security

### Q17. What are AOT compilation and Ivy, and why do they matter?

**Short answer:** **AOT** (ahead-of-time) compilation turns your templates into JavaScript at build time, so the browser never parses templates and the compiler isn't shipped. **Ivy**, the default compiler and runtime since v9, compiles each component into plain functions that create and update the DOM directly, with no virtual DOM. Together they give smaller bundles, faster startup, template type checking at build time, and better security.

**Full answer:**

```mermaid
flowchart LR
  subgraph BUILD["At build time"]
    SRC["TypeScript and templates"]
    NGC["Angular compiler<br/>type-checks templates"]
    JS["JavaScript with<br/>render instructions"]
    ESB["esbuild bundling<br/>and tree-shaking"]
  end
  subgraph BROWSER["In the browser"]
    RUN["Angular runtime<br/>runs the instructions"]
  end
  SRC --> NGC --> JS --> ESB --> RUN
```

The compiler turns each template into a function with a **create** pass (build the DOM once) and an **update** pass (refresh only the bindings). Simplified, and not exactly what any given version emits:

```ts
// What the compiler produces for <h3>{{ product().name }}</h3>, roughly
function ProductCard_Template(rf: number, ctx: ProductCard): void {
  if (rf & 1) {
    ɵɵelementStart(0, 'h3');
    ɵɵtext(1);
    ɵɵelementEnd();
  }
  if (rf & 2) {
    ɵɵadvance(1);
    ɵɵtextInterpolate(ctx.product().name);
  }
}
```

Three properties matter in interviews:
1. **Tree-shaking.** Templates call only the instructions they use, so unused framework features drop out of the bundle.
2. **Locality.** Each component compiles using only its own metadata and the public metadata of what it imports, which makes builds incremental and libraries portable.
3. **Build-time checking.** With `strictTemplates`, `{{ product().nmae }}` is a compile error, not a blank in production.

In Riya's first month, moving from the old webpack builder to the esbuild and Vite based application builder cut QuickCart's 4-minute builds dramatically. That's the **build tool**, separate from the compiler, and interviewers like it when you keep the two apart. See [Chapter 1](#ng-mental-model).

**What great candidates add:**
- Libraries are published in **partial** compilation mode and finished by a linker in the app's build, so a library doesn't have to be rebuilt for every Angular patch.
- The compiler also powers the language service in your editor.
- Ivy replaced the older View Engine, which is gone.

**Red flags:**
- "Angular uses a virtual DOM."
- Confusing AOT (template compilation) with minification or bundling.

**Follow-up:** *Why is AOT better for security?*

**Answer:** Templates are compiled from your source at build time, so there's no runtime template compiler that could be tricked into compiling attacker-supplied template text. That eliminates a whole class of template injection. Angular's guidance is never to build template source from user input, and AOT makes that the natural default.

**Follow-up:** *Give an error that AOT with `strictTemplates` catches and a loose build would miss.*

**Answer:** Passing a `string` to an input typed `number` (`[max]="'5'"`), a typo in a property name, calling a method that doesn't exist, reading `.data` on a union member that doesn't have it (Q13), or using a component in a template without importing it. All of these would otherwise fail silently or at runtime.

**Follow-up:** *If there's no virtual DOM, how does Angular know what to update?*

**Answer:** The update pass compares each binding's new value with the value it stored last time and only touches the DOM where they differ. With signals, Angular also knows **which views** read a changed signal, so it can skip checking views that didn't. That's the basis of OnPush-by-default and zoneless change detection ([Chapter 11](#ng-change-detection)).

---

### Q18. What does Angular do for security, and where do you still have to be careful?

**Short answer:** Angular treats all values as untrusted by default. Interpolation is **escaped**, so text can't become HTML. Bindings into dangerous places (`[innerHTML]`, URLs like `[href]`, resource URLs like an iframe's `[src]`) are **sanitised** or rejected. You can opt out with `DomSanitizer.bypassSecurityTrust…()`, which is the most dangerous API in the framework. You still have to be careful with direct DOM access, third-party libraries, server-side validation, CSRF, and headers like CSP.

**Full answer:**

In month 5, a seller's product description was bound with `bypassSecurityTrustHtml` "because the formatting was being stripped". One seller's description carried a `<script>` and an `onerror` handler. Angular had been protecting QuickCart; the bypass turned the protection off for content controlled by **strangers**. See [Chapter 3](#ng-directives-pipes) and [Chapter 9](#ng-http).

```html
<!-- product-description.html -->
<!-- Safe: text, auto-escaped -->
<p>{{ seller().tagline }}</p>

<!-- Sanitised: scripts and event handlers stripped -->
<div class="description" [innerHTML]="product().descriptionHtml"></div>

<!-- Sanitised URL: a javascript: URL gets an unsafe: prefix -->
<a [href]="seller().website" rel="noopener">Visit store</a>
```

```ts
// DON'T: this switches the sanitiser off for seller-controlled HTML
protected readonly description = computed(() =>
  this.sanitizer.bypassSecurityTrustHtml(this.product().descriptionHtml),
);
```

| Context | Example binding | What Angular does |
|---|---|---|
| HTML | `[innerHTML]` | Sanitises: keeps safe tags, strips scripts and handlers |
| URL | `[href]`, `[src]` on an image | Sanitises unsafe schemes like `javascript:` |
| Resource URL | iframe `[src]`, script `[src]` | Throws unless the value is explicitly trusted |
| Text | `{{ }}` | Escapes |

The fix was to delete the bypass, sanitise seller HTML on the **server** to an allow-list, and let Angular's sanitiser act as the second layer. In development, Angular logs a warning when sanitising strips content, which is how the team noticed what "formatting" was being removed.

**What great candidates add:**
- Defence in depth: server-side validation and sanitisation, a Content Security Policy, and Trusted Types, which Angular supports ([Chapter 9](#ng-http)).
- Angular **can't** protect `nativeElement.innerHTML = x`, `Renderer2.setProperty(el, 'innerHTML', x)`, or a third-party library that writes HTML itself.
- `HttpClient` has built-in XSRF support: it reads a token cookie and sends it as a header on mutating requests to same-origin URLs.

**Red flags:**
- `bypassSecurityTrustHtml` to "fix" stripped formatting.
- "Angular prevents XSS, so we don't need CSP."
- Storing long-lived tokens in `localStorage` without discussing the XSS risk.

**Follow-up:** *Is `bypassSecurityTrust…` ever acceptable?*

**Answer:** Rarely, and only for values **your own code fully controls**, such as an embed URL built from a constant base and a validated video ID, or HTML produced by your own trusted pipeline and already sanitised on the server. Never for user or seller content. Wrap it in one small, reviewed helper so it's greppable, rather than scattering it across components.

**Follow-up:** *Does Angular protect you from CSRF?*

**Answer:** It helps, but the server must cooperate. `HttpClient` reads the `XSRF-TOKEN` cookie and sends it as the `X-XSRF-TOKEN` header on mutating requests to relative URLs; the server must issue the cookie and check that the header matches. Change names with `withXsrfConfiguration`. Same-site cookies add another layer. QuickCart Admin uses cookie auth through a BFF, so this matters; see [Chapter 9](#ng-http) and the [gateways and BFF](#services-gateways) page.

**Follow-up:** *Angular sanitises `[innerHTML]`. Why do you still need a Content Security Policy?*

**Answer:** Because the sanitiser only covers bindings Angular controls. A vulnerable third-party script, a direct DOM write, or a compromised dependency can still inject code. A strict CSP limits where scripts can come from and blocks inline scripts, so even a successful injection can't easily run. Trusted Types go further by making the browser refuse raw strings at dangerous DOM sinks. Layers, not a single wall.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Default change detection strategy in v22? | OnPush; the old behaviour is `ChangeDetectionStrategy.Eager` |
| Do you still write `standalone: true`? | No, it's the default since v19 |
| Are `*ngIf` and `*ngFor` removed? | Deprecated since v20; migrate to `@if` and `@for` |
| What does `track` do? | Gives each row an identity so DOM is reused |
| Can a child write to an `input()`? | No; use `model()` or `linkedSignal` |
| Where do browser-only DOM calls go? | `afterNextRender` |
| What does `providedIn: 'root'` give you? | One lazy, tree-shakable app-wide instance |
| Why did the badge show 0? | A component-level provider created a second `CartService` |
| What does `{{ }}` do with HTML? | Escapes it |
| Is a route guard a security boundary? | No; the API is |
| Is zone.js in a new v22 app? | No; zoneless is the default since v21 |
| What error means "inject outside an injection context"? | NG0203 |

## Sources

- angular.dev, *Components*, *Templates* (control flow, bindings, `@let`), *Signals*, *Dependency injection*, *Routing*, *Forms*, *HTTP client* and *Security* guides: https://angular.dev
- angular.dev, *Signals* guide: https://angular.dev/guide/signals
- angular.dev, *Angular coding style guide*: https://angular.dev/style-guide
- angular.dev, *Ahead-of-time (AOT) compilation* and *Template type checking* (tools section): https://angular.dev
- angular.dev, *Version compatibility* and *Releases* (support policy): https://angular.dev
- Angular blog (release announcements for v20, v21 and v22): https://blog.angular.dev
- TypeScript Handbook (narrowing, generics, utility types): https://www.typescriptlang.org/docs/
- MDN Web Docs, *HTML attribute reference* and *Content Security Policy*: https://developer.mozilla.org
- OWASP, *Cross Site Scripting Prevention Cheat Sheet*: https://cheatsheetseries.owasp.org

**Next:** [Interview bank · Tier 2, signals, RxJS, forms and performance](#ng-interview-tier2) (Q19–Q40).
