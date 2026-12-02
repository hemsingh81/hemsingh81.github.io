---
title: Modern Angular cheat sheet
track: Angular
date: 2026-12-01
summary: A dense, skimmable Angular 22 reference with legacy-to-modern mappings, one-line API snippets, decision trees, rules of thumb, folder blueprints, checklists and the CLI commands you'll actually use.
---

## In short

This is the page to keep open in a second tab while you code. It's dense on purpose: every row, snippet and rule is taught properly in a chapter, and the links take you there when you need the *why*. Everything targets **Angular 22** as of December 2026. Snippets marked **shape only** have the right structure, but check exact names against the docs for your version.

If you're new, read [the QuickCart frontend story](#ng-story) first. If you're upgrading an older app, start with the first table below and then go to [Chapter 17](#ng-migration).

## Legacy to modern in one table

The left column is what you'll find in most real codebases, including Tarun's launch-month prototype and NorthStar's Angular 8 portal. The right column is what you write today.

| Legacy | Modern (Angular 22) | What changes for you | Chapter |
|---|---|---|---|
| `@NgModule({ declarations })` and a giant `SharedModule` | Standalone components with their own `imports` | Each file shows what it uses. No more hunting for where a pipe is declared | [Ch 1](#ng-mental-model) |
| `standalone: true` on every component | Leave it out: standalone is the default since v19 | Less noise. Write `standalone: false` only for code that still lives in an NgModule | [Ch 1](#ng-mental-model) |
| `platformBrowserDynamic().bootstrapModule(AppModule)` | `bootstrapApplication(App, appConfig)` | One root component plus a list of providers | [Ch 1](#ng-mental-model) |
| Webpack browser builder | The application builder (esbuild and Vite) | Builds in seconds; one builder for browser and server bundles | [Ch 1](#ng-mental-model) |
| `product-card.component.ts` | `product-card.ts` (CLI v20 and later) | Shorter names. Old names still work, so don't rename for the sake of it | [Ch 1](#ng-mental-model) |
| `@Input() product!: Product` | `readonly product = input.required<Product>()` | A signal you can use in `computed`; no `ngOnChanges` | [Ch 2](#ng-templates) |
| `@Output() added = new EventEmitter<Item>()` | `readonly added = output<Item>()` | Lighter, and no RxJS dependency | [Ch 2](#ng-templates) |
| `@Input() value` plus `@Output() valueChange` | `readonly value = model(1)` | Two-way binding `[(value)]` in one line | [Ch 2](#ng-templates) |
| `@ViewChild('box') box!: ElementRef` | `private readonly box = viewChild.required<ElementRef>('box')` | A signal; no guessing which lifecycle hook it's ready in | [Ch 2](#ng-templates) |
| `@ContentChildren(Tab) tabs!: QueryList<Tab>` | `readonly tabs = contentChildren(Tab)` | A signal of a read-only array | [Ch 2](#ng-templates) |
| `*ngIf="x; else other"` | `@if (x) { … } @else { … }` | No import; better type narrowing. `*ngIf` is deprecated since v20 | [Ch 2](#ng-templates) |
| `*ngFor="let p of items; trackBy: byId"` | `@for (p of items(); track p.id) { … } @empty { … }` | `track` is required, so the "every row re-created" bug can't ship | [Ch 2](#ng-templates) |
| `[ngSwitch]` with `*ngSwitchCase` | `@switch (x) { @case (a) { … } @default { … } }` | Reads like the logic it is | [Ch 2](#ng-templates) |
| `*ngIf="data$ \| async as data"` | `@let data = items();` or `@if (order(); as o)` | Local template variables without tricks | [Ch 2](#ng-templates) |
| `@HostBinding` and `@HostListener` | `host: { '[class.active]': 'active()', '(click)': 'toggle()' }` | All host behaviour in one place, type-checked | [Ch 3](#ng-directives-pipes) |
| `document.querySelector` in a component | `viewChild()` plus `Renderer2` inside `afterNextRender()` | Works with SSR, and doesn't leak listeners | [Ch 3](#ng-directives-pipes) |
| `afterRender()` | `afterEveryRender()` (renamed in v20) | Same idea, clearer name; use phases | [Ch 3](#ng-directives-pipes) |
| Impure pipe doing heavy work | Pure pipe or a `computed()` | Runs when its input changes, not on every check | [Ch 3](#ng-directives-pipes) |
| `constructor(private http: HttpClient)` | `private readonly http = inject(HttpClient)` | Works in functions, guards and interceptors; plays nicely with inheritance | [Ch 4](#ng-di) |
| `APP_INITIALIZER` multi-provider | `provideAppInitializer(() => inject(RuntimeConfig).load())` | Typed and short | [Ch 4](#ng-di) |
| `providers: [CartService]` on a component | `@Injectable({ providedIn: 'root' })` | One instance app-wide, so the badge and the cart page agree | [Ch 4](#ng-di) |
| `new PriceService(new TaxService())` | Ask for it with `inject()` | Testable: swap a provider instead of rewriting code | [Ch 4](#ng-di) |
| Getters that compute in templates | `computed()` | Cached; recalculates only when its sources change | [Ch 5](#ng-signals) |
| `ngOnChanges` to derive state from inputs | `computed()`, or `linkedSignal()` if the user can override it | Derived values stay correct automatically | [Ch 5](#ng-signals) |
| `ngOnDestroy` plus `Subject` plus `takeUntil` | `takeUntilDestroyed()` or `DestroyRef.onDestroy()` | No forgotten `next()` and `complete()` | [Ch 6](#ng-rxjs) |
| `subscribe` with hand-written `loading` and `error` flags | `httpResource()`, `resource()` or `rxResource()` | Value, status and error as signals; stable in v22 | [Ch 6](#ng-rxjs) |
| `RouterModule.forRoot(routes)` | `provideRouter(routes, withComponentInputBinding())` | Features are opt-in functions | [Ch 7](#ng-routing) |
| `loadChildren: './x.module#XModule'` | `loadComponent: () => import('./x').then((m) => m.X)` | Lazy routes with no module | [Ch 7](#ng-routing) |
| Class guard that `implements CanActivate` | `export const isAdmin: CanActivateFn = () => …` | A function using `inject()`; trivial to test | [Ch 7](#ng-routing) |
| `CanLoad` | `canMatch` | The route doesn't match and its code isn't downloaded | [Ch 7](#ng-routing) |
| `ActivatedRoute.paramMap.subscribe(…)` | `withComponentInputBinding()` plus `input()` | Route params arrive as component inputs | [Ch 7](#ng-routing) |
| `provideRoutes()` | `provideRouter()` or route-level `providers` | `provideRoutes` was removed in v22 | [Ch 7](#ng-routing) |
| Untyped `FormGroup` with `any` values | Typed reactive forms, or Signal Forms | The price stays a number, never the string "1,299.00" | [Ch 8](#ng-forms) |
| Large `ngModel` template-driven forms | Signal Forms: `form(model, schema)` plus `[formField]` | Rules live in one schema; state is signals | [Ch 8](#ng-forms) |
| `ControlValueAccessor` for a new custom control | `FormValueControl` with a `value` model | Far less code. Never implement both on one component | [Ch 8](#ng-forms) |
| Class interceptor registered with `HTTP_INTERCEPTORS` | `HttpInterceptorFn` with `withInterceptors([…])` | Explicit order; no multi-provider | [Ch 9](#ng-http) |
| `provideHttpClient(withFetch())` | `provideHttpClient()`: fetch is the default in v22 | Delete `withFetch()`; it's deprecated | [Ch 9](#ng-http) |
| `bypassSecurityTrustHtml` on seller content | Bind `[innerHTML]` and let Angular sanitise; add CSP and Trusted Types | A script in a description stays inert | [Ch 3](#ng-directives-pipes), [Ch 9](#ng-http) |
| Access tokens in `localStorage` | A BFF with HttpOnly cookies plus XSRF protection | Tokens never reach JavaScript | [Ch 9](#ng-http) |
| A "god service" with 40 `BehaviorSubject`s | A service with private signals, or NgRx SignalStore | Synchronous reads; derived state with `computed` | [Ch 10](#ng-state) |
| Zone.js in the polyfills | Zoneless: no Zone.js; `provideZonelessChangeDetection()` where needed | The default for new apps since v21 | [Ch 11](#ng-change-detection) |
| `ChangeDetectionStrategy.Default` | OnPush by default in v22; the old behaviour is `ChangeDetectionStrategy.Eager` | Fewer checks. In-place mutation bugs become visible | [Ch 11](#ng-change-detection) |
| Waiting on `NgZone.onStable` or `onMicrotaskEmpty` | `afterNextRender()` or `afterEveryRender()`; `PendingTasks` for SSR | Zone events don't fire under zoneless | [Ch 11](#ng-change-detection) |
| `@nguniversal/express-engine` (Angular Universal) | `@angular/ssr` with a `RenderMode` per route | SSR, prerendering and CSR side by side in one app | [Ch 12](#ng-ssr) |
| Destructive hydration (throw away and re-render) | `provideClientHydration()`, incremental by default in v22 | No flicker; parts wake up when needed; early clicks are replayed | [Ch 12](#ng-ssr) |
| A plain `<img src>` with no size | `NgOptimizedImage`: `ngSrc`, `width` and `height`, `priority` | Better LCP, no layout shift | [Ch 12](#ng-ssr) |
| Hand-rolled ARIA dropdowns | Angular Aria (stable in v22) and the CDK | Keyboard and screen reader behaviour built in | [Ch 13](#ng-a11y-i18n) |
| Karma and Jasmine | Vitest, the default for new projects | Faster; jsdom by default; Karma still supported for existing projects | [Ch 14](#ng-testing) |
| `fakeAsync` and `tick` everywhere | `await fixture.whenStable()` with the zoneless TestBed | Tests schedule work the way the app does | [Ch 14](#ng-testing) |
| Protractor | Playwright | Protractor is long gone; Playwright waits for you | [Ch 14](#ng-testing) |
| Webpack Module Federation through custom builders | Native Federation with the esbuild builder, or Module Federation through Nx | Works with the default builder | [Ch 15](#ng-micro-frontends) |
| One `environment.ts` per build, with file replacements | Runtime config loaded at start-up with `provideAppInitializer` | Build once, deploy the same bundle everywhere | [Ch 16](#ng-azure-deploy) |
| `ComponentFactoryResolver` and `ComponentFactory` | `ViewContainerRef.createComponent()` or `createComponent()` | Removed in v22 | [Ch 17](#ng-migration) |
| HammerJS gestures through `HammerModule` | Pointer events, or a maintained gesture library | The HammerJS integration was removed in v22 | [Ch 17](#ng-migration) |
| TSLint with codelyzer | ESLint with angular-eslint | Template-aware rules, including accessibility | [Ch 17](#ng-migration) |
| RxJS 6 import paths | Current RxJS, imported from `rxjs` | Check the RxJS migration notes for operator changes | [Ch 17](#ng-migration) |

> **Watch out!** "Deprecated" is not "removed". `*ngIf`, `*ngFor` and `*ngSwitch` still work in v22. Plan the migration with `ng generate @angular/core:control-flow`; don't panic-rewrite.

## Core APIs in one line each

### Signals

- `signal(v)`: a writable value. Change it with `.set(v)` or `.update((old) => new)`. Expose it with `.asReadonly()`.
- `computed(() => …)`: a read-only value derived from other signals, cached until a source changes.
- `linkedSignal(() => …)`: derived **and** writable; resets when its source changes. Also takes `{ source, computation }`.
- `effect(() => …)`: runs when the signals it reads change. The docs call it "the last API you reach for": use it only to sync to non-signal APIs.
- `untracked(() => …)`: read signals without depending on them.
- `afterRenderEffect(…)`: an effect that runs after rendering, in phases, for DOM work.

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

- `input<T>()` / `input.required<T>()`: a read-only signal set by the parent. Add `{ transform: booleanAttribute }` for bare attributes.
- `output<T>()`: an event the parent listens to with `(name)="…"`. Emit with `.emit(value)`.
- `model<T>()`: a writable input for two-way binding with `[(name)]`.
- `viewChild()`, `viewChildren()`, `contentChild()`, `contentChildren()`: queries as signals, with `.required` variants.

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

- `@if (cond) { } @else if (other) { } @else { }`: conditional blocks; `@if (x(); as v)` names the value.
- `@for (item of items(); track item.id) { } @empty { }`: loops; `track` is required. `$index`, `$first`, `$last`, `$even`, `$odd` and `$count` are available.
- `@switch (v) { @case (a) { } @default { } }`: one of many.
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

- `@defer (on viewport) { }`: download and render a block only when a trigger fires. Triggers: `on idle`, `on viewport`, `on interaction`, `on hover`, `on immediate`, `on timer(500ms)`, `when cond`, plus `prefetch on …`.
- Sub-blocks: `@placeholder (minimum 300ms)`, `@loading (after 100ms; minimum 500ms)` and `@error`.
- With SSR, `hydrate on …` decides when server-rendered HTML becomes interactive: `hydrate on viewport`, `interaction`, `hover`, `idle`, `immediate`, `timer(…)`, `hydrate when cond` and `hydrate never`.
- v22.3 added a `scrollMargin` option to the viewport trigger; check the defer guide for its syntax.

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

- `inject(Token)`: get a dependency inside an injection context (field initialisers, constructors, provider factories, guards, interceptors).
- `@Injectable({ providedIn: 'root' })`: an app-wide singleton that's tree-shaken if unused.
- `new InjectionToken<T>('name')`: a key for non-class values such as config.
- `{ provide, useValue | useClass | useFactory | useExisting, multi? }`: provider recipes.
- Route-level `providers: […]`: a new environment injector for that route subtree.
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
- Functional guards: `CanActivateFn`, `CanMatchFn`, `CanDeactivateFn`; data loading with `ResolveFn`; redirect with `RedirectCommand`.
- Features: `withComponentInputBinding()`, `withViewTransitions()` (stable as of 22.3), `withPreloading(…)`, `withRouterConfig(…)`.
- Route `title` sets the document title per page.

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

- **Typed reactive forms**: `NonNullableFormBuilder`, `FormGroup`, `FormArray`, sync and async validators, `ControlValueAccessor` for custom controls.
- **Signal Forms** (stable in v22, from `@angular/forms/signals`): `form(modelSignal, schemaFn)` returns a field tree; bind with `[formField]`; read state by calling the field, such as `f.email().invalid()`; submit with `submit(form, { action })`.
- Validators and rules include `required`, `email`, `min`, `max`, `minLength`, `maxLength`, `pattern`, `validate`, `validateHttp`, `validateStandardSchema`, `applyEach`, `applyWhen`, `disabled`, `hidden`, `readonly` and `debounce`.
- Migration helpers live in `@angular/forms/signals/compat`.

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

- `provideHttpClient(withInterceptors([…]))`: functional interceptors, run in order. The fetch backend is the default in v22; `withXhr()` keeps XHR for upload progress (shape only).
- `HttpInterceptorFn = (req, next) => next(req.clone(…))`.
- `HttpContextToken`: per-request flags such as "skip auth" or "no retry".
- `withXsrfConfiguration({ cookieName, headerName })`: match your backend's anti-forgery names.
- `HttpClient.query()` (v22.3) sends the HTTP QUERY method; check your backend supports it before you reach for it.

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

One GET through that chain, where a retry keeps the same correlation ID because `retryReads` runs after `correlationId`:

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

- `httpResource<T>(() => url)`: a GET as signals, re-fetched when the signals in the URL change. Variants `.text()`, `.blob()` and `.arrayBuffer()`; a `parse` option validates the response (for example with Zod). For reads only, never mutations.
- `resource({ params, loader })`: any async loader. The loader gets `{ params, previous, abortSignal }`. If `params` returns `undefined`, the status is `idle`. A `stream` option exists for streaming values.
- `rxResource({ params, stream })` from `@angular/core/rxjs-interop`: the same idea with an Observable (shape only).
- Members: `value()`, `hasValue()`, `error()`, `isLoading()`, `status()` and `reload()`. Statuses: `'idle'`, `'loading'`, `'reloading'`, `'resolved'`, `'error'` and `'local'`.

How a resource moves between those six statuses; from any of them, new `params` start a fresh load and `undefined` params return it to idle:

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

> **Watch out!** Reading `value()` while a resource is in the error state throws. Guard with `hasValue()` first, exactly as above.

### RxJS interop

- `toSignal(obs$, { initialValue })`: subscribe once, expose the latest value as a signal; unsubscribes on destroy.
- `toObservable(sig)`: turn a signal into a stream so you can debounce or `switchMap` it.
- `takeUntilDestroyed(destroyRef?)`: complete a subscription when the component or service is destroyed.
- `outputFromObservable()` and `outputToObservable()`: bridge outputs and streams.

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

- `provideClientHydration()`: hydration, with **incremental hydration and event replay on by default** in v22. Opt out with `withNoIncrementalHydration()`. Tune the HTTP transfer cache with `withHttpTransferCacheOptions(…)`.
- `app.routes.server.ts`: a `RenderMode` per route: `Server`, `Prerender` or `Client` (shape only).
- `afterNextRender(fn)` / `afterEveryRender(fn)`: browser-only DOM work after rendering. Phases: `earlyRead`, `write`, `mixedReadWrite` (the default) and `read`. They never run on the server.
- `PendingTasks` and `pendingUntilEvent()`: tell SSR to wait for work that isn't an HTTP call.
- `NgOptimizedImage`: `ngSrc`, `width` and `height` or `fill`, `priority` for the LCP image, and image CDN loaders.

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

- Vitest is the default runner (`ng test`); the TestBed is zoneless by default, so prefer `await fixture.whenStable()`.
- `fixture.componentRef.setInput('name', value)`: set signal inputs in tests.
- `provideHttpClient()` plus `provideHttpClientTesting()` and `HttpTestingController`: test at the network boundary.
- Component harnesses (CDK) and Angular Testing Library: test what the user sees.
- Playwright for end-to-end tests of the money paths.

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

### Signal or Observable?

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

SSR for Angular is not a supported Static Web Apps scenario, which is why the tree splits there. Details in [Chapter 16](#ng-azure-deploy).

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

> **Aha!** Micro-frontends solve an **organisational** problem (teams blocking each other's releases), not a technical one. If your teams aren't blocked, they add cost and no benefit. [Chapter 15](#ng-micro-frontends) has the full argument.

## Rules of thumb

1. **Signals for state, RxJS for events over time.** If the template reads it, it's probably a signal ([Ch 5](#ng-signals), [Ch 6](#ng-rxjs)).
2. **Derive with `computed`, never by copying in an `effect`.** An effect that writes a signal is usually a missing `computed` ([Ch 5](#ng-signals)).
3. **Effects are the last API you reach for.** Use them for localStorage, logging, canvas and third-party widgets ([Ch 5](#ng-signals)).
4. **Keep writable signals private.** Expose `asReadonly()` or a `computed`, and change state through methods ([Ch 10](#ng-state)).
5. **Always `track` by a stable ID.** Track by `$index` only for static lists that never reorder ([Ch 2](#ng-templates)).
6. **Data flows down through inputs; events flow up through outputs.** Reach for `model()` only for genuine two-way values such as a quantity stepper ([Ch 2](#ng-templates)).
7. **Never mutate an object you received as an input.** Under OnPush, nobody will notice, until somebody does ([Ch 2](#ng-templates), [Ch 11](#ng-change-detection)).
8. **`inject()` in field initialisers; never `new` a service.** If you can't swap it in a test, it's not injected ([Ch 4](#ng-di)).
9. **`providedIn: 'root'` for app-wide singletons.** Component `providers` mean "one instance per component", which is rarely what you want for a cart ([Ch 4](#ng-di)).
10. **Lazy-load every route except the first screen** ([Ch 7](#ng-routing)).
11. **`@defer` heavy widgets below the fold:** reviews, recommendations, chat ([Ch 7](#ng-routing), [Ch 12](#ng-ssr)).
12. **Guards are UX, not security.** The API must refuse every unauthorised request on its own ([Ch 7](#ng-routing), [Ch 9](#ng-http)).
13. **Search uses `switchMap`. Refund and Pay use `exhaustMap`. Ordered saves use `concatMap`** ([Ch 6](#ng-rxjs)).
14. **Every subscription has an owner:** `toSignal`, the `async` pipe or `takeUntilDestroyed` ([Ch 6](#ng-rxjs)).
15. **`httpResource` for reads, plain `HttpClient` calls for writes** ([Ch 6](#ng-rxjs), [Ch 9](#ng-http)).
16. **Server state isn't client state.** Don't copy API data into a store; cache it near where it's fetched ([Ch 10](#ng-state)).
17. **Put shareable UI state in the URL:** filters, sort order, page number, selected tab ([Ch 10](#ng-state)).
18. **Numbers stay numbers.** Format prices only at the edge, with locale-aware pipes ([Ch 8](#ng-forms), [Ch 13](#ng-a11y-i18n)).
19. **One token refresh in flight; queue everything else behind it** ([Ch 9](#ng-http)).
20. **Every request carries a correlation ID** that the backend logs too ([Ch 9](#ng-http)).
21. **Never call `bypassSecurityTrust*` on content a user or seller wrote** ([Ch 3](#ng-directives-pipes), [Ch 9](#ng-http)).
22. **Don't touch `window` or `document` directly in components.** Use `afterNextRender` for browser-only DOM work so SSR keeps working ([Ch 3](#ng-directives-pipes), [Ch 12](#ng-ssr)).
23. **Under zoneless, state changes must go through signals, template listeners or `markForCheck`.** A plain field set in a `setTimeout` won't render ([Ch 11](#ng-change-detection)).
24. **Use `ChangeDetectionStrategy.Eager` only as a bridge** for third-party or legacy components that need it, and write down why ([Ch 11](#ng-change-detection)).
25. **The LCP image gets `priority`; every image gets a size.** That's most of your LCP and CLS work done ([Ch 12](#ng-ssr)).
26. **Budgets in `angular.json` fail the build, not a dashboard nobody reads** ([Ch 12](#ng-ssr)).
27. **Native elements first, ARIA second.** A `button` beats a `div` with three ARIA attributes ([Ch 13](#ng-a11y-i18n)).
28. **Test behaviour through the DOM and mock at the network boundary.** Tests that mock everything prove nothing about the coupon field ([Ch 14](#ng-testing)).
29. **A handful of reliable Playwright tests on the money paths beats hundreds of flaky ones** ([Ch 14](#ng-testing)).
30. **Monorepo with boundaries first; micro-frontends only when release cadences truly diverge** ([Ch 15](#ng-micro-frontends)).
31. **Build once, deploy everywhere.** Environment-specific values belong in runtime config, and secrets never belong in the bundle ([Ch 16](#ng-azure-deploy)).
32. **Upgrade one major version at a time, with `ng update`,** and read the update guide before each step ([Ch 17](#ng-migration)).
33. **Measure real users, not just Lighthouse.** Lab scores on your laptop say little about Asha's phone ([Ch 12](#ng-ssr), [Ch 16](#ng-azure-deploy)).

## Folder structure blueprint

### A standalone app (the Storefront in year 2)

Group by **feature**, not by file type. Each feature owns its routes, components, state and API client.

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

Three rules keep it healthy: `features` never import from each other directly (share through `shared` or `core`), `shared` holds nothing with app state, and `core` is provided once at the root.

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

The tags turn the folder structure into rules that lint can enforce with Nx's module boundary rule:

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

The same two tables as one picture, where an arrow means "may depend on" and any other import fails lint:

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

**Loading**

- Every route except the landing page is lazy (`loadComponent`, `loadChildren`) ([Ch 7](#ng-routing)).
- Below-the-fold widgets sit in `@defer (on viewport; prefetch on idle)` ([Ch 7](#ng-routing)).
- Bundle budgets are set in `angular.json` and fail the build ([Ch 12](#ng-ssr)).
- You've read `ng build --stats-json` output in a bundle analyser this month, and nothing surprised you ([Ch 12](#ng-ssr)).
- Public pages are server-rendered or prerendered; incremental hydration wakes them up on demand ([Ch 12](#ng-ssr)).
- The HTTP transfer cache stops the browser re-fetching what the server just fetched ([Ch 9](#ng-http), [Ch 12](#ng-ssr)).
- Every image uses `NgOptimizedImage`, with a size or `fill`; the LCP image has `priority` ([Ch 12](#ng-ssr)).
- Static assets are cached at the edge by Azure Front Door, with hashed file names and long cache lifetimes; `index.html` is not cached long ([Ch 16](#ng-azure-deploy)).

**Rendering**

- Components are OnPush (the default) and read state from signals ([Ch 11](#ng-change-detection)).
- No template calls a function that does real work; it's a `computed` or a pure pipe instead ([Ch 3](#ng-directives-pipes), [Ch 5](#ng-signals)).
- Every `@for` tracks by a stable ID ([Ch 2](#ng-templates)).
- Lists longer than a few hundred rows use CDK virtual scrolling ([Ch 2](#ng-templates)).
- `ChangeDetectionStrategy.Eager` appears only on documented bridges to legacy or third-party code ([Ch 11](#ng-change-detection)).
- A once-a-second ticker updates one signal, not the whole page ([Ch 11](#ng-change-detection)).

**Runtime**

- Search inputs debounce and cancel with `switchMap` ([Ch 6](#ng-rxjs)).
- No subscription outlives its component ([Ch 6](#ng-rxjs)).
- Long-lived Admin tabs are tested for memory growth over hours, not minutes ([Ch 6](#ng-rxjs)).
- Heavy computation runs in a web worker (`ng generate web-worker`), not on the main thread.

**Measuring**

- Core Web Vitals "good" thresholds at the 75th percentile: LCP within 2.5 s, INP within 200 ms, CLS within 0.1 ([Ch 12](#ng-ssr)).
- You profile with Angular DevTools and the browser's Performance panel before optimising anything ([Ch 11](#ng-change-detection)).
- Real-user monitoring with the Application Insights browser SDK shows the numbers from real phones ([Ch 16](#ng-azure-deploy)).

## Security checklist

Here's where each of these checks lives:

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

- Nothing calls `bypassSecurityTrust*` on content a user or seller wrote. Any remaining call has a code comment explaining why it's safe ([Ch 3](#ng-directives-pipes)).
- Untrusted HTML is bound only through `[innerHTML]`, so Angular sanitises it. Plain text bindings are preferred ([Ch 9](#ng-http)).
- No code writes `innerHTML` or `outerHTML` directly on a native element ([Ch 3](#ng-directives-pipes)).
- A strict Content Security Policy is set, using Angular's nonce support (`ngCspNonce` or the `CSP_NONCE` token) where inline styles need it ([Ch 9](#ng-http)).
- Trusted Types are enforced, using the policy names in Angular's security guide ([Ch 9](#ng-http)).
- Tokens live behind a BFF in HttpOnly, Secure, SameSite cookies, never in `localStorage` ([Ch 9](#ng-http)).
- XSRF is configured with `withXsrfConfiguration` to match the backend. Angular adds the header only to mutating requests to relative URLs ([Ch 9](#ng-http)).
- Route guards exist for UX; the API authorises every request on its own ([Ch 7](#ng-routing)).
- No secrets in the bundle. Everything in `environment.ts` or `config.json` is public; server secrets live in Key Vault ([Ch 16](#ng-azure-deploy)).
- Redirect targets such as `returnUrl` are checked against an allowlist ([Ch 7](#ng-routing)).
- Security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, HSTS) are set in `staticwebapp.config.json`, the SSR server or Front Door rules ([Ch 16](#ng-azure-deploy)).
- Personalised SSR pages are never cached at the edge; check `Cache-Control` on every server-rendered route ([Ch 12](#ng-ssr), [Ch 16](#ng-azure-deploy)).
- Templates are never built from user input; the app ships AOT-compiled only (the default) ([Ch 1](#ng-mental-model)).
- Dependencies are audited and updated, and Angular itself is on a supported version: v20 left LTS on 28 November 2026 ([Ch 17](#ng-migration)).

## Accessibility checklist

- A `button` for actions and an `a` with `href` (or `routerLink`) for navigation. Never a clickable `div` ([Ch 13](#ng-a11y-i18n)).
- Every input has a visible `label`; errors are linked with `aria-describedby`, and invalid fields set `aria-invalid` ([Ch 8](#ng-forms), [Ch 13](#ng-a11y-i18n)).
- Everything works with a keyboard, focus is always visible, and the only focus traps are modal dialogs (CDK `FocusTrap`) ([Ch 13](#ng-a11y-i18n)).
- Focus moves sensibly after route changes and when dialogs close ([Ch 7](#ng-routing), [Ch 13](#ng-a11y-i18n)).
- Dynamic changes such as "Added to cart" are announced with the CDK `LiveAnnouncer` or a polite live region ([Ch 13](#ng-a11y-i18n)).
- Complex widgets use Angular Aria or CDK patterns (such as listbox, combobox, tabs and menus; check the Angular Aria docs for the current list) instead of hand-rolled ARIA ([Ch 13](#ng-a11y-i18n)).
- Colour contrast meets WCAG AA: 4.5:1 for normal text, 3:1 for large text and UI components. Colour is never the only signal for errors or stock status ([Ch 13](#ng-a11y-i18n)).
- Animations and view transitions respect `prefers-reduced-motion` ([Ch 7](#ng-routing)).
- Every page has a unique title (the route `title` property) and the `html` element's `lang` matches the locale ([Ch 13](#ng-a11y-i18n)).
- Images have meaningful `alt` text; decorative images use an empty `alt` ([Ch 12](#ng-ssr)).
- Touch targets are at least 24 by 24 CSS pixels (WCAG 2.2 AA) ([Ch 13](#ng-a11y-i18n)).
- angular-eslint's template accessibility rules run in CI, and Playwright runs axe checks on key pages ([Ch 14](#ng-testing)).
- Before each launch, someone completes checkout with only a keyboard and with a screen reader ([Ch 13](#ng-a11y-i18n)).

## CLI commands you'll actually use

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

> **Try this yourself:** Run each migration on a clean branch, one per commit, and run the tests between them. When something breaks, you'll know exactly which migration did it. [Chapter 17](#ng-migration) walks through the order QuickCart used on NorthStar's portal.

## Angular 22 defaults at a glance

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
