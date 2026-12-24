---
title: Interview bank · Tier 1, core Angular and TypeScript
track: Angular
date: 2026-12-01
summary: Eighteen core Angular and TypeScript interview questions, from standalone components and control flow to dependency injection, routing, forms, the compiler and security, each with a short answer, a full QuickCart answer, red flags and realistic follow-ups.
---

"Why does a list in Angular need `track`?" - "Because without it, there's an error." That's true. But the interviewer writes nothing down, and waits. After these 18 questions, you can give a short answer in 20 seconds. And you still have something to say when somebody asks "why?".

## Learning objectives

After reading this page, you'll be able to:

- Explain what Angular is and when to choose it
- Describe components, templates, directives and pipes in plain words
- Explain how dependency injection finds a service
- Answer questions on routing, forms, HTTP and security

## In short

This is part 1 of the Angular interview bank: **Q1–Q18, core Angular and TypeScript**. Every Angular interview starts with these questions. Your answers decide if the interviewer trusts the rest of your answers.

Each question gives you:

- a short answer that you can say in 20 seconds;
- a full answer based on QuickCart's real frontend;
- what great candidates add;
- the red flags (bad signs) that interviewers listen for;
- the follow-up questions that they will ask next.

> **Aha!** "Core" does not mean "easy". A senior interviewer can spend 15 minutes on "why does `@for` need `track`?". They want to know if you understand identity, DOM reuse and change detection, or only the syntax.

## How to use this bank

Two people can know the same facts and still get different scores. The difference is in how they answer.

### How answers are scored

Interviewers at this level rarely check if you can repeat a definition. They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first and only go deeper when asked. |
| **Mechanism** | You can say *how* Angular does it underneath: the compiler, the injector, the change detector. |
| **Modern vs legacy** | You answer in Angular 22 terms (standalone, signals, built-in control flow, `inject()`), and you know what the old way was and why it changed. |
| **Trade-offs and failure modes** | You say when you would not use it, and what breaks if you get it wrong. |
| **Real-world proof** | You can point at a real bug or design decision, not just the docs. |

"OnPush is the default in v22," says a candidate. That's clear and correct.

"And what stopped working in your app because of it?" asks the interviewer.

The candidate has the first line of the table. The question asks for the last two.

### The answer framework

Use the same five steps for almost every question.

```mermaid
flowchart TB
  C["1 · Clarify<br/>What exactly is being asked? Which Angular version?"]
  M["2 · Mechanism<br/>What Angular does underneath, step by step"]
  L["3 · Modern vs legacy<br/>The v22 way, the old way, why it changed"]
  T["4 · Trade-offs and failure modes<br/>When not to use it, what breaks"]
  P["5 · Proof<br/>A real bug, decision or number from your work"]
  C --> M --> L --> T --> P
```

