---
title: Interview bank · Live coding, debugging and frontend system design
track: Angular
date: 2026-12-01
summary: Ten Angular 22 live-coding drills with complete solutions, six debugging scenarios from symptom to fix, and three worked frontend system design rounds, each with the follow-ups interviewers ask next and how to answer them.
---

An office, a laptop, two people. One of them has been typing for ten minutes and hasn't said a word. The other one has a sheet for notes, and it's still empty. After this page, you can build a feature, hunt a bug and design a frontend while somebody watches.

## Learning objectives

After reading this page, you'll be able to:

- Explain your thinking while you write code
- Build common Angular features such as a search box and a cart store
- Debug a problem with a repeatable method
- Lead a frontend system design discussion

## In short

This is the hands-on part of the Angular interview bank. The other three pages test what you **know**. This one tests what you can **do** while an interviewer watches:

- build a component in 40 minutes;
- find the bug in someone else's code;
- design the frontend of a whole product.

Every drill (practice task) uses QuickCart and Angular 22. Each one has a complete solution, what great candidates add, and the follow-up questions that come next.

> **Aha!** In a practical round, a simple solution that works, explained clearly, beats a clever one that is half finished. Get something working in the first 15 minutes. Then improve it while you explain.

## How frontend interview loops run

You prepare better when you know what each round is looking for.

### The rounds

Most senior frontend interviews have five or six rounds. The names differ, but the jobs do not.

