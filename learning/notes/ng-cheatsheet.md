---
title: Modern Angular cheat sheet
track: Angular
date: 2026-12-01
summary: A packed, easy-to-scan Angular 22 reference. It has an old-to-new table, one-line API examples, decision trees, simple rules, folder layouts, checklists and the CLI commands you will really use.
---

Your hands are on the keyboard, and you stop. Signal or stream? You knew it last week. On this page, you find the answer in a few seconds, go on typing, and follow a link when you want the reason.

## Learning objectives

After reading this page, you'll be able to:

- Find the modern replacement for an old Angular pattern
- Look up the right API for a common job
- Choose between options with the decision trees
- Check your app for speed, security and accessibility

## In short

Keep this page open in a second browser tab while you write code. It is packed with information on purpose. Each row, snippet (short code piece) and rule is explained fully in a chapter. Follow the links when you need to know *why*.

Everything here is for **Angular 22** as of December 2026. Some snippets are marked **shape only**. Their structure is right, but check the exact names in the docs for your version.

New to Angular? Read [the QuickCart frontend story](#ng-story) first. Upgrading an old app? Start with the first table below, then go to [Chapter 17](#ng-migration).

## Legacy to modern in one table

Old code is not wrong code. It was the right way in its time, and a lot of it still works.

The left column is what you find in most real code, such as Amit's launch-month prototype and NorthStar's Angular 8 portal. Legacy means old. The right column is what you write today.

| Legacy | Modern (Angular 22) | What changes for you | Chapter |
|---|---|---|---|
| `@NgModule({ declarations })` and a giant `SharedModule` | Standalone components with their own `imports` | Each file shows what it uses. You no longer search for where a pipe is declared | [Ch 1](#ng-mental-model) |
| `standalone: true` on every component | Leave it out: standalone is the default since v19 | Less extra text. Write `standalone: false` only for code that is still in an NgModule | [Ch 1](#ng-mental-model) |
| `platformBrowserDynamic().bootstrapModule(AppModule)` | `bootstrapApplication(App, appConfig)` | One root component plus a list of providers | [Ch 1](#ng-mental-model) |
| Webpack browser builder | The application builder (esbuild and Vite) | Builds in seconds. One builder for browser and server bundles (JavaScript files) | [Ch 1](#ng-mental-model) |
| `product-card.component.ts` | `product-card.ts` (CLI v20 and later) | Shorter names. Old names still work, so do not rename without a reason | [Ch 1](#ng-mental-model) |
| `@Input() product!: Product` | `readonly product = input.required<Product>()` | A signal you can use in `computed`; no `ngOnChanges` | [Ch 2](#ng-templates) |
| `@Output() added = new EventEmitter<Item>()` | `readonly added = output<Item>()` | Lighter, and does not need RxJS | [Ch 2](#ng-templates) |
| `@Input() value` plus `@Output() valueChange` | `readonly value = model(1)` | Two-way binding `[(value)]` in one line | [Ch 2](#ng-templates) |
| `@ViewChild('box') box!: ElementRef` | `private readonly box = viewChild.required<ElementRef>('box')` | A signal. You do not guess which lifecycle hook (step in the component's life) it is ready in | [Ch 2](#ng-templates) |
| `@ContentChildren(Tab) tabs!: QueryList<Tab>` | `readonly tabs = contentChildren(Tab)` | A signal of a read-only array | [Ch 2](#ng-templates) |
| `*ngIf="x; else other"` | `@if (x) { … } @else { … }` | No import. TypeScript knows the type better inside. `*ngIf` is deprecated (old, to be removed) since v20 | [Ch 2](#ng-templates) |
| `*ngFor="let p of items; trackBy: byId"` | `@for (p of items(); track p.id) { … } @empty { … }` | `track` is required, so the bug "every row is built again" cannot reach production | [Ch 2](#ng-templates) |
| `[ngSwitch]` with `*ngSwitchCase` | `@switch (x) { @case (a) { … } @default { … } }` | Reads like normal logic | [Ch 2](#ng-templates) |
| `*ngIf="data$ \| async as data"` | `@let data = items();` or `@if (order(); as o)` | Local variables in the template, with no workarounds | [Ch 2](#ng-templates) |
| `@HostBinding` and `@HostListener` | `host: { '[class.active]': 'active()', '(click)': 'toggle()' }` | All behaviour of the host element is in one place, with type checks | [Ch 3](#ng-directives-pipes) |
| `document.querySelector` in a component | `viewChild()` plus `Renderer2` inside `afterNextRender()` | Works with SSR (server rendering), and does not leak listeners | [Ch 3](#ng-directives-pipes) |
| `afterRender()` | `afterEveryRender()` (renamed in v20) | Same idea, clearer name. Use phases | [Ch 3](#ng-directives-pipes) |
| Impure pipe doing heavy work | Pure pipe or a `computed()` | Runs when its input changes, not on every screen check | [Ch 3](#ng-directives-pipes) |
| `constructor(private http: HttpClient)` | `private readonly http = inject(HttpClient)` | Works in functions, guards and interceptors. Works well with inheritance | [Ch 4](#ng-di) |
| `APP_INITIALIZER` multi-provider | `provideAppInitializer(() => inject(RuntimeConfig).load())` | Typed and short | [Ch 4](#ng-di) |
| `providers: [CartService]` on a component | `@Injectable({ providedIn: 'root' })` | One instance for the whole app, so the badge and the cart page show the same | [Ch 4](#ng-di) |
| `new PriceService(new TaxService())` | Ask for it with `inject()` | Easy to test: swap a provider instead of rewriting code | [Ch 4](#ng-di) |
| Getters that compute in templates | `computed()` | Cached (saved). Calculated again only when its sources change | [Ch 5](#ng-signals) |
| `ngOnChanges` to derive state from inputs | `computed()`, or `linkedSignal()` if the user can change it | Calculated values stay correct automatically | [Ch 5](#ng-signals) |
| `ngOnDestroy` plus `Subject` plus `takeUntil` | `takeUntilDestroyed()` or `DestroyRef.onDestroy()` | You cannot forget `next()` and `complete()` | [Ch 6](#ng-rxjs) |
| `subscribe` with `loading` and `error` flags written by hand | `httpResource()`, `resource()` or `rxResource()` | Value, status and error as signals. Stable in v22 | [Ch 6](#ng-rxjs) |
| `RouterModule.forRoot(routes)` | `provideRouter(routes, withComponentInputBinding())` | You switch on features with functions | [Ch 7](#ng-routing) |
| `loadChildren: './x.module#XModule'` | `loadComponent: () => import('./x').then((m) => m.X)` | Lazy routes (loaded when needed) with no module | [Ch 7](#ng-routing) |
| Class guard that `implements CanActivate` | `export const isAdmin: CanActivateFn = () => …` | A function that uses `inject()`. Very easy to test | [Ch 7](#ng-routing) |
| `CanLoad` | `canMatch` | The route does not match and its code is not downloaded | [Ch 7](#ng-routing) |
| `ActivatedRoute.paramMap.subscribe(…)` | `withComponentInputBinding()` plus `input()` | Route params arrive as component inputs | [Ch 7](#ng-routing) |
| `provideRoutes()` | `provideRouter()` or route-level `providers` | `provideRoutes` was removed in v22 | [Ch 7](#ng-routing) |
| Untyped `FormGroup` with `any` values | Typed reactive forms, or Signal Forms | The price stays a number, never the string "1,299.00" | [Ch 8](#ng-forms) |
| Large `ngModel` template-driven forms | Signal Forms: `form(model, schema)` plus `[formField]` | Rules live in one schema; state is signals | [Ch 8](#ng-forms) |
| `ControlValueAccessor` for a new custom control | `FormValueControl` with a `value` model | Far less code. Never implement both on one component | [Ch 8](#ng-forms) |
| Class interceptor registered with `HTTP_INTERCEPTORS` | `HttpInterceptorFn` with `withInterceptors([…])` | Explicit order; no multi-provider | [Ch 9](#ng-http) |
| `provideHttpClient(withFetch())` | `provideHttpClient()`: fetch is the default in v22 | Delete `withFetch()`; it's deprecated | [Ch 9](#ng-http) |
| `bypassSecurityTrustHtml` on seller content | Bind `[innerHTML]` and let Angular sanitise (clean) it. Add CSP and Trusted Types | A script in a description does not run | [Ch 3](#ng-directives-pipes), [Ch 9](#ng-http) |
| Access tokens in `localStorage` | A BFF (server API for one app) with HttpOnly cookies plus XSRF protection | JavaScript never sees the tokens | [Ch 9](#ng-http) |
| A "god service" (one that does everything) with 40 `BehaviorSubject`s | A service with private signals, or NgRx SignalStore | You read values directly. Calculated state uses `computed` | [Ch 10](#ng-state) |
| Zone.js in the polyfills | Zoneless: no Zone.js; `provideZonelessChangeDetection()` where needed | The default for new apps since v21 | [Ch 11](#ng-change-detection) |
| `ChangeDetectionStrategy.Default` | OnPush by default in v22. The old behaviour is `ChangeDetectionStrategy.Eager` | Fewer checks. Bugs from changing objects in place now show | [Ch 11](#ng-change-detection) |
| Waiting on `NgZone.onStable` or `onMicrotaskEmpty` | `afterNextRender()` or `afterEveryRender()`. `PendingTasks` for SSR | Zone events do not happen under zoneless | [Ch 11](#ng-change-detection) |
| `@nguniversal/express-engine` (Angular Universal) | `@angular/ssr` with a `RenderMode` per route | SSR, prerendering and CSR side by side in one app | [Ch 12](#ng-ssr) |
| Destructive hydration (throw away and draw again) | `provideClientHydration()`, incremental by default in v22 | No flicker. Parts become active when needed. Early clicks are replayed | [Ch 12](#ng-ssr) |
| A plain `<img src>` with no size | `NgOptimizedImage`: `ngSrc`, `width` and `height`, `priority` | Better LCP (main content load time), no content jumping | [Ch 12](#ng-ssr) |
| ARIA dropdowns written by hand | Angular Aria (stable in v22) and the CDK | Keyboard and screen reader support is built in | [Ch 13](#ng-a11y-i18n) |
| Karma and Jasmine | Vitest, the default for new projects | Faster. Uses jsdom (a fake browser) by default. Karma still works for old projects | [Ch 14](#ng-testing) |
| `fakeAsync` and `tick` everywhere | `await fixture.whenStable()` with the zoneless TestBed | Tests schedule work the way the app does | [Ch 14](#ng-testing) |
| Protractor | Playwright | Protractor is no longer supported. Playwright waits for the page by itself | [Ch 14](#ng-testing) |
| Webpack Module Federation through custom builders | Native Federation with the esbuild builder, or Module Federation through Nx | Works with the default builder | [Ch 15](#ng-micro-frontends) |
| One `environment.ts` per build, with file replacements | Runtime config (settings) loaded at start-up with `provideAppInitializer` | Build once, deploy the same bundle everywhere | [Ch 16](#ng-azure-deploy) |
| `ComponentFactoryResolver` and `ComponentFactory` | `ViewContainerRef.createComponent()` or `createComponent()` | Removed in v22 | [Ch 17](#ng-migration) |
| HammerJS gestures through `HammerModule` | Pointer events, or a maintained gesture library | The HammerJS integration was removed in v22 | [Ch 17](#ng-migration) |
| TSLint with codelyzer | ESLint with angular-eslint | Template-aware rules, including accessibility | [Ch 17](#ng-migration) |
| RxJS 6 import paths | Current RxJS, imported from `rxjs` | Check the RxJS migration notes for operator changes | [Ch 17](#ng-migration) |

> **Watch out!** "Deprecated" does not mean "removed". `*ngIf`, `*ngFor` and `*ngSwitch` still work in v22. Plan the change with `ng generate @angular/core:control-flow`. Do not rewrite everything in a hurry.

## Core APIs in one line each

One line for each API, in its shortest form. For example, look here when you have forgotten if it was `set` or `update`.

> [!NOTE]
> Some snippets are marked "shape only". Check the exact names in the docs for your version.

### Signals

- `signal(v)`: a value you can change. Change it with `.set(v)` or `.update((old) => new)`. Share it as read-only with `.asReadonly()`.
- `computed(() => …)`: a read-only value made from other signals. It is saved until a source changes.
- `linkedSignal(() => …)`: a calculated value that you can **also** write. It resets when its source changes. Also takes `{ source, computation }`.
- `effect(() => …)`: runs when the signals it reads change. The docs call it "the last API you reach for". Use it only to update things that are not signals.
- `untracked(() => …)`: read signals without depending on them.
- `afterRenderEffect(…)`: an effect that runs after the screen is drawn, in phases (steps), for DOM work.

```ts
// cart-store.ts
import { Injectable, computed, signal } from '@angular/core';

export interface CartLine {
  readonly sku: string;
  readonly name: string;
  readonly price: number;
  readonly qty: number;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly lines = signal<readonly CartLine[]>([]);

  readonly items = this.lines.asReadonly();
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.qty, 0));
  readonly total = computed(() => this.lines().reduce((t, l) => t + l.price * l.qty, 0));

  add(line: CartLine): void {
    this.lines.update((ls) =>
      ls.some((l) => l.sku === line.sku)
        ? ls.map((l) => (l.sku === line.sku ? { ...l, qty: l.qty + line.qty } : l))
        : [...ls, line],
    );
  }
}
```

```ts
// dashboard-density.ts (Admin is client-rendered, so localStorage is safe here)
import { Component, effect, input, linkedSignal, untracked } from '@angular/core';

@Component({ selector: 'qc-dashboard-density', templateUrl: './dashboard-density.html' })
export class DashboardDensity {
  readonly options = input.required<readonly string[]>();
  protected readonly selected = linkedSignal(() => this.options()[0]); // resets when options change

  constructor() {
    effect(() => {
      const value = this.selected();                          // tracked
      untracked(() => localStorage.setItem('qc-density', value ?? '')); // side effect only
    });
  }
}
```

### Inputs, outputs, model and queries

- `input<T>()` / `input.required<T>()`: a read-only signal that the parent sets. Add `{ transform: booleanAttribute }` for attributes with no value.
- `output<T>()`: an event the parent listens to with `(name)="…"`. Send it with `.emit(value)`.
- `model<T>()`: an input you can write, for two-way binding with `[(name)]`.
- `viewChild()`, `viewChildren()`, `contentChild()`, `contentChildren()`: queries (finding child elements) as signals, with `.required` versions.

```ts
// product-card.ts
import { Component, ElementRef, booleanAttribute, input, model, output, viewChild } from '@angular/core';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly price: number;
}

@Component({
  selector: 'qc-product-card',
  templateUrl: './product-card.html',
  host: { '[class.compact]': 'compact()' },
})
export class ProductCard {
  readonly product = input.required<Product>();
  readonly compact = input(false, { transform: booleanAttribute });
  readonly quantity = model(1);
  readonly addToCart = output<{ id: string; qty: number }>();
  private readonly qtyInput = viewChild<ElementRef<HTMLInputElement>>('qty');

  protected add(): void {
    this.addToCart.emit({ id: this.product().id, qty: this.quantity() });
    this.qtyInput()?.nativeElement.focus();
  }
}
```

```html
<!-- category-page.html: using it -->
<qc-product-card [product]="p" compact [(quantity)]="qty" (addToCart)="cart.add($event)" />
```

### Templates and control flow

- `@if (cond) { } @else if (other) { } @else { }`: blocks shown by condition. `@if (x(); as v)` gives the value a name.
- `@for (item of items(); track item.id) { } @empty { }`: loops. `track` is required. You can use `$index`, `$first`, `$last`, `$even`, `$odd` and `$count`.
- `@switch (v) { @case (a) { } @default { } }`: choose one of many.
- `@let name = expr;`: a read-only local variable in the template.

```html
<!-- cart-summary.html -->
@let total = cart.total();

@if (cart.count() > 0) {
  <p>{{ cart.count() }} items · {{ total | currency: 'EUR' }}</p>
} @else {
  <p>Your cart is empty.</p>
}

@for (line of cart.items(); track line.sku; let last = $last) {
  <qc-cart-line [line]="line" [class.last]="last" />
} @empty {
  <a routerLink="/">Start shopping</a>
}

@switch (order().status) {
  @case ('shipped') { <qc-tracking [order]="order()" /> }
  @case ('cancelled') { <p>This order was cancelled.</p> }
  @default { <p>We're packing your order.</p> }
}
```

### @defer and incremental hydration

`@defer` is for parts that nobody needs in the first second. For example, the reviews far below a product can wait until the shopper scrolls to them.

- `@defer (on viewport) { }`: download and show a block only when a trigger (condition) happens. Triggers: `on idle`, `on viewport`, `on interaction`, `on hover`, `on immediate`, `on timer(500ms)`, `when cond`, plus `prefetch on …`.
- Sub-blocks: `@placeholder (minimum 300ms)`, `@loading (after 100ms; minimum 500ms)` and `@error`.
- With SSR, `hydrate on …` decides when server-built HTML becomes clickable: `hydrate on viewport`, `interaction`, `hover`, `idle`, `immediate`, `timer(…)`, `hydrate when cond` and `hydrate never`.
- v22.3 added a `scrollMargin` option to the viewport trigger. Check the defer guide for how to write it.

```html
<!-- product-page.html -->
@defer (on viewport; prefetch on idle) {
  <qc-reviews [productId]="product().id" />
} @placeholder (minimum 300ms) {
  <div class="reviews-skeleton" aria-hidden="true"></div>
} @loading (after 150ms; minimum 400ms) {
  <qc-spinner />
} @error {
  <p>Reviews couldn't load. Try again later.</p>
}

@defer (on idle; hydrate on interaction) {
  <qc-size-picker [sizes]="product().sizes" />
}
```

### Dependency injection

The first two lines cover most days. For example, the cart badge and the cart page must show the same number. So they ask for the same `CartService`, provided in `'root'`.

- `inject(Token)`: get a dependency inside an injection context (class field start values, constructors, provider factories, guards, interceptors).
- `@Injectable({ providedIn: 'root' })`: one shared instance for the whole app. It is removed from the build if unused (tree-shaking).
- `new InjectionToken<T>('name')`: a key for values that are not classes, such as config.
- `{ provide, useValue | useClass | useFactory | useExisting, multi? }`: ways to write a provider.
- Route-level `providers: […]`: a new environment injector for that route and its children.
- `provideAppInitializer(fn)`: run setup (such as loading runtime config) before the app starts.

```ts
// store-config.ts
import { InjectionToken, inject } from '@angular/core';

export interface StoreConfig {
  readonly apiBaseUrl: string;
  readonly currency: 'EUR' | 'USD' | 'JPY';
}

export const STORE_CONFIG = new InjectionToken<StoreConfig>('STORE_CONFIG');

// app.config.ts (fragment)
export const configProviders = [
  provideAppInitializer(() => inject(RuntimeConfig).load()),
  { provide: STORE_CONFIG, useFactory: () => inject(RuntimeConfig).storeConfig() },
];
```

### Router

- `loadComponent` / `loadChildren`: lazy routes.
- Guards as functions: `CanActivateFn`, `CanMatchFn`, `CanDeactivateFn`. Load data with `ResolveFn`. Redirect with `RedirectCommand`.
- Features: `withComponentInputBinding()`, `withViewTransitions()` (stable as of 22.3), `withPreloading(…)`, `withRouterConfig(…)`.
- A route `title` sets the browser tab title for each page.

```ts
// app.routes.ts
import { Routes } from '@angular/router';
import { isSignedIn, unsavedChanges } from './core/auth/guards';

export const routes: Routes = [
  { path: '', title: 'QuickCart', loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage) },
  { path: 'p/:slug', loadComponent: () => import('./features/product/product-page').then((m) => m.ProductPage) },
  {
    path: 'account',
    canMatch: [isSignedIn],
    loadChildren: () => import('./features/account/account.routes').then((m) => m.ACCOUNT_ROUTES),
  },
  {
    path: 'sell/edit/:id',
    canDeactivate: [unsavedChanges],
    loadComponent: () => import('./features/sell/product-editor').then((m) => m.ProductEditor),
  },
  { path: '**', loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound) },
];
```

```ts
// core/auth/guards.ts
import { inject } from '@angular/core';
import { CanDeactivateFn, CanMatchFn, RedirectCommand, Router } from '@angular/router';
import { AuthStore } from './auth-store';

export const isSignedIn: CanMatchFn = () =>
  inject(AuthStore).signedIn() || new RedirectCommand(inject(Router).parseUrl('/sign-in'));

export const unsavedChanges: CanDeactivateFn<{ hasUnsavedChanges(): boolean }> = (editor) =>
  !editor.hasUnsavedChanges() || confirm('You have unsaved changes. Leave anyway?');
```

```ts
// app.config.ts (fragment)
provideRouter(routes, withComponentInputBinding(), withViewTransitions(), withPreloading(PreloadAllModules));
```

### Forms

- **Typed reactive forms**: `NonNullableFormBuilder`, `FormGroup`, `FormArray`, sync and async validators (checks), `ControlValueAccessor` for your own controls.
- **Signal Forms** (stable in v22, from `@angular/forms/signals`): `form(modelSignal, schemaFn)` returns a field tree. Bind with `[formField]`. Read state by calling the field, such as `f.email().invalid()`. Submit with `submit(form, { action })`.
- Validators and rules include `required`, `email`, `min`, `max`, `minLength`, `maxLength`, `pattern`, `validate`, `validateHttp`, `validateStandardSchema`, `applyEach`, `applyWhen`, `disabled`, `hidden`, `readonly` and `debounce`.
- Tools to help you migrate are in `@angular/forms/signals/compat`.

```ts
// typed reactive form (fragment)
private readonly fb = inject(NonNullableFormBuilder);
protected readonly form = this.fb.group({
  email: ['', [Validators.required, Validators.email]],
  quantity: [1, [Validators.required, Validators.min(1)]],
});
// form.getRawValue() is typed { email: string; quantity: number }
```

```ts
// seller-signup.ts (shape only: check the Signal Forms guide for your exact version)
import { Component, inject, signal } from '@angular/core';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { SellerApi } from './seller-api';

@Component({ selector: 'qc-seller-signup', imports: [FormField], templateUrl: './seller-signup.html' })
export class SellerSignup {
  private readonly api = inject(SellerApi);
  protected readonly model = signal({ email: '', storeName: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.email, { message: 'Email is required' });
    email(p.email, { message: 'Enter a valid email address' });
    minLength(p.storeName, 3, { message: 'Use at least 3 characters' });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.f, { action: async () => this.api.create(this.model()) });
  }
}
```

```html
<!-- seller-signup.html -->
<form (submit)="save($event)" novalidate>
  <label for="email">Email</label>
  <input id="email" type="email" [formField]="f.email" />
  @if (f.email().touched() && f.email().invalid()) {
    @for (e of f.email().errors(); track e.kind) {
      <p class="error">{{ e.message }}</p>
    }
  }
  <button type="submit" [disabled]="f().submitting()">Create store</button>
</form>
```

### HTTP

- `provideHttpClient(withInterceptors([…]))`: interceptor functions, run in order. The fetch backend is the default in v22. `withXhr()` keeps XHR (the older browser request API) for upload progress (shape only).
- `HttpInterceptorFn = (req, next) => next(req.clone(…))`.
- `HttpContextToken`: flags for one request, such as "skip auth" or "no retry".
- `withXsrfConfiguration({ cookieName, headerName })`: use the same anti-forgery names as your backend.
- `HttpClient.query()` (v22.3) sends the HTTP QUERY method. Check that your backend supports it before you use it.

```ts
// core/http/interceptors.ts
import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { retry, timer } from 'rxjs';

export const NO_RETRY = new HttpContextToken<boolean>(() => false);

export const correlationId: HttpInterceptorFn = (req, next) =>
  next(req.clone({ setHeaders: { 'X-Correlation-Id': crypto.randomUUID() } }));

export const retryReads: HttpInterceptorFn = (req, next) =>
  req.method !== 'GET' || req.context.get(NO_RETRY)
    ? next(req)
    : next(req).pipe(retry({ count: 2, delay: (_err, attempt) => timer(300 * 2 ** attempt) }));
```

```ts
// app.config.ts (fragment)
provideHttpClient(withInterceptors([correlationId, retryReads]), withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }));
```

This is one GET request through that chain. A retry keeps the same correlation ID, because `retryReads` runs after `correlationId`:

```mermaid
sequenceDiagram
  participant C as Component
  participant H as HttpClient
  participant CI as correlationId
  participant RR as retryReads
  participant B as Fetch backend and API
  C->>H: GET /api/cart
  H->>CI: the request
  CI->>RR: a clone with X-Correlation-Id
  RR->>B: send
  B--xRR: the request fails
  Note over RR: a GET without NO_RETRY, so wait and retry, at most twice
  RR->>B: send again, same correlation ID
  B-->>RR: 200 with the cart
  RR-->>CI: response
  CI-->>H: response
  H-->>C: the cart
```

### Async data: resource, httpResource and rxResource

- `httpResource<T>(() => url)`: a GET request as signals. It fetches again when the signals in the URL change. Other forms are `.text()`, `.blob()` and `.arrayBuffer()`. A `parse` option checks the response (for example with Zod). Use it only for reading data, never for changing data.
- `resource({ params, loader })`: any async loader. The loader gets `{ params, previous, abortSignal }`. If `params` returns `undefined`, the status is `idle` (doing nothing). A `stream` option exists for values that arrive over time.
- `rxResource({ params, stream })` from `@angular/core/rxjs-interop`: the same idea with an Observable (shape only).
- Members: `value()`, `hasValue()`, `error()`, `isLoading()`, `status()` and `reload()`. Statuses: `'idle'`, `'loading'`, `'reloading'`, `'resolved'`, `'error'` and `'local'`.

> **Rohan:** "`resource` or `httpResource`? They look the same to me."
>
> **Pooja:** "Do you only read something from a URL? Then take `httpResource`."
>
> **Rohan:** "And for everything else that loads and takes time?"
>
> **Pooja:** "`resource`, with your own loader. And if the button changes something, like a refund, take neither."

A resource moves between those six statuses. From any of them, new `params` start a new load. `undefined` params send it back to idle:

```mermaid
stateDiagram-v2
  state "idle" as Idle
  state "loading" as Loading
  state "resolved" as Resolved
  state "error, value throws" as Failed
  state "reloading, old value kept" as Reloading
  state "local" as Local
  [*] --> Idle: params returns undefined
  [*] --> Loading: params returns a value
  Idle --> Loading: params becomes defined
  Loading --> Resolved: the loader returns
  Loading --> Failed: the loader throws
  Resolved --> Reloading: reload
  Failed --> Reloading: reload
  Local --> Reloading: reload
  Reloading --> Resolved: the loader returns
  Reloading --> Failed: the loader throws
  Resolved --> Local: set or update
  Resolved --> Loading: params change
```

```ts
// product-page.ts (fragment)
readonly slug = input.required<string>(); // bound from the route with withComponentInputBinding()
protected readonly product = httpResource<Product>(() => `/api/products/${this.slug()}`);

protected readonly query = signal('');
protected readonly hits = resource({
  params: () => (this.query().length >= 2 ? { q: this.query() } : undefined), // undefined means idle
  loader: async ({ params, abortSignal }) => {
    const res = await fetch(`/api/search?q=${encodeURIComponent(params.q)}`, { signal: abortSignal });
    return (await res.json()) as readonly Product[];
  },
});
```

```html
<!-- product-page.html -->
@if (product.isLoading()) {
  <qc-product-skeleton />
} @else if (product.error()) {
  <p>We couldn't load this product.</p>
} @else if (product.hasValue()) {
  <h1>{{ product.value().name }}</h1>
}
```

> **Watch out!** If a resource is in the error state, reading `value()` throws an error. Check `hasValue()` first, as shown above.

### RxJS interop

- `toSignal(obs$, { initialValue })`: subscribe once and show the latest value as a signal. It unsubscribes when destroyed.
- `toObservable(sig)`: turn a signal into a stream, so you can debounce (wait for a pause) or `switchMap` it.
- `takeUntilDestroyed(destroyRef?)`: end a subscription when the component or service is destroyed.
- `outputFromObservable()` and `outputToObservable()`: connect outputs and streams.

```ts
// order-search.ts (fragment)
private readonly api = inject(OrdersApi);
protected readonly term = signal('');
protected readonly results = toSignal(
  toObservable(this.term).pipe(
    debounceTime(250),
    distinctUntilChanged(),
    switchMap((t) => (t.length < 2 ? of([]) : this.api.search(t))), // cancels stale searches
  ),
  { initialValue: [] },
);

constructor() {
  inject(LiveOrdersFeed).orders$.pipe(takeUntilDestroyed()).subscribe((o) => this.onOrder(o));
}
```

### SSR and rendering hooks

- `provideClientHydration()`: hydration (making server HTML interactive). **Incremental hydration and event replay are on by default** in v22. Switch off with `withNoIncrementalHydration()`. Change the HTTP transfer cache with `withHttpTransferCacheOptions(…)`.
- `app.routes.server.ts`: a `RenderMode` (where to build the HTML) for each route: `Server`, `Prerender` or `Client` (shape only).
- `afterNextRender(fn)` / `afterEveryRender(fn)`: DOM work that runs only in the browser, after the screen is drawn. Phases: `earlyRead`, `write`, `mixedReadWrite` (the default) and `read`. They never run on the server.
- `PendingTasks` and `pendingUntilEvent()`: tell SSR to wait for work that is not an HTTP call.
- `NgOptimizedImage`: `ngSrc`, `width` and `height` or `fill`, `priority` for the LCP image, and loaders for an image CDN (a network that serves images).

```ts
// app.routes.server.ts (shape only)
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'p/:slug', renderMode: RenderMode.Server },
  { path: 'account/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
```

```ts
// price-chart.ts (fragment)
private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

constructor() {
  afterNextRender(() => {
    this.chart = new ThirdPartyChart(this.canvas().nativeElement); // browser only, after first render
  });
  inject(DestroyRef).onDestroy(() => this.chart?.destroy());
}
```

```html
<!-- product-hero.html -->
<img [ngSrc]="product().imageUrl" width="800" height="800" priority alt="{{ product().name }}" />
```

### Testing

- Vitest is the default test runner (`ng test`). The TestBed is zoneless by default, so use `await fixture.whenStable()`.
- `fixture.componentRef.setInput('name', value)`: set signal inputs in tests.
- `provideHttpClient()` plus `provideHttpClientTesting()` and `HttpTestingController`: test at the point where requests leave the app.
- Component harnesses (CDK) and Angular Testing Library: test what the user sees.
- Playwright for end-to-end tests of the paths that involve money.

```ts
// cart-badge.spec.ts
import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { CartBadge } from './cart-badge';

describe('CartBadge', () => {
  it('shows the item count', async () => {
    const fixture = TestBed.createComponent(CartBadge);
    fixture.componentRef.setInput('count', 3);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('3');
  });
});
```

```ts
// cart-api.spec.ts
import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CartApi } from './cart-api';

describe('CartApi', () => {
  it('loads the cart', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(CartApi);
    const http = TestBed.inject(HttpTestingController);

    let lines = -1;
    api.load().subscribe((cart) => (lines = cart.lines.length));
    http.expectOne('/api/cart').flush({ lines: [{ sku: 'hp-100', qty: 2 }] });

    expect(lines).toBe(1);
    http.verify();
  });
});
```

```ts
// e2e/checkout.spec.ts (Playwright)
import { expect, test } from '@playwright/test';

test('adding to cart updates the badge', async ({ page }) => {
  await page.goto('/p/hp-100');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('link', { name: /cart, 1 item/i })).toBeVisible();
});
```

## Decision trees

Follow the questions from the top. The answer at the end is a good starting choice.

### Signal or Observable?

> **Rohan:** "Pankaj scans a parcel. Is that a signal or a stream?"
>
> **Pooja:** "Does it stay, or does it happen?"
>
> **Rohan:** "The scan happens. The number of parcels stays on the screen."
>
> **Pooja:** "Then the scans are a stream, and the number is a signal."

```mermaid
flowchart TB
  Q1{"Is it a value that exists right now<br/>and the template reads it?"}
  Q1 -->|"yes"| Q2{"Is it derived from other state?"}
  Q2 -->|"no"| S["signal"]
  Q2 -->|"yes"| Q3{"Can the user override it?"}
  Q3 -->|"no"| C["computed"]
  Q3 -->|"yes"| L["linkedSignal"]
  Q1 -->|"no, it is events over time"| Q4{"Need debounce, cancel, retry<br/>or to combine streams?"}
  Q4 -->|"yes"| O["Observable and RxJS<br/>then toSignal at the edge"]
  Q4 -->|"no"| Q5{"A GET that depends on signals?"}
  Q5 -->|"yes"| R["httpResource or resource"]
  Q5 -->|"no, a one-off mutation"| H["HttpClient call<br/>guarded against double submit"]
```

### Which flattening operator?

Ask what should happen to the first request when a second one comes. For example, an old search may be dropped. A refund that has started must never be started a second time.

```mermaid
flowchart TB
  Q1{"A new value arrives while the<br/>previous request is still running"}
  Q1 --> Q2{"Is the old request now useless?"}
  Q2 -->|"yes"| SW["switchMap<br/>search box, typeahead, route data"]
  Q2 -->|"no"| Q3{"Must new values be ignored<br/>until the current one finishes?"}
  Q3 -->|"yes"| EX["exhaustMap<br/>Refund button, sign-in, Pay"]
  Q3 -->|"no"| Q4{"Must they run one at a time, in order?"}
  Q4 -->|"yes"| CO["concatMap<br/>ordered saves, an edit queue"]
  Q4 -->|"no"| ME["mergeMap<br/>independent parallel work, with a concurrency limit"]
```

### Which state approach?

```mermaid
flowchart TB
  Q0{"Is the data owned by the server?"}
  Q0 -->|"yes"| SRV["httpResource or a cached query<br/>don't copy it into a store"]
  Q0 -->|"no"| Q1{"Should it survive a refresh<br/>or be shareable as a link?"}
  Q1 -->|"yes"| URL["The URL<br/>route params and query params"]
  Q1 -->|"no"| Q2{"Who reads it?"}
  Q2 -->|"one component"| LOC["A local signal"]
  Q2 -->|"one feature"| SVC["A service with private signals<br/>and public computed values"]
  Q2 -->|"many features, complex updates"| Q3{"Need an event log, time travel<br/>or already invested in NgRx Store?"}
  Q3 -->|"no"| SS["NgRx SignalStore"]
  Q3 -->|"yes"| NG["Classic NgRx Store and Effects"]
```

### Which forms API?

```mermaid
flowchart TB
  Q1{"Is the app on Angular 22 or later?"}
  Q1 -->|"yes"| Q2{"A brand-new form?"}
  Q2 -->|"yes"| SF["Signal Forms"]
  Q2 -->|"no, an existing reactive form"| KEEP["Keep it working<br/>migrate when you next change it<br/>using the compat helpers"]
  Q1 -->|"no"| Q3{"Many fields, dynamic arrays<br/>or async checks?"}
  Q3 -->|"yes"| RF["Typed reactive forms"]
  Q3 -->|"no"| TD["Template-driven forms<br/>or a single signal"]
```

### Which render mode for this route?

```mermaid
flowchart TB
  Q1{"Do crawlers or link previews<br/>need this page's content?"}
  Q1 -->|"no, it is behind sign-in"| CSR["RenderMode.Client<br/>account, admin, checkout steps"]
  Q1 -->|"yes"| Q2{"Same for everyone<br/>and known at build time?"}
  Q2 -->|"yes"| SSG["RenderMode.Prerender<br/>home, help, landing pages"]
  Q2 -->|"no, fresh or per request"| SSR["RenderMode.Server<br/>product pages with live price and stock"]
  SSG -.->|"then"| HYD["Incremental hydration<br/>hydrate on viewport or interaction"]
  SSR -.->|"then"| HYD
```

### Which Azure hosting?

```mermaid
flowchart TB
  Q1{"Does any route render on the server<br/>at request time?"}
  Q1 -->|"no, SPA or prerendered only"| SWA["Static Web Apps<br/>navigationFallback, PR previews, Entra ID"]
  Q1 -->|"yes, SSR"| Q2{"Does the team already ship containers?"}
  Q2 -->|"yes"| ACA["Container Apps<br/>Node SSR in a container"]
  Q2 -->|"no"| APP["App Service<br/>Linux, Node, deployment slots"]
  SWA --> AFD["Azure Front Door<br/>global cache, compression, rules, WAF"]
  ACA --> AFD
  APP --> AFD
```

Static Web Apps does not support Angular SSR. That is why the tree splits there. Details are in [Chapter 16](#ng-azure-deploy).

### When are micro-frontends worth it?

```mermaid
flowchart TB
  Q1{"More than one team ships<br/>into the same app?"}
  Q1 -->|"no"| ONE["One app with feature folders<br/>and lazy routes"]
  Q1 -->|"yes"| Q2{"Are builds or merges the pain?"}
  Q2 -->|"yes"| NX["Nx monorepo<br/>library boundaries, affected, remote cache"]
  Q2 -->|"no"| Q3
  NX --> Q3{"Do teams still need different<br/>release cadences after that?"}
  Q3 -->|"no"| STAY["Stay a modular monolith"]
  Q3 -->|"yes"| Q4{"A legacy app or another<br/>framework to embed?"}
  Q4 -->|"yes"| EL["Angular Elements<br/>or a Native Federation bridge"]
  Q4 -->|"no"| NF["Native Federation remotes<br/>with shared versions pinned"]
```

> **Aha!** Micro-frontends solve a **people and organisation** problem: teams blocking each other's releases. They do not solve a technical problem. If your teams are not blocked, they add cost and give nothing. [Chapter 15](#ng-micro-frontends) explains this fully.

## Rules of thumb

If you only remember three of them, take 1, 2 and 5.

1. **Signals for state, RxJS for events over time.** If the template reads it, it is probably a signal ([Ch 5](#ng-signals), [Ch 6](#ng-rxjs)).
2. **Calculate with `computed`. Never copy values in an `effect`.** An effect that writes a signal usually means a `computed` is missing ([Ch 5](#ng-signals)).
3. **Use effects only when nothing else works.** Use them for localStorage, logging, canvas and outside widgets ([Ch 5](#ng-signals)).
4. **Keep writable signals private.** Share `asReadonly()` or a `computed`, and change state through methods ([Ch 10](#ng-state)).
5. **Always `track` by a stable ID.** Track by `$index` only for fixed lists that never change order ([Ch 2](#ng-templates)).
6. **Data goes down through inputs. Events go up through outputs.** Use `model()` only for real two-way values, such as quantity buttons ([Ch 2](#ng-templates)).
7. **Never change an object you received as an input.** With OnPush, the screen will not notice, and this causes bugs later ([Ch 2](#ng-templates), [Ch 11](#ng-change-detection)).
8. **Call `inject()` in class field start values. Never create a service with `new`.** If you cannot swap it in a test, it is not injected ([Ch 4](#ng-di)).
9. **`providedIn: 'root'` for one shared instance in the whole app.** Component `providers` mean "one instance for each component". You rarely want that for a cart ([Ch 4](#ng-di)).
10. **Lazy-load every route except the first screen** ([Ch 7](#ng-routing)).
11. **Use `@defer` for heavy widgets lower on the page:** reviews, recommendations, chat ([Ch 7](#ng-routing), [Ch 12](#ng-ssr)).
12. **Guards are for user experience, not security.** The API must refuse every request that is not allowed ([Ch 7](#ng-routing), [Ch 9](#ng-http)).
13. **Search uses `switchMap`. Refund and Pay use `exhaustMap`. Saves that must stay in order use `concatMap`** ([Ch 6](#ng-rxjs)).
14. **Every subscription has an owner:** `toSignal`, the `async` pipe or `takeUntilDestroyed` ([Ch 6](#ng-rxjs)).
15. **`httpResource` for reads, plain `HttpClient` calls for writes** ([Ch 6](#ng-rxjs), [Ch 9](#ng-http)).
16. **Server state is not client state.** Do not copy API data into a store. Cache it close to where you fetch it ([Ch 10](#ng-state)).
17. **Put screen state that people may share in the URL:** filters, sort order, page number, selected tab ([Ch 10](#ng-state)).
18. **Numbers stay numbers.** Format prices only when you show them, with pipes that know the locale (country and language) ([Ch 8](#ng-forms), [Ch 13](#ng-a11y-i18n)).
19. **Only one token refresh at a time. Other requests wait for it** ([Ch 9](#ng-http)).
20. **Every request has a correlation ID** (one ID to follow it) that the backend also logs ([Ch 9](#ng-http)).
21. **Never call `bypassSecurityTrust*` on content written by a user or seller** ([Ch 3](#ng-directives-pipes), [Ch 9](#ng-http)).
22. **Do not use `window` or `document` directly in components.** Use `afterNextRender` for browser-only DOM work, so SSR keeps working ([Ch 3](#ng-directives-pipes), [Ch 12](#ng-ssr)).
23. **Without zones, change state through signals, template listeners or `markForCheck`.** A plain field set in a `setTimeout` does not show on screen ([Ch 11](#ng-change-detection)).
24. **Use `ChangeDetectionStrategy.Eager` only as a temporary fix** for outside or old components that need it. Write down why ([Ch 11](#ng-change-detection)).
25. **Give the LCP image (the main picture) `priority`. Give every image a size.** That does most of your LCP and CLS work ([Ch 12](#ng-ssr)).
26. **Set budgets (size limits) in `angular.json` so the build fails.** A dashboard that nobody reads does not help ([Ch 12](#ng-ssr)).
27. **Native HTML elements first, ARIA second.** A `button` is better than a `div` with three ARIA attributes ([Ch 13](#ng-a11y-i18n)).
28. **Test behaviour through the DOM. Fake only the network.** Tests that fake everything prove nothing about the coupon field ([Ch 14](#ng-testing)).
29. **A few reliable Playwright tests on the money paths are better than hundreds of flaky ones** (tests that fail at random) ([Ch 14](#ng-testing)).
30. **First use a monorepo with boundaries. Use micro-frontends only when teams really need different release times** ([Ch 15](#ng-micro-frontends)).
31. **Build once, deploy everywhere.** Put values that differ by environment in runtime config. Never put secrets in the bundle ([Ch 16](#ng-azure-deploy)).
32. **Upgrade one major version at a time, with `ng update`.** Read the update guide before each step ([Ch 17](#ng-migration)).
33. **Measure real users, not only Lighthouse.** Test scores on your laptop say little about Radha's phone ([Ch 12](#ng-ssr), [Ch 16](#ng-azure-deploy)).

## Folder structure blueprint

One app and nine teams need different folders. Both ways are here.

### A standalone app (the Storefront in year 2)

Group files by **feature**, not by file type. Each feature owns its routes, components, state and API client.

```text
quickcart-storefront/
├─ angular.json
├─ package.json
├─ proxy.conf.json                 dev-only: /api to the mock or real API
├─ public/                         copied as-is: favicon, robots.txt, config.json
└─ src/
   ├─ index.html
   ├─ main.ts                      bootstrapApplication(App, appConfig)
   ├─ main.server.ts               server bootstrap for SSR
   ├─ server.ts                    the Node server that renders pages
   ├─ styles.scss
   └─ app/
      ├─ app.ts  app.html  app.scss
      ├─ app.config.ts             router, HTTP, hydration, initialisers
      ├─ app.config.server.ts
      ├─ app.routes.ts             lazy routes only
      ├─ app.routes.server.ts      RenderMode per route
      ├─ core/                     app-wide singletons, used once
      │  ├─ auth/                  auth-store.ts, guards.ts
      │  ├─ config/                runtime-config.ts
      │  └─ http/                  interceptors.ts
      ├─ shared/                   stateless and reusable
      │  ├─ ui/                    button/, price-tag/, skeleton/
      │  └─ pipes/                 discounted-price-pipe.ts
      └─ features/
         ├─ catalog/
         │  ├─ catalog.routes.ts
         │  ├─ category-page/      category-page.ts .html .scss
         │  ├─ product-card/       product-card.ts .html .scss
         │  └─ data/               catalog-api.ts
         ├─ product/
         ├─ cart/
         │  ├─ cart-store.ts
         │  ├─ cart-badge/
         │  └─ cart-page/
         └─ checkout/
```

Three rules keep this structure healthy:

- `features` never import from each other directly (share through `shared` or `core`).
- `shared` holds nothing that has app state.
- `core` is provided once at the root.

### An Nx workspace (year 4, nine teams)

```text
quickcart/
├─ nx.json
├─ package.json                    one version of Angular for everyone
├─ eslint.config.mjs               module boundary rules
├─ apps/
│  ├─ storefront/                  thin SSR host: routes and providers only
│  ├─ storefront-e2e/              Playwright
│  ├─ admin/                       Admin shell, a Native Federation host
│  └─ admin-warehouse/             remote: the ex-NorthStar warehouse screens
└─ libs/
   ├─ storefront/
   │  ├─ feature-catalog/          tags: scope:storefront, type:feature
   │  ├─ feature-checkout/         tags: scope:storefront, type:feature
   │  ├─ data-access-cart/         tags: scope:storefront, type:data-access
   │  └─ ui-product/               tags: scope:storefront, type:ui
   ├─ admin/
   │  ├─ feature-orders/           tags: scope:admin, type:feature
   │  └─ feature-sellers/
   └─ shared/
      ├─ ui-design-system/         tags: scope:shared, type:ui
      ├─ data-access-auth/         tags: scope:shared, type:data-access
      └─ util-formatting/          tags: scope:shared, type:util
```

The tags turn the folder structure into rules. The lint tool can check them with Nx's module boundary rule:

| A library of type… | May depend on… |
|---|---|
| `feature` | `feature`, `ui`, `data-access`, `util` |
| `ui` | `ui`, `util` |
| `data-access` | `data-access`, `util` |
| `util` | `util` only |

| A library of scope… | May depend on… |
|---|---|
| `storefront` | `storefront`, `shared` |
| `admin` | `admin`, `shared` |
| `shared` | `shared` only |

Here are the same two tables as one picture. An arrow means "may depend on". Any other import fails the lint check:

```mermaid
flowchart TB
  subgraph TYPE["By type"]
    feat["feature<br/>may also use other features"]
    ui["ui<br/>may also use other ui"]
    da["data-access<br/>may also use other data-access"]
    util["util<br/>util only"]
  end
  subgraph SCOPE["By scope"]
    sf["storefront"]
    adm["admin"]
    sh["shared<br/>shared only"]
  end
  feat --> ui
  feat --> da
  feat --> util
  ui --> util
  da --> util
  sf --> sh
  adm --> sh
```

## Performance checklist

Do not start at the top with every small problem. First ask what is slow. For example, if the first picture comes late, look under Loading. If typing feels heavy, look under Rendering.

**Loading**

- Every route except the first page is lazy (`loadComponent`, `loadChildren`) ([Ch 7](#ng-routing)).
- Widgets lower on the page are inside `@defer (on viewport; prefetch on idle)` ([Ch 7](#ng-routing)).
- Bundle size limits are set in `angular.json` and fail the build ([Ch 12](#ng-ssr)).
- This month, you read the `ng build --stats-json` output in a bundle analyser, and nothing surprised you ([Ch 12](#ng-ssr)).
- Public pages are built on the server or at build time. Incremental hydration makes parts active when needed ([Ch 12](#ng-ssr)).
- The HTTP transfer cache stops the browser from fetching again what the server just fetched ([Ch 9](#ng-http), [Ch 12](#ng-ssr)).
- Every image uses `NgOptimizedImage`, with a size or `fill`. The LCP image has `priority` ([Ch 12](#ng-ssr)).
- Azure Front Door caches static files close to users, with hashed file names and long cache times. `index.html` is not cached for long ([Ch 16](#ng-azure-deploy)).

**Rendering**

- Components are OnPush (the default) and read state from signals ([Ch 11](#ng-change-detection)).
- No template calls a function that does real work. Use a `computed` or a pure pipe instead ([Ch 3](#ng-directives-pipes), [Ch 5](#ng-signals)).
- Every `@for` tracks by a stable ID ([Ch 2](#ng-templates)).
- Lists longer than a few hundred rows use CDK virtual scrolling (only visible rows are drawn) ([Ch 2](#ng-templates)).
- `ChangeDetectionStrategy.Eager` appears only where you wrote down the reason, for old or outside code ([Ch 11](#ng-change-detection)).
- A timer that ticks once a second updates one signal, not the whole page ([Ch 11](#ng-change-detection)).

**Runtime**

- Search boxes debounce and cancel with `switchMap` ([Ch 6](#ng-rxjs)).
- No subscription lives longer than its component ([Ch 6](#ng-rxjs)).
- Admin tabs that stay open long are tested for memory growth over hours, not minutes ([Ch 6](#ng-rxjs)).
- Heavy calculations run in a web worker (`ng generate web-worker`), not on the main thread.

**Measuring**

- Core Web Vitals "good" limits at the 75th percentile (75 of 100 visits): LCP within 2.5 s, INP within 200 ms, CLS within 0.1 ([Ch 12](#ng-ssr)).
- You measure with Angular DevTools and the browser's Performance panel before you optimise anything ([Ch 11](#ng-change-detection)).
- Real-user monitoring with the Application Insights browser SDK shows numbers from real phones ([Ch 16](#ng-azure-deploy)).

## Security checklist

> **Rohan:** "The guard hides the refund page from everybody else. So it's safe?"
>
> **Anjali:** "It's hidden. It's safe when the API says no as well."

Every check has its place:

```mermaid
flowchart LR
  subgraph EDGE["Edge and host"]
    afd["Azure Front Door, the SSR server<br/>or staticwebapp.config.json<br/>security headers, Cache-Control"]
  end
  subgraph BROWSER["Browser"]
    app["Angular app<br/>sanitiser on, no bypass<br/>guards are UX only, no secrets"]
    pol["CSP and Trusted Types<br/>refuse unexpected scripts"]
  end
  subgraph SERVER["Server side"]
    bff["BFF<br/>tokens in HttpOnly cookies<br/>checks the XSRF header"]
    api["APIs<br/>authorise every request"]
    kv["Key Vault<br/>server secrets"]
  end
  afd -->|"page and headers"| app
  afd -.->|"the CSP header turns it on"| pol
  app -->|"cookie and XSRF header"| bff
  bff --> api
  api -.-> kv
```

- Nothing calls `bypassSecurityTrust*` on content written by a user or seller. Any remaining call has a code comment that explains why it is safe ([Ch 3](#ng-directives-pipes)).
- Untrusted HTML is bound only through `[innerHTML]`, so Angular cleans it. Plain text bindings are better ([Ch 9](#ng-http)).
- No code writes `innerHTML` or `outerHTML` directly on a native element ([Ch 3](#ng-directives-pipes)).
- A strict Content Security Policy (CSP: rules about which scripts may run) is set. Where inline styles need it, use Angular's nonce support (`ngCspNonce` or the `CSP_NONCE` token) ([Ch 9](#ng-http)).
- Trusted Types are enforced, with the policy names in Angular's security guide ([Ch 9](#ng-http)).
- Tokens stay behind a BFF in HttpOnly, Secure, SameSite cookies, never in `localStorage` ([Ch 9](#ng-http)).
- XSRF is set up with `withXsrfConfiguration` to match the backend. Angular adds the header only to requests that change data and use relative URLs ([Ch 9](#ng-http)).
- Route guards are for user experience. The API checks permission for every request itself ([Ch 7](#ng-routing)).
- No secrets in the bundle. Everything in `environment.ts` or `config.json` is public. Server secrets live in Key Vault ([Ch 16](#ng-azure-deploy)).
- Redirect targets such as `returnUrl` are checked against an allowlist (list of allowed values) ([Ch 7](#ng-routing)).
- Security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, HSTS) are set in `staticwebapp.config.json`, the SSR server or Front Door rules ([Ch 16](#ng-azure-deploy)).
- SSR pages with personal data are never cached at the edge. Check `Cache-Control` on every server-built route ([Ch 12](#ng-ssr), [Ch 16](#ng-azure-deploy)).
- Templates are never built from user input. The app ships only AOT-compiled code (compiled before it runs), which is the default ([Ch 1](#ng-mental-model)).
- Outside packages are checked and updated, and Angular is on a supported version. v20 left LTS on 28 November 2026 ([Ch 17](#ng-migration)).

## Accessibility checklist

Some shoppers use only a keyboard, and some listen to the page. For example, "Added to cart" helps them only if the screen reader says it.

- Use a `button` for actions and an `a` with `href` (or `routerLink`) for moving to a page. Never a clickable `div` ([Ch 13](#ng-a11y-i18n)).
- Every input has a visible `label`. Errors are linked with `aria-describedby`, and invalid fields set `aria-invalid` ([Ch 8](#ng-forms), [Ch 13](#ng-a11y-i18n)).
- Everything works with a keyboard. Focus (the active element) is always visible. Only modal dialogs trap focus (CDK `FocusTrap`) ([Ch 13](#ng-a11y-i18n)).
- Focus moves to a sensible place after a route change and when a dialog closes ([Ch 7](#ng-routing), [Ch 13](#ng-a11y-i18n)).
- Screen readers hear changes such as "Added to cart", through the CDK `LiveAnnouncer` or a polite live region ([Ch 13](#ng-a11y-i18n)).
- Complex widgets use Angular Aria or CDK patterns, not ARIA written by hand. Examples are listbox, combobox, tabs and menus. Check the Angular Aria docs for the current list ([Ch 13](#ng-a11y-i18n)).
- Colour contrast meets WCAG AA (an accessibility standard): 4.5:1 for normal text, 3:1 for large text and UI parts. Never use only colour to show errors or stock status ([Ch 13](#ng-a11y-i18n)).
- Animations and view transitions obey `prefers-reduced-motion` (the user's "less movement" setting) ([Ch 7](#ng-routing)).
- Every page has its own title (the route `title` property). The `lang` of the `html` element matches the locale ([Ch 13](#ng-a11y-i18n)).
- Images have useful `alt` text. Decoration images use an empty `alt` ([Ch 12](#ng-ssr)).
- Touch targets are at least 24 by 24 CSS pixels (WCAG 2.2 AA) ([Ch 13](#ng-a11y-i18n)).
- The template accessibility rules of angular-eslint run in CI, and Playwright runs axe checks on important pages ([Ch 14](#ng-testing)).
- Before each launch, someone completes checkout using only a keyboard, and again with a screen reader ([Ch 13](#ng-a11y-i18n)).

## CLI commands you'll actually use

Here are the commands for daily work and for migrations.

```bash
# Create
ng new quickcart-storefront --ssr --style=scss      # the SSR storefront
ng new quickcart-admin --no-ssr --style=scss        # the client-rendered Admin

# Generate (CLI v20+ names: cart-badge.ts, cart-badge.html)
ng generate component features/cart/cart-badge      # short form: ng g c
ng generate service features/cart/cart-store
ng generate directive shared/zoom-on-hover
ng generate pipe shared/pipes/discounted-price
ng generate guard core/auth/is-admin                # functional by default
ng generate interceptor core/http/correlation-id    # functional by default
ng generate web-worker features/search/ranker

# Run, build, test
ng serve --proxy-config proxy.conf.json
ng build                                            # production configuration by default
ng build --stats-json                               # stats.json for a bundle analyser
ng test                                             # Vitest in new projects
npx playwright test                                 # E2E, once Playwright is set up

# Add capabilities
ng add @angular/ssr
ng add @angular/localize
ng add @angular/material
ng add angular-eslint
ng lint

# Internationalisation
ng extract-i18n --output-path src/locale
ng build --localize

# Upgrade one major version at a time
ng update                                           # shows what can be updated
ng update @angular/core@22 @angular/cli@22
ng version

# Code migrations (run `ng generate @angular/core:` to see the current list)
ng generate @angular/core:standalone                # three passes: convert, prune NgModules, switch bootstrap
ng generate @angular/core:control-flow
ng generate @angular/core:inject
ng generate @angular/core:signal-input-migration
ng generate @angular/core:signal-queries-migration
ng generate @angular/core:output-migration
ng generate @angular/core:route-lazy-loading
ng generate @angular/core:self-closing-tag

# Let your AI assistant use the CLI's MCP server
npx @angular/cli mcp
```

> **Try this yourself:** Run each migration on a clean branch, one per commit, and run the tests between them. If something breaks, you know which migration did it. [Chapter 17](#ng-migration) shows the order QuickCart used on NorthStar's portal.

## Angular 22 defaults at a glance

You get all this without choosing anything. The last column is for the day when you need something else.

| Setting | Angular 22 behaviour | How to opt out, or back in |
|---|---|---|
| Components | Standalone | `standalone: false` to declare a component in an NgModule |
| Change detection strategy | OnPush when `changeDetection` isn't set | `changeDetection: ChangeDetectionStrategy.Eager`; `ng update` adds it to existing components |
| Change detection scheduling | Zoneless for new apps (since v21) | `provideZoneChangeDetection()` plus `zone.js` in the polyfills |
| HTTP backend | `FetchBackend`; `withFetch()` is deprecated | `withXhr()` for XHR features such as upload progress (shape only) |
| Hydration | Incremental hydration with automatic event replay, via `provideClientHydration()` | `withNoIncrementalHydration()` |
| Router parameter inheritance | `paramsInheritanceStrategy: 'always'` | `withRouterConfig({ paramsInheritanceStrategy: 'emptyOnly' })` |
| View transitions | Stable as of 22.3, opt-in with `withViewTransitions()` | Leave the feature out |
| Unit tests | Vitest through `@angular/build:unit-test`, jsdom by default | Karma is still supported for existing projects |
| Build | The application builder: esbuild and Vite | Older projects can migrate through `ng update` (check the update guide) |
| TypeScript | Strict mode and strict templates in new projects; v22 works with TypeScript 6 | Don't loosen them |
| File names | `product-card.ts`, `cart-store.ts` | The older `.component.ts` style still works |
| Control flow | `@if`, `@for`, `@switch` | `*ngIf`, `*ngFor` and `*ngSwitch` still work but are deprecated since v20 |
| Async signals | `resource`, `httpResource` and `rxResource` are stable | |
| Forms | Signal Forms stable (needs v21+); reactive and template-driven forms fully supported | Mix them with `@angular/forms/signals/compat` |
| Accessibility | Angular Aria stable | |
| Removed in v22 | `ComponentFactoryResolver` and `ComponentFactory`, the HammerJS integration, `provideRoutes` | See the legacy table above |
| Releases | One major every 12 months, four to six minors each; v23 expected around June 2027 | |
| Support | From v22: 12 months active plus 12 months LTS. v22: active to June 2027, LTS to June 2028. v21: LTS to June 2027. v20: out of support since 28 November 2026 | |
| Node.js and TypeScript minimums | Change per release | Check the version compatibility table on angular.dev |

## Next steps

- [The QuickCart frontend story](#ng-story)
- [Chapter 17 · Migrating a legacy Angular app](#ng-migration)

## Sources

- angular.dev: [Components guide](https://angular.dev/guide/components) and [Control flow guide](https://angular.dev/guide/templates/control-flow)
- angular.dev: [Deferrable views guide](https://angular.dev/guide/templates/defer)
- angular.dev: [Signals guide](https://angular.dev/guide/signals)
- angular.dev: [Dependency injection guide](https://angular.dev/guide/di)
- angular.dev: [Routing guide](https://angular.dev/guide/routing)
- angular.dev: [Forms guide](https://angular.dev/guide/forms), including Signal Forms
- angular.dev: [HTTP client guide](https://angular.dev/guide/http)
- angular.dev: [Server-side and hybrid rendering guide](https://angular.dev/guide/ssr), [Hydration guide](https://angular.dev/guide/hydration) and [Incremental hydration guide](https://angular.dev/guide/incremental-hydration)
- angular.dev: [Zoneless guide](https://angular.dev/guide/zoneless)
- angular.dev: [Image optimisation guide](https://angular.dev/guide/image-optimization)
- angular.dev: [Testing guide](https://angular.dev/guide/testing)
- angular.dev: [Security guide](https://angular.dev/best-practices/security) and [Accessibility guide](https://angular.dev/best-practices/a11y)
- angular.dev: [Internationalisation guide](https://angular.dev/guide/i18n)
- angular.dev: [Angular coding style guide](https://angular.dev/style-guide)
- angular.dev: [Migrations reference](https://angular.dev/reference/migrations), [Update guide](https://angular.dev/update-guide), [Release schedule](https://angular.dev/reference/releases) and [Version compatibility](https://angular.dev/reference/versions)
- angular.dev: [Angular CLI reference](https://angular.dev/tools/cli) and [Angular CLI MCP server setup](https://angular.dev/ai/mcp)
- The Angular blog: [blog.angular.dev](https://blog.angular.dev)
- RxJS documentation: [rxjs.dev](https://rxjs.dev)
- NgRx documentation: [ngrx.io](https://ngrx.io)
- Nx documentation: [nx.dev](https://nx.dev), including enforcing module boundaries
- Native Federation: [@angular-architects/native-federation on npm](https://www.npmjs.com/package/@angular-architects/native-federation)
- Playwright documentation: [playwright.dev](https://playwright.dev)
- Vitest documentation: [vitest.dev](https://vitest.dev)
- web.dev: [Web Vitals](https://web.dev/articles/vitals)
- WAI-ARIA Authoring Practices Guide: [w3.org/WAI/ARIA/apg](https://www.w3.org/WAI/ARIA/apg/)
- W3C: [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- MDN Web Docs: [Content Security Policy](https://developer.mozilla.org/docs/Web/HTTP/CSP)
- Microsoft Learn: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/), [Azure App Service](https://learn.microsoft.com/azure/app-service/), [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/) and [Azure Front Door](https://learn.microsoft.com/azure/frontdoor/)
- Microsoft Learn: [Application Insights JavaScript SDK](https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk)
