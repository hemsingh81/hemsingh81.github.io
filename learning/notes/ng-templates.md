---
title: Chapter 2 · Templates, control flow and component communication
track: Angular
date: 2026-12-01
summary: How a 2,000-product category page that re-created every row on each Add to cart, a quantity stepper that drifted from the cart and a filter object shared by reference taught QuickCart built-in control flow, keyed lists with track, signal inputs, outputs and model, content projection, queries and typed template outlets.
---

## In short

A template is a recipe that Angular compiles into code, and every binding in it is a promise: "keep this on screen in sync with that value". This chapter covers the whole template language (bindings, events, `@if`, `@for` with `track`, `@switch`, `@let`) and the three ways components talk (`input()` down, `output()` up, `model()` both ways), plus content projection, queries and typed template outlets. Underneath it all sits one question: **who owns this data, and how does everyone else find out it changed?**

## The crisis

### Month 3, a Tuesday

QuickCart has been live for three months. The storefront Riya rebuilt in [Chapter 1](#ng-mental-model) is fast and strictly typed, except for one corner she hasn't migrated yet: the category page from Tarun's prototype. And Yash Saxena, QuickCart's new junior Angular developer, has had a busy first week. He's eager, he's fast, and he has already shipped two features: a **quantity stepper** for the cart page and a **filter panel** for category pages.

**10:14.** Ishita, one of QuickCart's most loyal customers, emails support with a screen recording. She's deep in the "Audio" category, which has **2,000 products** on one page (pagination was "coming soon"). She has scrolled down to about product 1,340. She taps **Add to cart** on a speaker. Every image on the page blinks white. The page jumps about **3,000 pixels** back up. She scrolls down again, finds the speaker, adds a second one, and it happens again.

"I love you guys," she writes, "but your website is having a seizure."

**11:05.** Riya records the click in the browser's performance profiler. One tap on Add to cart:

- destroys and re-creates all **2,000** product tile components;
- removes and inserts about **46,000** DOM nodes;
- re-inserts **2,000** images, which the browser has to decode and paint again;
- blocks the main thread for **740 ms** on her laptop, and **2.9 seconds** with the profiler's 4× CPU slowdown, which is roughly what a budget phone feels like.

The template is Tarun's original:

```html
<!-- category-page.component.html, as it was -->
<app-product-tile
  *ngFor="let p of products$ | async"
  [product]="p"
  (add)="addToCart(p)"
></app-product-tile>
```

And the data comes from here:

```ts
this.products$ = combineLatest([this.api.list(slug), this.cart.items$]).pipe(
  map(([products, items]) =>
    products.map((p) => ({ ...p, inCart: items.some((i) => i.id === p.id) })),
  ),
);
```

Every change to the cart creates **2,000 brand-new product objects**. `*ngFor` has no `trackBy`, so it compares items by object identity, sees 2,000 strangers, and rebuilds the whole list. The images have no `width` and `height`, so while they reload the list collapses and the scroll position jumps.

**13:40.** Pallavi Shah, the payments lead, posts in the team channel. A customer, Manoj, set the stepper on the cart page to **6** kettles. The order went through for **5**. He's asking where the sixth one is.

"The number on the screen has to be the number we charge," Pallavi writes. "Always. No exceptions."

Riya opens Yash's stepper:

```ts
// quantity-stepper.component.ts, Yash's first version
export class QuantityStepperComponent implements OnChanges {
  @Input() quantity = 1;
  @Output() quantityChange = new EventEmitter<number>();
  count = 1;

  ngOnChanges(): void {
    this.count = this.quantity; // copy the input into local state
  }

  increment(): void {
    this.count++;
    this.quantityChange.emit(this.count);
  }
}
```

The cart page caps the quantity at the stock level: `(quantityChange)="line.quantity = min($event, line.stock)"`. Only 5 kettles were in stock. When Manoj pressed **+** at 5, the stepper's local `count` became 6 and it emitted 6. The cart page capped it back to 5. But `line.quantity` was *already* 5, so from Angular's point of view nothing changed, the input never updated, `ngOnChanges` never ran, and the stepper kept proudly showing **6**.

Here's that exchange, step by step:

```mermaid
sequenceDiagram
  participant M as Manoj
  participant S as Quantity stepper
  participant P as Cart page
  Note over S,P: line.quantity is 5, and only 5 kettles are in stock
  M->>S: presses plus
  S->>S: its local count becomes 6, and the screen shows 6
  S-->>P: emits quantityChange with 6
  P->>P: caps it at the stock level, so line.quantity stays 5
  Note over S,P: 5 to 5 is not a change, so the binding sends nothing and ngOnChanges never runs
  Note over M,S: the stepper still shows 6, and the order goes through for 5
```

**15:20.** Shreya Bhat, QuickCart's UX designer, is testing Yash's filter panel. She picks "Under 100". The grid shrinks to 212 products, but the heading still says "2,000 products". She presses **Reset filters**. Nothing happens. She reloads the page, and now the filter panel *starts* on "Under 100".

The cause:

```ts
// category-page.component.ts, as it was
export const DEFAULT_FILTERS = { maxPrice: null as number | null, inStockOnly: false };
filters = DEFAULT_FILTERS; // not a copy: the very same object

resetFilters(): void {
  this.filters = DEFAULT_FILTERS;
}

// filter-panel.component.ts
@Input() filters!: { maxPrice: number | null; inStockOnly: boolean };

setMaxPrice(value: number): void {
  this.filters.maxPrice = value; // mutates the parent's object, which IS DEFAULT_FILTERS
}
```

The child reached into an object it was lent and changed it. The parent never heard about it, so its result count didn't update. And because the parent's "current filters" and the "defaults" were the same object, the defaults themselves were now "Under 100". Reset assigned the object to itself.

**16:00.** Yash looks at the list. "That's three bugs in one day. All mine."

"You found three bugs that the old patterns make easy to write," Riya says. "And they're really one lesson in three outfits: **who owns this data, and how does everyone else find out it changed?** The flicker is the list not knowing which product is which. The stepper is two components both thinking they own the quantity. The filters are a child changing something it doesn't own, without telling anyone."

She writes the plan:

1. Built-in control flow, with `@for` and a **`track`** key.
2. One owner for every value: **`input()`** down, **`output()`** up, **`model()`** when two-way is really what you want.
3. **No shared mutable objects.** Ever.
4. While we're here: Shreya's three copy-pasted card layouts become one card with **content projection**, and the four copy-pasted tables become one typed **data table** (the account page's order history, where Ishita's order QC-20417 lives, goes first).

That's this chapter.

## How it works in plain English

### A template is a recipe, compiled into code

As you saw in [Chapter 1](#ng-mental-model), the compiler turns each template into a function with two passes. The **creation pass** builds the DOM once. The **update pass** runs whenever the view is checked, and for each binding it does one thing: compare the new value with the value it used last time, and touch the DOM only if they differ.

That comparison uses `Object.is`, which for objects means "is it the same object?", not "does it look the same?".

> **Aha!** That one comparison explains two of today's three bugs. A **new object with the same content** counts as a change, so remapping 2,000 products touches 2,000 bindings. The **same number as last time** is *not* a change, so a parent that "sets" the quantity to 5 when the binding was already 5 sends nothing to the child. Bindings carry *changes*, not *intentions*.

### Interpolation and the four kinds of binding

**Interpolation** puts a value into text: `{{ product().name }}`. Angular sets it as text, never as HTML, so a product name containing `<script>` is shown as harmless characters. Templates can call signals and simple functions, use pipes (`{{ price | currency: 'EUR' }}`), and use most everyday TypeScript expressions, but they can't create objects with `new`, reach global variables like `window`, or assign values (except in event handlers).

Square brackets bind a value **into** something. There are four flavours:

| Binding | Syntax | Sets | Use it for |
|---|---|---|---|
| Property | `[src]="p.imageUrl"` | The DOM element's **property** (or a component's input) | Almost everything |
| Attribute | `[attr.aria-label]="label()"` | An HTML **attribute** | ARIA, `colspan`, SVG, `data-*`, attributes with no matching property |
| Class | `[class.is-active]="active()"` | Adds or removes one CSS class | Toggling states |
| Style | `[style.width.%]="progress()"` | One inline style, with an optional unit | Dynamic sizes and positions |

What's the difference between a **property** and an **attribute**? Think of a jam jar. The **attribute** is the label printed at the factory: "Strawberry". The **property** is what's actually in the jar right now. When you write `<input value="1">` in HTML, `value="1"` is the attribute: the *starting* value. When the shopper types 3, the input's `value` *property* becomes `"3"` while the attribute still says 1. Angular's `[value]` binds the property, which is almost always what you want.

You need `[attr.x]` when there's no property to bind, such as `aria-label` or `colspan`. Binding `null` to an attribute **removes** it: `[attr.fetchpriority]="priority() ? 'high' : null"`.

The class and style bindings also come in a "many at once" form: `[class]="{ 'is-sale': onSale(), 'is-new': isNew() }"` and `[style]="{ 'max-width': width() + 'px' }"`. Both merge with the static `class` and `style` attributes on the element.

### Event binding and template reference variables

Round brackets listen **out of** something: `(click)="add()"`. The special variable `$event` holds the event, and with `strictTemplates` it's properly typed (a `MouseEvent` for `click`, or the payload type for a component output). Key events can be filtered right in the template: `(keydown.enter)`, `(keydown.shift.enter)`, `(keyup.escape)`.

A **template reference variable**, written with `#`, gives a name to something in the template so other parts of the template can use it:

```html
<input #search type="search" (keydown.enter)="runSearch(search.value)" />
<button type="button" (click)="runSearch(search.value)">Search</button>
```

On a plain element, `#search` refers to the DOM element (here an `HTMLInputElement`). On a component tag it refers to the component instance. With a directive that declares an `exportAs` name, `#f="ngForm"` refers to the directive. Reference variables are visible inside the template only, not in the component class; for that, use a query (later in this chapter).

> **Aha!** Name handlers for what they **do**, not for the event that triggers them: `(click)="addToCart()"`, not `(click)="handleClick()"`. The Angular style guide recommends this, and it makes templates read like sentences.

### `@if`, `@else if`, `@else` and `as`

```html
@if (page.error()) {
  <p role="alert">We couldn't load this category.</p>
} @else if (page.isLoading()) {
  <p aria-live="polite">Loading…</p>
} @else {
  <qc-product-list [products]="visible()" />
}
```

`@if` adds or removes its content from the DOM. (It doesn't hide it with CSS; when the condition is false, the content and any components inside it don't exist.)

The `as` form evaluates an expression once and gives the result a name:

```html
@if (price(); as money) {
  {{ money.amount | currency: money.currency }}
}
```

Inside the block, `money` is narrowed: TypeScript knows it isn't `undefined`. That matters because TypeScript can't always narrow the result of a *function call* like `price()` from one call to the next, so `@if (price()) { {{ price().amount }} }` may still complain. Naming the value with `as` (or with `@let`) is the reliable way to narrow.

`@if` also narrows discriminated unions: inside `@if (p.kind === 'simple')`, the compiler knows `p` is a `SimpleProduct`. You saw that in Chapter 1's product card.

### `@for` and `track`: the coat check

`@for` repeats a block for each item in a collection, and it **requires** a `track` expression:

```html
@for (product of products(); track product.id) {
  <qc-product-card [product]="product" />
} @empty {
  <p>No products match these filters.</p>
}
```

Why is `track` mandatory? Picture a **coat check** at a theatre.

You hand in your coat and get **ticket 42**. At the interval, the attendant reshuffles the rail to make space. When you come back, you hand over ticket 42 and get *your* coat on *your* hanger. The ticket is the **track key**: a stable identity that survives reordering.

Now imagine a coat check with no tickets, where the attendant identifies coats by looking at them. You come back with your coat freshly dry-cleaned (same coat, but in Angular's eyes a *new object*). "Never seen this one," says the attendant. They throw away the old hanger and hang it up fresh. Do that for 2,000 coats and you have Ishita's flicker. That's what `*ngFor` without `trackBy` did: it tracked by **object identity**.

Here's what `@for` does on each update, step by step:

1. It remembers which **view** (the DOM and components for one item) belongs to which key.
2. For each item in the new collection, it computes the key with your `track` expression.
3. **Key seen before:** reuse that view, move it if its position changed, and hand it the new item so its bindings refresh.
4. **Key not seen before:** create a new view.
5. **Old keys that are gone:** destroy their views.

```mermaid
flowchart LR
  subgraph OLD["Before: rendered rows"]
    O1["row for key p-17"]
    O2["row for key p-42"]
    O3["row for key p-90"]
  end
  subgraph NEW["After: the new array"]
    N1["item p-42"]
    N2["item p-90"]
    N3["item p-55"]
  end
  O2 -->|"same key, reuse and move"| N1
  O3 -->|"same key, reuse and move"| N2
  O1 -.->|"key gone"| X["destroyed"]
  C["no row with key p-55"] -.->|"create"| N3
```

The reconciliation is **keyed**: rows are matched by key, not by position. What should the key be?

| Track by | Good for | The trap |
|---|---|---|
| `item.id` (a stable, unique id) | Almost everything that comes from an API | None, as long as the id really is unique |
| `item` (object identity) | Lists where unchanged items keep the same object | Any remap or refetch creates new objects, so everything is re-created |
| `$index` (position) | Short, static lists of plain strings or numbers that never reorder | State sticks to the **position**: after a sort or insert, row 3's component state shows on a different item |

Angular helps in development mode: it warns when keys are duplicated, and when tracking by identity caused the whole collection to be re-created. Check the error reference on angular.dev for the current codes and wording.

`@for` also gives you **implicit variables** inside the block:

| Variable | Meaning |
|---|---|
| `$index` | Position of this item, starting at 0 |
| `$first`, `$last` | Is this the first or last item? |
| `$even`, `$odd` | Is the index even or odd? |
| `$count` | Total number of items |

You can use them directly, or give them aliases, which you need in nested loops to reach the outer index:

```html
@for (group of groups(); track group.id; let g = $index) {
  @for (item of group.items; track item.id; let i = $index, isLast = $last) {
    <span>{{ g }}.{{ i }} {{ item.name }}@if (!isLast) {,}</span>
  }
}
```

And `@empty` renders when the collection is empty, so you don't need a separate `@if`.

> **Mini-challenge:** A product shows a row of tags from `tags: readonly string[]`, for example `['new', 'sale', 'new']`. They're plain strings, may repeat, and never reorder. What should you track by?

<details><summary>Answer</summary>

`track $index`. Tracking by the string itself (`track tag`) would create **duplicate keys** (`'new'` twice), which Angular warns about and which can mis-match rows. Since the tags are plain strings with no per-row state and never reorder, position is a perfectly honest identity here. This is the rare case where `$index` is right.

</details>

### Fixing the 2,000-product flicker

Riya's fix has **two** parts, and the second matters as much as the first.

**Part 1: track by id.** Rows are now matched by `product.id`, so a re-emitted list reuses every existing row.

**Part 2: stop creating new product objects for UI state.** "Is this in the cart?" isn't a fact about the product; it's a fact about the cart. So the product objects stay exactly as the API sent them, and "in cart" travels separately:

```html
@for (product of products(); track product.id) {
  <qc-product-card [product]="product" [inCart]="cartIds().has(product.id)" />
}
```

```ts
protected readonly cartIds = computed(() => new Set(this.cart.items().map((line) => line.itemId)));
```

Now, when Ishita adds a speaker, `products()` doesn't change at all. Only one binding, `[inCart]` on one card, flips from `false` to `true`. Riya also adds `width` and `height` to every image so a reloading image can never collapse the layout.

Measured again (illustrative numbers from QuickCart's profiler):

| Per Add to cart click | Before: `*ngFor`, no `trackBy`, new objects | After: `@for` with `track product.id`, cart ids kept separate |
|---|---|---|
| Rows destroyed and re-created | 2,000 | 0 |
| DOM nodes inserted | about 46,000 | 1 (the "In your cart" badge) |
| Images re-decoded | 2,000 | 0 |
| Longest main-thread task, Riya's laptop | 740 ms | 9 ms |
| Same, with 4× CPU slowdown | 2.9 s | 31 ms |
| Scroll jump | about 3,000 px | none |

A long main-thread task like that 2.9 seconds is what makes a page feel frozen after a tap. Web performance people measure it as **INP (Interaction to Next Paint)**, and [Chapter 12](#ng-ssr) covers it properly.

> **Try this yourself:** In any list of cards with local state (a stepper, an expanded panel, a focused input), change `track item.id` to `track $index` and sort the list. Watch the state stay in place while the products move underneath it. Then put it back.

### When 2,000 is still too many: virtual scrolling

Even with perfect tracking, 2,000 cards means 2,000 components and tens of thousands of DOM nodes in memory. For the **storefront**, Riya paginates at 48 products per page: each page has its own URL, which is good for sharing and for search engines. For **long admin tables** (Gopal's order lists in year 2), the answer is **virtual scrolling**: only the rows currently on screen (plus a small buffer) exist in the DOM, and they're recycled as you scroll.

The Angular CDK (Component Dev Kit, which [Chapter 13](#ng-a11y-i18n) tours) provides it. A teaser:

```html
<!-- Needs ScrollingModule from @angular/cdk/scrolling in the component's imports -->
<cdk-virtual-scroll-viewport itemSize="56" class="order-list">
  <div *cdkVirtualFor="let order of orders(); trackBy: trackById" class="order-row">
    {{ order.id }} · {{ order.status }}
  </div>
</cdk-virtual-scroll-viewport>
```

Notice it uses the older `*` structural-directive syntax and a `trackBy` function. It's one of the few places you'll still type a `*` in modern Angular. Fixed-height rows (`itemSize`) are the simple case; check the CDK scrolling docs before using variable heights.

### `@switch`, `@case` and `@default`

```html
@switch (p.stock.status) {
  @case ('low_stock') { <p class="badge">Only {{ p.stock.available }} left</p> }
  @case ('out_of_stock') { <p class="badge">Sold out</p> }
  @case ('preorder') { <p class="badge">Pre-order</p> }
  @default { <p class="badge">In stock</p> }
}
```

Cases are compared with `===`. There's **no fall-through** (no `break` needed, and no accidental "Sold out" on a low-stock item). `@default` is optional. Use `@switch` when you branch on **one value** with several known options; use `@if` chains when the conditions are different questions.

### `@let`: a name for a value in the template

```html
@let p = product();
@let line = cartLine();
@let subtotal = line.unitPrice * line.quantity;

<h3>{{ p.name }}</h3>
<p>{{ line.quantity }} × {{ line.unitPrice | currency: 'EUR' }} = {{ subtotal | currency: 'EUR' }}</p>
```

`@let` declares a **read-only** template variable. It's visible in the rest of its block and in nested blocks, can't be used before its declaration, can't be reassigned, and is re-evaluated whenever the view is checked. It's perfect for avoiding repetition and for narrowing (as with `as`), and it pairs nicely with the async pipe: `@let user = user$ | async;`.

> **Watch out!** `@let` is not a place for business logic. If a value needs real computation (filtering 2,000 products, summing a cart), put it in a `computed()` in the class, where it's cached, testable and shared.

### Component communication: data down, events up

Here's the shape every Angular component conversation should have:

```mermaid
flowchart TB
  CP["CategoryPage<br/>owns products, filters and cart ids"]
  subgraph CARD["ProductCard"]
    IN["input product<br/>input inCart"]
    OUT["output addToCart"]
    Q["local quantity signal"]
  end
  ST["QuantityStepper<br/>model quantity"]
  CP -->|"data down"| IN
  OUT -.->|"events up"| CP
  Q -->|"value down"| ST
  ST -.->|"quantityChange up"| Q
```

- **Inputs** carry data **down** from parent to child.
- **Outputs** carry events **up** from child to parent.
- A **model** is an input and an output paired up, for genuine two-way binding.
- Exactly **one** component **owns** each piece of state, and only the owner changes it.

### `input()`: data down, as a signal

```ts
export class ProductCard {
  readonly product = input.required<Product>();                       // must be bound
  readonly inCart = input(false, { transform: booleanAttribute });     // optional, default false
  readonly priority = input(false, { transform: booleanAttribute });
  readonly maxQuantity = input(10, { transform: (v: unknown) => numberAttribute(v, 10) });

  protected readonly price = computed(() => startingPrice(this.product()));
}
```

Things to know:

- `input()` returns an **input signal**. You read it by calling it: `this.product()`. That means you can build `computed()` values from inputs, and they update automatically when the parent passes something new. No `ngOnChanges` required.
- `input.required<T>()` means the parent **must** bind it, and the compiler fails the build if a template forgets. Don't read inputs in the constructor; the value arrives after construction. Read them in templates, `computed()` and event handlers.
- Input signals are **read-only**. There's no `.set()`. A child physically can't overwrite its parent's data, which kills a whole family of bugs. (If you need a local, editable copy that resets when the input changes, that's `linkedSignal`, covered in [Chapter 5](#ng-signals).)
- **Transforms** convert what the template passes. `booleanAttribute` lets people write `<qc-card elevated>` (an empty attribute) and mean `true`. `numberAttribute` turns `max="10"` (a string) into the number 10. Notice the custom fallback above: plain `numberAttribute` turns junk into `NaN`, and you've seen what NaN does to a storefront.
- **Aliases** (`input(0, { alias: 'qty' })`) rename the public name. Use them rarely; a different name inside and outside confuses readers.

### `output()`: events up

```ts
export interface CartRequest {
  readonly product: SimpleProduct;
  readonly quantity: number;
}

export class ProductCard {
  readonly addToCart = output<CartRequest>();

  protected add(product: SimpleProduct): void {
    this.addToCart.emit({ product, quantity: this.quantity() });
  }
}
```

```html
<qc-product-card [product]="p" (addToCart)="add($event)" />
```

`output()` returns an emitter with one job: `emit(value)`. In the parent, `$event` is typed as `CartRequest`. Two facts that surprise people: outputs **don't bubble** like DOM events (only the direct parent can listen), and an output is **not** a signal or an Observable. If you need to turn an RxJS stream into an output, use `outputFromObservable` ([Chapter 6](#ng-rxjs)).

### `model()`: two-way binding, done right

Yash's stepper had two sources of truth: the parent's `line.quantity` and the stepper's own `count`, kept in sync by hand in `ngOnChanges`. Two thermostats in one room will always fight.

`model()` gives you **one** value that both sides can see:

```ts
export class QuantityStepper {
  readonly quantity = model(1);
  readonly max = input(99, { transform: (v: unknown) => numberAttribute(v, 99) });

  protected step(delta: 1 | -1): void {
    this.quantity.update((q) => Math.min(this.max(), Math.max(1, q + delta)));
  }
}
```

```html
<qc-quantity-stepper [(quantity)]="quantity" [max]="p.stock.available" />
```

The `[( )]` syntax is nicknamed "banana in a box". It's shorthand for `[quantity]="quantity()"` plus `(quantityChange)="quantity.set($event)"`: `model()` automatically creates an input called `quantity` and an output called `quantityChange`. You can bind it to a **writable signal** (pass the signal itself, without calling it) or to a plain property.

```mermaid
sequenceDiagram
  participant U as Shopper
  participant S as QuantityStepper
  participant P as ProductCard
  U->>S: presses plus
  S->>S: model becomes 3, capped by max
  S-->>P: emits quantityChange with 3
  P->>P: its quantity signal becomes 3
  U->>P: presses Add to cart
  P->>P: emits addToCart, resets quantity to 1
  P-->>S: binding changes from 3 to 1, stepper shows 1
```

Two design choices fix Manoj's kettles for good:

1. **The stepper owns its limits.** It receives `max` (the stock level) as an input and never proposes a value above it. A component that can't produce an invalid value can't be overruled.
2. **The parent owns the value.** The stepper doesn't keep a private copy; the model *is* the parent's value.

> **Watch out!** If a parent might **reject** a value for reasons the child can't know (a server says "only 4 left"), don't use two-way binding. Make the child **controlled**: a `value = input.required<number>()` plus a `valueChange = output<number>()`, and the child only ever displays what the parent confirms. Otherwise you can recreate Manoj's bug: the child shows its proposal, the parent keeps the old value, and since the binding didn't change, nothing corrects the child. React calls this a "controlled component", and the idea is the same.

### Never share a mutable object between parent and child

Yash's filter bug is the most common team-scale Angular bug there is. Think of a **shopping list stuck on the fridge** with no names on it. Anyone can cross things out, nobody is told, and one day you discover the "default" list has been rewritten.

When a parent passes an object to a child, both now hold a **reference to the same object**. If the child mutates it:

- the parent's object changes, but no binding or signal fires, so anything derived from it (the "2,000 products" count) goes stale, especially with OnPush, which is the default in v22;
- any other component holding the same object sees phantom changes;
- a "default" object used as the starting value gets corrupted, so reset stops working.

The fix is three habits that reinforce each other:

1. **One owner.** The page owns `filters` in a signal.
2. **Read-only types.** `readonly` fields and `Readonly` types make `filters.maxPrice = 100` a compile error.
3. **Replace, don't mutate.** Changes create a new object: `{ ...current, maxPrice: 100 }`.

```ts
// The page owns the filters.
protected readonly filters = signal<CatalogFilters>(DEFAULT_FILTERS);

// The panel proposes a new version through a model.
export class FilterPanel {
  readonly filters = model.required<CatalogFilters>();

  protected patch(change: Partial<CatalogFilters>): void {
    this.filters.update((current) => ({ ...current, ...change }));
  }
}
```

```html
<qc-filter-panel [(filters)]="filters" />
```

And freeze the defaults: `Object.freeze<CatalogFilters>({...})`. ES modules run in strict mode, so any code that tries to mutate a frozen object throws a `TypeError` immediately, in development, where you'll see it. Yash's original bug would have failed on the very first click.

Before and after, side by side:

```mermaid
flowchart LR
  subgraph BEFORE["Before: three names, one object"]
    d1["DEFAULT_FILTERS"]
    p1["page filters"]
    c1["FilterPanel input"]
    o1(["the one filters object<br/>maxPrice now 100"])
    d1 --> o1
    p1 --> o1
    c1 -->|"sets maxPrice in place,<br/>nobody is told"| o1
  end
  subgraph AFTER["After: one owner, new objects"]
    s2["page filters signal<br/>the only owner"]
    c2["FilterPanel model"]
    d2(["DEFAULT_FILTERS<br/>frozen"])
    s2 -->|"current value down"| c2
    c2 -->|"update with a new object"| s2
    d2 -.->|"reset reads it, nobody changes it"| s2
  end
  BEFORE -->|"the fix"| AFTER
```

> **Aha!** Signals compare with `Object.is` too. If you mutate an object in place and then call `filters.set(sameObject)`, the signal sees the same reference and notifies **no one**. Immutability isn't a style preference in modern Angular. It's how change gets noticed.

### Queries: finding things in your own template and in your content

Sometimes a component needs a handle on something rather than a value from it: to focus an input, measure an element or talk to a child component. That's a **query**. Signal queries come in four flavours:

| Query | Looks in | Returns |
|---|---|---|
| `viewChild(locator)` | My **own template** | A signal of the first match, or `undefined` |
| `viewChildren(locator)` | My own template | A signal of a read-only array of all matches |
| `contentChild(locator)` | My **content**: what the parent put between my tags | A signal of the first match, or `undefined` |
| `contentChildren(locator)` | My content | A signal of a read-only array |

Each single-result query also has a `.required` form (`viewChild.required(...)`) whose signal is never `undefined`; reading it before the view exists throws. A locator is a template reference name (`'box'`) or a component or directive class. Options include `read` (for example, `{ read: ElementRef }`) and, for `contentChildren`, `descendants: true` to look deeper than direct children.

```ts
export class SearchBox {
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  focus(): void {
    this.box().nativeElement.focus();
  }
}
```

```ts
export class ProductGrid {
  private readonly cards = viewChildren(ProductCard);
  protected readonly renderedCount = computed(() => this.cards().length);
}
```

"View" versus "content" is the part people mix up. **View** is the stuff *you* wrote in *your* template. **Content** is the stuff *your parent* wrote between *your* tags. A tabs component finding the `qc-tab` elements its parent wrote needs `contentChildren`. A card finding its own internal `<img>` needs `viewChild`.

> **Legacy vs modern:** `@ViewChild('box') box!: ElementRef;` plus `ngAfterViewInit` becomes `readonly box = viewChild.required<ElementRef>('box')`. Because query results are signals, you can use them in `computed()` and react to them without lifecycle hooks.

### Content projection: components with slots

Shreya had found three hand-copied card layouts in the storefront, each with slightly different padding. She wants one card. But the card shouldn't know about products, reviews or promotions; it should provide **slots** and let the parent fill them.

That's **content projection**. Inside the card's template, `<ng-content>` marks where the parent's content goes. With `select`, you get named slots:

```html
<!-- card's template -->
<div class="qc-card__media"><ng-content select="[cardMedia]" /></div>
<div class="qc-card__title"><ng-content select="[cardTitle]" /></div>
<div class="qc-card__body"><ng-content /></div>
<div class="qc-card__actions"><ng-content select="[cardActions]" /></div>
```

```html
<!-- a parent using it -->
<qc-card elevated>
  <img cardMedia [src]="p.imageUrl" [alt]="p.name" width="320" height="320" />
  <h3 cardTitle>{{ p.name }}</h3>
  <p>Free delivery on orders over 50.</p>
  <button cardActions type="button">Add to cart</button>
</qc-card>
```

The rules:

- `select` takes a CSS selector: an element name, an attribute like `[cardTitle]`, a class, or a combination.
- Content that matches no named slot goes to the slot **without** `select`. If there's no such slot, unmatched content is dropped.
- Since v18, `<ng-content>` can contain **fallback content**, shown when nothing is projected: `<ng-content select="[tableEmpty]">Nothing here yet.</ng-content>`.
- `ngProjectAs` lets something pretend to match a selector. It's handy when you need to wrap several elements: `<ng-container ngProjectAs="[cardActions]">` with two buttons inside lands both buttons in the actions slot.
- Each projected node can appear in **one** place only, so `<ng-content>` inside a `@for` won't repeat the content.

Notice the heading level is chosen by the parent (`<h3 cardTitle>`), not the card. That's deliberate, and Shreya approves: the card can't know where on the page it sits, so it can't know the correct heading level.

#### The gotcha: projected content is always created

This looks lazy:

```html
<!-- tab's template: looks lazy, isn't -->
@if (active()) {
  <ng-content />
}
```

It isn't. Projected content belongs to the **parent's** template, so the parent creates it, whether or not the child ever shows it. On QuickCart's product page, three tabs (Specs, Reviews, Questions) each held a heavy component, and all three were created on page load, firing all three HTTP requests, even though only "Specs" was visible.

The fix is to project a **template** instead of content. An `ng-template` is a stencil: nothing is created until someone stamps it.

```ts
@Directive({ selector: 'ng-template[qcTabContent]' })
export class TabContent {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

@Component({
  selector: 'qc-tab',
  imports: [NgTemplateOutlet],
  template: `
    @if (active()) {
      <ng-container [ngTemplateOutlet]="content().template" />
    }
  `,
})
export class Tab {
  readonly label = input.required<string>();
  readonly active = input(false, { transform: booleanAttribute });
  protected readonly content = contentChild.required(TabContent);
}
```

```html
<qc-tab label="Reviews" [active]="tab() === 'reviews'">
  <ng-template qcTabContent>
    <qc-product-reviews [productId]="p.id" />
  </ng-template>
</qc-tab>
```

Now the reviews component is only created when its tab becomes active. (For "load the *code* later, too", there's `@defer`, in [Chapter 7](#ng-routing).)

The two versions of the Reviews tab, over time:

```mermaid
sequenceDiagram
  participant PP as Product page template
  participant T as Reviews tab
  participant R as Reviews component
  participant API as Reviews API
  alt ng-content inside an if block
    PP->>R: creates it on page load, because projected content belongs to the parent
    R->>API: GET reviews, although the tab is hidden
    T->>T: active is false, so nothing is shown
  else ng-template stamped with ngTemplateOutlet
    PP->>T: hands over the template, nothing is created yet
    T->>T: the shopper opens Reviews, active becomes true
    T->>R: stamps the template, creating the component now
    R->>API: GET reviews, only when needed
  end
```

### Template outlets with a typed context

Content projection lets a parent supply **content**. Sometimes it needs to supply a **recipe**, which the child runs many times with different data. A table is the classic case: the table owns the rows, the loop and the empty state; the parent decides what each row's cells look like.

That's `ngTemplateOutlet` with a **context**: an object whose fields become variables in the template.

```html
<ng-template #priceTpl let-money let-label="label">
  <span class="price">{{ label }} {{ money.amount | currency: money.currency }}</span>
</ng-template>

<ng-container
  [ngTemplateOutlet]="priceTpl"
  [ngTemplateOutletContext]="{ $implicit: price(), label: 'From' }"
/>
```

`let-money` reads the special `$implicit` field; `let-label="label"` reads the `label` field. React developers know this as **render props**; Vue developers know it as **scoped slots**.

There's a catch. Out of the box, Angular doesn't know the context's type, so `money` is effectively `any`, and a typo like `money.amout` compiles. For a reusable component, fix that with a tiny directive that declares a **template context guard**: a static method the type checker reads to learn what the context contains.

```ts
@Directive({ selector: 'ng-template[qcRowOf]' })
export class RowTemplate<T> {
  readonly qcRowOf = input.required<readonly T[]>();
  readonly template = inject<TemplateRef<RowContext<T>>>(TemplateRef);

  static ngTemplateContextGuard<T>(_dir: RowTemplate<T>, ctx: unknown): ctx is RowContext<T> {
    return true;
  }
}
```

The `qcRowOf` input carries no logic. It exists so the type checker can infer `T` from what you bind, exactly like `ngForOf` did for `*ngFor`. With it, `let-order` is typed as an `OrderSummary`, and `order.totl` fails the build. You'll see the full data table in the production code.

> **Mini-challenge:** A `qc-tabs` component needs to render a button for every `qc-tab` its parent wrote, using each tab's `label`. Which query does it use, and what type does it return?

<details><summary>Answer</summary>

`contentChildren(Tab)`, because the tabs are written by the parent between the `qc-tabs` tags: they're **content**, not part of the tabs component's own view. It returns a signal of a read-only array of `Tab` instances, so the template can do `@for (tab of tabs(); track tab)` and read `tab.label()`. Tracking by the instance is fine here, because each `Tab` component instance is stable for its lifetime.

</details>

### Class and style bindings versus `NgClass` and `NgStyle`

The old way used two directives:

```html
<li [ngClass]="{ 'is-in-cart': inCart, 'is-sale': onSale }" [ngStyle]="{ 'opacity': soldOut ? 0.5 : 1 }"></li>
```

The modern way uses built-in bindings, which the compiler handles directly with no directive and no import:

```html
<li [class.is-in-cart]="inCart()" [class.is-sale]="onSale()" [style.opacity]="soldOut() ? 0.5 : 1"></li>
```

The Angular style guide recommends class and style bindings over `NgClass` and `NgStyle`. The `[class]` object form covers the "many classes at once" case, and the `host` property does the same for a component's own element: `host: { '[class.is-in-cart]': 'inCart()' }`.

## Modern vs legacy, and the trade-offs

### Built-in control flow versus `*ngIf`, `*ngFor` and `*ngSwitch`

| | Detail |
|---|---|
| **Why** | Built into the compiler: no imports, better type narrowing, `@empty`, and a **required** `track` that makes the 2,000-row bug hard to write |
| **When to use** | Always, in new code. Migrate old templates with `ng generate @angular/core:control-flow` |
| **When NOT to use** | There's no case for the old syntax in new code. The CDK's `*cdkVirtualFor` is a different directive and stays as it is |
| **Pros** | Readable blocks; fewer imports; keyed lists by default; dev-mode warnings for bad keys |
| **Cons** | Old tutorials and answers online still show `*ngFor`; a big migration creates a large diff to review |

`*ngIf`, `*ngFor` and `*ngSwitch` are **deprecated since v20**. They still work, so plan the migration rather than panicking.

### Signal `input()`, `output()` and `model()` versus `@Input`, `@Output` and `EventEmitter`

| | Detail |
|---|---|
| **Why** | Inputs become read-only signals you can derive from with `computed()`; `model()` makes two-way binding one declaration |
| **When to use** | All new components. Migrate with `ng generate @angular/core:signal-input-migration` and `@angular/core:output-migration` (check `ng generate @angular/core:` for the current list) |
| **When NOT to use** | Don't hand-convert a stable legacy library mid-release; use the migrations in a dedicated change |
| **Pros** | No `ngOnChanges`; children can't mutate inputs; typed `$event`; works naturally with OnPush and zoneless |
| **Cons** | Calling `product()` instead of reading `product` takes a week to get used to; some older test helpers assume decorator inputs |

| Legacy | Modern |
|---|---|
| `@Input() product!: Product;` | `readonly product = input.required<Product>();` |
| `@Input({ transform: booleanAttribute }) inCart = false;` | `readonly inCart = input(false, { transform: booleanAttribute });` |
| `@Output() add = new EventEmitter<CartRequest>();` | `readonly addToCart = output<CartRequest>();` |
| `@Input() quantity` plus `@Output() quantityChange` | `readonly quantity = model(1);` |
| `ngOnChanges` to recompute a derived value | `computed(() => ...)` |

### Signal queries versus `@ViewChild` and friends

| | Detail |
|---|---|
| **Why** | Results are signals, so no `ngAfterViewInit` timing puzzles and no `!` assertions |
| **When to use** | Any time you need an element or child instance. Migrate with `@angular/core:signal-queries-migration` |
| **When NOT to use** | Don't use a query to pass data; that's what inputs and outputs are for |
| **Pros** | `.required` makes intent explicit; composable with `computed()` |
| **Cons** | Easy to reach for when a template reference variable would do |

### `ng-content` versus `ngTemplateOutlet`

| | `ng-content` | `ngTemplateOutlet` with a context |
|---|---|---|
| **Why** | Simple slots for static content | A recipe the child can run many times, with data |
| **When to use** | Layout shells: cards, dialogs, page frames | Tables, lists, lazy tab panels, "render this row" |
| **When NOT to use** | When the content must be created lazily or repeated | Simple one-off layout slots (overkill) |
| **Pros** | Zero ceremony; readable | Lazy; repeatable; typed with a context guard |
| **Cons** | Content is always created; shown once only | More code; needs a guard for type safety |

### Class and style bindings versus `NgClass` and `NgStyle`

| | Detail |
|---|---|
| **Why** | Compiled directly; nothing to import; the style guide recommends them |
| **When to use** | Always |
| **When NOT to use** | No real case in new code |
| **Pros** | Faster to read, faster to run, typed |
| **Cons** | Long class lists can get wordy; move them into a `computed()` or the `host` property |

### How Angular compares with React, Vue and Svelte

| Concept | Angular 22 | React | Vue 3 | Svelte 5 |
|---|---|---|---|---|
| List identity | `track` in `@for` (required) | `key` prop (a warning if missing) | `:key` in `v-for` | Keyed `each` block with a key expression |
| Data down | `input()` | Props | `defineProps` | `$props()` |
| Events up | `output()` | Callback props such as `onChange` | `defineEmits` | Callback props |
| Two-way | `model()` with `[( )]` | Controlled value plus `onChange` | `v-model` with `defineModel()` | `bind:` with `$bindable()` |
| Slots | `ng-content` with `select` | `children` and element props | Named slots | Snippets |
| Recipe slots | `ngTemplateOutlet` with a context | Render props | Scoped slots | Snippets with parameters |

(Check each framework's docs for current syntax.) The ideas are universal: **stable keys for lists**, **one owner per value**, **data down and events up**, and **slots for layout**. If you've learned them in one framework, you've learned them in all four.

> **How to choose:** Use `@if`, `@for` with `track item.id`, and `@switch`. Pass data with `input()`, send events with `output()`, and reach for `model()` only when the child can't produce an invalid value and the parent is happy to accept whatever it proposes; otherwise use a controlled input plus output. Use `ng-content` for layout slots and `ngTemplateOutlet` with a typed context when the child must render something lazily or many times. Never let a child mutate an object it was given.

## The production code

All files are Angular 22, standalone, strictly typed and OnPush by default. They follow the v20+ file naming (`product-card.ts`); older projects name the same files `product-card.component.ts`. The `Product` types, `startingPrice`, `assertNever`, `ProductApi` and `CartStore` come from [Chapter 1](#ng-mental-model).

**`src/app/ui/quantity-stepper.ts`**

```ts
import { Component, booleanAttribute, computed, input, model, numberAttribute } from '@angular/core';

const limit = (fallback: number) => (value: unknown) => numberAttribute(value, fallback);

@Component({
  selector: 'qc-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  host: {
    class: 'qc-stepper',
    role: 'group',
    '[attr.aria-label]': 'label()',
  },
})
export class QuantityStepper {
  /** Two-way bindable: [(quantity)]="qty". The parent owns the value. */
  readonly quantity = model(1);
  /** The stepper owns its limits, so it can never propose an invalid value. */
  readonly min = input(1, { transform: limit(1) });
  readonly max = input(99, { transform: limit(99) });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly label = input('Quantity');

  protected readonly canDecrease = computed(() => !this.disabled() && this.quantity() > this.min());
  protected readonly canIncrease = computed(() => !this.disabled() && this.quantity() < this.max());

  protected step(delta: 1 | -1): void {
    this.quantity.update((current) => this.clamp(current + delta));
  }

  protected commit(box: HTMLInputElement): void {
    const typed = Number.parseInt(box.value, 10);
    this.quantity.set(this.clamp(Number.isNaN(typed) ? this.min() : typed));
    // If the clamped value equals the old one, the [value] binding sees no change
    // and won't rewrite the box, so put the real value back ourselves.
    box.value = String(this.quantity());
  }

  private clamp(value: number): number {
    return Math.min(this.max(), Math.max(this.min(), value));
  }
}
```

**`src/app/ui/quantity-stepper.html`**

```html
<button
  type="button"
  class="qc-stepper__button"
  [disabled]="!canDecrease()"
  [attr.aria-label]="'Decrease ' + label()"
  (click)="step(-1)"
>−</button>
<input
  #box
  class="qc-stepper__value"
  type="number"
  inputmode="numeric"
  [attr.min]="min()"
  [attr.max]="max()"
  [value]="quantity()"
  [disabled]="disabled()"
  [attr.aria-label]="label()"
  (change)="commit(box)"
/>
<button
  type="button"
  class="qc-stepper__button"
  [disabled]="!canIncrease()"
  [attr.aria-label]="'Increase ' + label()"
  (click)="step(1)"
>+</button>
```

That `box.value` line in `commit()` is the same lesson as Manoj's kettles, one level down: if a shopper types 500 and the cap is 5, the model goes from 5 to 5, which isn't a change, so Angular won't rewrite the input. The component corrects its own element.

**`src/app/ui/card.ts`**

```ts
import { Component, booleanAttribute, input } from '@angular/core';

@Component({
  selector: 'qc-card',
  template: `
    <div class="qc-card__media"><ng-content select="[cardMedia]" /></div>
    <div class="qc-card__title"><ng-content select="[cardTitle]" /></div>
    <div class="qc-card__body"><ng-content /></div>
    <div class="qc-card__actions"><ng-content select="[cardActions]" /></div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem; border-radius: 12px; }
    :host(.qc-card--elevated) { box-shadow: 0 4px 16px rgb(0 0 0 / 0.12); }
    .qc-card__media:empty, .qc-card__actions:empty { display: none; }
  `,
  host: {
    class: 'qc-card',
    '[class.qc-card--elevated]': 'elevated()',
  },
})
export class Card {
  readonly elevated = input(false, { transform: booleanAttribute });
}
```

**`src/app/catalog/product-card.ts`**

```ts
import { CurrencyPipe } from '@angular/common';
import { Component, booleanAttribute, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from '../ui/card';
import { QuantityStepper } from '../ui/quantity-stepper';
import { Product, SimpleProduct, startingPrice } from './product';

export interface CartRequest {
  readonly product: SimpleProduct;
  readonly quantity: number;
}

@Component({
  selector: 'qc-product-card',
  imports: [Card, CurrencyPipe, QuantityStepper, RouterLink],
  templateUrl: './product-card.html',
  host: { '[class.is-in-cart]': 'inCart()' },
})
export class ProductCard {
  readonly product = input.required<Product>();
  readonly inCart = input(false, { transform: booleanAttribute });
  /** The first row of the grid loads its images eagerly. */
  readonly priority = input(false, { transform: booleanAttribute });
  readonly addToCart = output<CartRequest>();

  protected readonly quantity = signal(1);
  protected readonly price = computed(() => startingPrice(this.product()));
  protected readonly soldOut = computed(() => this.product().stock.status === 'out_of_stock');

  protected add(product: SimpleProduct): void {
    this.addToCart.emit({ product, quantity: this.quantity() });
    this.quantity.set(1);
  }
}
```

**`src/app/catalog/product-card.html`**

```html
@let p = product();
<qc-card [elevated]="inCart()">
  <img
    cardMedia
    [src]="p.imageUrl"
    [alt]="p.name"
    width="320"
    height="320"
    [attr.loading]="priority() ? 'eager' : 'lazy'"
    [attr.fetchpriority]="priority() ? 'high' : null"
  />

  <h3 cardTitle class="product-card__name">
    <a [routerLink]="['/p', p.slug]">{{ p.name }}</a>
  </h3>

  @if (price(); as money) {
    <p class="product-card__price">
      @if (p.kind === 'variant') { <span>From</span> }
      {{ money.amount | currency: money.currency }}
    </p>
  } @else {
    <p class="product-card__price">Price coming soon</p>
  }

  @switch (p.stock.status) {
    @case ('low_stock') { <p class="badge badge--warn">Only {{ p.stock.available }} left</p> }
    @case ('out_of_stock') { <p class="badge badge--muted">Sold out</p> }
    @case ('preorder') { <p class="badge">Pre-order</p> }
  }

  @if (inCart()) {
    <p class="badge badge--ok">In your cart</p>
  }

  <div cardActions class="product-card__actions">
    @if (p.kind === 'simple') {
      <qc-quantity-stepper
        [(quantity)]="quantity"
        [max]="p.stock.available"
        [disabled]="soldOut()"
        label="Quantity for {{ p.name }}"
      />
      <button type="button" [disabled]="soldOut()" (click)="add(p)">Add to cart</button>
    } @else {
      <a class="button" [routerLink]="['/p', p.slug]">Choose options</a>
    }
  </div>
</qc-card>
```

**`src/app/catalog/product-list.ts`**

```ts
import { Component, input, output } from '@angular/core';
import { Product } from './product';
import { CartRequest, ProductCard } from './product-card';

@Component({
  selector: 'qc-product-list',
  imports: [ProductCard],
  templateUrl: './product-list.html',
})
export class ProductList {
  readonly products = input.required<readonly Product[]>();
  /** Ids of items already in the cart. Kept apart from the products on purpose. */
  readonly cartIds = input<ReadonlySet<string>>(new Set<string>());
  readonly addToCart = output<CartRequest>();
}
```

**`src/app/catalog/product-list.html`**

```html
<ul class="product-grid" role="list">
  @for (product of products(); track product.id; let i = $index) {
    <li>
      <qc-product-card
        [product]="product"
        [inCart]="cartIds().has(product.id)"
        [priority]="i < 4"
        (addToCart)="addToCart.emit($event)"
      />
    </li>
  } @empty {
    <li class="product-grid__empty">No products match these filters.</li>
  }
</ul>
```

**`src/app/catalog/catalog-filters.ts`**

```ts
import { Product, assertNever, startingPrice } from './product';

export type SortOrder = 'relevance' | 'price-asc' | 'price-desc';

export interface CatalogFilters {
  readonly inStockOnly: boolean;
  readonly maxPrice: number | null;
  readonly sort: SortOrder;
}

/** Frozen: any attempt to mutate the defaults throws in development and production alike. */
export const DEFAULT_FILTERS = Object.freeze<CatalogFilters>({
  inStockOnly: false,
  maxPrice: null,
  sort: 'relevance',
});

const priceOf = (product: Product): number =>
  startingPrice(product)?.amount ?? Number.MAX_SAFE_INTEGER;

export function applyFilters(
  products: readonly Product[],
  filters: CatalogFilters,
): readonly Product[] {
  const visible = products.filter(
    (p) =>
      (!filters.inStockOnly || p.stock.status !== 'out_of_stock') &&
      (filters.maxPrice === null || priceOf(p) <= filters.maxPrice),
  );

  switch (filters.sort) {
    case 'relevance':
      return visible;
    case 'price-asc':
      return [...visible].sort((a, b) => priceOf(a) - priceOf(b));
    case 'price-desc':
      return [...visible].sort((a, b) => priceOf(b) - priceOf(a));
    default:
      return assertNever(filters.sort);
  }
}
```

**`src/app/catalog/filter-panel.ts`**

```ts
import { Component, model } from '@angular/core';
import { CatalogFilters, SortOrder } from './catalog-filters';

interface SortOption {
  readonly value: SortOrder;
  readonly label: string;
}

interface PriceCap {
  readonly value: number | null;
  readonly label: string;
}

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'price-asc', label: 'Price, low to high' },
  { value: 'price-desc', label: 'Price, high to low' },
];

const PRICE_CAPS: readonly PriceCap[] = [
  { value: null, label: 'Any price' },
  { value: 50, label: 'Under 50' },
  { value: 100, label: 'Under 100' },
  { value: 250, label: 'Under 250' },
];

@Component({
  selector: 'qc-filter-panel',
  template: `
    <fieldset class="filters">
      <legend>Filter and sort</legend>

      <label>
        <input
          #inStock
          type="checkbox"
          [checked]="filters().inStockOnly"
          (change)="patch({ inStockOnly: inStock.checked })"
        />
        In stock only
      </label>

      <label>
        Price
        <select #cap (change)="setMaxPrice(cap.value)">
          @for (option of priceCaps; track option.label) {
            <option [value]="option.value ?? ''" [selected]="option.value === filters().maxPrice">
              {{ option.label }}
            </option>
          }
        </select>
      </label>

      <label>
        Sort by
        <select #sort (change)="setSort(sort.value)">
          @for (option of sortOptions; track option.value) {
            <option [value]="option.value" [selected]="option.value === filters().sort">
              {{ option.label }}
            </option>
          }
        </select>
      </label>
    </fieldset>
  `,
})
export class FilterPanel {
  /** The parent owns the filters; this panel only proposes new versions. */
  readonly filters = model.required<CatalogFilters>();

  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly priceCaps = PRICE_CAPS;

  protected patch(change: Partial<CatalogFilters>): void {
    this.filters.update((current) => ({ ...current, ...change }));
  }

  protected setMaxPrice(raw: string): void {
    const cap = PRICE_CAPS.find((option) => String(option.value ?? '') === raw);
    if (cap) this.patch({ maxPrice: cap.value });
  }

  protected setSort(raw: string): void {
    const option = SORT_OPTIONS.find((o) => o.value === raw);
    if (option) this.patch({ sort: option.value });
  }
}
```

The select handlers look up the raw string in a known list instead of casting it, so a tampered `<option>` value can never put an invalid `SortOrder` into the filters.

**`src/app/catalog/category-page.ts`**

```ts
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CartStore } from '../cart/cart-store';
import { CatalogFilters, DEFAULT_FILTERS, applyFilters } from './catalog-filters';
import { FilterPanel } from './filter-panel';
import { ProductApi } from './product-api';
import { CartRequest } from './product-card';
import { ProductList } from './product-list';

@Component({
  selector: 'qc-category-page',
  imports: [FilterPanel, ProductList],
  templateUrl: './category-page.html',
})
export class CategoryPage {
  private readonly api = inject(ProductApi);
  private readonly cart = inject(CartStore);

  readonly slug = input.required<string>();

  /** The page is the single owner of the filters. */
  protected readonly filters = signal<CatalogFilters>(DEFAULT_FILTERS);

  // Shape only: Chapter 6 covers resources. 48 products per page, not 2,000.
  protected readonly page = rxResource({
    params: () => ({ slug: this.slug() }),
    stream: ({ params }) => this.api.listByCategory(params.slug),
  });

  // Client-side for this page of results. Server-side filtering and filters in
  // the URL come with Chapter 10.
  protected readonly visible = computed(() =>
    this.page.hasValue() ? applyFilters(this.page.value().items, this.filters()) : [],
  );

  /** UI state stays out of the product objects, so adding to the cart never re-creates rows. */
  protected readonly cartIds = computed(
    () => new Set(this.cart.items().map((line) => line.itemId)),
  );

  protected add(request: CartRequest): void {
    this.cart.add(request.product.id, request.product.name, request.quantity);
  }

  protected resetFilters(): void {
    this.filters.set(DEFAULT_FILTERS);
  }
}
```

**`src/app/catalog/category-page.html`**

```html
<h1 class="page-title">{{ slug() }}</h1>

<qc-filter-panel [(filters)]="filters" />
<button type="button" class="link-button" (click)="resetFilters()">Reset filters</button>

@if (page.error()) {
  <p role="alert">
    We couldn't load this category.
    <button type="button" (click)="page.reload()">Try again</button>
  </p>
} @else if (page.isLoading() && !page.hasValue()) {
  <p aria-live="polite">Loading products…</p>
} @else {
  <p class="result-count" aria-live="polite">{{ visible().length }} products</p>
  <qc-product-list [products]="visible()" [cartIds]="cartIds()" (addToCart)="add($event)" />
}
```

**`src/app/ui/data-table.ts`**: the generic table, with a typed row template.

```ts
import { NgTemplateOutlet } from '@angular/common';
import { Component, Directive, TemplateRef, contentChild, inject, input } from '@angular/core';

export interface ColumnDef {
  readonly key: string;
  readonly label: string;
  readonly align?: 'start' | 'end';
}

export interface RowContext<T> {
  readonly $implicit: T;
  readonly index: number;
  readonly first: boolean;
  readonly last: boolean;
}

/**
 * Marks the row template: an ng-template with [qcRowOf]="rows" and let-row.
 * qcRowOf has no runtime job; it lets the type checker infer T for let-row.
 */
@Directive({ selector: 'ng-template[qcRowOf]' })
export class RowTemplate<T> {
  readonly qcRowOf = input.required<readonly T[]>();
  readonly template = inject<TemplateRef<RowContext<T>>>(TemplateRef);

  static ngTemplateContextGuard<T>(_dir: RowTemplate<T>, ctx: unknown): ctx is RowContext<T> {
    return true;
  }
}

@Component({
  selector: 'qc-data-table',
  imports: [NgTemplateOutlet],
  templateUrl: './data-table.html',
  host: { class: 'qc-data-table' },
})
export class DataTable<T extends { readonly id: string | number }> {
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly ColumnDef[]>();
  readonly caption = input<string>();

  protected readonly rowTemplate = contentChild.required<RowTemplate<T>>(RowTemplate);
}
```

**`src/app/ui/data-table.html`**

```html
<table>
  @if (caption(); as text) {
    <caption>{{ text }}</caption>
  }
  <thead>
    <tr>
      @for (column of columns(); track column.key) {
        <th scope="col" [class.is-numeric]="column.align === 'end'">{{ column.label }}</th>
      }
    </tr>
  </thead>
  <tbody>
    @for (row of rows(); track row.id; let i = $index, isFirst = $first, isLast = $last) {
      <tr>
        <ng-container
          [ngTemplateOutlet]="rowTemplate().template"
          [ngTemplateOutletContext]="{ $implicit: row, index: i, first: isFirst, last: isLast }"
        />
      </tr>
    } @empty {
      <tr>
        <td [attr.colspan]="columns().length">
          <ng-content select="[tableEmpty]">Nothing here yet.</ng-content>
        </td>
      </tr>
    }
  </tbody>
</table>
```

**`src/app/account/order-history.ts`**: the first consumer, Ishita's order history.

```ts
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Money } from '../catalog/product';
import { ColumnDef, DataTable, RowTemplate } from '../ui/data-table';

export type OrderStatus = 'placed' | 'shipped' | 'delivered' | 'refunded';

export interface OrderSummary {
  readonly id: string; // for example 'QC-20417'
  readonly placedAt: string; // ISO 8601 from the API
  readonly itemCount: number;
  readonly total: Money;
  readonly status: OrderStatus;
}

@Component({
  selector: 'qc-order-history',
  imports: [CurrencyPipe, DataTable, DatePipe, RouterLink, RowTemplate],
  template: `
    <qc-data-table [rows]="orders()" [columns]="columns" caption="Your orders">
      <ng-template [qcRowOf]="orders()" let-order let-i="index">
        <td>
          {{ order.id }}
          @if (i === 0) { <span class="badge">Latest</span> }
        </td>
        <td>{{ order.placedAt | date: 'mediumDate' }}</td>
        <td class="is-numeric">{{ order.itemCount }}</td>
        <td class="is-numeric">{{ order.total.amount | currency: order.total.currency }}</td>
        <td>
          @switch (order.status) {
            @case ('placed') { Order placed }
            @case ('shipped') { On its way }
            @case ('delivered') { Delivered }
            @case ('refunded') { Refunded }
          }
        </td>
      </ng-template>
      <p tableEmpty>You haven't placed any orders yet. <a routerLink="/">Start shopping</a></p>
    </qc-data-table>
  `,
})
export class OrderHistory {
  readonly orders = input.required<readonly OrderSummary[]>();

  protected readonly columns: readonly ColumnDef[] = [
    { key: 'id', label: 'Order' },
    { key: 'placedAt', label: 'Placed' },
    { key: 'itemCount', label: 'Items', align: 'end' },
    { key: 'total', label: 'Total', align: 'end' },
    { key: 'status', label: 'Status' },
  ];
}
```

With `strictTemplates`, `order` is an `OrderSummary` and `i` is a `number`. Misspell `order.total.amonut` and the build fails. Two years later, this same component renders QuickCart Admin's tables, with 40 columns and virtual scrolling added.

### Production guardrails

- [ ] No `*ngIf`, `*ngFor` or `*ngSwitch` in new code; legacy templates are on a migration plan (`ng generate @angular/core:control-flow`).
- [ ] Every `@for` tracks a **stable, unique id**. `track $index` only for static lists of plain values; `track item` only with true immutability.
- [ ] UI state ("in cart", "selected", "expanded") is **not** mixed into server data objects; pass it separately.
- [ ] Images in lists have `width` and `height`; only the first row is eager.
- [ ] Lists above a few hundred items are paginated (storefront) or virtually scrolled (admin).
- [ ] Inputs use `input()` / `input.required()`, with `booleanAttribute` or a `numberAttribute` that has a safe fallback.
- [ ] Outputs use `output()`; handler names say what they do.
- [ ] `model()` only where the child can't produce an invalid value; otherwise a controlled input plus output.
- [ ] Each piece of state has **one owner**; children never mutate objects they're given; model types are `readonly`; defaults are frozen.
- [ ] Signal queries (`viewChild`, `contentChildren`, ...), `.required` where the element always exists.
- [ ] `ng-content` for layout slots; an `ng-template` plus outlet for anything lazy or repeated.
- [ ] Reusable template outlets have a `ngTemplateContextGuard`, so contexts are typed.
- [ ] Class and style bindings, not `NgClass` or `NgStyle`; `host` for the component's own element.
- [ ] Heading levels are chosen by the parent, never hard-coded inside reusable layout components.

## War stories

> **Production war story:** *The quantity that moved.* (QuickCart, month 4.) A well-meaning refactor changed a cart list to `track $index` "because the ids were strings and it looked simpler". A shopper set quantity 4 on the third line, then removed the first line. Every row shifted up one position, but each row's stepper component stayed where it was, so "4" now sat beside a different product. The cart total was right, and the screen was wrong. Pallavi's rule applied: the number on the screen has to be the number we charge. The fix was one word, `track line.itemId`, and a lint rule that flags `track $index` in review.

> **Production war story:** *Duplicate keys from the marketplace.* (A common public pattern.) A list tracked by `sku`, which was unique per seller but not across sellers. When two sellers listed the same SKU, rows swapped content, one item vanished, and the dev console had been printing a duplicate-key warning for weeks that nobody read. The fix was to track by a key that is unique **by construction** (for example a seller id plus a SKU, or a server-generated listing id) and to fail CI on that warning in component tests.

> **Production war story:** *Three tabs, three requests.* (QuickCart, month 5.) The product page's Specs, Reviews and Questions tabs used `@if` around `<ng-content>`, so all three panels were created on load and fired all three API calls on every product view, tripling traffic to the reviews service. Nobody noticed until the reviews service's bill arrived. The fix was the `ng-template` tab pattern from this chapter. The lesson: **projected content belongs to the parent, and the parent always creates it.**

## Interview corner

**Q: Why does `@for` require `track`, and what should you track by?**
So Angular can match old rows to new items by identity and reuse their DOM and component state instead of destroying and re-creating them. Track by a stable, unique id from the data. Object identity breaks when data is re-fetched or remapped; `$index` breaks when the list reorders, inserts or filters, because state sticks to positions. More in [Tier 1](#ng-interview-tier1).

**Q: When do you use `input()`, `output()` and `model()`?**
`input()` for data the parent owns and the child displays (read-only signals, derivable with `computed()`). `output()` for events the parent should react to. `model()` for genuine two-way state where the child may change the value and the parent accepts it, such as a stepper with its own limits. If the parent may reject a change, use a controlled input plus output instead.

**Q: What's the difference between `viewChild` and `contentChild`?**
`viewChild` searches the component's own template. `contentChild` searches the content the parent placed between the component's tags. Both return signals; the `.required` forms are never undefined but throw if read too early. See [Tier 1](#ng-interview-tier1).

**Q: Why doesn't wrapping `<ng-content>` in `@if` make content lazy?**
Projected content is declared in the parent's template, so the parent creates it regardless of where, or whether, the child shows it. To render lazily, project an `ng-template` and stamp it with `ngTemplateOutlet` when needed, or use `@defer`. [Tier 2](#ng-interview-tier2) has follow-ups on performance.

**Q: Design a reusable table where consumers control cell rendering, with full type safety.**
A generic `DataTable<T>` owns the loop, keys, header, empty state and accessibility. Consumers pass an `ng-template` row recipe, which the table finds with `contentChild` and renders with `ngTemplateOutlet` and a context of `{ $implicit: row, index, first, last }`. A small directive with a static `ngTemplateContextGuard` and an input that lets the compiler infer `T` makes `let-row` strongly typed. This is a favourite live-coding exercise in [the practical bank](#ng-interview-practical).

## Key takeaways

- Bindings compare with `Object.is`: **new objects count as changes, equal values don't.** Two of this chapter's three bugs came from that one rule.
- Use **property** bindings by default, `[attr.x]` for ARIA and attributes with no property, and class and style bindings instead of `NgClass` and `NgStyle`.
- `@if` with `as`, `@switch` for one value with known cases, and `@let` for naming and narrowing values in templates; real computation goes in `computed()`.
- `@for` **requires** `track`. Track by a stable id, keep UI state out of server objects, and 2,000 re-created rows become zero.
- **Data down with `input()`, events up with `output()`, `model()` for real two-way state.** One owner per value; the component that can be overruled shouldn't hold its own copy.
- **Never mutate an object you were given.** Readonly types, immutable updates and frozen defaults make the filter bug impossible.
- Signal queries: **view** is what you wrote, **content** is what your parent wrote.
- `ng-content` is for layout slots and is always created; `ngTemplateOutlet` with a typed context is for lazy or repeated rendering.

## Sources

- angular.dev, Control flow: https://angular.dev/guide/templates/control-flow
- angular.dev, Binding dynamic text, properties and attributes: https://angular.dev/guide/templates/binding
- angular.dev, Adding event listeners: https://angular.dev/guide/templates/event-listeners
- angular.dev, Variables in templates (`@let` and template reference variables): https://angular.dev/guide/templates/variables
- angular.dev, Two-way binding: https://angular.dev/guide/templates/two-way-binding
- angular.dev, Accepting data with input properties: https://angular.dev/guide/components/inputs
- angular.dev, Custom events with outputs: https://angular.dev/guide/components/outputs
- angular.dev, Referencing component children with queries: https://angular.dev/guide/components/queries
- angular.dev, Content projection with ng-content: https://angular.dev/guide/components/content-projection
- angular.dev, Creating template fragments with ng-template: https://angular.dev/guide/templates/ng-template
- angular.dev, Structural directives (template context guards): https://angular.dev/guide/directives/structural-directives
- angular.dev, Angular coding style guide: https://angular.dev/style-guide
- angular.dev, Control flow migration: https://angular.dev/reference/migrations/control-flow
- angular.dev, Signal inputs migration: https://angular.dev/reference/migrations/signal-inputs
- Angular CDK, Scrolling (docs root): https://material.angular.dev
- The Angular blog: https://blog.angular.dev
- web.dev, Interaction to Next Paint (INP): https://web.dev/articles/inp
- MDN, HTML attribute reference: https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes
- React, Rendering lists: https://react.dev/learn/rendering-lists
- React, Sharing state between components: https://react.dev/learn/sharing-state-between-components
- Vue, Component v-model: https://vuejs.org/guide/components/v-model.html
- Vue, Slots: https://vuejs.org/guide/components/slots.html
- Svelte docs: https://svelte.dev/docs
