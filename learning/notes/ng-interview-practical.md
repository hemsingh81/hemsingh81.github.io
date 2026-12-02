---
title: Interview bank · Live coding, debugging and frontend system design
track: Angular
date: 2026-12-01
summary: Ten Angular 22 live-coding drills with complete solutions, six debugging scenarios from symptom to fix, and three worked frontend system design rounds, each with the follow-ups interviewers ask next and how to answer them.
---

## In short

This is the hands-on part of the Angular interview bank. The other three pages test what you **know**; this one tests what you can **do** with an interviewer watching: build a component in 40 minutes, find the bug in someone else's code, and design a frontend for a whole product. Every drill is set in QuickCart, written for Angular 22, and comes with a complete solution, what great candidates add, and the follow-ups you'll get next.

> **Aha!** In a practical round, a working, simple solution with clear narration beats a clever, half-finished one every time. Get something green in the first 15 minutes, then make it better out loud.

## How frontend interview loops run

### The rounds

Most senior frontend loops have five or six rounds. Names vary; the jobs they do don't.

| Round | Length | What it really tests |
|---|---|---|
| **Recruiter or hiring-manager screen** | 30 min | Can you explain your recent work clearly? Does the level fit? |
| **Technical screen** | 45–60 min | TypeScript and browser fundamentals, plus one small coding task. See [Tier 1](#ng-interview-tier1). |
| **Live coding** | 45–60 min | Build a working Angular feature in an editor or StackBlitz while talking. Drills 1–10 below. |
| **Debugging** | 45 min | Read unfamiliar code, form hypotheses, use DevTools, fix the root cause. Scenarios below. |
| **Frontend system design** | 45–60 min | Design a product's frontend: data flow, state, rendering, performance, failure. Design rounds below. |
| **Behavioural and leadership** | 45 min | Conflict, influence, mentoring, decisions under ambiguity. [Tier 3](#ng-interview-tier3) covers the architect angle. |

Some add a **code review round** or a **take-home**. Treat a code review like a debugging round with kinder manners.

### How to think aloud in live coding

Interviewers can't score what they can't hear. Use the same five beats every time:

```mermaid
flowchart LR
  C["1 · Clarify<br/>inputs, edge cases, what done means"] --> P["2 · Plan out loud<br/>state shape, components, data flow"]
  P --> S["3 · Skeleton first<br/>happy path working in 15 minutes"]
  S --> H["4 · Harden<br/>loading, errors, cleanup, accessibility"]
  H --> R["5 · Reflect<br/>tests you would write, what you would change"]
```

A few habits that score well:

- **Say your state model before you type.** "Query in a signal, results via RxJS, one state union for the template." That sentence shows design.
- **Name trade-offs as you choose.** "`switchMap`, because a newer query makes the old one useless."
- **Keep it running.** A red error fixed in 20 seconds is fine; a blank screen for 10 minutes is not.
- **Ask for a hint early if you're stuck.** Using a hint well is a skill too.
- **Finish with tests.** No time to write them? Say which three you'd write.

**What they score:** correctness (including empty, loading and error states), modern idioms (signals, `inject()`, built-in control flow), cleanup, communication, and product sense: asking "what should happen if...?" and thinking about Asha on a slow phone.

**Red flags:** silent typing for ten minutes; `any` everywhere; `setTimeout` to "fix" timing; template methods that subscribe; no error state; arguing with the interviewer's hint.

---

## Live-coding drills

Every solution uses Angular 22 defaults: standalone, OnPush by default, zoneless-friendly signals, `inject()`, built-in control flow and the v20+ file naming (`product-search.ts`; older projects use `product-search.component.ts`).

### Drill 1 · A debounced typeahead with cancellation

**The prompt:** *"Build the QuickCart product search box. As the user types, show matching products from `GET /api/search?q=`. Don't hammer the API on every keystroke, and make sure results for an old query never overwrite results for a newer one."*

**Hint:** Turn the query into a stream, debounce it, and use the flattening operator that cancels the previous request.

**Short answer:** Hold the query in a signal, convert it to an observable, `debounceTime` plus `distinctUntilChanged`, then `switchMap` to the HTTP call so a new query unsubscribes (and aborts) the old request. Expose one state union to the template.

```ts
// product-search.ts
import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

export interface ProductHit {
  readonly id: string;
  readonly name: string;
}

type SearchState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly query: string }
  | { readonly status: 'ok'; readonly query: string; readonly hits: readonly ProductHit[] }
  | { readonly status: 'error'; readonly query: string };

@Component({
  selector: 'qc-product-search',
  imports: [RouterLink],
  templateUrl: './product-search.html',
})
export class ProductSearch {
  private readonly http = inject(HttpClient);
  protected readonly query = signal('');

  protected readonly state = toSignal(
    toObservable(this.query).pipe(
      map((q) => q.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((q) => this.search(q)), // a newer query unsubscribes the old request, which aborts it
    ),
    { initialValue: { status: 'idle' } as SearchState },
  );

  private search(query: string): Observable<SearchState> {
    if (query.length < 2) return of<SearchState>({ status: 'idle' });
    const loading: SearchState = { status: 'loading', query };
    return this.http.get<ProductHit[]>('/api/search', { params: { q: query } }).pipe(
      map((hits): SearchState => ({ status: 'ok', query, hits })),
      catchError(() => of<SearchState>({ status: 'error', query })),
      startWith(loading),
    );
  }
}
```

```html
<!-- product-search.html -->
<label for="q">Search products</label>
<input id="q" #box type="search" autocomplete="off" [value]="query()" (input)="query.set(box.value)" />

@let s = state();
<p class="status" aria-live="polite">
  @if (s.status === 'loading') {
    Searching for "{{ s.query }}"…
  } @else if (s.status === 'error') {
    Search is unavailable. Please try again.
  } @else if (s.status === 'ok') {
    {{ s.hits.length }} results for "{{ s.query }}"
  }
</p>

@if (s.status === 'ok') {
  <ul>
    @for (hit of s.hits; track hit.id) {
      <li><a [routerLink]="['/p', hit.id]">{{ hit.name }}</a></li>
    } @empty {
      <li>No products match.</li>
    }
  </ul>
}
```

The `@let` gives the template a local variable, so `@if (s.status === 'ok')` narrows the union and `s.hits` type-checks.

Here's the race-free path for a shopper who pauses on "head" and then finishes typing "headphones":

```mermaid
sequenceDiagram
  participant S as Shopper
  participant Q as query signal
  participant P as RxJS pipeline
  participant A as Search API
  S->>Q: Types head, then pauses
  Q->>P: head
  P->>P: 250 ms pass with no new keystroke
  P->>A: GET search for head
  S->>Q: Types the rest of headphones
  P->>P: Debounce waits for the last keystroke
  P--xA: switchMap unsubscribes, the head request is aborted
  P->>A: GET search for headphones
  A-->>P: Results for headphones
  P-->>S: State ok with the headphones hits
```

**What great candidates add:**
- The `catchError` sits **inside** `switchMap`. Put it outside and one failed request kills the whole search stream forever.
- A polite live region for the result count, and full combobox keyboard behaviour (the WAI-ARIA combobox pattern, or Angular Aria's patterns).

**Follow-up:** *Why `switchMap`, not `mergeMap`, `concatMap` or `exhaustMap`?*

**Answer:** `mergeMap` runs every request in parallel and lets them finish in any order, which is exactly the "results for 'head' after typing 'headphones'" race from [Chapter 6](#ng-rxjs). `concatMap` queues stale queries and makes the user wait for answers nobody wants. `exhaustMap` ignores new queries while one is in flight, which is right for a **Refund** button and wrong for search. Only `switchMap` says "the latest wins, cancel the rest".

**Follow-up:** *Can you do it with signals only?*

**Answer:** Nearly. Debouncing is still a time operator, so debounce the query with RxJS, then let `httpResource` do the fetching. A resource aborts its previous request when its params change, so the race is gone too:

```ts
private readonly debounced = toSignal(toObservable(this.query).pipe(debounceTime(250), distinctUntilChanged()), {
  initialValue: '',
});
protected readonly results = httpResource<ProductHit[]>(() => {
  const q = this.debounced().trim();
  return q.length >= 2 ? { url: '/api/search', params: { q } } : undefined; // undefined means idle
});
```

---

### Drill 2 · Find and fix a memory leak

**The prompt:** *"Gopal keeps QuickCart Admin open ten hours a day. His tab grows by about 40 MB an hour and crashes after lunch. This ticker component is created every time he switches dashboard tabs. Find the leaks, fix them, and tell me how you'd prove the fix works."*

```ts
// order-ticker.component.ts · the code you're given
export class OrderTickerComponent implements OnInit {
  orders: Order[] = [];
  now = Date.now();
  constructor(private feed: OrderFeed) {}

  ngOnInit(): void {
    this.feed.orders$.subscribe((o) => (this.orders = [o, ...this.orders]));
    window.addEventListener('resize', () => this.layout());
    setInterval(() => (this.now = Date.now()), 1000);
  }

  layout(): void { /* measure and reflow */ }
}
```

**Hint:** Count the things that are started and never stopped. Then look for anything that only grows.

**Short answer:** Four leaks: the feed subscription is never released, the resize listener is never removed, the interval is never cleared, and `orders` grows forever. Fix with `takeUntilDestroyed`, a host listener, `toSignal` for the clock, and a cap on the list.

```ts
// order-ticker.ts
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import { Order, OrderFeed } from './order-feed';

const MAX_ORDERS = 200;

@Component({
  selector: 'qc-order-ticker',
  templateUrl: './order-ticker.html',
  host: { '(window:resize)': 'layout()' }, // Angular removes it when the component is destroyed
})
export class OrderTicker {
  private readonly feed = inject(OrderFeed);

  protected readonly orders = signal<readonly Order[]>([]);
  protected readonly now = toSignal(interval(1000).pipe(map(() => Date.now())), { initialValue: Date.now() });

  constructor() {
    this.feed.orders$
      .pipe(takeUntilDestroyed()) // ends with the component
      .subscribe((o) => this.orders.update((list) => [o, ...list].slice(0, MAX_ORDERS)));
  }

  protected layout(): void {
    // measure and reflow
  }
}
```

**How to prove it:** In Chrome DevTools' **Memory** panel, take a heap snapshot, switch dashboard tabs 20 times, force garbage collection, snapshot again and compare. Before the fix, about 20 `OrderTickerComponent` instances and a pile of **Detached** DOM nodes survive; after it, one. The JS heap line should stay flat over an hour.

**What great candidates add:**
- Root services live all session, so any cache inside one needs a size limit.
- `shareReplay({ bufferSize: 1, refCount: true })` for shared feeds; without `refCount` the source can stay subscribed forever.
- For non-RxJS resources, register cleanup with `inject(DestroyRef).onDestroy(() => chart.destroy())`.

**Follow-up:** *Do the `async` pipe or `toSignal` leak?*

**Answer:** No. Both unsubscribe when their owner is destroyed. `toSignal` ties itself to the `DestroyRef` of the injection context it was created in, so inside a component it ends with the component. Inside a root service it lives as long as the app, which is usually what you want there.

**Follow-up:** *The snapshot shows thousands of detached nodes retained by a closure inside a third-party chart library. Now what?*

**Answer:** Follow the **retainers** path in the snapshot to the exact reference holding them. Usually the library registered a global listener or a timer. Call its destroy or dispose method in `DestroyRef.onDestroy`. If it has none, keep one instance alive and feed it new data instead of creating new ones, and report the bug upstream.

---

### Drill 3 · A reusable money input

**The prompt:** *"Sellers type prices as '1,299.00' in Ireland and '1.299,00' in Germany. Build a money input we can use in any form. The form value must be a number in minor units (cents), never a string. Start with reactive forms; then show me the Signal Forms version."*

**Hint:** Implement `ControlValueAccessor` first. Parse on input, format on blur, and never reformat while the user is typing.

**Short answer:** Store integer minor units. Parse with the locale's decimal separator, using `Intl.NumberFormat`. Implement `ControlValueAccessor` for reactive and template-driven forms; for Signal Forms, implement `FormValueControl` with a `value` model.

```ts
// money-format.ts
export function decimalSeparator(locale: string): string {
  return new Intl.NumberFormat(locale).formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.';
}

export function parseToMinor(raw: string, locale: string): number | null {
  const sep = decimalSeparator(locale);
  const keep = new RegExp(`[^0-9${sep === '.' ? '\\.' : sep}-]`, 'g'); // drop grouping, spaces, symbols
  const normalised = raw.replace(keep, '').replace(sep, '.');
  if (normalised === '' || normalised === '-') return null;
  const value = Number(normalised);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

export function formatMinor(minor: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
}
```

```ts
// money-input.ts · ControlValueAccessor: works with reactive and template-driven forms
import { Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { formatMinor, parseToMinor } from './money-format';

@Component({
  selector: 'qc-money-input',
  template: `
    <input #box type="text" inputmode="decimal" [attr.aria-label]="label()" [value]="text()"
           [disabled]="disabled()" (input)="onInput(box.value)" (blur)="onBlur()" />
    <span class="currency" aria-hidden="true">{{ currency() }}</span>
  `,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInput), multi: true }],
})
export class MoneyInput implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly currency = input('EUR');
  readonly locale = input('en-IE');

  protected readonly text = signal('');
  protected readonly disabled = signal(false);
  private minor: number | null = null;
  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: number | null): void {
    this.minor = value;
    this.text.set(value === null ? '' : formatMinor(value, this.locale()));
  }
  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onInput(raw: string): void {
    this.text.set(raw); // keep exactly what they typed: no caret jumps
    this.minor = parseToMinor(raw, this.locale());
    this.onChange(this.minor);
  }

  protected onBlur(): void {
    if (this.minor !== null) this.text.set(formatMinor(this.minor, this.locale()));
    this.onTouched();
  }
}
```

Usage: `price: new FormControl<number | null>(null, [Validators.required, Validators.min(100)])` with `<qc-money-input label="Price" formControlName="price" />`.

```ts
// money-field.ts · Signal Forms custom control · shape only; check the Signal Forms guide for your exact version
import { Component, input, linkedSignal, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { formatMinor, parseToMinor } from './money-format';

@Component({
  selector: 'qc-money-field',
  template: `<input #box type="text" inputmode="decimal" [attr.aria-label]="label()" [value]="text()"
                    [disabled]="disabled()" (input)="onInput(box.value)" (blur)="onBlur()" />`,
})
export class MoneyField implements FormValueControl<number | null> {
  readonly value = model<number | null>(null); // the one required member
  readonly disabled = input(false); // optional state the form can bind for you
  readonly touched = model(false);
  readonly label = input.required<string>();
  readonly locale = input('en-IE');

  // Re-format when the value changes from outside, but keep the user's raw text while they type.
  protected readonly text = linkedSignal<number | null, string>({
    source: this.value,
    computation: (v, previous) =>
      previous && parseToMinor(previous.value, this.locale()) === v ? previous.value : v === null ? '' : formatMinor(v, this.locale()),
  });

  protected onInput(raw: string): void {
    this.text.set(raw);
    this.value.set(parseToMinor(raw, this.locale()));
  }

  protected onBlur(): void {
    const v = this.value();
    this.text.set(v === null ? '' : formatMinor(v, this.locale()));
    this.touched.set(true);
  }
}
```

Usage with Signal Forms: `form(signal({ price: null as number | null }), (p) => { required(p.price, { message: 'Enter a price' }); })` and `<qc-money-field label="Price" [formField]="f.price" />`, importing `FormField`.

**What great candidates add:**
- Not every currency has two decimals: read the exponent from `Intl.NumberFormat(...).resolvedOptions().maximumFractionDigits` with `style: 'currency'`.
- `inputmode="decimal"` gives phones a numeric keyboard without `type="number"`'s quirks.
- Unit tests for `parseToMinor` in `en-IE`, `de-DE` and `fr-FR`.

**Follow-up:** *Why minor units and not a float?*

**Answer:** Floats can't represent most decimal fractions exactly, so `0.1 + 0.2` isn't `0.3`, and totals drift by a cent. Integers in minor units add up exactly, match what payment providers like PayGate expect, and stop the "price sent as the string '1,299.00'" bug from [Chapter 8](#ng-forms).

**Follow-up:** *Can one component implement both `ControlValueAccessor` and `FormValueControl`?*

**Answer:** Don't. Pick one. `FormValueControl` components also work with reactive and template-driven forms, so a new shared control can be `FormValueControl` only. Keep the CVA version while older forms need it, and retire it as they migrate.

---

### Drill 4 · An auth interceptor with single-flight refresh

**The prompt:** *"Our access tokens expire after 15 minutes. When Gopal's dashboard wakes up, 14 requests fire at once, all get 401, and all 14 try to refresh the token. Write an interceptor that refreshes exactly once and retries every failed request with the new token."*

**Hint:** The refresh needs to be a **shared** observable that every waiting request subscribes to.

**Short answer:** A functional interceptor adds the token and catches 401s. On a 401 it asks a refresher service, which keeps one in-flight refresh observable (`shareReplay`) and hands it to every caller. Each request retries once with the fresh token. The refresh call itself skips the interceptor through an `HttpContextToken`.

```ts
// auth-context.ts
import { HttpContextToken } from '@angular/common/http';
export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);
```

```ts
// token-refresher.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable, finalize, map, shareReplay } from 'rxjs';
import { SKIP_AUTH } from './auth-context';
import { TokenStore } from './token-store';

@Injectable({ providedIn: 'root' })
export class TokenRefresher {
  private readonly http = inject(HttpClient);
  private readonly tokens = inject(TokenStore);
  private inFlight: Observable<string> | null = null;

  refresh(): Observable<string> {
    this.inFlight ??= this.http
      .post<{ accessToken: string; expiresAt: number }>('/auth/refresh', null, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_AUTH, true),
      })
      .pipe(
        map((r) => {
          this.tokens.set(r.accessToken, r.expiresAt);
          return r.accessToken;
        }),
        finalize(() => (this.inFlight = null)), // the next expiry starts a fresh refresh
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.inFlight;
  }
}
```

```ts
// auth-interceptor.ts
import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, switchMap, throwError } from 'rxjs';
import { SKIP_AUTH } from './auth-context';
import { TokenRefresher } from './token-refresher';
import { TokenStore } from './token-store';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_AUTH)) return next(req);
  const tokens = inject(TokenStore);
  const refresher = inject(TokenRefresher);
  const sent = tokens.accessToken();
  const withToken = (t: string | null) => (t ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : req);

  return next(withToken(sent)).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) return throwError(() => err);
      const current = tokens.accessToken();
      if (current && current !== sent) return next(withToken(current)); // someone already refreshed
      return refresher.refresh().pipe(switchMap((fresh) => next(withToken(fresh))));
    }),
  );
};

// app.config.ts: provideHttpClient(withInterceptors([authInterceptor]))
```

The retry happens **outside** the `catchError` that triggered it, so a second 401 can't loop.

**What great candidates add:**
- If the refresh fails, clear the tokens and send the user to sign in once, not 14 times.
- A 401 retry is safe even for a `POST`: the server rejected it before doing any work. Other payment retries need idempotency keys (Pallavi's rule).
- Better still: the BFF pattern from [Chapter 9](#ng-http), where tokens never reach JavaScript.

**Follow-up:** *Why `shareReplay` and not `share`?*

**Answer:** With `share`, a request whose 401 arrives just after the refresh completed would subscribe to a finished stream and start a **second** refresh. `shareReplay` replays the token to late subscribers. `refCount: false` keeps the refresh running even if the first subscriber goes away mid-flight, so one cancelled request doesn't cancel everyone's refresh.

**Follow-up:** *How do you test "14 parallel 401s cause exactly one refresh"?*

**Answer:** With `provideHttpClient(withInterceptors([authInterceptor]))` and `provideHttpClientTesting()`, fire 14 requests, flush each with status 401, then call `httpMock.expectOne('/auth/refresh')`, which fails if there are zero or two. Flush it with a token, then `httpMock.match('/api/orders')` should return 14 retried requests, each with the new `Authorization` header.

---

### Drill 5 · A cart store with signals and optimistic updates

**The prompt:** *"Build the cart store. Changing a quantity must feel instant, even on Asha's slow connection. If the server rejects it, put things back and tell the user. The header badge and the cart page must always agree."*

**Hint:** Keep what the server confirmed separate from what you're optimistically showing, and derive the visible cart from both.

**Short answer:** One root store. A `confirmed` signal holds the server's cart; a `pending` map holds optimistic quantities; `lines`, `count` and `total` are `computed` from both. On success, replace `confirmed` and clear the pending entry; on failure, just clear it, and the UI snaps back. Ignore responses that a newer change has overtaken.

```ts
// cart-store.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CartApi, CartLine } from './cart-api';

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CartApi);
  private readonly confirmed = signal<readonly CartLine[]>([]);
  private readonly pending = signal<ReadonlyMap<string, number>>(new Map()); // sku to optimistic qty
  private readonly latestRequest = new Map<string, number>();
  private requestSeq = 0;
  private readonly _error = signal<string | null>(null);

  readonly error = this._error.asReadonly();
  readonly lines = computed(() => {
    const pending = this.pending();
    return this.confirmed()
      .map((l) => ({ ...l, qty: pending.get(l.sku) ?? l.qty }))
      .filter((l) => l.qty > 0);
  });
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.qty, 0));
  readonly totalMinor = computed(() => this.lines().reduce((sum, l) => sum + l.qty * l.unitPriceMinor, 0));
  readonly saving = computed(() => this.pending().size > 0);

  async load(): Promise<void> {
    this.confirmed.set((await firstValueFrom(this.api.get())).lines);
  }

  async setQty(sku: string, qty: number): Promise<void> {
    const id = ++this.requestSeq;
    this.latestRequest.set(sku, id);
    this.pending.update((m) => new Map(m).set(sku, qty)); // the UI changes now
    this._error.set(null);
    try {
      const cart = await firstValueFrom(this.api.setQty(sku, qty));
      if (this.latestRequest.get(sku) !== id) return; // a newer change for this SKU owns the outcome
      this.confirmed.set(cart.lines);
      this.clearPending(sku);
    } catch {
      if (this.latestRequest.get(sku) !== id) return;
      this.clearPending(sku); // falls back to the confirmed quantity
      this._error.set('Your cart could not be updated. Please try again.');
    }
  }

  private clearPending(sku: string): void {
    this.pending.update((m) => {
      const next = new Map(m);
      next.delete(sku);
      return next;
    });
  }
}
```

How the visible cart is derived from two sources, and what each server outcome does to them:

```mermaid
flowchart TB
  tap["Asha taps plus<br/>setQty"] -->|"at once"| pend["pending map<br/>optimistic quantity"]
  tap --> api["Server call"]
  api -->|"success"| conf["confirmed<br/>replaced with the server cart"]
  api -->|"success or failure"| clr["Pending entry cleared<br/>a failure snaps back"]
  api -.->|"overtaken by a newer change"| ign["Response ignored"]
  clr -.-> pend
  conf --> lines["lines computed<br/>confirmed overlaid with pending"]
  pend --> lines
  lines --> views["count and totalMinor<br/>badge, mini-cart and cart page"]
```

Adding a **new** line is deliberately not optimistic: you need the server's price and stock answer anyway, and a 300 ms spinner on "Add to cart" is honest.

**What great candidates add:**
- Because every view reads the same `computed` values, the badge, mini-cart and cart page can't disagree: the bug from [Chapter 10](#ng-state) is gone by construction.
- Optimism is for cheap, reversible things. Never for payments or refunds.

**Follow-up:** *Asha taps + twice quickly: quantity 2, then 3. The responses arrive 3 first, then 2. What does she see, and is the server right?*

**Answer:** She sees 3: the response for 2 is ignored because a newer request owns that SKU. But the **server** might have processed them in the other order and stored 2. Fix it on both sides: send a cart version (or `If-Match` ETag) so the server rejects out-of-date writes, or queue writes per SKU with `concatMap` so they reach the server in order. The client-side sequence check alone only fixes the screen.

**Follow-up:** *When would you move this to NgRx SignalStore?*

**Answer:** When several features need the same patterns: entity collections (`withEntities`), lifecycle hooks, shared conventions across teams, or devtools. The shape barely changes: `withState` for `confirmed` and `pending`, `withComputed` for totals, `withMethods` for `setQty`. A hand-written service is fine for one store; SignalStore pays off at ten.

---

### Drill 6 · Render 10,000 rows smoothly

**The prompt:** *"Gopal's order list has 10,000 rows. Scrolling stutters and typing in the filter box lags for a second. Make it smooth."*

**Hint:** The browser is slow at owning 10,000 rows of DOM, not at holding 10,000 objects. Render only what's visible.

**Short answer:** Virtual scrolling with the CDK, so only the visible rows (plus a buffer) exist in the DOM. Stable identity with `trackBy` (or `track` in `@for` for shorter lists), filtering in a `computed`, and heavy secondary panels behind `@defer`.

```ts
// order-grid.ts
import { Component, computed, input, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { OrderTimeline } from './order-timeline';

export interface OrderRow {
  readonly id: string;
  readonly customer: string;
  readonly totalMinor: number;
  readonly currency: string;
}

@Component({
  selector: 'qc-order-grid',
  imports: [ScrollingModule, CurrencyPipe, OrderTimeline],
  templateUrl: './order-grid.html',
  styles: `
    .viewport { height: 70vh; }
    .row { display: grid; grid-template-columns: 10rem 1fr 8rem; height: 40px; align-items: center; }
  `,
})
export class OrderGrid {
  readonly rows = input.required<readonly OrderRow[]>();
  protected readonly filter = signal('');
  protected readonly selected = signal<OrderRow | null>(null);
  protected readonly visible = computed(() => {
    const f = this.filter().toLowerCase();
    return f ? this.rows().filter((r) => r.customer.toLowerCase().includes(f) || r.id.includes(f)) : this.rows();
  });
  protected readonly byId = (_: number, row: OrderRow) => row.id;
}
```

```html
<!-- order-grid.html -->
<label>Filter <input #f type="search" (input)="filter.set(f.value)" /></label>
<p role="status">{{ visible().length }} orders</p>

<div role="table" aria-label="Orders" [attr.aria-rowcount]="visible().length + 1">
  <div role="row" class="row" aria-rowindex="1">
    <span role="columnheader">Order</span><span role="columnheader">Customer</span><span role="columnheader">Total</span>
  </div>
  <cdk-virtual-scroll-viewport itemSize="40" class="viewport">
    <div role="row" class="row" *cdkVirtualFor="let o of visible(); trackBy: byId; let i = index" [attr.aria-rowindex]="i + 2" (click)="selected.set(o)">
      <span role="cell">{{ o.id }}</span>
      <span role="cell">{{ o.customer }}</span>
      <span role="cell">{{ o.totalMinor / 100 | currency: o.currency }}</span>
    </div>
  </cdk-virtual-scroll-viewport>
</div>

@if (selected(); as order) {
  @defer (on idle) {
    <qc-order-timeline [orderId]="order.id" />
  } @placeholder {
    <div class="timeline-skeleton"></div>
  }
}
```

The order timeline is a heavy chart, so `@defer` loads its code only once someone selects a row. `*cdkVirtualFor` is the CDK's own structural directive and isn't part of the deprecated `*ngFor` family.

**What great candidates add:**
- **Measure first.** A Performance recording shows whether time goes to scripting or to layout and paint. Fix the big one.
- For a few hundred rows, plain `@for (o of rows(); track o.id)` is enough. `track` by a stable ID is what stops rows being destroyed and re-created ([Chapter 2](#ng-templates)).
- Ask the product question: does anyone scroll 10,000 rows? Server-side filtering and paging might be the real fix.

**Follow-up:** *The rows have different heights.*

**Answer:** The stable CDK viewport assumes a fixed item size. Options: design rows to a fixed height (truncate, show details on click); check the CDK's experimental autosize strategy and its current status; or, for a few thousand rows, skip virtualisation and use CSS `content-visibility: auto` with `contain-intrinsic-size`, which lets the browser skip rendering off-screen rows while they stay in the DOM.

**Follow-up:** *Screen-reader users and Ctrl+F can't find rows that aren't rendered. Is that acceptable?*

**Answer:** It's the trade-off of virtual scrolling, so compensate: a real filter box, `aria-rowcount` and `aria-rowindex` so assistive tech knows where it is, and an export for "I need everything". Say it out loud; interviewers listen for it.

---

### Drill 7 · An OnPush bug hunt

**The prompt:** *"After the v22 upgrade, Yash removed the `Eager` line from this component, as the migration plan says. Now the low-stock badges and the 'updated at' time freeze. Find every reason."*

```ts
// low-stock.ts · the code you're given
@Component({
  selector: 'qc-low-stock',
  imports: [StockBadge, DatePipe],
  template: `
    @for (p of products; track p.sku) { <qc-stock-badge [product]="p" /> }
    <p>Updated {{ updatedAt | date: 'shortTime' }}</p>
  `,
})
export class LowStock {
  private readonly api = inject(StockApi);
  products: Product[] = [];
  updatedAt = new Date();

  constructor() {
    setInterval(() => {
      this.api.lowStock().subscribe((list) => {
        for (const p of list) {
          const existing = this.products.find((x) => x.sku === p.sku);
          if (existing) existing.stock = p.stock; // mutates the object the badge already has
          else this.products.push(p); // mutates the array
        }
        this.updatedAt = new Date(); // a plain field, set in a callback
      });
    }, 10_000);
  }
}
```

**Hint:** List the four things that make an OnPush view refresh, then check each update against the list.

**Short answer:** An OnPush view refreshes when an input changes **reference**, an event fires in its template, a signal it reads changes, or it's marked for check. Here, the plain fields change inside a timer callback, which matches none of them; the badge's `product` input keeps the **same** object, so the child never refreshes either; and the interval is never cleared. Fix it with signals and new objects.

```ts
// low-stock.ts · fixed
import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, switchMap, timer } from 'rxjs';
import { StockApi } from './stock-api';
import { StockBadge } from './stock-badge';

@Component({
  selector: 'qc-low-stock',
  imports: [StockBadge, DatePipe],
  template: `
    @for (p of products(); track p.sku) { <qc-stock-badge [product]="p" /> }
    <p>Updated {{ updatedAt() | date: 'shortTime' }}</p>
  `,
})
export class LowStock {
  private readonly api = inject(StockApi);
  private readonly snapshot = toSignal(
    timer(0, 10_000).pipe(
      switchMap(() => this.api.lowStock()), // fresh objects from the server every poll
      map((products) => ({ products, at: new Date() })),
    ),
  );
  protected readonly products = computed(() => this.snapshot()?.products ?? []);
  protected readonly updatedAt = computed(() => this.snapshot()?.at);
}
```

**What great candidates add:**
- The same component would also have broken in a zoneless app with the **old** default, for the same reason: nothing told Angular anything changed. OnPush-ready and zoneless-ready are nearly the same checklist ([Chapter 11](#ng-change-detection)).
- Angular DevTools' profiler shows which components were checked in each cycle; the frozen ones simply don't appear.

**Follow-up:** *Why did it work before the upgrade?*

**Answer:** With the old check-always default (now `Eager`) and Zone.js, the `setInterval` callback triggered an app-wide change detection pass, and every component was checked, so even in-place mutations showed up. OnPush skips a subtree unless something marks it, which is faster, but it means mutation has to become notification.

**Follow-up:** *The badge comes from a library and you can't change it. It reads a mutable object.*

**Answer:** Give it new references: `{ ...p }` per poll, as the fix does. If it reads internal state you can't reach, get its own change detector with `viewChildren(StockBadge, { read: ChangeDetectorRef })` and call `markForCheck()` on each after an update, then ask the vendor for a v22-ready release. See debugging scenario 5.

---

### Drill 8 · `canMatch` and `canDeactivate` guards

**The prompt:** *"Two things. One: a shopper must never even download the Admin code, and a seller and an operator should get different dashboards at the same URL. Two: Radhika lost 40 minutes of product edits to an accidental Back. Stop that happening."*

**Hint:** `canMatch` decides whether a route is even considered. `canDeactivate` asks the component before leaving.

**Short answer:** A `CanMatchFn` factory checks roles after auth is ready; if it fails, the router tries the next route with the same path, and the lazy code is never fetched. A `CanDeactivateFn` asks components that expose `hasUnsavedChanges()`, plus a `beforeunload` handler for tab close and refresh, which the router never sees.

```ts
// require-role.ts
import { inject } from '@angular/core';
import { CanMatchFn, RedirectCommand, Router } from '@angular/router';
import { AuthState, Role } from './auth-state';

export function requireRole(role: Role): CanMatchFn {
  return async (_route, segments) => {
    const auth = inject(AuthState); // inject before any await
    const router = inject(Router);
    const user = await auth.whenReady();
    if (!user) {
      const returnUrl = '/' + segments.map((s) => s.path).join('/');
      return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
    }
    return user.roles.includes(role); // false: the router tries the next matching route
  };
}

export const forbidden: CanMatchFn = () =>
  new RedirectCommand(inject(Router).parseUrl('/forbidden'), { skipLocationChange: true });
```

```ts
// app.routes.ts (excerpt)
export const routes: Routes = [
  { path: 'dashboard', canMatch: [requireRole('operator')], loadComponent: () => import('./ops/ops-dashboard') },
  { path: 'dashboard', canMatch: [requireRole('seller')], loadComponent: () => import('./seller/seller-dashboard') },
  { path: 'admin', canMatch: [requireRole('admin')], loadChildren: () => import('./admin/admin.routes') },
  { path: 'admin', canMatch: [forbidden], children: [] },
  {
    path: 'products/:id/edit',
    loadComponent: () => import('./products/product-editor'),
    canDeactivate: [confirmDiscard],
  },
];
```

```ts
// confirm-discard.ts
import { Signal, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmDialog } from '../ui/confirm-dialog';

export interface DirtyAware {
  readonly hasUnsavedChanges: Signal<boolean>;
}

export const confirmDiscard: CanDeactivateFn<DirtyAware> = (component) =>
  !component.hasUnsavedChanges() || inject(ConfirmDialog).ask('Discard your unsaved changes?');
```

```ts
// product-editor.ts (excerpt)
@Component({
  selector: 'qc-product-editor',
  templateUrl: './product-editor.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export default class ProductEditor implements DirtyAware {
  private readonly dirty = signal(false);
  readonly hasUnsavedChanges = this.dirty.asReadonly();

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault(); // the browser shows its own "leave site?" prompt
  }
}
```

**What great candidates add:**
- Guards are **UX, not security**. The API must refuse too; the shopper reaching `/admin/refunds` in [Chapter 7](#ng-routing) was stopped by the API, not the UI.
- `withRouterConfig({ canceledNavigationResolution: 'computed' })` keeps browser history correct when a Back navigation is cancelled.
- Autosaving drafts beats nagging. The dialog is the safety net, not the feature.

**Follow-up:** *Why `canMatch` rather than `canActivate` for Admin?*

**Answer:** `canMatch` runs while the router is still deciding which route matches, before any lazy code is loaded, and a `false` lets another route with the same path win. `canActivate` runs after matching, when a lazy `loadChildren` may already have been fetched. So `canMatch` both saves the download and enables role-based alternatives. It also replaces the deprecated `canLoad`.

**Follow-up:** *How do you unit test `confirmDiscard`?*

**Answer:** It calls `inject`, so run it inside `TestBed.runInInjectionContext(() => confirmDiscard(component, route, state, next))`, with a fake `ConfirmDialog` provided. Assert it returns `true` when the component's signal is `false`, and returns the dialog's promise when it's `true`.

---

### Drill 9 · A generic table with content projection and template rows

**The prompt:** *"Every Admin team builds its own table. Build one generic, typed table component. Callers choose the columns, and can override how any cell renders, for example the total as currency with a badge."*

**Hint:** Columns come in as data. Custom cells come in as `ng-template`s marked with a directive, which the table collects with a content query.

**Short answer:** A generic `DataTable` with `rows`, `columns` and `rowKey` inputs. A `CellDef` directive on `ng-template` names the column it overrides. The table collects them with `contentChildren`, builds a map in a `computed`, and stamps each template per row with `ngTemplateOutlet` and a typed context.

```ts
// cell-def.ts
import { Directive, TemplateRef, inject, input } from '@angular/core';

export interface CellContext<T> {
  readonly $implicit: T;
  readonly index: number;
}

@Directive({ selector: 'ng-template[qcCell]' })
export class CellDef<T> {
  readonly column = input.required<string>({ alias: 'qcCell' });
  readonly rowsForTyping = input<readonly T[] | undefined>(undefined, { alias: 'qcCellOf' }); // only for type inference
  readonly template = inject<TemplateRef<CellContext<T>>>(TemplateRef);

  static ngTemplateContextGuard<T>(_dir: CellDef<T>, ctx: unknown): ctx is CellContext<T> {
    return true;
  }
}
```

```ts
// data-table.ts
import { Component, computed, contentChildren, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CellDef } from './cell-def';

export interface Column<T> {
  readonly key: keyof T & string;
  readonly header: string;
}

@Component({
  selector: 'qc-data-table',
  imports: [NgTemplateOutlet],
  template: `
    <table>
      <ng-content select="caption" />
      <thead>
        <tr>
          @for (col of columns(); track col.key) { <th scope="col">{{ col.header }}</th> }
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row[rowKey()]; let i = $index) {
          <tr>
            @for (col of columns(); track col.key) {
              <td>
                @let tpl = templates().get(col.key);
                @if (tpl) {
                  <ng-container [ngTemplateOutlet]="tpl" [ngTemplateOutletContext]="{ $implicit: row, index: i }" />
                } @else {
                  {{ row[col.key] }}
                }
              </td>
            }
          </tr>
        } @empty {
          <tr><td [attr.colspan]="columns().length"><ng-content select="[qcEmpty]" /></td></tr>
        }
      </tbody>
    </table>
  `,
})
export class DataTable<T> {
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly Column<T>[]>();
  readonly rowKey = input.required<keyof T & string>();
  private readonly cells = contentChildren(CellDef);
  protected readonly templates = computed(() => new Map(this.cells().map((c) => [c.column(), c.template] as const)));
}
```

```html
<!-- dispatch-queue.html: a caller -->
<qc-data-table [rows]="orders()" [columns]="columns" rowKey="id">
  <caption>Orders waiting for dispatch</caption>
  <ng-template qcCell="totalMinor" [qcCellOf]="orders()" let-order>
    {{ order.totalMinor / 100 | currency: order.currency }}
    @if (order.priority) { <span class="badge">Priority</span> }
  </ng-template>
  <p qcEmpty>Nothing to dispatch. Put the kettle on.</p>
</qc-data-table>
```

Angular infers `T` from `[rows]`, so `columns` must use real keys of the row type, and the `qcCellOf` input lets the template's `let-order` be typed too.

**What great candidates add:**
- Sorting with `aria-sort` on the header, a sticky header, and virtual scrolling for long tables (Drill 6).
- Mention the CDK table (`@angular/cdk/table`), which is this exact pattern, battle-tested. Build your own only for a reason.

**Follow-up:** *Why `ng-template` for cells, and not `ng-content`?*

**Answer:** `ng-content` projects content **once**, into one place, and can't receive data. A cell must render once per row with that row's data. An `ng-template` is a stamp: the table can render it any number of times, each with its own context.

**Follow-up:** *How would callers customise headers?*

**Answer:** The same way: a `HeaderDef` directive on `ng-template[qcHeader]`, a second `contentChildren` query and a second map.

---

### Drill 10 · A resource-based product page

**The prompt:** *"Build the product page. It reads the product ID from the route, loads `GET /api/products/:id`, and handles loading, not found, other errors with retry, and success. The browser tab title should show the product name."*

**Hint:** `httpResource` gives you status, value and error as signals. Remember that reading `value()` in the error state throws.

**Short answer:** Bind the `:id` param to a signal input with `withComponentInputBinding()`, load with `httpResource`, branch the template on `hasValue()`, a computed `notFound`, and `error()`, and use an `effect` for the title, because a title is a non-signal API.

```ts
// product-page.ts
import { Component, computed, effect, inject, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ProductSkeleton } from './product-skeleton';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly priceMinor: number;
  readonly currency: string;
}

@Component({
  selector: 'qc-product-page',
  imports: [CurrencyPipe, RouterLink, ProductSkeleton],
  templateUrl: './product-page.html',
})
export default class ProductPage {
  readonly id = input.required<string>(); // from the :id route param

  protected readonly product = httpResource<Product>(() => `/api/products/${encodeURIComponent(this.id())}`);
  protected readonly notFound = computed(() => {
    const err = this.product.error();
    return err instanceof HttpErrorResponse && err.status === 404;
  });

  constructor() {
    const title = inject(Title);
    effect(() => {
      title.setTitle(this.product.hasValue() ? `${this.product.value().name} · QuickCart` : 'QuickCart');
    });
  }
}
```

```html
<!-- product-page.html -->
@if (product.hasValue()) {
  @let p = product.value();
  <article [attr.aria-busy]="product.isLoading()">
    <h1>{{ p.name }}</h1>
    <p class="price">{{ p.priceMinor / 100 | currency: p.currency }}</p>
    <p>{{ p.description }}</p>
  </article>
} @else if (notFound()) {
  <h1>We couldn't find that product</h1>
  <a routerLink="/search">Search the catalogue</a>
} @else if (product.error()) {
  <div role="alert">
    <p>Something went wrong loading this product.</p>
    <button type="button" (click)="product.reload()">Try again</button>
  </div>
} @else {
  <qc-product-skeleton />
  <p class="visually-hidden" role="status">Loading product…</p>
}
```

**What great candidates add:**
- `httpResource` is for reads. "Add to cart" is a mutation and goes through a store method and `HttpClient`.
- With SSR, the request goes through `HttpClient`, so the server waits for it and the transfer cache stops the browser fetching it again during hydration ([Chapter 12](#ng-ssr)).
- The skeleton matches the final layout, so nothing shifts when data arrives (CLS).

**Follow-up:** *A shopper clicks from product A to product B quickly. What happens to A's request?*

**Answer:** When `id()` changes, the resource's params change, so it aborts the previous load (the loader's `abortSignal`) and starts B. A's late response can't overwrite B. That's the race from [Chapter 6](#ng-rxjs), solved by the primitive.

**Follow-up:** *How would you keep showing product A while B loads, instead of the skeleton?*

**Answer:** Keep the last good value in a `linkedSignal` and render from it, with `aria-busy` while loading:

```ts
protected readonly shown = linkedSignal<Product | undefined, Product | undefined>({
  source: () => (this.product.hasValue() ? this.product.value() : undefined),
  computation: (next, previous) => next ?? previous?.value,
});
```

---

## Debugging scenarios

In a debugging round, the interviewer cares more about your **method** than the fix: reproduce, read the actual error, form a hypothesis, test it cheaply, fix the root cause, and add a test so it stays fixed.

### Scenario 1 · NG0100 ExpressionChangedAfterItHasBeenChecked

**Symptoms:** In development only, the console shows NG0100: an expression's value changed after it was checked, for example from `'0 items'` to `'3 items'`. Production shows no error, but the header occasionally shows the wrong count.

**Short answer:** In development, Angular checks bindings a second time after each pass. A value that differs on the second check means something changed state **during** rendering. Find what writes state mid-render and move the derivation into a `computed`.

**Diagnosis steps:**
1. Read the error: it names the binding and the old and new values. Click through the stack to the component.
2. Look for state changed in `ngAfterViewInit` or `ngAfterContentInit` (often a child writing to a parent's state), getters that return something new each call (`new Date()`, `Math.random()`, a fresh array), or a service updated by a component while it renders.
3. Confirm by commenting out the suspect write.

**Fix:** Derive, don't write back. Here a child reported its count to the parent in `ngAfterViewInit`; move the count into the shared store as a `computed` that both read. If you must measure the DOM first, do it in `afterNextRender` and write a signal, which schedules a fresh pass. Never silence it with `setTimeout`: that hides the bug and adds a flicker.

### Scenario 2 · A hydration mismatch

**Symptoms:** On product pages, the console shows an error from the NG0500 family saying the DOM didn't match what the server rendered. The page flashes, and a section's click handlers don't work until it re-renders.

**Short answer:** Hydration reuses the server's DOM, so the browser's first render must produce exactly the same structure. Find what renders differently on the two sides: invalid HTML, browser-only values, or direct DOM manipulation.

**Diagnosis steps:**
1. The error names the component and shows the expected and actual node. Start there.
2. View the page source (the server HTML) and compare it with the live DOM in Elements.
3. Usual suspects: invalid nesting the parser "fixes" (a `<div>` inside a `<p>`), dates formatted in different time zones on server and browser, `Math.random()` IDs, user-specific content, direct `document` access, and an edge HTML optimiser stripping the comment nodes hydration relies on.

**Fix:** Make the HTML valid. Render server-safe values only (send the timestamp from the API; format it with a fixed time zone or after hydration). Move browser-only work into `afterNextRender`. Turn off comment-stripping in any edge optimiser. As a last resort for a component you can't fix yet, `ngSkipHydration` on its host makes Angular re-render it on the client instead of hydrating it. Track that as debt. [Chapter 12](#ng-ssr) covers hydration in depth.

### Scenario 3 · Chunk-load errors after a deploy

**Symptoms:** Minutes after each deploy, Application Insights shows a spike of "Failed to fetch dynamically imported module" errors, or a MIME-type error for a `.js` file. Users report that clicking a menu item "does nothing" until they refresh.

**Short answer:** Old tabs still run the previous release and ask for chunk files that the new deploy deleted. Either the file is gone (404), or the SPA fallback answers with `index.html`, which isn't JavaScript. Keep old assets, never fall back to HTML for assets, and recover once in the app.

What an old tab goes through when it asks for a deleted chunk, before and after the fallback fix:

```mermaid
sequenceDiagram
  participant T as Old tab
  participant E as Static hosting
  participant R as Router error handler
  participant S as sessionStorage
  T->>E: A menu click requests an old chunk
  alt The SPA fallback catches asset requests
    E-->>T: index.html with a 200
    Note over T: A confusing MIME-type error instead of a clear 404
  else Assets excluded from the fallback
    E-->>T: An honest 404
    T->>R: Failed to fetch dynamically imported module
    R->>S: Already reloaded for this URL?
    S-->>R: No, so record it now
    R->>T: Full page load of the URL on the new release
  end
  Note over T,E: Additive deploys keep old chunks, so most clicks never fail
```

**Diagnosis steps:**
1. Group the errors by release and time: they start right after a deploy and fade as tabs refresh.
2. Request one of the failing chunk URLs. A 404 means old files were removed. A 200 with HTML means the navigation fallback is catching asset requests.
3. Check whether the deploy replaces the whole folder instead of adding to it.

**Fix:** Deploy assets **additively** (hashed file names never collide) and keep the previous release's files for some days. Exclude `*.js` and `*.css` from the SPA navigation fallback so a missing chunk is an honest 404. Then catch the error and reload once:

```ts
// app.config.ts (excerpt)
provideRouter(
  routes,
  withNavigationErrorHandler((nav) => {
    if (typeof window === 'undefined' || !/dynamically imported module/i.test(String(nav.error))) return;
    try {
      if (sessionStorage.getItem('qc-chunk-reload') === nav.url) return; // tried once already
      sessionStorage.setItem('qc-chunk-reload', nav.url);
    } catch {
      return; // storage blocked: don't risk a reload loop
    }
    window.location.assign(nav.url); // a full load fetches the new release
  }),
),
```

[Chapter 16](#ng-azure-deploy) covers the Azure side: Static Web Apps fallback rules and Front Door caching.

### Scenario 4 · An effect loop

**Symptoms:** Opening the cart page freezes the tab. CPU sits at 100%. Depending on the version, you may see an infinite change detection error such as NG0103, or simply a frozen page.

```ts
// the code
effect(() => {
  const items = this.items();
  this.items.set(items.filter((i) => i.qty > 0)); // writes the signal it just read
});
```

**Short answer:** The effect reads `items` (so it depends on it) and then writes a **new** array to `items`, which re-runs the effect, forever. Derived state belongs in a `computed`; effects are the last API you reach for.

**Diagnosis steps:** Record a Performance profile: the same effect function repeats. Add `console.count('cart effect')` to confirm. Then look inside every effect for a signal that is both read and written.

**Fix:** `readonly visibleItems = computed(() => this.items().filter((i) => i.qty > 0));`. If the value must also be writable, use `linkedSignal`. If an effect genuinely needs to read a signal without depending on it, wrap that read in `untracked()`. Keep effects for syncing to the outside world: localStorage, logging, a canvas, a third-party widget ([Chapter 5](#ng-signals)).

### Scenario 5 · A library component stops updating after the v22 upgrade

**Symptoms:** After `ng update` to v22, a third-party carousel (CarouselKit, in Chapter 11) only changes slides when you hover or click it. Your own components work fine. No errors.

**Short answer:** In v22, OnPush is the default, and `ng update` added `ChangeDetectionStrategy.Eager` to **your** components only. Compiled library code isn't migrated, so a library component that relied on the old default is now effectively OnPush and misses updates that arrive by mutation or timers.

**Diagnosis steps:**
1. In Angular DevTools, select the component and check its change detection strategy.
2. Check how you feed it: do you mutate an array or object you passed in?
3. Check the library's changelog and peer dependencies for a v22-ready release.

**Fix:** Upgrade the library if a fixed release exists. Otherwise pass new references (`[slides]="[...slides()]"` after each change) or signals. If it updates from its own internal timers, mark it from outside:

```ts
private readonly carouselCd = viewChild.required(CarouselComponent, { read: ChangeDetectorRef });
// after each update the carousel can't see:
this.carouselCd().markForCheck();
```

Don't count on a global opt-out; check the v22 update guide, and report it to the vendor.

### Scenario 6 · A zoneless app that never stabilises in SSR

**Symptoms:** After going zoneless, some storefront routes time out on the server: Front Door returns a gateway timeout after 30 seconds, and the SSR logs show renders that never finish. Other routes are fine.

**Short answer:** Without Zone.js, the server decides the page is ready when Angular's **pending tasks** are done. Something on those routes registers async work that never completes: a live stock stream, an `rxResource` stream, a `pendingUntilEvent()` on an endless observable, or a `PendingTasks` entry that's never removed.

**Diagnosis steps:**
1. Bisect: which routes hang? Which components do they share?
2. Inside those components, look for streams that never complete on the server: websockets or SignalR, polling, server-sent events.
3. Look for `PendingTasks.add()` calls without a matching removal in a `finally`, and for HTTP calls to a dependency that hangs (the server has no timeout).

**Fix:** Don't open live connections on the server. Start them in `afterNextRender`, which only runs in the browser. Give server-side HTTP a timeout. Always remove pending tasks in `finally`.

```ts
// live-stock.ts (excerpt)
private readonly destroyRef = inject(DestroyRef);
protected readonly stock = signal<number | null>(null);

constructor() {
  afterNextRender(() => {
    this.feed.stock$(this.sku()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((n) => this.stock.set(n));
  });
}
```

```ts
// server-timeout.ts
export const serverTimeout: HttpInterceptorFn = (req, next) =>
  isPlatformServer(inject(PLATFORM_ID)) ? next(req).pipe(timeout(3000)) : next(req);
```

---

## Frontend system design rounds

### The framework

Frontend system design is not backend design with buttons. The interviewer wants to see you reason about the **browser**: rendering, state, network, devices and people. Use five steps, and keep an eye on the clock.

| Step | Time in a 45-minute round | What to cover |
|---|---|---|
| **1 · Requirements** | 5 min | Users, devices, scale, functional must-haves, non-functionals (Core Web Vitals, SEO, accessibility, offline, locales) |
| **2 · Architecture** | 10 min | Rendering mode (CSR, SSR, SSG), app boundaries, the edge, the BFF and the APIs you call |
| **3 · Data and state model** | 10 min | Entities, server state vs client state, where each piece lives, how it updates |
| **4 · Interfaces and APIs** | 5 min | Endpoints, event shapes, contracts between teams or apps |
| **5 · Cross-cutting** | 10 min | Performance, accessibility, security, observability, failure modes |

Leave five minutes for follow-ups. Draw as you talk: a box diagram first, then zoom into the hardest part.

### Design 1 · QuickCart Admin's live order dashboard

**The prompt:** *"Design Gopal's live order dashboard. Operations staff keep it open ten hours a day on shared warehouse PCs. It shows about 300 widgets: counters, charts and order lists, updating live. On Black Friday, up to 50 order events a second."*

**Short answer:** A zoneless, OnPush Admin SPA. A snapshot from the BFF on load, then a SignalR stream of sequenced events. Events are buffered and applied once per animation frame to a signal store keyed by order ID; widgets read `computed` aggregates. Bounded memory, resumable reconnects, and metrics for event lag.

```mermaid
flowchart LR
  subgraph BE["Backend on Azure"]
    OS["Order service"] --> SB["Service Bus topic<br/>order events"]
    SB --> PR["Dashboard projector<br/>adds sequence numbers"]
    PR --> SR["Azure SignalR Service"]
    PR --> RM["Read model<br/>snapshot API via BFF"]
  end
  subgraph FE["QuickCart Admin SPA"]
    HUB["Hub client<br/>reconnect and resume"] --> BUF["Event buffer<br/>flushed once per frame"]
    SNAP["Snapshot loader"] --> STORE["Order store<br/>signals keyed by order ID"]
    BUF --> STORE
    STORE --> AGG["Computed aggregates"]
    AGG --> W["300 widgets<br/>OnPush and zoneless"]
  end
  SR --> HUB
  RM --> SNAP
```

**Requirements I'd confirm:** can staff act on orders (assume yes, through normal HTTP calls), acceptable staleness (assume 2 seconds), and browsers (managed Chrome).

**Data and state:** Each event carries `seq`, `orderId`, `status`, `totalMinor`, `warehouse` and `at`. The store holds a `ReadonlyMap` of order summaries plus `lastSeq`. Server state (orders) and client state (filters, selected widget layout in the URL and local storage) stay separate.

```ts
// order-event-buffer.ts (excerpt): one store update per frame, however many events arrive
private queue: OrderEvent[] = [];
private scheduled = false;

enqueue(event: OrderEvent): void {
  this.queue.push(event);
  if (this.scheduled) return;
  this.scheduled = true;
  requestAnimationFrame(() => {
    const batch = this.queue;
    this.queue = [];
    this.scheduled = false;
    this.store.apply(batch); // one orders.update(): computed aggregates recompute once
  });
}
```

**Interfaces:** `GET /api/dashboard/snapshot` returns orders and `lastSeq`. The hub pushes `orderChanged` events to a group per warehouse. `GET /api/dashboard/events?after=seq` replays a short retained window.

**Cross-cutting:**
- **Performance:** zoneless and OnPush, so only widgets whose signals changed refresh. Virtual scrolling for lists (Drill 6). Charts sampled at 1 Hz, not per event.
- **Memory:** evict completed orders older than two hours, ring buffers for chart series, `takeUntilDestroyed` everywhere (Drill 2).
- **Accessibility:** never announce every order. A polite summary at most every 30 seconds, assertive only for alerts. Colour is never the only signal. Respect `prefers-reduced-motion`.
- **Security:** BFF cookie auth; the hub only joins groups for warehouses the user's role allows; customer names masked unless needed.
- **Observability:** Application Insights custom metrics for event lag (now minus `at`), reconnects, sequence gaps and flush duration, on a dashboard Chetan's team watches.

**Follow-up:** *The connection drops for five minutes. What happens?*

**Answer:** The hub client reconnects with exponential backoff and jitter. On reconnect it asks for events after `lastSeq`. If the gap is still in the retained window, it replays; if not, it reloads the snapshot. Meanwhile a banner says "Live updates paused, last update 14:02", so nobody trusts a frozen number. Sequence numbers also reveal silent gaps: a jump from 1041 to 1045 triggers a replay.

**Follow-up:** *Black Friday: 50 events a second. Will it keep up?*

**Answer:** Yes, because work scales with frames, not events: at most about 60 store updates a second, each recomputing aggregates once. If profiling still shows long tasks, move aggregation to the projector on the server (send totals, not raw events) or to a Web Worker. And load test it with a replay of last year's event log.

**Follow-up:** *Gopal opens the dashboard in four tabs. Four connections?*

**Answer:** By default, yes, which is usually fine for a few hundred staff. If it matters, one tab can own the connection and share events with the others through a `BroadcastChannel`, with a simple leader election when the owning tab closes. It adds complexity, so only when the numbers say so.

### Design 2 · The Black Friday product page

**The prompt:** *"Design QuickCart's product page for Black Friday. It must rank in search, look right in link previews, hit good Core Web Vitals on Asha's budget Android phone, and survive 20 times normal traffic at midnight."*

**Short answer:** Server-render product pages (prerender the top sellers), cache the anonymous HTML briefly at Azure Front Door, and hydrate incrementally so the phone runs as little JavaScript as possible. Personalised and fast-changing parts (stock, recommendations) load after hydration. Prices are always re-checked at add-to-cart.

```mermaid
flowchart LR
  A["Asha on a budget phone"] --> FD["Azure Front Door<br/>WAF and edge cache"]
  FD -->|"hashed static assets<br/>cached for a year"| ST["Static assets"]
  FD -->|"anonymous product HTML<br/>short edge TTL"| SSR["SSR storefront<br/>Container Apps"]
  SSR --> BFF["BFF"]
  BFF --> CAT["Catalog API<br/>cached"]
  BFF --> PS["Price and stock API"]
  A -.->|"after hydration"| BFF
```

**Rendering:**

```ts
// app.routes.server.ts · shape only; check the SSR guide for your version
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'p/:id', renderMode: RenderMode.Server },
  { path: 'cart', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
```

```html
<!-- product-page.html (excerpt) -->
<img [ngSrc]="p.heroImage" width="800" height="800" priority [alt]="p.name" />
<h1>{{ p.name }}</h1>

@defer (hydrate on interaction) {
  <qc-buy-box [product]="p" />
}
@defer (hydrate on viewport) {
  <qc-reviews [productId]="p.id" />
}
@defer (on viewport) {
  <qc-recommendations [productId]="p.id" />
} @placeholder {
  <div class="reco-placeholder"></div>
}
```

The buy box and reviews are in the server HTML (good for SEO) but don't cost JavaScript until needed; event replay keeps an early tap on **Add to cart**. Recommendations are personalised, so the server renders only the placeholder (with a fixed height, so no layout shift) and the browser fills it.

**Cross-cutting:**
- **SEO:** real HTML from the server, `Title` and `Meta` for title, description and Open Graph tags, a canonical URL, `hreflang` for EU locales, Product structured data, and a real 404 status for missing products (check the SSR guide for how your version sets the response status).
- **Core Web Vitals** (good at the 75th percentile: LCP within 2.5 s, INP within 200 ms, CLS within 0.1): `NgOptimizedImage` with `priority` for the LCP image, HTML from the edge, critical CSS inlined, sized images and placeholders for CLS, and incremental hydration for INP.
- **Traffic:** anonymous HTML cached briefly per locale at the edge, origin autoscaling and a pre-warm before midnight, a load test at three times the forecast, and App Configuration flags to switch off reviews and recommendations if the origin struggles. Checkout capacity is the backend's job ([flash sale case study](#sd-case-flash-sale)).

**Follow-up:** *Prices change at midnight. How do you avoid showing a stale price?*

**Answer:** Short edge TTLs on product HTML, plus a purge of the affected product paths at the change. After hydration, the buy box checks a tiny price endpoint and updates if it differs. And the price shown is never trusted: the server recalculates it at add-to-cart and at checkout. Pallavi sleeps fine.

**Follow-up:** *How do you add personalisation without breaking the cache?*

**Answer:** Keep the cached HTML anonymous and identical for everyone in a locale. Personal parts (recommendations, "you viewed", the cart badge) load after hydration from the BFF with the session cookie. The cache key varies by locale and currency only, never by cookie.

**Follow-up:** *How do you know it worked on the night?*

**Answer:** Real-user LCP, INP and CLS by route and device class through the Application Insights browser SDK, synthetic checks per region, edge cache hit ratio, origin CPU and error rate by release, on one dashboard with alert thresholds agreed with Chetan's team beforehand. Then a review the next week.

### Design 3 · A multi-team micro-frontend platform

**The prompt:** *"Nine teams work on QuickCart's frontends. Checkout wants to deploy daily, Catalog weekly. Design a platform where teams ship independently but users see one app."*

**Short answer:** First, challenge the premise: an Nx monorepo with lazy-loaded libraries, module boundaries and affected builds gives most of the independence with none of the runtime cost. If independent **deploys** are a hard requirement, use a shell plus Native Federation remotes: the shell owns layout, auth, top-level routes and the design system; each remote exposes routes; a runtime manifest says which version of each remote to load.

```mermaid
flowchart TB
  U["Shopper or operator"] --> FD["Azure Front Door"]
  FD --> SH["Shell app<br/>layout, auth, top-level routes"]
  SH --> MAN["Federation manifest<br/>per environment"]
  SH -->|"load remote routes"| R1["Checkout remote<br/>deploys daily"]
  SH -->|"load remote routes"| R2["Catalog remote<br/>deploys weekly"]
  SH -->|"load remote routes"| R3["Account remote"]
  DS["Design system library<br/>shared singleton"] -.-> SH
  DS -.-> R1
  DS -.-> R2
  R1 -.->|"cart changed event"| SH
```

```ts
// shell main.ts and routes · shape only; check the Native Federation docs for your version
import { initFederation, loadRemoteModule } from '@angular-architects/native-federation';

initFederation('/federation.manifest.json')
  .then(() => import('./bootstrap'))
  .catch((err: unknown) => console.error(err));

export const routes: Routes = [
  {
    path: 'checkout',
    loadChildren: () =>
      loadRemoteModule('checkout', './routes')
        .then((m) => m.CHECKOUT_ROUTES)
        .catch(() => import('./fallbacks/remote-unavailable.routes').then((m) => m.REMOTE_UNAVAILABLE_ROUTES)),
  },
];
```

**Contracts:** each remote exports routes; cross-app events are typed `CustomEvent`s in a small versioned contracts library (`qc:cart-changed` with `{ count }`); the URL is the primary way to share state; no shared global store across remotes.

**Cross-cutting:** Angular, RxJS and the design system shared as strict singletons, so teams move majors together on an upgrade train (one major a year from v22 helps). Per-remote performance budgets and accessibility checks in CI, a CSP listing allowed remote origins, and Application Insights tagged with remote and release. [Chapter 15](#ng-micro-frontends) has the build setup.

**Follow-up:** *Two teams want different Angular major versions.*

**Answer:** Not with shared singletons: two Angular runtimes in one app fight. Align them on the upgrade train. If a team truly can't, isolate it as an Angular Element or an iframe with its own runtime, accept the extra bytes, and time-box it.

**Follow-up:** *How do you stop a bad remote deploy from breaking the shell?*

**Answer:** Four layers. Contract tests in the remote's pipeline run against the current shell. Remote URLs are immutable and versioned, so a rollback is a manifest change. New versions go to a canary group first, chosen by an App Configuration flag. And at runtime, a failed remote load falls back to a "this section is unavailable" route instead of a blank app.

**Follow-up:** *How does the shell's cart badge know Checkout changed the cart?*

**Answer:** The server is the source of truth. Checkout dispatches `qc:cart-changed`; the shell listens, updates its badge signal from the event's count, and refetches the summary from the BFF in the background. Remotes never reach into each other's state.

---

## Key takeaways

1. **Narrate.** Clarify, plan aloud, get the happy path green fast, then harden.
2. **Cancellation and cleanup are senior signals:** `switchMap`, `takeUntilDestroyed`, host listeners, resources that abort stale loads.
3. **Derive, don't sync.** `computed` for derived values, `linkedSignal` for derived-but-writable, effects only for the outside world.
4. **OnPush and zoneless need notification, not mutation:** new references, signals, `markForCheck`.
5. **Debug with method:** read the error, reproduce, hypothesise, test cheaply, fix the root cause, add a test.
6. **Frontend system design is about the browser:** rendering mode, state placement, edge caching, Core Web Vitals, accessibility and failure.
7. **Challenge the premise** when it's expensive: micro-frontends, virtual scrolling and optimism all have simpler alternatives worth naming first.

Back to theory? Try the [Tier 1](#ng-interview-tier1), [Tier 2](#ng-interview-tier2) and [Tier 3](#ng-interview-tier3) banks, or revisit the [cheat sheet](#ng-cheatsheet).

## Sources

- angular.dev: [Signals](https://angular.dev/guide/signals), including resources and `linkedSignal`
- angular.dev: [HTTP client](https://angular.dev/guide/http), including interceptors and `httpResource`
- angular.dev: [Routing](https://angular.dev/guide/routing), including route guards
- angular.dev: [Forms](https://angular.dev/guide/forms), including custom controls and Signal Forms
- angular.dev: [Deferrable views](https://angular.dev/guide/templates/defer)
- angular.dev: [Zoneless](https://angular.dev/guide/zoneless), [Hydration](https://angular.dev/guide/hydration), [Incremental hydration](https://angular.dev/guide/incremental-hydration) and [Server-side rendering](https://angular.dev/guide/ssr)
- angular.dev: [Testing](https://angular.dev/guide/testing) and [Angular DevTools](https://angular.dev/tools/devtools)
- Angular CDK: [material.angular.dev](https://material.angular.dev) (scrolling and table)
- RxJS docs: [Operators](https://rxjs.dev/guide/operators)
- NgRx docs: [SignalStore](https://ngrx.io/guide/signals)
- web.dev: [Web Vitals](https://web.dev/articles/vitals)
- MDN: [Intl.NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat) and [beforeunload event](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event)
- WAI-ARIA Authoring Practices: [Combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) and [Grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)
- Chrome DevTools: [Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems)
- Native Federation: [@angular-architects/native-federation](https://www.npmjs.com/package/@angular-architects/native-federation)
- Microsoft Learn: [Azure SignalR Service overview](https://learn.microsoft.com/azure/azure-signalr/signalr-overview), [Caching with Azure Front Door](https://learn.microsoft.com/azure/frontdoor/front-door-caching) and [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview)