In this bank, "proof" means QuickCart: its public **Storefront** and its internal **Admin** app. The whole story is in [The QuickCart frontend story](#ng-story). The one-page syntax reminder is the [Modern Angular cheat sheet](#ng-cheatsheet).

### The four pages of the bank

"I'm going for architect, so I'll start with Tier 3," says a candidate.

"And if they begin with `track`?" asks a friend.

They often do. So start here, also when you've used Angular for years.

| Page | Questions | What it tests |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Core Angular and TypeScript every Angular developer should own |
| [Tier 2](#ng-interview-tier2) | Q19–Q40 | Signals, RxJS, forms and performance, where things go wrong |
| [Tier 3](#ng-interview-tier3) | Q41 onward | Principal and architect: design, scale, migration and leadership |
| [Practical](#ng-interview-practical) | Exercises | Live coding, debugging sessions and frontend system design |

> **Try this yourself:** hide the full answer and read only the question. Answer out loud with a timer running. Aim for 20 seconds on the short answer and 2–3 minutes on the full one. Then answer each follow-up **before** you read its answer. Follow-ups often decide the result of an interview.

---

## Angular in one breath

### Q1. What is Angular, and when would you choose it over React or Vue?

> **The idea:** Angular is a full toolkit, not just a way to draw screens. It suits long-lived apps with many developers who benefit from one way of working.

**Short answer:** Angular is a complete TypeScript framework from Google, with clear rules on how to build. It gives you:

- components with templates compiled before the app runs;
- a signal-based reactive core and dependency injection;
- its own router, forms, HTTP client, SSR, i18n (translation) and testing tools, all released and upgraded together.

Choose it for apps that live a long time and have many developers, who benefit from one way of working. Skip it for a tiny static site, or when your team already works deeply with other tools.

**Full answer:**

In QuickCart's launch month, Meera (the CTO) asked two questions about the frontend. "What does it cost us?" And "What happens at 3 a.m. in year 4, when the person who chose the libraries has left?" The second question is the real reason for Angular.

1. **Everything included, versioned together.** Router, forms, HTTP, animations, SSR, i18n and the CLI are released together. One `ng update` moves them all. With a library-first setup, you choose and upgrade a dozen separate packages yourself.
2. **Structure for many teams.** Dependency injection, a style guide, CLI code generators and strict template type checking make nine teams' code look like one team's code. QuickCart's backend is ASP.NET Core. So .NET developers like Amit know DI, classes and TypeScript from day one.
3. **A modern reactive core.** Signals update only what changed. New apps are zoneless by default since v21. In v22 **OnPush is the default** change detection strategy. The idea that "Angular re-checks everything on every click" is out of date.
4. **Rendering options.** SSR, prerendering, hydration (incremental hydration is on by default in v22) and `@defer` for lazy parts of a page. This is important for the Storefront, which needs good search ranking (SEO).
5. **A predictable lifecycle.** From v22, Angular releases one major version every 12 months. Each major gets 12 months of active support and then 12 months of LTS (long-term support).

| | Angular | React | Vue |
|---|---|---|---|
| What it is | Full framework | UI library plus an ecosystem you assemble | Progressive framework with official router and state |
| Language | TypeScript first | JavaScript or TypeScript | JavaScript or TypeScript |
| Reactivity | Signals plus RxJS interop | Re-render plus hooks | Proxies and refs |
| DI | Built in, hierarchical | Context, no real DI | provide/inject |
| Forms, router, HTTP | First party | Community choices | Router first party, rest community |

**When not to choose it:**

- a mostly static marketing page (a static site generator sends less code);
- a team of React experts with an existing React design system;
- a tiny widget inside other people's pages, where every kilobyte matters.

**What great candidates add:**
- They talk about **modern** Angular (standalone, signals, built-in control flow, zoneless), not Angular from 2018.
- They describe the choice as **team cost and cost over the app's life**, not raw speed. All three frameworks are fast enough for almost everything.
- They mention upgrades: `ng update` with automatic migrations.

**Red flags:**
- Mixing up Angular and **AngularJS** (the 1.x framework; its support ended on 31 December 2021).
- "Angular is MVC" or "Angular is slow because of dirty checking", with no mention of signals or zoneless.
- Loyal-fan answers ("React is better") with no context.

**Follow-up:** *Isn't Angular too heavy for a mobile-first storefront, like Radha's budget Android phone on patchy data?*

**Answer:** Angular has a real base size. But Radha pays for the JavaScript needed for the **first view**. These things make it smaller:

- standalone components drop unused code well (tree-shaking);
- zoneless removes zone.js;
- lazy routes and `@defer` keep code out of the first bundle;
- SSR with incremental hydration shows content before most JavaScript runs.

Set size budgets in the CLI. Measure LCP and INP (page speed numbers) on a real cheap device. If the numbers are bad, the cause is almost always your code and images, not the framework. See [Chapter 12](#ng-ssr).

**Follow-up:** *What actually changed between AngularJS and Angular?*

**Answer:** Angular (2 and later) was a complete rewrite:

- TypeScript instead of plain JavaScript;
- components instead of controllers and `$scope`;
- a compiler instead of reading templates at runtime;
- hierarchical (tree-shaped) DI.

You cannot upgrade AngularJS in place; you have to migrate. Anyone who still runs AngularJS runs software with no support.

**Follow-up:** *How do you keep a large Angular app current?*

**Answer:** Upgrade one major at a time with `ng update`, which runs automatic code changes. Plan one upgrade every year, because majors are now yearly. Never let an app lose support: v20 left LTS on 28 November 2026.

Keep few dependencies, because third-party libraries usually block an upgrade. NorthStar's Angular 8 portal in [Chapter 17](#ng-migration) is the warning example.

---

### Q2. Standalone components vs NgModules: what changed, and how does an app start without an `AppModule`?

> **The idea:** The question is who says what a template may use. A standalone component lists it itself, instead of a module doing it from another file.

**Short answer:** With NgModules, a template could use whatever its module imported. So you had to read the modules to know what a template could use. A standalone component lists its own dependencies in `imports`.

Standalone is the default since v19, so you no longer write `standalone: true`. Apps start with `bootstrapApplication(App, appConfig)`. Providers for the whole app are in `app.config.ts` as `provide*()` functions.

**Full answer:**

On Pooja's first day, Amit's prototype had one very large `AppModule` and a `SharedModule` with 140 declarations. A teammate's template failed with "pipe could not be found". The pipe existed.

But it was declared in a module that the failing component's module did not import. Pooja spent the morning following module imports. This is the usual cost of NgModules. See [Chapter 1](#ng-mental-model).

A standalone component **has its own compile rules**. It says itself what it needs:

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

The app starts from a component and a config, not from a module:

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

Each `provide*()` function replaces a module that you used to import (`RouterModule.forRoot`, `HttpClientModule`). Code for a feature that you do not call never ships.

**What great candidates add:**
- Standalone makes **lazy loading** one component very easy (`loadComponent`), with no wrapper module.
- Dependencies are clear and **easy to search**: delete the import and the compiler tells you who used it.
- There is a migration: `ng generate @angular/core:standalone` (check `ng generate @angular/core:` for the current list of migrations).

**Red flags:**
- Writing `standalone: true` everywhere in v22 code (it does no harm but is old style; it is the default since v19).
- Believing standalone means "no DI" or "no shared code". You still share components; you just import them where you use them.

**Follow-up:** *Can standalone components and NgModules live in the same app?*

**Answer:** Yes, in both directions. A standalone component can put an NgModule in its `imports` (common with older libraries). An NgModule can import a standalone component (in `imports`, not `declarations`). For a module that only registers providers, use `importProvidersFrom(SomeModule)` in `app.config.ts`. NorthStar's old portal and QuickCart Admin lived together like this during the migration.

**Follow-up:** *Are NgModules deprecated?*

**Answer:** No. They are still supported and many libraries still use them. They are just not the recommended way for new code. Say "legacy but supported", not "removed".

**Follow-up:** *How would you load runtime configuration, such as the API base URL, before the app starts?*

**Answer:** There are two common ways:

- Fetch `config.json` in `main.ts` before you call `bootstrapApplication`, and provide the result as a value.
- Register `provideAppInitializer(() => inject(ConfigLoader).load())`. It blocks the app start until the returned promise or observable finishes.

In both cases, keep it fast, because nothing appears until it finishes. Decide what happens if the file fails to load. This is how QuickCart stopped building once per environment in [Chapter 16](#ng-azure-deploy).

---

## Templates and components

### Q3. Explain property, attribute and event binding, and interpolation.

> **The idea:** A binding connects your data to the page. Know which direction the value goes, and whether you set a property or an HTML attribute.

**Short answer:**

- Property binding `[prop]` sets a **DOM property** on an element, or a component input.
- Attribute binding `[attr.name]` sets an **HTML attribute**. You need it when there is no matching property (such as `data-*`).
- Event binding `(event)` listens to DOM events or component outputs.
- Interpolation `{{ }}` binds text: it turns the value into a string, and Angular escapes it (makes it safe).
- Two-way binding `[(x)]` is a short form for `[x]` plus `(xChange)`.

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

The key idea: **attributes set the start value, properties hold the current value**. The `value` attribute of an input is its *first* value. After Radha types, the `value` *property* changes and the attribute does not. Angular binds to properties by default, because they hold the live state.

Since v22 makes OnPush the default, Angular runs template expressions only when it checks the component. But they still run on every check. Keep them cheap: read signals and `computed` values. Do not call methods that filter 2,000 products. See [Chapter 2](#ng-templates).

**What great candidates add:**
- `(keydown.enter)` key filters. Also, listeners in templates start change detection in a zoneless app.
- An attribute bound to `null` or `undefined` is **removed**. This is useful for optional ARIA (accessibility) attributes.
- Interpolation is safe text: `{{ '<b>hi</b>' }}` shows the tags as text. This is Angular's first defence against XSS (script injection, Q18).

**Red flags:**
- Mixing the two styles: `[src]="{{ url }}"` (a compile error).
- Saying property and attribute binding are the same thing.

**Follow-up:** *What's the difference between `disabled="false"` and `[disabled]="false"`?*

**Answer:** `disabled="false"` is a fixed HTML attribute. For yes/no attributes, the attribute being *there* disables the button, whatever the text says. So the button is disabled. `[disabled]="false"` sets the `disabled` **property** to the boolean `false`, so the button is enabled. This is the classic property-versus-attribute trap.

**Follow-up:** *What does `[(qty)]="quantity"` compile to, when `quantity` is a signal?*

**Answer:** It binds `[qty]="quantity()"` into the child. It also listens to `(qtyChange)` and writes the value back into the signal. Angular lets you pass a `WritableSignal` straight into a two-way binding.

So the parent's signal and the child's `model()` stay one single source of truth. For this, the child needs an input `qty` and an output `qtyChange`. `model()` creates both for you.

**Follow-up:** *When must you use `[attr.x]` instead of `[x]`?*

**Answer:** Use it when the element has no DOM property with that name. `data-*` attributes are the common case (they are under `dataset`, not properties), and some ARIA and SVG attributes. Angular gives a compile error such as "Can't bind to 'x' since it isn't a known property" when you get it wrong.

That is helpful. For ARIA, recent versions have better direct binding, so check the binding guide for your version. `[attr.aria-*]` always works.

---

### Q4. Why does `@for` require `track`, and how does built-in control flow differ from `*ngIf` and `*ngFor`?

> **The idea:** When a list changes, Angular must know which row is which. A stable identity lets it keep the rows that did not really change.

**Short answer:** `track` tells Angular how to identify each item. Then it can **reuse** the DOM for items that are still there, and only create, move or remove what changed. Without a good identity, every refresh destroys and creates rows again. Then you lose images, focus, scroll position and typed input.

Built-in control flow (`@if`, `@for`, `@switch`) is part of the template language. It needs no imports, checks types better and needs less runtime code. `*ngIf`, `*ngFor` and `*ngSwitch` are deprecated since v20.

**Full answer:**

In month 3, a QuickCart category page showed 2,000 products. Every "Add to cart" made the store send a **new array of new objects**. The old `*ngFor` had no `trackBy`.

So it compared rows by object reference (is it the same object?). It found 2,000 "new" items and built every row again. Images flickered and the scroll jumped. See [Chapter 2](#ng-templates).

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

With `track product.id`, Angular knows each row by its id. After "Add to cart", the ids are the same. So it reuses all 2,000 rows and updates only the changed bindings. Extra variables are `$index`, `$first`, `$last`, `$even`, `$odd` and `$count`. `@empty` handles an empty list.

Angular made `track` **required** on purpose. `trackBy` was optional in `*ngFor`, and most teams forgot it until a speed bug like this one.

This is what one "Add to cart" does to the 2,000 rows, with and without a stable key:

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
- `@let` declares a read-only template variable. It helps readability and type narrowing (Q13).
- The migration: `ng generate @angular/core:control-flow`.
- Angular warns in development when `track` keys are duplicated. Duplicate keys cause wrong DOM reuse.

**Red flags:**
- `track $index` everywhere "to make the error go away".
- Saying `*ngFor` was removed in v22. It's deprecated; plan the migration.

**Follow-up:** *When is `track $index` acceptable, and when is it wrong?*

**Answer:** It is fine for fixed lists that never reorder, add or delete, such as a fixed list of footer links. It is wrong for anything that changes order or has state in a row.

If Pooja deletes row 3 of a list tracked by index, every row after it is "the same row" with different data. An input that Rohan typed into stays at position 3 and now belongs to a different product. Focus goes to the wrong item.

**Follow-up:** *You track by the object itself (`track product`). Pankaj's admin list polls the API every 10 seconds. What happens?*

**Answer:** Every poll (repeated request) returns new objects. No reference matches. So Angular destroys and creates every row every 10 seconds, and loses open rows and selection. Track by a stable business key (`product.id`). Or keep the same objects in your store by merging updates instead of replacing them.

**Follow-up:** *`@if` or `[hidden]`?*

**Answer:** `@if` removes the DOM and destroys the components inside. So their state is lost, but nothing inside is checked while hidden. Use it for content that is mostly hidden or is expensive.

`[hidden]` keeps the DOM and component state, so switching is instant. But Angular still checks the hidden part, and a CSS rule that sets `display` can override `hidden` without you noticing. For example, Divya fills in half of a product form, opens another tab on that page and comes back. With `[hidden]`, her text is still there.

For a heavy chart that nobody has opened yet, use `@if` or `@defer`.

---

### Q5. Compare `input()`, `output()` and `model()` with `@Input()` and `@Output()`.

> **The idea:** Data goes into a child through inputs and events come out through outputs. The signal versions let you calculate from inputs directly.

**Short answer:** `input()` creates a read-only **signal** input. You can build values from it with `computed` and react to it without `ngOnChanges`. `input.required()` makes the compiler require the parent to pass it.

`output()` creates a small event emitter. `model()` is a writable signal input with a matching `xChange` output, for two-way binding. The decorators still work, but signal APIs are the modern default, and migrations exist.

**Full answer:**

In month 3, Rohan built a quantity stepper (plus and minus buttons). It had an `@Input() qty`, a private `localQty` copy, an `ngOnChanges` to update the copy, and an `@Output() qtyChange`. With fast clicks, the copy and the parent's value became different: two sources of truth. `model()` gives only one.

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

The parent writes `<qc-qty-stepper [(qty)]="quantity" max="5" (limitReached)="showLimit($event)" />`. The `numberAttribute` transform turns the text `"5"` into a number.

| | Decorators | Signal APIs |
|---|---|---|
| Input | `@Input() qty!: number` | `readonly qty = input<number>()` |
| Required | `@Input({ required: true })` | `input.required<Product>()` |
| React to change | `ngOnChanges`, setter | `computed`, `effect` |
| Output | `new EventEmitter<number>()` | `output<number>()` |
| Two-way | `@Input` + `@Output xChange` by hand | `model()` |

**What great candidates add:**
- Signal inputs make the component's data flow **easy to see**: every derived value is a `computed` that you can read.
- Migrations: `ng generate @angular/core:signal-input-migration` and `@angular/core:output-migration`.
- `readonly` on inputs, outputs and models, and `protected` on members that only the template uses (the style guide's advice).

**Red flags:**
- Copying an input into a local field "so I can change it". That is the bug where the two values drift apart.
- Thinking `output()` returns an RxJS `Subject`.

**Follow-up:** *Can a child component set its own `input()`?*

**Answer:** No. `input()` returns an `InputSignal`, which has no `set`. Only the parent's binding changes it.

If the child needs to change the value and tell the parent, use `model()`. If the child needs a local value that it can edit, and that **resets** when the input changes (a draft quantity in a dialog), use `linkedSignal(() => this.qty())`.

**Follow-up:** *Rohan reads a required input in the constructor and gets NG0950. Why?*

**Answer:** Angular sets inputs after it creates the component. So in the constructor (and in field initializers) a required input has no value yet. Reading it throws "input is required but no value is available yet".

Read it in a `computed`, an `effect`, the template, or `ngOnInit` or later. It is fine to create a `computed` in a field initializer. It is lazy: it reads the input only when something reads the `computed`.

**Follow-up:** *Is `output()` an observable? How do you connect it to RxJS?*

**Answer:** No. It returns an `OutputEmitterRef` with `emit()`. Parents subscribe with template event binding. To work with RxJS, `@angular/core/rxjs-interop` gives two functions. `outputFromObservable()` declares an output fed by an observable. `outputToObservable()` treats a component's output as an observable, useful in tests and in code that uses `ComponentRef`.

---

### Q6. When do you use content projection, and when `ngTemplateOutlet`?

> **The idea:** Both let a parent supply content to a child. The difference is who decides when and how often that content is drawn.

**Short answer:** Content projection (`<ng-content>`) lets a parent put ready-made HTML into slots (places) in a child. An example is a panel with a title slot and a buttons slot. The parent **creates** that content, once. `ngTemplateOutlet` lets a child **draw a template** that the parent gives. It can draw it as many times as it wants, when it wants, with a context object. An example is a list where the parent decides how each row looks. Use projection for page layout. Use templates for repeated, conditional, lazy or data-aware drawing.

**Full answer:**

QuickCart Admin has a panel component that 60 screens use:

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

The parent writes `<qc-panel><h2 panelTitle>Refunds</h2> … </qc-panel>`. The text inside the last `<ng-content>` is **fallback content**. Angular shows it when nothing matches (supported since v18).

The Storefront's product list is different. The deals page wants a ranked row, and the search page wants a small row. The list owns the loop, and the parent owns the row:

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

The choice depends on who creates the content, and how often and when it is drawn:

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
- Projected content belongs to the **parent's** view. The parent creates it, checks it for changes and styles it.
- `ngProjectAs` lets content match a slot selector that it would not match alone (useful when you wrap content in `<ng-container>`).
- This is Angular's version of React's "render props" pattern.

**Red flags:**
- Wrapping `<ng-content>` in `@if` and assuming the content isn't created.
- Not knowing that `let-x` reads the `$implicit` context value.

**Follow-up:** *The panel hides its actions slot with `@if (expanded())`. Why does the projected component's constructor still run when the panel is collapsed?*

**Answer:** The **parent** creates projected content as part of its own template, even if the child never shows it. `@if` around `<ng-content>` only controls where it is *attached*. To create content only when needed, the parent passes an `<ng-template>`. The child draws it with `ngTemplateOutlet` when needed. The CDK and Angular Material do exactly this for expansion panels with lazy content.

**Follow-up:** *Can you put `<ng-content>` inside `@for` to repeat projected content?*

**Answer:** No. Each piece of projected content is one set of nodes and can be in only one place, so you would see it once. To repeat, you draw a template several times. So pass a template and use `ngTemplateOutlet` inside the loop.

**Follow-up:** *`let-product` is typed `any`. How do you type the template context?*

**Answer:** Put a small directive on the `<ng-template>`, for example `<ng-template qcRow let-product>`. Its class has a `static ngTemplateContextGuard(dir: QcRow, ctx: unknown): ctx is RowContext` method. Then the template type checker knows that `product` is a `Product`, and `strictTemplates` finds typos in the row template.

---

### Q7. How do lifecycle hooks work in a signals world?

> **The idea:** Lifecycle hooks are moments in a component's life. With signals, many jobs no longer need a hook, because values update themselves.

**Short answer:** The hooks still exist and work, but signals replace most of them:

- Build values with `computed` instead of `ngOnChanges`.
- Use `effect` to update things outside Angular.
- Use signal queries (`viewChild()`, `contentChild()`) instead of waiting for `ngAfterViewInit`.
- Use `afterNextRender` for DOM work that only the browser can do; it never runs on the server.
- Use `DestroyRef` or `takeUntilDestroyed` for cleanup, not `ngOnDestroy` plus a `Subject`.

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

Note the order. `inject()` and `afterNextRender` are called in the constructor (the **injection context**, the time when `inject()` works). The DOM is changed only after drawing. Cleanup is registered where the resource is created. See [Chapter 3](#ng-directives-pipes) and [Chapter 5](#ng-signals).

This is the same component's life in order, with the one step that never runs on the server:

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
- `afterNextRender` and `afterEveryRender` take phases (`earlyRead`, `write`, `mixedReadWrite`, `read`). So Angular groups reads and writes and avoids extra layout work.
- Effects are "the last API you reach for". They update the outside world; they do not move state around.
- Cleanup next to creation is easier to review than a far-away `ngOnDestroy`.

**Red flags:**
- Touching `document` or `window` in `ngOnInit` in an SSR app.
- Using `setTimeout` in `ngAfterViewInit` to "wait for the DOM".

**Follow-up:** *Why prefer `afterNextRender` over `ngAfterViewInit` for a chart library?*

**Answer:** `ngAfterViewInit` also runs during SSR, where there is no real DOM. So `new SomeChart(el)` crashes the server render. `afterNextRender` runs only in the browser, after the whole app has drawn. With phases you can keep reads and writes separate. `ngAfterViewInit` is still fine for code that does not use browser APIs.

**Follow-up:** *`ngOnDestroy` or `DestroyRef`?*

**Answer:** Both work. `DestroyRef` can be injected, so it works in services, directives and plain functions called in the injection context. Several cleanup tasks can register separately. `takeUntilDestroyed()` uses it inside. In a root service, `DestroyRef` fires when the app is destroyed. This matters in tests and micro-frontends.

**Follow-up:** *An `effect` that calls an analytics API runs once immediately, then on changes. Is that a problem?*

**Answer:** That is how it is designed: an effect always runs at least once, to find which signals it reads. If you only want "on change", compare with the old value yourself. Or ask if you need an effect at all.

Often the analytics call belongs in the event handler that caused the change. That is easier to understand than reacting to state.

---

## Directives, pipes and styling

### Q8. What kinds of directives are there, and when do you write each?

> **The idea:** A directive adds behaviour to the screen. The three kinds differ in whether they bring a template, change an element or add and remove parts.

**Short answer:** There are three kinds:

- **Components** are directives with a template.
- **Attribute directives** change the look or behaviour of an element (a zoom on hover, a tooltip).
- **Structural directives** add or remove DOM by drawing a template. You write them with `*` (a feature-flag directive).

Since v15 you can also add behaviour to a component with `hostDirectives`.

**Full answer:**

In month 5, Rohan wrote a "zoom on hover" directive. It called `document.querySelector('.product-image')` and added event listeners that it never removed. So it zoomed the **first** image on the page, not the one under the mouse.

It leaked listeners on every page change and crashed the server render. See [Chapter 3](#ng-directives-pipes). The fix is an attribute directive that only touches its own host element through the `host` property:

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

Angular owns those listeners, so it removes them with the element. Nothing touches `document`, so it is safe for SSR. A structural directive draws a template when a condition is true:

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

Here the effect is used correctly: it sends a signal value to a non-signal API, the `ViewContainerRef`.

**What great candidates add:**
- Use the `host` property instead of `@HostBinding` and `@HostListener` (the style guide's advice).
- Use `Renderer2` for DOM changes that bindings cannot express. Never use `nativeElement.innerHTML`.
- With built-in control flow, you need far fewer custom structural directives than before.

**Red flags:**
- `document.querySelector` inside a directive.
- Thinking a component isn't a directive.

**Follow-up:** *What does `*qcIfFeature="'gift-wrap'"` desugar to?*

**Answer:** The `*` is a short form. Angular wraps the element in an `<ng-template>` and moves the binding onto it: `<ng-template [qcIfFeature]="'gift-wrap'">` around the original element. The directive gets a `TemplateRef` for that template and a `ViewContainerRef` for where to draw it. That is why only one `*` directive can be on an element: there is only one wrapper template.

**Follow-up:** *When would you use `hostDirectives`?*

**Answer:** Use it to add reusable behaviour to a component without inheritance or extra wrapper elements. For example, QuickCart's design system adds a focus-ring directive and a tooltip directive to every button through `hostDirectives`. It chooses which of their inputs and outputs the button shows. Host directives must be standalone.

**Follow-up:** *Why is `ElementRef.nativeElement.style.transform = …` frowned on?*

**Answer:** It goes around Angular's rendering layer. It breaks if the code runs on the server, and it is hard to test. A host binding such as `[style.transform]`, or a class switch, is declarative, safe for SSR and visible in the component.

Touch the DOM directly only for things that bindings cannot do (measuring, focus, third-party widgets), and do it in `afterNextRender`.

---

### Q9. What is the difference between pure and impure pipes?

> **The idea:** A pipe changes how a value looks. The key difference is how often Angular runs it again.

**Short answer:** A **pure** pipe (the default) runs again only when its input values change: a new simple value or a new object reference. Angular keeps the last result for each place where the pipe is used.

An **impure** pipe (`pure: false`) runs on **every** change detection pass of its component. Pure pipes are cheap and predictable. Impure pipes are for rare cases such as `AsyncPipe`, and often cause slow pages.

**Full answer:**

In month 5, Rohan's "discounted price" pipe was impure. It read the current promotion from a service, and he wanted it to "notice" changes. On the 2,000-product page it ran about **40,000 times a minute**. The fix is to make it pure and pass the discount as an argument:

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

Now the pipe runs only when the price or the discount really changes. The promotion is a signal. When it changes, Angular reads the template again, the pipe gets a new argument and it calculates again.

| | Pure | Impure |
|---|---|---|
| Runs when | An input or argument changes (by `===`) | Every check of the component |
| Caching | Last result per usage | None |
| Sees mutation inside an array | No | Yes |
| Typical use | Formatting, mapping | `AsyncPipe`, rare stateful cases |

This is what Angular decides for one use of a pipe each time it checks the component:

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
- A pure pipe is a **memoised pure function** in the template (it remembers its result). If it is not a pure function, it should not be a pure pipe.
- In a component that already uses signals, a `computed` often replaces a custom pipe, and it is easier to test.
- Built-in pipes for local formats (`currency`, `date`, `number`) depend on `LOCALE_ID` ([Chapter 13](#ng-a11y-i18n)).

**Red flags:**
- Making a pipe impure to "fix" old output that was caused by changing data in place.
- Injecting a service into a pure pipe and reading changing state from it.

**Follow-up:** *Your pure `sortByPrice` pipe stopped updating after Rohan added a product with `products.push(newProduct)`. Why, and what's the fix?*

**Answer:** `push` changes the same array, so the reference is the same and the pure pipe returns its saved result. Do not make the pipe impure; stop changing data in place. Make a new array (`products.update((list) => [...list, newProduct])` with a signal), so the reference changes.

This habit (immutability) is what makes pure pipes, OnPush and `computed` work.

**Follow-up:** *Pipe, `computed`, or a method in the template?*

**Answer:**

- A **method** runs again on every check, so use it only for very small work.
- A **pipe** is best for reusable display changes used in many templates (currency, shortening text).
- A **`computed`** is best for derived state of one component, especially from several signals. It remembers its result and you can test it without a template.

**Follow-up:** *`AsyncPipe` is impure. Is that a performance problem?*

**Answer:** No. It must be impure, because its value changes while its input reference stays the same (the same observable sends new values). Its `transform` is cheap: it returns the latest saved value and calls `markForCheck` when a new value arrives.

It also unsubscribes automatically when the view is destroyed. This is a big reason people liked it.

---

### Q10. How does view encapsulation work, and how do you style the host element?

> **The idea:** Each component's styles should stay inside that component. Angular does this for you, and `:host` styles the component's own element.

**Short answer:** By default (`ViewEncapsulation.Emulated`), the compiler adds unique attributes to a component's elements. It rewrites the CSS selectors to match only those attributes. So styles do not leak in or out.

`ShadowDom` uses a real shadow root (a closed part of the page). `None` makes styles global. `:host` styles the component's own element, and `:host(.x)` styles it under a condition.

CSS custom properties (CSS variables) are the clean way to set themes across components.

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

With **Emulated**, Angular gives the host element an attribute such as `_nghost-…`, and each element in the template an attribute such as `_ngcontent-…`. It rewrites `.price` to `.price[_ngcontent-…]`. So `.price` in the product card cannot style a `.price` in the mini-cart.

QuickCart needed exactly this when three teams built components. See [Chapter 3](#ng-directives-pipes) and [Chapter 13](#ng-a11y-i18n).

| Mode | How | Leaks out? | Global styles get in? |
|---|---|---|---|
| `Emulated` (default) | Attribute rewriting | No | Yes |
| `ShadowDom` | Native shadow root | No | No, except inherited properties and custom properties |
| `None` | Plain global CSS | Yes | Yes |

Simran's design tokens (named design values) are CSS custom properties (`--qc-surface`, `--qc-radius-md`). Custom properties **pass down through** encapsulation, also into shadow roots. That is why they are the right tool for themes.

**What great candidates add:**
- Components are **inline** by default, because browsers do not know their tags. `:host { display: block }` fixes most "zero height" bugs.
- `:host-context(.theme-dark)` styles a component based on a parent's class.
- Global styles (`styles.scss`) are still right for resets, fonts and tokens.

**Red flags:**
- `ViewEncapsulation.None` on everything "because styles didn't apply".
- Reaching for `::ng-deep` as the first tool.

**Follow-up:** *Why don't the panel's styles apply to content projected into it?*

**Answer:** Projected elements belong to the **parent's** template, so they have the parent's `_ngcontent` attribute, not the panel's. The panel's rewritten selectors do not match them. Your options, best first:

- style them in the parent;
- the panel offers CSS custom properties that the content can use;
- the panel styles only the slot wrapper;
- as a last choice, `:host ::ng-deep .x`.

**Follow-up:** *Is `::ng-deep` acceptable?*

**Answer:** It is deprecated but still supported. It turns a scoped rule into a global one. If you must use it, always put `:host` in front, so it only reaches your own part of the page, and add a comment that says why.

It is acceptable for styling the inside of a third-party component that you cannot change. Anywhere else it is a bad sign.

**Follow-up:** *Your design system uses `ShadowDom`. How do apps theme it?*

**Answer:** Through CSS custom properties, which pass into shadow roots, and through `::part()` for parts that the component shows on purpose. Global class names cannot reach inside a shadow root, and that is the point. Document the tokens and parts as the component's styling API.

---

## Dependency injection

### Q11. How does dependency injection work in Angular, and what does `providedIn: 'root'` do?

> **The idea:** A class asks for what it needs instead of creating it. That makes the parts easy to swap, especially in tests.

**Short answer:** A class does not create its own dependencies with `new`. It asks for them with `inject()`, and an **injector** gives an instance based on registered **providers** (recipes). `@Injectable({ providedIn: 'root' })` registers the service in the app's root injector.

There is one shared instance, created at first use. It is removed from the bundle if nothing injects it (tree-shaking). DI makes code easy to swap, configure for each environment, and test.

"So DI means one object for everybody," says the candidate.

"And in a test?" asks the interviewer. "Do you want the real payment client there?"

No. The test hands over a fake one, and the class that asked for it doesn't notice.

**Full answer:**

In year 2, QuickCart's services created their own helpers with `new` (`new PriceCalculator()`, `new CartApi()`) in their constructors. Tests could not replace anything, and the EU and US builds needed different config. See [Chapter 4](#ng-di).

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
- `inject()` works only in an **injection context**: constructors, field initializers, provider factories, and functional guards, resolvers and interceptors.
- `InjectionToken` (a key for DI) for anything that is not a class (config, feature flags, functions).
- Multi providers (`multi: true`) collect several values under one token, as interceptors used to.

**Red flags:**
- "DI is just singletons."
- Services that `new` their own collaborators.

**Follow-up:** *`inject()` or constructor injection?*

**Answer:** It is the same system and the same injector. `inject()` is the modern default because:

- it works in functions (guards, interceptors, resolvers);
- it works in field initializers, so dependencies sit next to where they are used;
- inheritance is simpler (subclasses do not pass dependencies to `super`).

There is a migration: `ng generate @angular/core:inject`.

**Follow-up:** *Rohan calls `inject(CartStore)` inside a click handler and gets NG0203. Why?*

**Answer:** A click handler runs long after the object is built, outside any injection context. So there is no current injector to ask. Inject the dependency in a field initializer and use it in the handler.

If you really must inject later, keep the `Injector` and use `runInInjectionContext(injector, () => inject(X))`. But this is rarely the right design.

**Follow-up:** *What's the difference between `providedIn: 'root'` and adding the class to the `providers` array in `app.config.ts`?*

**Answer:** Both give one instance for the whole app. `providedIn: 'root'` is **tree-shakable**: if nothing injects the service, it is removed from the bundle. A provider listed in `app.config.ts` is always included. Use `providedIn: 'root'` for services, and `app.config.ts` for tokens, config and `provide*()` features.

---

### Q12. Explain hierarchical injectors using a real bug.

> **The idea:** Angular looks for a service in a tree, nearest place first. Registering it twice can quietly create two copies.

**Short answer:** Angular has a tree of injectors. **Element injectors** come from `providers` on components and directives, and follow the component tree. **Environment injectors** come from the root, from lazy routes with `providers`, and from the platform.

A lookup goes up the element injectors first, then the environment injectors, and takes the **first** match. So if a component lists a service in `providers`, it (and its children) gets a **separate instance**.

**Full answer:**

**The QuickCart bug (year 2).** The header badge said "1 item" while the cart page listed 4. The cause: the cart page component had `providers: [CartService]` in its decorator. Someone thought this is how you "use" a service.

The header got the root instance; the cart page created its own private one. Two carts for one customer. See [Chapter 4](#ng-di).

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

The lookup for `inject(CartService)` in the cart line goes in this order:

1. its own element injector;
2. its parents' element injectors, up to the root component;
3. only then the environment injectors (route injector, root, platform).

If nothing is found, you get NG0201 ("No provider found"). The first match wins, so the cart page's provider hid the root one.

The fix was one line: delete `providers: [CartService]` from the cart page. `@Injectable({ providedIn: 'root' })` already made it a single shared instance.

**What great candidates add:**
- `viewProviders` are visible to the component's own view, but **not** to projected content.
- Lazy routes with `providers` get their own **environment injector**. So a service listed there is a separate instance for that route's part of the app.
- Lookup options: `inject(X, { optional: true })`, `self`, `skipSelf` and `host` change where the lookup starts and stops.

**Red flags:**
- "Every service is a singleton."
- Listing services in `providers` "to make them available" without knowing that creates new instances.

**Follow-up:** *When is a per-component instance exactly what you want?*

**Answer:** When state should live and die with one part of the screen. QuickCart Admin's data table provides a `TableState` service (sort, filters, selection) in the table component's `providers`. So two tables on one screen do not share a selection, and the state is destroyed with the table.

A checkout wizard (step-by-step form) is another example: its draft belongs to that wizard.

**Follow-up:** *You removed the component provider, but checkout pages still show a different cart count. Where else would you look?*

**Answer:** Look at **route** providers. If the lazy checkout routes list `CartService` in `providers`, they get their own environment injector with a second instance. Also check for an old NgModule that provides it and is imported by a lazy route.

Check for a micro-frontend that starts its own app (with its own root injector). A quick test: log an instance id in the service constructor and count how often it runs. Angular DevTools also shows the injector tree.

**Follow-up:** *Give a real use of `skipSelf`.*

**Answer:** A nested menu or nested form group directive that needs its **parent** of the same type. `inject(MenuGroup, { skipSelf: true, optional: true })` skips the element's own provider and finds the outer group, or `null` at the top level. Without `skipSelf`, it would get itself.

---

## TypeScript for Angular

### Q13. Which TypeScript features matter most in Angular code?

> **The idea:** TypeScript checks your code before it runs. Strict settings catch missing values early, but types don't check data from the network.

**Short answer:**

- Strict mode (with `strictTemplates`), so `undefined` and typos are compile errors.
- Interfaces and types for API data shapes.
- Generics (types with a type parameter) for reusable code, such as `Page<T>` and `Signal<T>`.
- Utility types (`Partial`, `Pick`, `Omit`, `Readonly`, `Record`).
- **Discriminated unions**, which describe UI states that templates can narrow with `@switch`.

Remember that types disappear at runtime, so data from the network still needs checking. For example, the type says number, but the API sends the text "5". Then 10 + "5" gives "105", and nothing warns you.

**Full answer:**

In launch month, Amit's prototype ran with strict mode off. The API sometimes left out `price`, the type said `price: any`, and 300 products showed "NaN" (not a number). With strict mode and honest types, this is a compile error where the template formats the price. See [Chapter 1](#ng-mental-model).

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

The template narrows the union (picks one case):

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

Inside `@case ('loaded')`, the type checker knows that `state` has `data`. Inside `@case ('error')`, it knows that `state` has `message`. Using `state.data` in the error case is a compile error. Three separate properties (loading flag, data, error) allow impossible mixes such as "loading **and** error". A union makes these impossible to write.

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

The `tsconfig.json` of a new CLI project turns on `strict` and Angular's `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers`. Keep them on.

**What great candidates add:**
- A check that every case is handled: a `default` branch that assigns the value to `never`. Recent Angular versions also offer this check for `@switch`; check the control flow guide for your version.
- `readonly` arrays and properties make accidental changes (Q9) a compile error.
- `satisfies` checks an object against a type without making its type wider. It is useful for route and config objects.

**Red flags:**
- `any` to hide errors, or `!` (says "this is not null") everywhere.
- Believing `http.get<Product>()` checks the response shape.

**Follow-up:** *`any` vs `unknown`?*

**Answer:** `any` turns type checking off for that value and everything it touches, and it spreads. `unknown` means "I don't know yet": you must narrow it (with `typeof`, a type guard or a schema) before you use it. Use `unknown` for anything from outside your code (JSON, `catch` variables, `postMessage`), then check it.

**Follow-up:** *Why use `@let state = productsState()` instead of `@switch (productsState().kind)`?*

**Answer:** `productsState()` is a function call. TypeScript does not narrow one call's result based on another call, because each call could in theory return something different. If you put the value in a `@let` (or an `as` name), the type checker gets one stable value to narrow. It is also easier to read.

**Follow-up:** *Types vanish at runtime. How do you protect the app from an API that changes shape?*

**Answer:** Check at the edge of your app. Parse responses with a schema library such as Zod; `httpResource` accepts a `parse` option for exactly this. If the check fails, log it with the request's correlation ID so the API team can trace it.

Show an error state, not "NaN". Contract tests between Vivek's .NET API and the frontend find it even earlier. See [Chapter 9](#ng-http).

---

## Routing, forms and HTTP

### Q14. How does routing work, and how do you lazy-load routes?

> **The idea:** A route connects a web address to a screen. Lazy loading downloads that screen's code only when someone visits it.

**Short answer:** You write an array of `Routes` that connect URL paths to components. You register it with `provideRouter(routes)`, and the matched component appears in a `<router-outlet>`. You navigate with `routerLink` or the `Router` service. Lazy loading uses `loadComponent` (one component) or `loadChildren` (a set of child routes) with a dynamic `import()`. So the code is in a separate chunk that downloads only on the first visit.

**Full answer:**

In year 2, QuickCart's main bundle was 4.8 MB, because Admin and Storefront shipped as one app that loaded everything at the start. Splitting them into separate apps and lazy-loading every feature route gave the biggest single gain. See [Chapter 7](#ng-routing).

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

`account.routes.ts` must `export default` its routes array for that form of `loadChildren` to work. With `withComponentInputBinding()` in `provideRouter`, the `:slug` value goes straight into `readonly slug = input.required<string>()` on the product page. You do not need `ActivatedRoute` code.

This is what happens the first time a shopper opens `/account`:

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
- Routes match **in order**, the first match wins, and the `**` catch-all route goes last.
- `providers` on a route create an environment injector for that part (Q12).
- Preloading (`withPreloading(...)`) downloads lazy chunks in the background after the first page is usable. Use it on fast networks. Think twice for Radha's paid mobile data.

**Red flags:**
- Thinking lazy loading or a guard is a security boundary.
- Putting the wildcard route first.

**Follow-up:** *Why does `{ path: '', redirectTo: 'home' }` throw or loop, and what fixes it?*

**Answer:** An empty path is the start (prefix) of every URL. With the default `pathMatch: 'prefix'` it would match everything. So Angular requires `pathMatch: 'full'` on a redirect from an empty path. It means "only when the whole remaining URL is empty".

**Follow-up:** *Lazy route or `@defer`?*

**Answer:** Lazy routes split code by **URL**: the chunk loads when the user goes there. `@defer` splits code **inside one page**: the reviews widget loads when it scrolls into view, and the chat when the user uses it.

QuickCart uses both: lazy routes for whole features, and `@defer` for heavy parts lower on the product page. See [Chapter 7](#ng-routing) and Tier 2 Q32.

**Follow-up:** *A shopper typed `/admin/refunds` and the UI rendered, although the API refused the data. What went wrong, and what's the real fix?*

**Answer:** Two things. The admin routes were in the Storefront app, and there was no `canMatch` guard. So the route matched and the chunk loaded.

The fix is to move Admin into its own app and add `canMatch` guards for a good user experience. But the **real** security check is the API, and it did its job: Vivek's endpoints checked the role and returned 403.

Anyone can read what is sent to the browser. A guard decides what to show, not what is protected.

---

### Q15. Template-driven or reactive forms?

> **The idea:** The main difference is where the form's model lives. It can be built from the template, or written clearly in TypeScript.

**Short answer:**

- Template-driven forms (`FormsModule`, `ngModel`) build the form model from the template. They are quick for small, simple forms, but less clear and harder to test.
- Reactive forms (`ReactiveFormsModule`, `FormGroup`, `FormControl`) build a **typed** model in TypeScript. They are clear, synchronous and testable, and suit big or changing forms.
- In v22 there is a third option, **Signal Forms**, which is stable and covered in Tier 2 Q29.

**Full answer:**

"I always take reactive forms," says the candidate. "They're better."

"Also for a box with one email address?" asks the interviewer.

QuickCart's newsletter box is a two-line template-driven form:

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

The EU seller sign-up form in year 3 had 60 fields and was very different. It had nested addresses, a VAT number, bank details and an async "store name taken" check. That is a reactive form:

```ts
// seller-onboarding.ts (excerpt)
private readonly fb = inject(NonNullableFormBuilder);

protected readonly form = this.fb.group({
  storeName: ['', [Validators.required, Validators.maxLength(60)]],
  email: ['', [Validators.required, Validators.email]],
  vatNumber: [''],
});
```

`form.value.storeName` has the type `string | undefined`, and `form.getRawValue().storeName` has the type `string`. So a bug such as "price sent as the string '1,299.00'" appears at compile time. See [Chapter 8](#ng-forms).

| | Template-driven | Reactive |
|---|---|---|
| Model lives in | The template (directives) | TypeScript |
| Typing | Weak (`f.value` is `any`) | Strong (typed forms) |
| Timing | Controls created asynchronously | Synchronous, available immediately |
| Dynamic fields | Awkward | `FormArray`, add and remove controls |
| Testing | Needs the DOM | Test the model without a template |
| Best for | Small, static forms | Large, dynamic, validated forms |

**What great candidates add:**
- Typed reactive forms exist since v14. With `NonNullableFormBuilder`, `reset()` goes back to the first value instead of `null`.
- Put validation messages in one reusable component, not in every field.
- The server always checks again.

**Red flags:**
- Mixing `ngModel` and `formControlName` on the same input.
- "Reactive forms because they're reactive", with no reason.

**Follow-up:** *What's the difference between `form.value` and `form.getRawValue()`?*

**Answer:** `value` **leaves out disabled fields**; `getRawValue()` includes them. Divya's product form disables the SKU (product code) field after creation. If you send `form.value` to the API, the SKU is silently missing. That is also why the type of `value` marks every field as possibly `undefined`.

**Follow-up:** *Rohan reads `f.controls['email']` in `ngAfterViewInit` of a template-driven form and gets `undefined`. Why?*

**Answer:** Template-driven forms register their fields **later (asynchronously)**, after the directives start. So they are not there on the first pass. This is a classic timing bug, and one reason to prefer reactive forms (which are synchronous) for anything more than simple.

**Follow-up:** *Which would you pick for a brand-new 60-field form in v22?*

**Answer:** Signal Forms or reactive forms. Signal Forms are stable in v22, fit a signal-first codebase well, and keep the form as a signal. Reactive forms are still fully supported.

They are the safe choice if the codebase already uses them or the team knows them well. Template-driven is not the right tool for 60 fields. The comparison is in Tier 2 Q29.

---

### Q16. How does `HttpClient` work, and what do you need to know about its observables?

> **The idea:** An `HttpClient` call is only a plan until someone subscribes. That explains repeated requests and how cancelling works.

**Short answer:** `HttpClient` methods return **cold** observables. Nothing is sent until you subscribe. Each subscription sends a **new** request. The observable sends one value and completes. If you unsubscribe before the response, the request is cancelled. Errors arrive as `HttpErrorResponse`. Register it with `provideHttpClient()`. In v22 the fetch-based backend is the default.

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

"This method sends the request," says the candidate.

"I call it, and the network tab stays empty," says the interviewer. "Why?"

Calling `getCategory('headphones')` does **nothing** yet. It returns a description of a request. The request starts on `subscribe` (or when `AsyncPipe` or `toSignal` subscribes). Because it is lazy, operators such as `switchMap` can cancel old requests (Tier 2 Q22).

| Situation | What you see |
|---|---|
| 2xx response | One `next` with the typed body, then `complete` |
| 4xx or 5xx | `error` with `HttpErrorResponse` and its `status` |
| Network down, CORS failure | `error` with `status` 0 |
| Unsubscribe before the response | The request is aborted |

For **reads** inside components, modern code often uses `httpResource()`. It gives you `value()`, `isLoading()` and `error()` as signals (Tier 2 Q26). For **changes** (POST, PUT, DELETE), use `HttpClient` and think about double submits. See [Chapter 9](#ng-http).

**What great candidates add:**
- `HttpParams` and `HttpHeaders` are **immutable** (cannot change): `set` returns a new object.
- Functional interceptors (`withInterceptors`) add sign-in headers, correlation IDs and retries in one place.
- The fetch backend cannot report upload progress. Use `withXhr()` to keep the XHR backend where you need it (shape only; check the HTTP guide).

**Red flags:**
- Nested subscribes.
- Assuming `get<Product>()` validates the response.

**Follow-up:** *The product page fires the same GET twice. What's the usual cause?*

**Answer:** Two subscriptions to the same cold observable. For example, two `AsyncPipe`s on `product$` in the template, or a manual `subscribe` plus an `AsyncPipe`. Each subscription is a new request. Fixes:

- subscribe once (use `@let product = product$ | async` or `toSignal`);
- switch to `httpResource`;
- share the result with `shareReplay({ bufferSize: 1, refCount: true })`, only if you really want sharing.

**Follow-up:** *Do you need to unsubscribe from `HttpClient` calls?*

**Answer:** Not to stop a memory leak: the observable completes after one response, and the subscription closes itself. But unsubscribing when the component is destroyed still matters. It **cancels** a slow request, so the callback does not run for a dead component and the browser stops downloading. For example, Radha opens a long category and goes back after two seconds. Nobody needs that list now, and she pays for her mobile data. `takeUntilDestroyed()`, `AsyncPipe`, `toSignal` and `httpResource` all do this.

**Follow-up:** *How would you retry a failed GET on Radha's flaky network?*

**Answer:** Use `retry({ count: 2, delay: (_, attempt) => timer(attempt * 500) })`, which waits longer each time (backoff). Retry only reads that are safe to repeat, and only for network errors and 5xx responses, never for 4xx.

Never retry a POST that charges money without care. That needs an idempotency key (a key that stops double charges) on the server. This is Anjali's rule.

The full pattern, with jitter and interceptors, is in [Chapter 9](#ng-http) and on the [retries and backoff](#sd-resilience) page.

---

## Under the hood, and security

### Q17. What are AOT compilation and Ivy, and why do they matter?

> **The idea:** Browsers don't understand Angular templates. The compiler turns them into JavaScript at build time.

**Short answer:** **AOT** (ahead-of-time) compilation turns your templates into JavaScript at build time. So the browser never reads templates, and the compiler is not sent to the browser. **Ivy**, the default compiler and runtime since v9, compiles each component into plain functions.

These create and update the DOM directly, with no virtual DOM. Together they give smaller bundles, faster start, template type checks at build time, and better security.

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

The compiler turns each template into a function with two parts. The **create** part builds the DOM once. The **update** part refreshes only the bindings. This is simplified, and not exactly what any version produces:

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
1. **Tree-shaking.** Templates call only the instructions that they use, so unused framework features are removed from the bundle.
2. **Locality.** Each component compiles with only its own metadata and the public metadata of its imports. So builds are incremental (only changed parts) and libraries can move between apps.
3. **Build-time checking.** With `strictTemplates`, `{{ product().nmae }}` is a compile error, not an empty space in production.

In Pooja's first month, QuickCart moved from the old webpack builder to the application builder, based on esbuild and Vite. This greatly shortened its 4-minute builds. That is the **build tool**, separate from the compiler. Interviewers like it when you keep the two apart. See [Chapter 1](#ng-mental-model).

**What great candidates add:**
- Libraries are published in **partial** compilation mode, and a linker finishes them in the app's build. So a library does not need a new build for every Angular patch.
- The compiler also powers the language service (code help) in your editor.
- Ivy replaced the older View Engine, which is gone.

**Red flags:**
- "Angular uses a virtual DOM."
- Confusing AOT (template compilation) with minification or bundling.

**Follow-up:** *Why is AOT better for security?*

**Answer:** Angular compiles templates from your source at build time. So there is no template compiler at runtime that an attacker could trick with their own template text. This removes a whole class of attack (template injection). Angular's advice is never to build template source from user input, and AOT makes that the natural default.

**Follow-up:** *Give an error that AOT with `strictTemplates` catches and a loose build would miss.*

**Answer:** For example:

- passing a `string` to an input typed `number` (`[max]="'5'"`);
- a typo in a property name;
- calling a method that does not exist;
- reading `.data` on a union member that does not have it (Q13);
- using a component in a template without importing it.

All of these would otherwise fail silently or at runtime.

**Follow-up:** *If there's no virtual DOM, how does Angular know what to update?*

**Answer:** The update part compares each binding's new value with the value it saved last time. It changes the DOM only where they differ. For example, a price goes from 20 to 18. Angular writes one new text, and the photo and the name stay as they are. With signals, Angular also knows **which views** read a changed signal, so it can skip the others. This is the base of OnPush by default and zoneless change detection ([Chapter 11](#ng-change-detection)).

---

### Q18. What does Angular do for security, and where do you still have to be careful?

> **The idea:** Angular treats values as unsafe and cleans them by default. The risk comes when you switch that off or go around it.

**Short answer:** Angular treats all values as not trusted by default. Interpolation is **escaped**, so text cannot become HTML. Bindings into risky places (`[innerHTML]`, URLs such as `[href]`, resource URLs such as an iframe's `[src]`) are **sanitised** (cleaned) or rejected.

You can switch this off with `DomSanitizer.bypassSecurityTrust…()`, which is the most dangerous API in the framework. You still must be careful with direct DOM access, third-party libraries, server-side checks, CSRF (forged requests) and headers such as CSP.

**Full answer:**

In month 5, a seller's product description was bound with `bypassSecurityTrustHtml`, "because the formatting was being removed". One seller's description contained a `<script>` and an `onerror` handler. Angular had been protecting QuickCart. The bypass switched that protection off for content that **strangers** control. See [Chapter 3](#ng-directives-pipes) and [Chapter 9](#ng-http).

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

The fix:

- delete the bypass;
- clean seller HTML on the **server** to an allow-list (only approved tags);
- let Angular's sanitiser be the second layer.

In development, Angular logs a warning when cleaning removes content. That is how the team saw which "formatting" was removed.

**What great candidates add:**
- Several layers of defence: server-side checks and cleaning, a Content Security Policy, and Trusted Types, which Angular supports ([Chapter 9](#ng-http)).
- Angular **cannot** protect `nativeElement.innerHTML = x`, `Renderer2.setProperty(el, 'innerHTML', x)`, or a third-party library that writes HTML itself.
- `HttpClient` has built-in XSRF support: it reads a token cookie and sends it as a header on requests that change data, to same-origin URLs.

**Red flags:**
- `bypassSecurityTrustHtml` to "fix" removed formatting.
- "Angular prevents XSS, so we don't need CSP."
- Storing long-lived tokens in `localStorage` without discussing the XSS risk.

**Follow-up:** *Is `bypassSecurityTrust…` ever acceptable?*

**Answer:** Rarely, and only for values that **your own code fully controls**. Examples: an embed URL built from a fixed base and a checked video ID, or HTML from your own trusted pipeline that the server already cleaned.

Never for user or seller content. Put it in one small, reviewed helper, so you can find it by search, not spread across components.

**Follow-up:** *Does Angular protect you from CSRF?*

**Answer:** It helps, but the server must also do its part. `HttpClient` reads the `XSRF-TOKEN` cookie and sends it as the `X-XSRF-TOKEN` header on changing requests to relative URLs. The server must set the cookie and check that the header matches.

You can change the names with `withXsrfConfiguration`. Same-site cookies add another layer. QuickCart Admin uses cookie sign-in through a BFF (a backend for the frontend), so this matters. See [Chapter 9](#ng-http) and the [gateways and BFF](#services-gateways) page.

**Follow-up:** *Angular sanitises `[innerHTML]`. Why do you still need a Content Security Policy?*

"Angular cleans everything, so we're safe," says the candidate.

"Who cleans what the chart library writes?" asks the interviewer.

**Answer:** Because the sanitiser covers only the bindings that Angular controls. A weak third-party script, a direct DOM write or a hacked dependency can still inject code. A strict CSP limits where scripts may come from and blocks inline scripts.

So even a successful injection cannot easily run. Trusted Types go further: the browser refuses raw strings at dangerous places in the DOM. Use layers, not a single wall.

---

## Rapid-fire round

Cover the right side with your hand and answer aloud. Where you have to stop and think, go back to that question.

| Question | One-line answer |
|---|---|
| Default change detection strategy in v22? | OnPush; the old behaviour is `ChangeDetectionStrategy.Eager` |
| Do you still write `standalone: true`? | No, it's the default since v19 |
| Are `*ngIf` and `*ngFor` removed? | Deprecated since v20; migrate to `@if` and `@for` |
| What does `track` do? | Gives each row an identity so DOM is reused |
| Can a child write to an `input()`? | No; use `model()` or `linkedSignal` |
| Where do browser-only DOM calls go? | `afterNextRender` |
| What does `providedIn: 'root'` give you? | One lazy, tree-shakable app-wide instance |
| Why did the badge show the wrong number? | A component-level provider created a second `CartService` |
| What does `{{ }}` do with HTML? | Escapes it |
| Is a route guard a security boundary? | No; the API is |
| Is zone.js in a new v22 app? | No; zoneless is the default since v21 |
| What error means "inject outside an injection context"? | NG0203 |

## Summary

- Say a short answer first, then add detail and a real example.
- Standalone components, signals and built-in control flow are the modern defaults.
- Dependency injection is a tree, and the first match wins.
- Angular protects output by default, but the server must still check permissions.

## Next steps

- [Interview bank · Tier 2, signals, RxJS, forms and performance](#ng-interview-tier2)
- [Chapter 1 · The modern Angular mental model](#ng-mental-model)
- [Modern Angular cheat sheet](#ng-cheatsheet)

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