| Round | Length | What it really tests |
|---|---|---|
| **Recruiter or hiring-manager screen** | 30 min | Can you explain your recent work clearly? Does the level fit? |
| **Technical screen** | 45–60 min | TypeScript and browser fundamentals, plus one small coding task. See [Tier 1](#ng-interview-tier1). |
| **Live coding** | 45–60 min | Build a working Angular feature in an editor or StackBlitz while talking. Drills 1–10 below. |
| **Debugging** | 45 min | Read unfamiliar code, form hypotheses, use DevTools, fix the root cause. Scenarios below. |
| **Frontend system design** | 45–60 min | Design a product's frontend: data flow, state, rendering, performance, failure. Design rounds below. |
| **Behavioural and leadership** | 45 min | Conflict, influence, mentoring, decisions under ambiguity. [Tier 3](#ng-interview-tier3) covers the architect angle. |

Some companies add a **code review round** or a **take-home** task. Treat a code review like a debugging round, but with kinder words.

"I've read everything about signals," says a candidate. "I'm ready."

"Good. Then tell me about a day when two teams disagreed," says the interviewer.

That's another round, and no signal will answer it. Prepare one story for each line of the table.

### How to think aloud in live coding

Interviewers cannot score what they cannot hear. For example, you stop typing because you're thinking about the late answer for "head". That's a good thought. But the interviewer only sees somebody who looks stuck. Use the same five steps every time:

```mermaid
flowchart LR
  C["1 · Clarify<br/>inputs, edge cases, what done means"] --> P["2 · Plan out loud<br/>state shape, components, data flow"]
  P --> S["3 · Skeleton first<br/>happy path working in 15 minutes"]
  S --> H["4 · Harden<br/>loading, errors, cleanup, accessibility"]
  H --> R["5 · Reflect<br/>tests you would write, what you would change"]
```

Some habits that score well:

- **Say how you will keep state before you type.** "Query in a signal, results through RxJS, one state type for the template." That sentence shows design.
- **Say the trade-off when you choose.** "`switchMap`, because a newer query makes the old one useless."
- **Keep it running.** A red error that you fix in 20 seconds is fine. A blank screen for 10 minutes is not.
- **Ask for a hint early if you are stuck.** Using a hint well is also a skill.
- **Finish with tests.** No time to write them? Say which three you would write.

**What they score:**

- correct behaviour (also empty, loading and error states);
- modern style (signals, `inject()`, built-in control flow);
- cleanup;
- communication;
- product sense: asking "what should happen if...?" and thinking about Radha on a slow phone.

**Red flags:** typing in silence for ten minutes; `any` everywhere; `setTimeout` to "fix" timing; template methods that subscribe; no error state; arguing with the interviewer's hint.

---

## Live-coding drills

Try each drill yourself first. Then compare your answer with the solution.

> [!TIP]
> Say your plan before you type. Get the simple case working first, then improve it.

Every solution uses Angular 22 defaults. These are standalone, OnPush by default, signals that work without Zone.js, `inject()` and built-in control flow. They also use the v20+ file names (`product-search.ts`; older projects use `product-search.component.ts`).

### Drill 1 · A debounced typeahead with cancellation

**The prompt:** *"Build the QuickCart product search box. As the user types, show matching products from `GET /api/search?q=`. Do not call the API on every keystroke. Make sure that results for an old query never replace results for a newer one."*

**Hint:** Turn the query into a stream. Debounce it (wait for a pause). Use the flattening operator that cancels the old request.

**Short answer:** Keep the query in a signal and turn it into an observable. Use `debounceTime` and `distinctUntilChanged` (skip repeats), then `switchMap` to the HTTP call. A new query then unsubscribes from the old request and cancels it. Give the template one state object with a fixed set of cases.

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

The `@let` gives the template a local variable. So `@if (s.status === 'ok')` narrows the type and `s.hits` passes the type check.

This is the race-free path for a shopper who pauses on "head" and then finishes typing "headphones":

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
- The `catchError` is **inside** `switchMap`. If it is outside, one failed request ends the whole search stream forever.
- A polite live region (screen readers read it) for the result count, and full keyboard behaviour for the box (the WAI-ARIA combobox pattern, or Angular Aria's patterns).

**Follow-up:** *Why `switchMap`, not `mergeMap`, `concatMap` or `exhaustMap`?*

**Answer:**

- `mergeMap` runs every request at the same time and lets them finish in any order. This is exactly the "results for 'head' after typing 'headphones'" race from [Chapter 6](#ng-rxjs).
- `concatMap` queues old queries and makes the user wait for answers that nobody wants.
- `exhaustMap` ignores new queries while one is running. That is right for a **Refund** button and wrong for search.

Only `switchMap` says "the latest wins, cancel the others".

**Follow-up:** *Can you do it with signals only?*

**Answer:** Almost. Debouncing is still a time operator. So debounce the query with RxJS, then let `httpResource` fetch. A resource cancels its old request when its params change, so the race is also gone:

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

**The prompt:** *"Pankaj keeps QuickCart Admin open ten hours a day. His tab grows by about 40 MB an hour and crashes after lunch. This ticker component is created every time he switches dashboard tabs. Find the leaks, fix them, and tell me how you would prove that the fix works."*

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

**Short answer:** There are four leaks:

- the feed subscription is never released;
- the resize listener is never removed;
- the interval timer is never cleared;
- `orders` grows forever.

Fix them with `takeUntilDestroyed`, a host listener, `toSignal` for the clock, and a size limit on the list.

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

"I've added `takeUntilDestroyed`," says the candidate. "So it's fixed."

"How do you know?" asks the interviewer.

**How to prove it:** In Chrome DevTools' **Memory** panel:

1. Take a heap snapshot (memory picture).
2. Switch dashboard tabs 20 times.
3. Force garbage collection (memory cleanup).
4. Take another snapshot and compare.

Before the fix, about 20 `OrderTickerComponent` instances and many **Detached** DOM nodes (removed but still in memory) remain. After it, only one. The JS heap line should stay flat over an hour.

**What great candidates add:**
- Root services live for the whole session, so any cache inside one needs a size limit.
- Use `shareReplay({ bufferSize: 1, refCount: true })` for shared feeds. Without `refCount`, the source can stay subscribed forever.
- For things outside RxJS, register cleanup with `inject(DestroyRef).onDestroy(() => chart.destroy())`.

**Follow-up:** *Do the `async` pipe or `toSignal` leak?*

**Answer:** No. Both unsubscribe when their owner is destroyed. `toSignal` connects to the `DestroyRef` of the injection context where it was created. Inside a component, it ends with the component. Inside a root service, it lives as long as the app, which is usually what you want there.

**Follow-up:** *The snapshot shows thousands of detached nodes retained by a closure inside a third-party chart library. Now what?*

**Answer:** In the snapshot, follow the **retainers** path (what keeps it) to the exact reference. Usually the library registered a global listener or a timer. Call its destroy or dispose method in `DestroyRef.onDestroy`.

If it has none, keep one instance and give it new data instead of creating new ones. Also report the bug to the library's authors.

---

### Drill 3 · A reusable money input

**The prompt:** *"Sellers type prices as '1,299.00' in Ireland and '1.299,00' in Germany. Build a money input that we can use in any form. The form value must be a number in minor units (cents), never text. Start with reactive forms; then show me the Signal Forms version."*

**Hint:** Build `ControlValueAccessor` (the form connector) first. Read the number on input, format it when the user leaves the field, and never reformat while the user types.

**Short answer:** Store whole cents (integer minor units). For example, a seller in Munich types 12,99, and the form holds 1299. Read the text with the locale's decimal sign, using `Intl.NumberFormat`. Implement `ControlValueAccessor` for reactive and template-driven forms. For Signal Forms, implement `FormValueControl` with a `value` model.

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

To use it with Signal Forms, write `form(signal({ price: null as number | null }), (p) => { required(p.price, { message: 'Enter a price' }); })`. Then add `<qc-money-field label="Price" [formField]="f.price" />`, and import `FormField`.

**What great candidates add:**
- Not every currency has two decimals. Read the number of decimals from `Intl.NumberFormat(...).resolvedOptions().maximumFractionDigits` with `style: 'currency'`.
- `inputmode="decimal"` gives phones a number keyboard, without the strange behaviour of `type="number"`.
- Unit tests for `parseToMinor` in `en-IE`, `de-DE` and `fr-FR`.

**Follow-up:** *Why minor units and not a float?*

**Answer:** Floats (decimal numbers in binary) cannot store most decimals exactly. So `0.1 + 0.2` is not `0.3`, and totals slowly differ by a cent. Whole cents add up exactly. They match what payment companies such as PayGate expect. They also stop the "price sent as the text '1,299.00'" bug from [Chapter 8](#ng-forms).

**Follow-up:** *Can one component implement both `ControlValueAccessor` and `FormValueControl`?*

**Answer:** Do not. Choose one. `FormValueControl` components also work with reactive and template-driven forms. So a new shared input can be `FormValueControl` only. Keep the CVA version while older forms need it, and remove it as they move.

---

### Drill 4 · An auth interceptor with single-flight refresh

**The prompt:** *"Our access tokens expire after 15 minutes. When Pankaj's dashboard wakes up, 14 requests start at once, all get 401 (not signed in), and all 14 try to refresh the token. Write an interceptor that refreshes exactly once and retries every failed request with the new token."*

**Hint:** The refresh must be one **shared** observable that every waiting request subscribes to.

**Short answer:** A functional interceptor adds the token and catches 401 errors. On a 401, it asks a refresher service. The service keeps one running refresh observable (`shareReplay`) and gives it to every caller. Each request retries once with the new token. The refresh call itself skips the interceptor with an `HttpContextToken`.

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

The retry happens **outside** the `catchError` that started it, so a second 401 cannot cause a loop.

**What great candidates add:**
- If the refresh fails, delete the tokens and send the user to sign in once, not 14 times.
- A retry after 401 is safe, even for a `POST`: the server refused it before it did any work. Other payment retries need idempotency keys (keys that stop double actions; this is Anjali's rule).
- Even better: the BFF pattern from [Chapter 9](#ng-http), where tokens never reach JavaScript.

**Follow-up:** *Why `shareReplay` and not `share`?*

**Answer:** With `share`, a request whose 401 arrives just after the refresh finished would subscribe to a finished stream and start a **second** refresh. `shareReplay` gives the token to late subscribers. `refCount: false` keeps the refresh running even if the first subscriber leaves. So one cancelled request does not cancel the refresh for everyone.

**Follow-up:** *How do you test "14 parallel 401s cause exactly one refresh"?*

**Answer:** Use `provideHttpClient(withInterceptors([authInterceptor]))` and `provideHttpClientTesting()`. Start 14 requests and answer each with status 401. Then call `httpMock.expectOne('/auth/refresh')`, which fails if there are zero or two. Answer it with a token. Then `httpMock.match('/api/orders')` should return 14 retried requests, each with the new `Authorization` header.

---

### Drill 5 · A cart store with signals and optimistic updates

**The prompt:** *"Build the cart store. Changing a quantity must feel instant, even on Radha's slow connection. If the server refuses it, put things back and tell the user. The header badge and the cart page must always agree."*

**Hint:** Keep what the server confirmed separate from what you show in advance (optimistically), and build the visible cart from both.

**Short answer:** One root store.

- A `confirmed` signal holds the server's cart.
- A `pending` map holds the new quantities that are not yet confirmed.
- `lines`, `count` and `total` are `computed` from both.
- On success, replace `confirmed` and remove the pending entry.
- On failure, only remove it, and the screen goes back.
- Ignore responses that a newer change has passed.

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

How the visible cart is built from two sources, and what each server result does to them:

```mermaid
flowchart TB
  tap["Radha taps plus<br/>setQty"] -->|"at once"| pend["pending map<br/>optimistic quantity"]
  tap --> api["Server call"]
  api -->|"success"| conf["confirmed<br/>replaced with the server cart"]
  api -->|"success or failure"| clr["Pending entry cleared<br/>a failure snaps back"]
  api -.->|"overtaken by a newer change"| ign["Response ignored"]
  clr -.-> pend
  conf --> lines["lines computed<br/>confirmed overlaid with pending"]
  pend --> lines
  lines --> views["count and totalMinor<br/>badge, mini-cart and cart page"]
```

Adding a **new** line is not optimistic on purpose. You need the server's price and stock answer anyway, and a 300 ms spinner on "Add to cart" is honest.

**What great candidates add:**
- Every view reads the same `computed` values. So the badge, mini-cart and cart page cannot disagree: the bug from [Chapter 10](#ng-state) cannot happen.
- Optimism is for cheap changes that you can undo. Never for payments or refunds. A quantity that goes back from 3 to 2 is a small surprise. A "Refund sent" that disappears again is a phone call to Anjali.

**Follow-up:** *Radha taps + twice quickly: quantity 2, then 3. The responses arrive 3 first, then 2. What does she see, and is the server right?*

**Answer:** She sees 3: the response for 2 is ignored, because a newer request owns that SKU (product code). But the **server** might have handled them in the other order and stored 2. Fix both sides.

Send a cart version (or `If-Match` ETag), so the server refuses old writes. Or queue writes per SKU with `concatMap`, so they reach the server in order. The browser-side check alone only fixes the screen.

**Follow-up:** *When would you move this to NgRx SignalStore?*

**Answer:** When several features need the same patterns: item collections (`withEntities`), lifecycle hooks, shared rules across teams, or devtools. The shape barely changes: `withState` for `confirmed` and `pending`, `withComputed` for totals, `withMethods` for `setQty`. A hand-written service is fine for one store. SignalStore pays off with ten.

---

### Drill 6 · Render 10,000 rows smoothly

**The prompt:** *"Pankaj's order list has 10,000 rows. Scrolling is jerky, and typing in the filter box is slow by a second. Make it smooth."*

**Hint:** The browser is slow at keeping 10,000 rows of DOM, not at keeping 10,000 objects. Draw only what is visible.

**Short answer:** Use virtual scrolling with the CDK, so only the visible rows (plus a few extra) exist in the DOM. Give rows a stable identity with `trackBy` (or `track` in `@for` for shorter lists). Filter in a `computed`, and put heavy side panels behind `@defer`.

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

The order timeline is a heavy chart, so `@defer` loads its code only when someone selects a row. `*cdkVirtualFor` is the CDK's own structural directive. It is not part of the deprecated `*ngFor` family.

**What great candidates add:**
- **Measure first.** A Performance recording shows if time goes to scripts or to layout and drawing. Fix the bigger one.
- For a few hundred rows, a plain `@for (o of rows(); track o.id)` is enough. `track` by a stable ID stops rows from being destroyed and created again ([Chapter 2](#ng-templates)).
- Ask the product question: does anyone scroll 10,000 rows? Filtering and pages on the server might be the real fix.

**Follow-up:** *The rows have different heights.*

**Answer:** The stable CDK viewport expects a fixed item size. Your options:

- give rows a fixed height (cut long text, show details on click);
- check the CDK's experimental autosize method and its current status;
- for a few thousand rows, skip virtual scrolling and use CSS `content-visibility: auto` with `contain-intrinsic-size`. The browser then skips drawing rows off the screen but keeps them in the DOM.

**Follow-up:** *Screen-reader users and Ctrl+F can't find rows that aren't rendered. Is that acceptable?*

**Answer:** It is the cost of virtual scrolling, so make up for it. Add a real filter box. Add `aria-rowcount` and `aria-rowindex` so screen readers know the position. Add an export for "I need everything". Say this out loud; interviewers listen for it.

---

### Drill 7 · An OnPush bug hunt

**The prompt:** *"After the v22 upgrade, Rohan removed the `Eager` line from this component, as the migration plan says. Now the low-stock badges and the 'updated at' time freeze. Find every reason."*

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

**Hint:** List the four things that make an OnPush view refresh. Then check each update against the list.

**Short answer:** An OnPush view refreshes when:

- an input gets a new **reference**;
- an event happens in its template;
- a signal that it reads changes;
- or it is marked for check.

Here, plain fields change inside a timer callback, which matches none of these. The badge's `product` input keeps the **same** object, so the child never refreshes either. And the interval is never cleared. Fix it with signals and new objects.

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
- The same component would also break in a zoneless app with the **old** default, for the same reason: nothing told Angular that something changed. Ready for OnPush and ready for zoneless are almost the same checklist ([Chapter 11](#ng-change-detection)).
- The Angular DevTools profiler shows which components were checked in each cycle. The frozen ones do not appear.

**Follow-up:** *Why did it work before the upgrade?*

**Answer:** With the old "check always" default (now `Eager`) and Zone.js, the `setInterval` callback started a change detection pass for the whole app. Every component was checked, so even changes in place showed up. OnPush skips a part of the tree unless something marks it.

That is faster, but a change must now send a notice.

**Follow-up:** *The badge comes from a library and you can't change it. It reads a mutable object.*

**Answer:** Give it new references: `{ ...p }` on each poll, as the fix does. It may read inner state that you cannot reach. Then get its change detector with `viewChildren(StockBadge, { read: ChangeDetectorRef })` and call `markForCheck()` on each after an update.

Then ask the vendor for a version ready for v22. See debugging scenario 5.

---

### Drill 8 · `canMatch` and `canDeactivate` guards

**The prompt:** *"Two things. One: a shopper must never even download the Admin code, and a seller and an operator should get different dashboards at the same URL. Two: Divya lost 40 minutes of product edits by pressing Back by mistake. Stop that happening."*

**Hint:** `canMatch` decides if a route is considered at all. `canDeactivate` asks the component before you leave.

**Short answer:** A function that creates a `CanMatchFn` checks roles after sign-in is ready. If it fails, the router tries the next route with the same path, and the lazy code is never fetched. A `CanDeactivateFn` asks components that have `hasUnsavedChanges()`.

Also add a `beforeunload` handler for tab close and refresh, which the router never sees.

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
- Guards are **for user experience, not security**. The API must also refuse. The shopper who reached `/admin/refunds` in [Chapter 7](#ng-routing) was stopped by the API, not the screen.
- `withRouterConfig({ canceledNavigationResolution: 'computed' })` keeps browser history correct when a Back navigation is cancelled.
- Saving drafts automatically is better than asking again and again. The dialog is the safety net, not the feature.

**Follow-up:** *Why `canMatch` rather than `canActivate` for Admin?*

**Answer:** `canMatch` runs while the router still decides which route matches, before any lazy code loads. A `false` lets another route with the same path win. `canActivate` runs after matching, when a lazy `loadChildren` may already be fetched.

So `canMatch` saves the download and allows different pages for different roles. It also replaces the deprecated `canLoad`.

**Follow-up:** *How do you unit test `confirmDiscard`?*

**Answer:** It calls `inject`, so run it inside `TestBed.runInInjectionContext(() => confirmDiscard(component, route, state, next))`, with a fake `ConfirmDialog`. Check that it returns `true` when the component's signal is `false`, and returns the dialog's promise when it is `true`.

---

### Drill 9 · A generic table with content projection and template rows

**The prompt:** *"Every Admin team builds its own table. Build one generic, typed table component. Callers choose the columns, and can change how any cell looks, for example the total as money with a badge."*

**Hint:** Columns come in as data. Custom cells come in as `ng-template`s marked with a directive, which the table collects with a content query.

**Short answer:** A generic `DataTable` with `rows`, `columns` and `rowKey` inputs. A `CellDef` directive on `ng-template` names the column that it replaces. The table collects them with `contentChildren`, builds a map in a `computed`, and draws each template for each row with `ngTemplateOutlet` and a typed context.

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

Angular works out `T` from `[rows]`, so `columns` must use real keys of the row type. The `qcCellOf` input lets the template's `let-order` have a type too.

**What great candidates add:**
- Sorting with `aria-sort` on the header, a header that stays visible (sticky), and virtual scrolling for long tables (Drill 6).
- Mention the CDK table (`@angular/cdk/table`), which is exactly this pattern and well tested. Build your own only for a good reason.

**Follow-up:** *Why `ng-template` for cells, and not `ng-content`?*

**Answer:** `ng-content` puts content in **once**, in one place, and cannot receive data. A cell must be drawn once per row with that row's data. An `ng-template` is like a stamp: the table can draw it any number of times, each with its own context.

**Follow-up:** *How would callers customise headers?*

**Answer:** The same way: a `HeaderDef` directive on `ng-template[qcHeader]`, a second `contentChildren` query and a second map.

---

### Drill 10 · A resource-based product page

**The prompt:** *"Build the product page. It reads the product ID from the route, loads `GET /api/products/:id`, and handles loading, not found, other errors with retry, and success. The browser tab title should show the product name."*

**Hint:** `httpResource` gives you status, value and error as signals. Remember that reading `value()` in the error state throws an error.

**Short answer:** Connect the `:id` route value to a signal input with `withComponentInputBinding()`. Load with `httpResource`. The template branches on `hasValue()`, a computed `notFound` and `error()`. Use an `effect` for the page title, because the title is a non-signal API.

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
- `httpResource` is for reads. "Add to cart" changes data and goes through a store method and `HttpClient`.
- With SSR, the request goes through `HttpClient`, so the server waits for it. The transfer cache stops the browser from fetching it again during hydration ([Chapter 12](#ng-ssr)).
- The skeleton (grey placeholder) has the same layout as the final page, so nothing jumps when data arrives (CLS).

**Follow-up:** *A shopper clicks from product A to product B quickly. What happens to A's request?*

**Answer:** When `id()` changes, the resource's params change. So it cancels the old load (with the loader's `abortSignal`) and starts B. A late answer for A cannot replace B. This is the race from [Chapter 6](#ng-rxjs), and the tool solves it.

**Follow-up:** *How would you keep showing product A while B loads, instead of the skeleton?*

**Answer:** Keep the last good value in a `linkedSignal` and draw from it, with `aria-busy` while loading:

```ts
protected readonly shown = linkedSignal<Product | undefined, Product | undefined>({
  source: () => (this.product.hasValue() ? this.product.value() : undefined),
  computation: (next, previous) => next ?? previous?.value,
});
```

---

## Debugging scenarios

Each case starts with what you would see. Work towards the cause before you read the fix.

> [!IMPORTANT]
> Your method matters more than a lucky guess. Repeat the problem and read the real error first.

In a debugging round, the interviewer cares more about your **method** than the fix:

1. repeat the problem;
2. read the real error;
3. make a guess (hypothesis);
4. test it cheaply;
5. fix the root cause;
6. add a test, so it stays fixed.

### Scenario 1 · NG0100 ExpressionChangedAfterItHasBeenChecked

**Symptoms:** Only in development, the console shows NG0100: a value changed after Angular checked it, for example from `'0 items'` to `'3 items'`. Production shows no error, but the header sometimes shows the wrong count.

"It's only in development," says the candidate. "Can't we ignore it?"

"The header says 0 items, and the cart holds 3," says the interviewer. "Which one does the shopper believe?"

**Short answer:** In development, Angular checks bindings a second time after each pass. A different value on the second check means something changed state **during** drawing. Find what writes state in the middle of drawing, and move that calculation into a `computed`.

**Diagnosis steps:**
1. Read the error: it names the binding and the old and new values. Click through the stack to the component.
2. Look for state changed in `ngAfterViewInit` or `ngAfterContentInit` (often a child writing to a parent's state). Look for getters that return something new each time (`new Date()`, `Math.random()`, a new array). Look for a service that a component changes while it draws.
3. Confirm by commenting out the suspect write.

**Fix:** Calculate from the source; do not write back. Here a child reported its count to the parent in `ngAfterViewInit`. Move the count into the shared store as a `computed` that both read.

If you must measure the DOM first, do it in `afterNextRender` and write a signal, which starts a new pass. Never hide it with `setTimeout`: that keeps the bug and adds a flicker.

### Scenario 2 · A hydration mismatch

**Symptoms:** On product pages, the console shows an error from the NG0500 family: the DOM did not match what the server rendered. The page flashes, and a section's click handlers do not work until it draws again.

**Short answer:** Hydration reuses the server's DOM. So the browser's first drawing must create exactly the same structure. Find what draws differently on the two sides: invalid HTML, values that only the browser has, or direct DOM changes.

**Diagnosis steps:**
1. The error names the component and shows the expected and real node. Start there.
2. View the page source (the server HTML) and compare it with the live DOM in Elements.
3. Usual causes: invalid nesting that the browser "fixes" (a `<div>` inside a `<p>`), and dates formatted in different time zones on server and browser. For example, 23:30 on 4 May on a UTC server is already 5 May on a phone in Berlin. Also `Math.random()` IDs, content for one user and direct `document` access. Also an edge HTML optimiser that removes the comment nodes that hydration needs.

**Fix:**

- Make the HTML valid.
- Draw only values that are safe on the server (send the time from the API; format it with a fixed time zone or after hydration).
- Move browser-only work into `afterNextRender`.
- Turn off comment removal in any edge optimiser.
- As a last choice for a component that you cannot fix yet, put `ngSkipHydration` on its host. Angular then draws it again in the browser instead of hydrating it. Record it as debt.

"I'd take the last one," says the candidate. "One word, and the error is gone."

"And the next component with this error?" asks the interviewer. "One more word?"

Soon the server draws half the page, and the browser draws it again. So say the cause first, and this way out last.

[Chapter 12](#ng-ssr) explains hydration in detail.

### Scenario 3 · Chunk-load errors after a deploy

**Symptoms:** Minutes after each deploy, Application Insights shows many "Failed to fetch dynamically imported module" errors, or a MIME-type error for a `.js` file. Users say that clicking a menu item "does nothing" until they refresh.

**Short answer:** Old tabs still run the previous release and ask for chunk files that the new deploy deleted. Either the file is gone (404), or the SPA fallback sends `index.html`, which is not JavaScript. Keep old files, never send HTML for a file request, and recover once in the app.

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
1. Group the errors by release and time: they start right after a deploy and stop as tabs refresh.
2. Request one of the failing chunk URLs. A 404 means that old files were removed. A 200 with HTML means that the fallback catches file requests.
3. Check if the deploy replaces the whole folder instead of adding to it.

**Fix:** Deploy files by **adding** them (hashed file names never clash) and keep the previous release's files for some days. Exclude `*.js` and `*.css` from the SPA fallback, so a missing chunk is an honest 404. Then catch the error and reload once:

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

**Symptoms:** Opening the cart page freezes the tab. The processor is at 100%. In some versions you see an endless change detection error such as NG0103; in others the page just freezes.

```ts
// the code
effect(() => {
  const items = this.items();
  this.items.set(items.filter((i) => i.qty > 0)); // writes the signal it just read
});
```

"It only takes out the empty lines," says the candidate. "After one run, there are none left. Where's the loop?"

"What does `filter` give back?" asks the interviewer. "The same array, or a new one?"

**Short answer:** The effect reads `items` (so it depends on it) and then writes a **new** array to `items`. That runs the effect again, forever. Calculated state belongs in a `computed`. Effects are the last API you reach for.

**Diagnosis steps:** Record a Performance profile: the same effect function repeats. Add `console.count('cart effect')` to confirm. Then look in every effect for a signal that is both read and written.

**Fix:** `readonly visibleItems = computed(() => this.items().filter((i) => i.qty > 0));`. If the value must also be writable, use `linkedSignal`. If an effect really needs to read a signal without depending on it, wrap that read in `untracked()`. Use effects only to update the outside world: localStorage, logging, a canvas, a third-party widget ([Chapter 5](#ng-signals)).

### Scenario 5 · A library component stops updating after the v22 upgrade

**Symptoms:** After `ng update` to v22, a third-party carousel (sliding banner; CarouselKit, in Chapter 11) only changes slides when you hover or click it. Your own components work. There are no errors.

**Short answer:** In v22, OnPush is the default. `ng update` added `ChangeDetectionStrategy.Eager` to **your** components only. Compiled library code is not changed. So a library component that relied on the old default is now OnPush in effect. It misses updates that come from changes in place or from timers.

**Diagnosis steps:**
1. In Angular DevTools, select the component and check its change detection strategy.
2. Check how you give it data: do you change an array or object that you passed in?
3. Check the library's change log and peer dependencies for a version ready for v22.

**Fix:** Upgrade the library if a fixed version exists. If not, pass new references (`[slides]="[...slides()]"` after each change) or signals. If it updates from its own timers, mark it from outside:

```ts
private readonly carouselCd = viewChild.required(CarouselComponent, { read: ChangeDetectorRef });
// after each update the carousel can't see:
this.carouselCd().markForCheck();
```

Do not rely on a global opt-out. Check the v22 update guide, and report it to the vendor.

### Scenario 6 · A zoneless app that never stabilises in SSR

**Symptoms:** After going zoneless, some storefront routes take too long on the server. Front Door returns a gateway timeout after 30 seconds, and the SSR logs show renders that never finish. Other routes are fine.

"On my laptop, that route opens at once," says the candidate.

"Did you click a link in the app, or load the address fresh?" asks the interviewer.

A click inside the app doesn't ask the server for a drawing. Only the fresh load shows the trouble.

**Short answer:** Without Zone.js, the server decides that the page is ready when Angular's **pending tasks** are done. Something on those routes starts async work that never ends. It can be a live stock stream, an `rxResource` stream, or a `pendingUntilEvent()` on an endless observable. It can also be a `PendingTasks` entry that is never removed. For example, a stock stream sends 14, then 13, then 12, and never says "that was the last one". So the server waits.

**Diagnosis steps:**
1. Narrow it down: which routes hang? Which components do they share?
2. In those components, look for streams that never complete on the server: websockets or SignalR, polling (repeated requests), server-sent events.
3. Look for `PendingTasks.add()` calls without a matching removal in a `finally`, and for HTTP calls to a service that hangs (the server has no timeout).

**Fix:** Do not open live connections on the server. Start them in `afterNextRender`, which runs only in the browser. Give server HTTP calls a timeout. Always remove pending tasks in `finally`.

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

These rounds ask you to design a whole screen or platform. Think about the browser, the user and the network.

### The framework

Frontend system design is not backend design with buttons. The interviewer wants to see you think about the **browser**: drawing, state, network, devices and people.

"I'd use SSR and NgRx," says a candidate after one minute.

"For whom?" asks the interviewer. "A shopper on a weak phone, or staff who keep one tab open for ten hours?"

The tools may even be right. But nobody can know that yet. Use five steps, and watch the clock.

| Step | Time in a 45-minute round | What to cover |
|---|---|---|
| **1 · Requirements** | 5 min | Users, devices, scale, functional must-haves, non-functionals (Core Web Vitals, SEO, accessibility, offline, locales) |
| **2 · Architecture** | 10 min | Rendering mode (CSR, SSR, SSG), app boundaries, the edge, the BFF and the APIs you call |
| **3 · Data and state model** | 10 min | Entities, server state vs client state, where each piece lives, how it updates |
| **4 · Interfaces and APIs** | 5 min | Endpoints, event shapes, contracts between teams or apps |
| **5 · Cross-cutting** | 10 min | Performance, accessibility, security, observability, failure modes |

Leave five minutes for follow-ups. Draw while you talk: first a box diagram, then zoom into the hardest part.

### Design 1 · QuickCart Admin's live order dashboard

**The prompt:** *"Design Pankaj's live order dashboard. Operations staff keep it open ten hours a day on shared warehouse PCs. It shows about 300 widgets: counters, charts and order lists, all updating live. On Black Friday, there are up to 50 order events a second."*

**Short answer:** A zoneless, OnPush Admin SPA. It loads a snapshot (current state) from the BFF, then receives a SignalR stream (live push) of numbered events. Events are collected and applied once per screen frame to a signal store, with one entry per order ID.

Widgets read `computed` totals. Memory has limits, reconnects continue where they stopped, and event delay is measured.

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

**Requirements I would confirm:** can staff act on orders (I assume yes, with normal HTTP calls)? How old may the data be (I assume 2 seconds)? Which browsers do they use (managed Chrome)?

**Data and state:** Each event has `seq` (sequence number), `orderId`, `status`, `totalMinor`, `warehouse` and `at`. The store holds a `ReadonlyMap` of order summaries and `lastSeq`. Keep server state (orders) and browser state (filters, chosen widget layout in the URL and local storage) separate.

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
- **Performance:** zoneless and OnPush, so only widgets whose signals changed refresh. Virtual scrolling for lists (Drill 6). Charts update once a second (1 Hz), not on every event.
- **Memory:** remove finished orders older than two hours, use fixed-size buffers for chart data, and `takeUntilDestroyed` everywhere (Drill 2).
- **Accessibility:** never read out every order. A polite summary at most every 30 seconds; urgent messages only for alerts. Colour is never the only signal. Respect `prefers-reduced-motion`.
- **Security:** BFF cookie sign-in. The hub only joins groups for warehouses that the user's role allows. Customer names are hidden unless needed.
- **Observability:** Application Insights custom numbers for event delay (now minus `at`), reconnects, missing sequence numbers and update time, on a dashboard that Suresh's team watches.

**Follow-up:** *The connection drops for five minutes. What happens?*

**Answer:** The hub client reconnects, waiting longer each time with a bit of random delay (exponential backoff and jitter). On reconnect it asks for events after `lastSeq`. If the gap is still stored, the server replays it.

If not, the client loads the snapshot again. Meanwhile a banner says "Live updates paused, last update 14:02", so nobody trusts a frozen number. Sequence numbers also show silent gaps: a jump from 1041 to 1045 starts a replay.

**Follow-up:** *Black Friday: 50 events a second. Will it keep up?*

**Answer:** Yes, because work grows with screen frames, not with events. There are at most about 60 store updates a second, and each calculates totals once. If profiling still shows long tasks, move the totals to the server (send totals, not raw events) or to a Web Worker (background thread). Load test it by replaying last year's event log.

**Follow-up:** *Pankaj opens the dashboard in four tabs. Four connections?*

**Answer:** By default, yes, which is usually fine for a few hundred staff. If it matters, one tab can own the connection and share events with the others through a `BroadcastChannel`. When that tab closes, the others choose a new owner. This adds complexity, so do it only if the numbers ask for it.

### Design 2 · The Black Friday product page

**The prompt:** *"Design QuickCart's product page for Black Friday. It must rank in search, look right in link previews, have good Core Web Vitals on Radha's cheap Android phone, and handle 20 times normal traffic at midnight."*

**Short answer:** Server-render product pages (prerender the best sellers). Cache the anonymous HTML for a short time at Azure Front Door. Hydrate step by step, so the phone runs as little JavaScript as possible. Personal and fast-changing parts (stock, recommendations) load after hydration. Prices are always checked again at add-to-cart.

```mermaid
flowchart LR
  A["Radha on a budget phone"] --> FD["Azure Front Door<br/>WAF and edge cache"]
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

The buy box and reviews are in the server HTML (good for SEO) but cost no JavaScript until needed. Event replay keeps an early tap on **Add to cart**. Recommendations are personal, so the server renders only the placeholder (with a fixed height, so the layout does not jump), and the browser fills it.

**Cross-cutting:**
- **SEO:** send real HTML from the server. Use `Title` and `Meta` for title, description and Open Graph tags (link previews). Add a canonical URL (the main address), `hreflang` for EU locales and Product structured data. Return a real 404 status for missing products (check the SSR guide for how your version sets the response status).
- **Core Web Vitals** are good at the 75th percentile when LCP is within 2.5 s, INP within 200 ms and CLS within 0.1. Use `NgOptimizedImage` with `priority` for the LCP image. Use HTML from the edge and critical CSS in the page. Give images and placeholders fixed sizes for CLS. Use incremental hydration for INP.
- **Traffic:** cache anonymous HTML briefly per locale at the edge. Use origin autoscaling and warm-up before midnight. Run a load test at three times the forecast. Use App Configuration flags to switch off reviews and recommendations if the origin struggles. For example, reviews get slow at ten past midnight. One flag hides them, and people can still buy. Checkout capacity is the backend's job ([flash sale case study](#sd-case-flash-sale)).

**Follow-up:** *Prices change at midnight. How do you avoid showing a stale price?*

**Answer:** Use short cache lifetimes for product HTML, and purge (clear) the changed product paths when prices change. After hydration, the buy box asks a small price endpoint and updates if it differs. And the shown price is never trusted: the server calculates it again at add-to-cart and at checkout. Anjali can sleep well.

**Follow-up:** *How do you add personalisation without breaking the cache?*

**Answer:** Keep the cached HTML anonymous and the same for everyone in one locale. Personal parts (recommendations, "you viewed", the cart badge) load after hydration from the BFF with the session cookie. The cache key differs only by locale and currency, never by cookie.

**Follow-up:** *How do you know it worked on the night?*

**Answer:** Measure real users' LCP, INP and CLS by route and device type with the Application Insights browser SDK. Also run test requests per region, and watch the edge cache hit ratio, origin CPU and error rate per release.

Put it all on one dashboard, with alert limits agreed with Suresh's team before. Then review the next week.

### Design 3 · A multi-team micro-frontend platform

**The prompt:** *"Nine teams work on QuickCart's frontends. Checkout wants to deploy daily, Catalog weekly. Design a platform where teams ship independently but users see one app."*

"Nine teams, so nine apps," says the candidate.

"What do they need?" asks the interviewer. "Separate code, or separate deploys?"

**Short answer:** First, question the starting idea. An Nx monorepo (one shared repository) with lazy-loaded libraries, module boundaries and builds of only changed parts gives most of the independence with no runtime cost. If separate **deploys** are a firm requirement, use a shell (main app) plus Native Federation remotes (separately deployed parts).

The shell owns layout, sign-in, top routes and the design system. Each remote offers routes. A runtime list (manifest) says which version of each remote to load.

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

**Contracts:** each remote exports routes. Events between apps are typed `CustomEvent`s in a small library of contracts with versions (`qc:cart-changed` with `{ count }`). The URL is the main way to share state. There is no shared global store between remotes.

**Cross-cutting:**

- Angular, RxJS and the design system are shared as strict singletons (one copy). So teams upgrade majors together on a shared schedule (one major a year from v22 helps).
- Speed budgets and accessibility checks per remote in CI.
- A CSP that lists the allowed remote origins.
- Application Insights tagged with remote and release.

[Chapter 15](#ng-micro-frontends) has the build setup.

**Follow-up:** *Two teams want different Angular major versions.*

**Answer:** Not with shared singletons: two Angular runtimes in one app clash. Bring them together on the upgrade schedule. If a team really cannot, keep it apart as an Angular Element or an iframe with its own runtime. Accept the extra download size, and give it an end date.

**Follow-up:** *How do you stop a bad remote deploy from breaking the shell?*

**Answer:** Four layers:

1. Contract tests in the remote's pipeline run against the current shell.
2. Remote URLs never change and have versions, so a rollback is a manifest change.
3. New versions go to a small canary group first, chosen by an App Configuration flag.
4. At runtime, a remote that fails to load shows a "this section is unavailable" page instead of a blank app.

**Follow-up:** *How does the shell's cart badge know Checkout changed the cart?*

**Answer:** The server is the source of truth. Checkout sends `qc:cart-changed`. The shell listens, updates its badge signal from the event's count, and fetches the summary from the BFF again in the background. Remotes never reach into each other's state.

---

## Key takeaways

1. **Explain as you go.** Ask questions, say your plan, get the simple case working fast, then make it strong.
2. **Cancelling and cleanup show seniority:** `switchMap`, `takeUntilDestroyed`, host listeners, resources that cancel old loads.
3. **Calculate, do not copy.** `computed` for calculated values, `linkedSignal` for calculated values that can be changed, effects only for the outside world.
4. **OnPush and zoneless need a notice, not a change in place:** new references, signals, `markForCheck`.
5. **Debug with a method:** read the error, repeat it, make a guess, test cheaply, fix the root cause, add a test.
6. **Frontend system design is about the browser:** rendering mode, where state lives, edge caching, Core Web Vitals, accessibility and failure.
7. **Question the starting idea** when it is expensive: micro-frontends, virtual scrolling and optimistic updates all have simpler options to name first.

Want the theory again? Try the [Tier 1](#ng-interview-tier1), [Tier 2](#ng-interview-tier2) and [Tier 3](#ng-interview-tier3) banks, or read the [cheat sheet](#ng-cheatsheet) again.

## Check your knowledge

**1. What steps does the page give for a debugging round?**

<details><summary>Show answer</summary>

Repeat the problem, read the real error, make a guess and test it cheaply. Then fix the root cause and add a test.

</details>

**2. Why is cancelling and cleanup worth showing in live coding?**

<details><summary>Show answer</summary>

It shows seniority. Examples are `switchMap`, `takeUntilDestroyed`, host listeners and resources that cancel old loads.

</details>

**3. In a calculated value, when should you use `computed` and when an effect?**

<details><summary>Show answer</summary>

Use `computed` for calculated values, and `linkedSignal` if the value can also be changed. Use effects only for the outside world.

</details>

## Next steps

- [Interview bank · Tier 1, core Angular and TypeScript](#ng-interview-tier1)
- [Interview bank · Tier 2, signals, RxJS, forms and performance](#ng-interview-tier2)
- [Chapter 14 · Testing strategy](#ng-testing)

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
