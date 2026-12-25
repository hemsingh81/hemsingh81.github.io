---
title: Chapter 2 · Templates, control flow and component communication
track: Angular
date: 2026-12-01
summary: A category page with 2,000 products rebuilt every row on each Add to cart. Quantity buttons showed a different number from the cart. A filter object was shared by mistake. These bugs teach QuickCart built-in control flow, keyed lists with track, signal inputs, outputs and model, content projection, queries and typed template outlets.
---

"I love you guys, but each time I buy something, your page runs away from me." Geeta writes this to the support team, and she is one of the shop's best customers. After this chapter, you can say why a page jumps, why a button shows a wrong number, and whose job it is to repair it.

## Learning objectives

After reading this page, you'll be able to:

- Use bindings, `@if`, `@for`, `@switch` and `@let` in a template
- Choose a good `track` key for a list
- Choose between `input()`, `output()` and `model()`
- Build reusable components with content projection and template outlets

## In short

A template is like a recipe. Angular compiles it into code. Every binding (link between data and screen) is a promise: "keep this part of the screen the same as this value".

This chapter covers:

- the whole template language: bindings, events, `@if`, `@for` with `track`, `@switch`, `@let`;
- the three ways components talk: `input()` down, `output()` up, `model()` both ways;
- content projection, queries and typed template outlets.

One question is behind all of it: **who owns this data, and how does everyone else learn that it changed?**

## Words you need

| Word | Simple meaning |
|---|---|
| Template | The HTML part of a component |
| Binding | A link between a value and a part of the screen |
| Parent / child | A component that contains another / the one inside it |
| Input | Data that a parent passes to a child |
| Output | An event that a child sends to its parent |
| Model | A value that both parent and child can change |
| Track key | A stable ID that tells rows in a list apart |
| DOM | The browser's live tree of elements on the page |
| Signal | A value that tells its readers when it changes |
| Mutate | Change an object itself instead of making a new one |
| Content projection | A parent puts its own HTML inside a child's slot |
| Query | A way to get an element or child component |
| `ng-template` | HTML that is not created until someone asks |

## The crisis

Three bugs in one day. Try to guess the cause of each one before you read on.

### Month 3, a Tuesday

QuickCart has been live for three months. The storefront that Pooja rebuilt in [Chapter 1](#ng-mental-model) is fast and strictly typed. One part is left: the category page from Amit's prototype, which she has not migrated yet.

Rohan, QuickCart's new junior Angular developer, had a busy first week. He is keen and fast. He has already delivered two features:

- a **quantity stepper** (plus and minus buttons) for the cart page;
- a **filter panel** for category pages.

**10:14.** Geeta, one of QuickCart's most loyal customers, emails support with a screen recording.

- She is in the "Audio" category. It has **2,000 products** on one page (splitting into pages was "coming soon").
- She has scrolled to about product 1,340.
- She taps **Add to cart** on a speaker.
- Every image on the page flashes white. The page jumps about **3,000 pixels** back up.
- She scrolls down again, finds the speaker, adds a second one, and it happens again.

"I love you guys," she writes, "but each time I buy something, your page runs away from me."

**11:05.** Pooja records the click with the browser's performance profiler (speed recorder). One tap on Add to cart:

- destroys and creates again all **2,000** product tile components;
- removes and adds about **46,000** DOM nodes (page elements);
- adds **2,000** images again, so the browser must decode and draw them again;
- blocks the main thread (the browser cannot respond) for **740 ms** on her laptop. With the profiler's 4× CPU slowdown, it is **2.9 seconds**. A cheap phone feels about like that.

This is Amit's original template:

```html
<!-- category-page.component.html, as it was -->
<app-product-tile
  *ngFor="let p of products$ | async"
  [product]="p"
  (add)="addToCart(p)"
></app-product-tile>
```

The data comes from here:

```ts
this.products$ = combineLatest([this.api.list(slug), this.cart.items$]).pipe(
  map(([products, items]) =>
    products.map((p) => ({ ...p, inCart: items.some((i) => i.id === p.id) })),
  ),
);
```

Every cart change creates **2,000 completely new product objects**. `*ngFor` has no `trackBy` (ID function). So it compares items by object identity (is it the same object?).

It sees 2,000 unknown items and builds the whole list again. The images have no `width` and `height`. While they reload, the list shrinks and the scroll position jumps.

**13:40.** Anjali, the payments lead, writes in the team chat. A customer, Raju, set the stepper on the cart page to **6** kettles. The order was for **5**. He asks where the sixth one is.

"The number on the screen must be the number we charge," Anjali writes. "Always. No exceptions."

Pooja opens Rohan's stepper:

```ts
// quantity-stepper.component.ts, Rohan's first version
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

The cart page limits the quantity to the stock level: `(quantityChange)="line.quantity = min($event, line.stock)"`. Only 5 kettles were in stock. This happened:

1. Raju pressed **+** at 5.
2. The stepper's own `count` became 6, and it sent 6.
3. The cart page limited it back to 5.
4. But `line.quantity` was *already* 5. So for Angular, nothing changed.
5. The input never updated, `ngOnChanges` never ran, and the stepper still showed **6**.

Here is that exchange, step by step:

```mermaid
sequenceDiagram
  participant M as Raju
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

**15:20.** Simran, QuickCart's UX designer, tests Rohan's filter panel.

- She chooses "Under 100". The grid now shows 212 products, but the heading still says "2,000 products".
- She presses **Reset filters**. Nothing happens.
- She reloads the page. Now the filter panel *starts* on "Under 100".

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

The child changed an object that it had only borrowed.

- The parent never learned about it, so its result count did not update.
- The parent's "current filters" and the "defaults" were the same object. So the defaults themselves were now "Under 100".
- Reset put the object into itself.

**16:00.** Rohan looks at the list. "Three bugs in one day. And two of them are mine."

"You found three bugs that the old patterns make easy to write," Pooja says. "And they are really one lesson in three forms: **who owns this data, and how does everyone else learn that it changed?**

- The flicker: the list does not know which product is which.
- The stepper: two components both think they own the quantity.
- The filters: a child changes something it does not own, and tells nobody."

She writes the plan:

1. Built-in control flow, with `@for` and a **`track`** key.
2. One owner for every value: **`input()`** down, **`output()`** up, **`model()`** only when you really want two-way.
3. **No shared objects that can be changed.** Ever.
4. While we are here: Simran's three copied card layouts become one card with **content projection**. The four copied tables become one typed **data table**. The order history on the account page goes first (Geeta's order QC-20417 is there).

That's this chapter.

## How it works in plain English

**Think of it like this:** a parent hands a child a note, and the child rings a bell to answer. Data goes down, and events come up.

> [!IMPORTANT]
> A new object counts as a change, even when its values are the same. Keep this rule in mind for bindings.

### A template is a recipe, compiled into code

As you saw in [Chapter 1](#ng-mental-model), the compiler turns each template into a function with two passes:

- The **creation pass** builds the DOM once.
- The **update pass** runs every time the view is checked. For each binding, it compares the new value with the last value. It changes the DOM only if they differ.

The comparison uses `Object.is`. For objects, this asks "is it the same object?", not "does it look the same?". For example, two red kettles from one box look the same, but they are two kettles.

> **Aha!** This one comparison explains two of today's three bugs.
>
> - A **new object with the same content** counts as a change. So building 2,000 products again touches 2,000 bindings.
> - The **same number as last time** is *not* a change. A parent "sets" the quantity to 5 when the binding was already 5. Then nothing goes to the child.
>
> Bindings carry *changes*, not *wishes*.

### Interpolation and the four kinds of binding

**Interpolation** puts a value into text: `{{ product().name }}`. Angular sets it as text, never as HTML. So a product name that contains `<script>` is shown as harmless characters.

Templates can:

- call signals and simple functions;
- use pipes (`{{ price | currency: 'EUR' }}`);
- use most everyday TypeScript expressions.

Templates cannot create objects with `new`, use global variables like `window`, or assign values (except in event handlers).

Square brackets bind (send) a value **into** something. There are four kinds:

| Binding | Syntax | Sets | Use it for |
|---|---|---|---|
| Property | `[src]="p.imageUrl"` | The DOM element's **property** (or a component's input) | Almost everything |
| Attribute | `[attr.aria-label]="label()"` | An HTML **attribute** | ARIA, `colspan`, SVG, `data-*`, attributes that have no matching property |
| Class | `[class.is-active]="active()"` | Adds or removes one CSS class | Toggling states |
| Style | `[style.width.%]="progress()"` | One inline style, with an optional unit | Dynamic sizes and positions |

What is the difference between a **property** and an **attribute**? Think of a jam jar.

- The **attribute** is the label printed at the factory: "Strawberry".
- The **property** is what is really in the jar now.

In `<input value="1">`, `value="1"` is the attribute: the *starting* value. When the shopper types 3, the input's `value` *property* becomes `"3"`, but the attribute still says 1. Angular's `[value]` binds the property. You almost always want this.

Use `[attr.x]` when there is no property to bind, such as `aria-label` or `colspan`. If you bind `null` to an attribute, the attribute is **removed**: `[attr.fetchpriority]="priority() ? 'high' : null"`.

Class and style bindings can also set many values at once: `[class]="{ 'is-sale': onSale(), 'is-new': isNew() }"` and `[style]="{ 'max-width': width() + 'px' }"`. Both are added to the fixed `class` and `style` attributes of the element.

### Event binding and template reference variables

Round brackets listen for something **coming out**: `(click)="add()"`. The special variable `$event` holds the event. With `strictTemplates`, it has the correct type: a `MouseEvent` for `click`, or the value type for a component output. You can filter key events in the template: `(keydown.enter)`, `(keydown.shift.enter)`, `(keyup.escape)`.

A **template reference variable**, written with `#`, gives a name to something in the template. Other parts of the template can then use it:

```html
<input #search type="search" (keydown.enter)="runSearch(search.value)" />
<button type="button" (click)="runSearch(search.value)">Search</button>
```

What `#search` means depends on where it is:

- On a plain element, it is the DOM element (here an `HTMLInputElement`).
- On a component tag, it is the component instance.
- With a directive that declares an `exportAs` name, `#f="ngForm"` is the directive.

These names work only inside the template, not in the component class. For the class, use a query (later in this chapter).

> **Aha!** Name handlers for what they **do**, not for the event that starts them: `(click)="addToCart()"`, not `(click)="handleClick()"`. The Angular style guide recommends this. The template then reads like sentences.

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

`@if` adds its content to the DOM or removes it. It does not hide it with CSS. When the condition is false, the content and any components inside do not exist. For example, a shopper types half a review into a panel, closes it and opens it again. If only the panel knew the text, the text is gone.

The `as` form calculates an expression once and gives the result a name:

```html
@if (price(); as money) {
  {{ money.amount | currency: money.currency }}
}
```

Inside the block, `money` is narrowed: TypeScript knows it is not `undefined`. TypeScript cannot always remember what it learned about a *function call* like `price()` for the next call. So `@if (price()) { {{ price().amount }} }` may still complain. Naming the value with `as` (or with `@let`) is the reliable way.

`@if` also narrows discriminated unions (types that are "one of these shapes"). Inside `@if (p.kind === 'simple')`, the compiler knows that `p` is a `SimpleProduct`. You saw this in Chapter 1's product card.

### `@for` and `track`: the coat check

`@for` repeats a block for each item in a list. It **requires** a `track` expression:

```html
@for (product of products(); track product.id) {
  <qc-product-card [product]="product" />
} @empty {
  <p>No products match these filters.</p>
}
```

Why must you write `track`? Think of a **coat check** at a theatre (a desk that keeps your coat).

You give your coat and get **ticket 42**. During the break, the worker moves coats around to make space. Later you give ticket 42 and get *your* coat on *your* hanger. The ticket is the **track key**: a fixed identity that stays the same when the order changes.

Now think of a coat check with no tickets. The worker knows coats only by looking at them. You come back and your coat has just been cleaned.

It is the same coat, but for Angular it is a *new object*. "I have never seen this one," says the worker. They throw away the old hanger and hang the coat again.

Do that for 2,000 coats, and you get Geeta's flicker. `*ngFor` without `trackBy` did this: it tracked by **object identity**.

This is what `@for` does on each update:

1. It remembers which **view** (the DOM and components of one item) belongs to which key.
2. For each item in the new list, it gets the key from your `track` expression.
3. **Key seen before:** reuse that view. Move it if its position changed. Give it the new item so its bindings update.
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

This matching is **keyed**: rows are matched by key, not by position. What should the key be?

| Track by | Good for | The trap |
|---|---|---|
| `item.id` (a stable, unique id) | Almost everything that comes from an API | None, if the id really is unique |
| `item` (object identity) | Lists where unchanged items keep the same object | Any rebuild or new fetch creates new objects, so everything is created again |
| `$index` (position) | Short, fixed lists of plain strings or numbers that never change order | State stays with the **position**. After a sort or insert, row 3's component state shows on a different item |

In development mode, Angular helps. It warns when keys are duplicated. It also warns when tracking by identity caused the whole list to be created again. Check the error reference on angular.dev for the current codes and wording.

Inside the block, `@for` also gives you **built-in variables**:

| Variable | Meaning |
|---|---|
| `$index` | Position of this item, starting at 0 |
| `$first`, `$last` | Is this the first or last item? |
| `$even`, `$odd` | Is the index even or odd? |
| `$count` | Total number of items |

You can use them directly, or give them other names. In nested loops you need other names to reach the outer index:

```html
@for (group of groups(); track group.id; let g = $index) {
  @for (item of group.items; track item.id; let i = $index, isLast = $last) {
    <span>{{ g }}.{{ i }} {{ item.name }}@if (!isLast) {,}</span>
  }
}
```

`@empty` shows when the list is empty, so you do not need a separate `@if`.

> **Mini-challenge:** A product shows a row of tags from `tags: readonly string[]`, for example `['new', 'sale', 'new']`. They are plain strings, may repeat, and never change order. What should you track by?

<details><summary>Answer</summary>

`track $index`. Tracking by the string (`track tag`) gives **duplicate keys** (`'new'` twice). Angular warns about this, and rows can be matched wrongly. The tags are plain strings with no state per row, and they never change order. So position is an honest identity here. This is the rare case where `$index` is right.

</details>

### Fixing the 2,000-product flicker

Pooja's fix has **two** parts. The second is as important as the first.

**Part 1: track by id.** Rows are now matched by `product.id`. So a new list reuses every existing row.

**Part 2: stop creating new product objects for screen state.** "Is this in the cart?" is not a fact about the product. It is a fact about the cart. So the product objects stay exactly as the API sent them, and "in cart" is passed separately:

```html
@for (product of products(); track product.id) {
  <qc-product-card [product]="product" [inCart]="cartIds().has(product.id)" />
}
```

```ts
protected readonly cartIds = computed(() => new Set(this.cart.items().map((line) => line.itemId)));
```

Now, when Geeta adds a speaker, `products()` does not change at all. Only one binding, `[inCart]` on one card, changes from `false` to `true`. Pooja also adds `width` and `height` to every image, so a reloading image cannot shrink the layout.

Measured again (illustrative numbers from QuickCart's profiler):

| Per Add to cart click | Before: `*ngFor`, no `trackBy`, new objects | After: `@for` with `track product.id`, cart ids kept separate |
|---|---|---|
| Rows destroyed and re-created | 2,000 | 0 |
| DOM nodes inserted | about 46,000 | 1 (the "In your cart" badge) |
| Images re-decoded | 2,000 | 0 |
| Longest main-thread task, Pooja's laptop | 740 ms | 9 ms |
| Same, with 4× CPU slowdown | 2.9 s | 31 ms |
| Scroll jump | about 3,000 px | none |

A long main-thread task like 2.9 seconds makes a page feel frozen after a tap. This is measured as **INP (Interaction to Next Paint)**: the time from a tap until the screen updates. [Chapter 12](#ng-ssr) explains it fully.

> **Try this yourself:** Take a list of cards with their own state (a stepper, an open panel, a focused input). Change `track item.id` to `track $index` and sort the list. The state stays in place while the products move under it. Then change it back.

### When 2,000 is still too many: virtual scrolling

"Now nothing flickers," says Rohan. "So can all 2,000 stay on the page?"

"The phone still has to carry them," says Pooja. "2,000 cards are 2,000 components, and tens of thousands of DOM nodes in memory."

Nobody looks at 2,000 speakers at once. So don't build them all at once:

- For the **storefront**, Pooja shows 48 products per page. Each page has its own URL, which is good for sharing and for search engines.
- For **long admin tables** (Pankaj's order lists in year 2), the answer is **virtual scrolling**. Only the rows on screen (plus a few extra) exist in the DOM. They are reused as you scroll.

The Angular CDK (Component Dev Kit, described in [Chapter 13](#ng-a11y-i18n)) provides it. A short example:

```html
<!-- Needs ScrollingModule from @angular/cdk/scrolling in the component's imports -->
<cdk-virtual-scroll-viewport itemSize="56" class="order-list">
  <div *cdkVirtualFor="let order of orders(); trackBy: trackById" class="order-row">
    {{ order.id }} · {{ order.status }}
  </div>
</cdk-virtual-scroll-viewport>
```

It uses the older `*` syntax (a structural directive) and a `trackBy` function. This is one of the few places where you still type a `*` in modern Angular. Rows of fixed height (`itemSize`) are the simple case. Check the CDK scrolling docs before you use different heights.

### `@switch`, `@case` and `@default`

```html
@switch (p.stock.status) {
  @case ('low_stock') { <p class="badge">Only {{ p.stock.available }} left</p> }
  @case ('out_of_stock') { <p class="badge">Sold out</p> }
  @case ('preorder') { <p class="badge">Pre-order</p> }
  @default { <p class="badge">In stock</p> }
}
```

Cases are compared with `===`. There is **no fall-through** (one case running into the next). You need no `break`, and you cannot show "Sold out" on a low-stock item by mistake. `@default` is optional. Use `@switch` when you choose by **one value** with several known options. Use `@if` chains when the conditions are different questions.

### `@let`: a name for a value in the template

```html
@let p = product();
@let line = cartLine();
@let subtotal = line.unitPrice * line.quantity;

<h3>{{ p.name }}</h3>
<p>{{ line.quantity }} × {{ line.unitPrice | currency: 'EUR' }} = {{ subtotal | currency: 'EUR' }}</p>
```

`@let` creates a **read-only** variable in the template.

- You can use it in the rest of its block and in inner blocks.
- You cannot use it before you declare it, and you cannot assign it again.
- It is calculated again every time the view is checked.

It helps you avoid repeating code and narrow types (like `as`). It also works well with the async pipe: `@let user = user$ | async;`.

"Then I can add up the whole cart in a `@let`," says Rohan.

"You can," says Pooja. "And Angular adds it up again at every check."

> **Watch out!** Do not put business logic in `@let`. If a value needs real work (filtering 2,000 products, adding up a cart), put it in a `computed()` in the class. There it is saved, testable and shared.

### Component communication: data down, events up

Every conversation between Angular components should look like this:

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
- A **model** is an input and an output together, for real two-way binding.
- Exactly **one** component **owns** each piece of state, and only the owner changes it.

For example, the cart page owns the number of kettles. The plus button doesn't change that number. It says: "Raju would like one more."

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

"Why can't I change an input?" asks Rohan. "It's my component."

"It's your component," says Pooja. "But it's the parent's product."

That's one of five things to know:

- `input()` returns an **input signal**. You read it by calling it: `this.product()`. So you can build `computed()` values from inputs. They update by themselves when the parent passes something new. You do not need `ngOnChanges`.
- `input.required<T>()` means the parent **must** bind it. The build fails if a template forgets. Do not read inputs in the constructor, because the value arrives later. Read them in templates, `computed()` and event handlers.
- Input signals are **read-only**. There is no `.set()`. A child cannot overwrite its parent's data, which stops many bugs. (If you need a local copy that you can edit and that resets when the input changes, use `linkedSignal`. See [Chapter 5](#ng-signals).)
- **Transforms** convert what the template passes. `booleanAttribute` lets people write `<qc-card elevated>` (an empty attribute) to mean `true`. `numberAttribute` turns `max="10"` (a string) into the number 10. Look at the custom fallback above: plain `numberAttribute` turns bad input into `NaN`, and you have seen what NaN does to a shop.
- **Aliases** (`input(0, { alias: 'qty' })`) change the public name. Use them rarely. Two different names inside and outside confuse readers.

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

`output()` gives an emitter (sender) with one job: `emit(value)`. In the parent, `$event` has the type `CartRequest`. Two facts surprise people:

- Outputs **do not bubble** (travel up) like DOM events. Only the direct parent can listen. For example, a card says "add to cart", and the list hears it. The page hears nothing until the list passes it on.
- An output is **not** a signal or an Observable.

To turn an RxJS stream into an output, use `outputFromObservable` ([Chapter 6](#ng-rxjs)).

### `model()`: two-way binding, done right

Rohan's stepper had two sources of truth: the parent's `line.quantity` and the stepper's own `count`. He kept them in step by hand in `ngOnChanges`. Two temperature controls in one room will always fight.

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

The `[( )]` syntax has the nickname "banana in a box". It is a short form of `[quantity]="quantity()"` plus `(quantityChange)="quantity.set($event)"`. `model()` creates an input called `quantity` and an output called `quantityChange` for you. You can bind it to a **writable signal** (pass the signal itself, without calling it) or to a plain property.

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

Two design choices fix Raju's kettle problem for good:

1. **The stepper owns its limits.** It gets `max` (the stock level) as an input and never suggests a higher value. A component that cannot make a wrong value never needs to be corrected.
2. **The parent owns the value.** The stepper keeps no private copy. The model *is* the parent's value.

> **Watch out!** A parent may **reject** a value for a reason that the child cannot know (a server says "only 4 left"). Then do not use two-way binding. Make the child **controlled**:
>
> - a `value = input.required<number>()` plus a `valueChange = output<number>()`;
> - the child only shows what the parent confirms.
>
> If not, you can create Raju's bug again. The child shows its suggestion, the parent keeps the old value, the binding does not change, and nothing corrects the child. React calls this a "controlled component". The idea is the same.

### Never share a mutable object between parent and child

Rohan's filter bug is the most common Angular bug in teams. Think of a **shopping list on the fridge** with no names on it. Anyone can cross things out, and nobody is told. One day you find that the "default" list has been rewritten.

When a parent passes an object to a child, both hold a **reference to the same object**. If the child changes it:

- the parent's object changes, but no binding or signal fires. So values made from it (the "2,000 products" count) become out of date, especially with OnPush, the default in v22;
- other components with the same object see changes they did not expect;
- a "default" object used as the start value is damaged, so reset stops working.

The fix is three habits that support each other:

1. **One owner.** The page owns `filters` in a signal.
2. **Read-only types.** `readonly` fields and `Readonly` types make `filters.maxPrice = 100` a compile error.
3. **Replace, do not change.** A change creates a new object: `{ ...current, maxPrice: 100 }`.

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

Also freeze the defaults: `Object.freeze<CatalogFilters>({...})`. ES modules run in strict mode. So code that tries to change a frozen object throws a `TypeError` at once, in development, where you see it. Rohan's bug would have failed on the first click.

Before and after:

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

> **Aha!** Signals also compare with `Object.is`. If you change an object itself and then call `filters.set(sameObject)`, the signal sees the same reference and tells **no one**. In modern Angular, not changing objects in place (immutability) is not a style choice. It is how changes get noticed.

### Queries: finding things in your own template and in your content

Sometimes a component needs the thing itself, not a value from it: to focus an input, measure an element or talk to a child component. That is a **query**. There are four signal queries:

| Query | Looks in | Returns |
|---|---|---|
| `viewChild(locator)` | My **own template** | A signal of the first match, or `undefined` |
| `viewChildren(locator)` | My own template | A signal of a read-only array of all matches |
| `contentChild(locator)` | My **content**: what the parent put between my tags | A signal of the first match, or `undefined` |
| `contentChildren(locator)` | My content | A signal of a read-only array |

Each single-result query also has a `.required` form (`viewChild.required(...)`). Its signal is never `undefined`. If you read it before the view exists, it throws an error.

A locator (what to look for) is a template reference name (`'box'`) or a component or directive class. Options include `read` (for example, `{ read: ElementRef }`). For `contentChildren`, `descendants: true` looks deeper than direct children.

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

"I wrote the tabs myself," says Rohan. "So they're the view, right?"

"You wrote them in the product page," says Pooja. "For the tabs component, they come from outside. So they're content."

- **View** is what *you* wrote in *your* template.
- **Content** is what *your parent* wrote between *your* tags.

A tabs component that looks for the `qc-tab` elements its parent wrote needs `contentChildren`. A card that looks for its own `<img>` needs `viewChild`.

> **Legacy vs modern:** `@ViewChild('box') box!: ElementRef;` plus `ngAfterViewInit` becomes `readonly box = viewChild.required<ElementRef>('box')`. Query results are signals. So you can use them in `computed()` and react to them without lifecycle hooks.

### Content projection: components with slots

Simran found three copied card layouts in the storefront, each with slightly different spacing. She wants one card. But the card should not know about products, reviews or offers. It should give **slots** (empty places) and let the parent fill them.

That is **content projection**. In the card's template, `<ng-content>` marks where the parent's content goes. With `select`, you get named slots:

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

- `select` takes a CSS selector: an element name, an attribute like `[cardTitle]`, a class, or a mix.
- Content that matches no named slot goes to the slot **without** `select`. If there is no such slot, that content is thrown away.
- Since v18, `<ng-content>` can contain **fallback content**, shown when nothing is passed in: `<ng-content select="[tableEmpty]">Nothing here yet.</ng-content>`.
- `ngProjectAs` lets something act as if it matched a selector. It is useful to wrap several elements: `<ng-container ngProjectAs="[cardActions]">` with two buttons inside puts both in the actions slot.
- Each passed node can appear in **one** place only. So `<ng-content>` inside a `@for` does not repeat the content.

Note that the parent chooses the heading level (`<h3 cardTitle>`), not the card. This is on purpose, and Simran agrees. The card cannot know where on the page it is, so it cannot know the correct heading level.

#### The gotcha: projected content is always created

This looks lazy (created only when needed):

```html
<!-- tab's template: looks lazy, isn't -->
@if (active()) {
  <ng-content />
}
```

It is not. The passed content belongs to the **parent's** template. So the parent creates it, even if the child never shows it. On QuickCart's product page, three tabs (Specs, Reviews, Questions) each held a heavy component. All three were created on page load and sent all three HTTP requests, although only "Specs" was visible.

The fix is to pass a **template** instead of content. An `ng-template` is like a stamp: nothing is created until someone presses it.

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

Now the reviews component is created only when its tab is active. (To load the *code* later too, use `@defer`, in [Chapter 7](#ng-routing).)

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

With content projection, a parent gives **content**. Sometimes it must give a **recipe**, which the child runs many times with different data. A table is the usual example.

"So I give the table my finished cells?" asks Rohan.

"For every order that a customer will ever have?" asks Pooja. "No. Give it one recipe. The table owns the rows, the loop and the empty state. You only decide what the cells of a row look like."

This is done with `ngTemplateOutlet` and a **context**: an object whose fields become variables in the template.

```html
<ng-template #priceTpl let-money let-label="label">
  <span class="price">{{ label }} {{ money.amount | currency: money.currency }}</span>
</ng-template>

<ng-container
  [ngTemplateOutlet]="priceTpl"
  [ngTemplateOutletContext]="{ $implicit: price(), label: 'From' }"
/>
```

`let-money` reads the special `$implicit` (default) field. `let-label="label"` reads the `label` field. React developers call this **render props**. Vue developers call it **scoped slots**.

There is a problem. By default, Angular does not know the type of the context. So `money` is in fact `any`, and a spelling mistake like `money.amout` compiles.

For a reusable component, fix this with a small directive that declares a **template context guard**. This is a static method that tells the type checker what the context contains.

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

The `qcRowOf` input does nothing while the app runs. It exists so that the type checker can work out `T` from what you bind, as `ngForOf` did for `*ngFor`. With it, `let-order` has the type `OrderSummary`, and `order.totl` fails the build. The full data table is in the production code.

> **Mini-challenge:** A `qc-tabs` component must show a button for every `qc-tab` that its parent wrote, using each tab's `label`. Which query does it use, and what type does it return?

<details><summary>Answer</summary>

`contentChildren(Tab)`. The parent writes the tabs between the `qc-tabs` tags, so they are **content**, not part of the tabs component's own view. It returns a signal of a read-only array of `Tab` instances.

So the template can do `@for (tab of tabs(); track tab)` and read `tab.label()`. Tracking by the instance is fine here, because each `Tab` instance stays the same for its whole life.

</details>

### Class and style bindings versus `NgClass` and `NgStyle`

The old way used two directives:

```html
<li [ngClass]="{ 'is-in-cart': inCart, 'is-sale': onSale }" [ngStyle]="{ 'opacity': soldOut ? 0.5 : 1 }"></li>
```

The modern way uses built-in bindings. The compiler handles them directly, with no directive and no import:

```html
<li [class.is-in-cart]="inCart()" [class.is-sale]="onSale()" [style.opacity]="soldOut() ? 0.5 : 1"></li>
```

The Angular style guide recommends class and style bindings instead of `NgClass` and `NgStyle`. The `[class]` object form handles many classes at once. The `host` property does the same for a component's own element: `host: { '[class.is-in-cart]': 'inCart()' }`.

### View encapsulation: keeping styles inside a component

**View encapsulation** decides whether a component's CSS can affect other components. By default, it can't. So two teams can both use a class called `.price` without breaking each other.

The default mode is `Emulated`. Angular adds special attributes to the component's elements and rewrites your selectors to match only them. You write `.price`, and the browser receives something like `.price[_ngcontent-abc]`.

This table compares the three main modes. Angular also has a stricter, experimental shadow mode.

| Mode | How it works | Do global styles reach inside? |
|---|---|---|
| `Emulated` (default) | added attributes | yes |
| `ShadowDom` | a shadow root, a closed part of the page | inherited ones, CSS variables, and some styles from other components |
| `None` | your CSS becomes global | yes |

The **host element** is the component's own tag, such as `<qc-product-card>`. Your normal selectors reach the elements inside it, not the tag itself. Use `:host` for that, and `:host(.featured)` to style it only when it has a class.

```css
:host { display: block; padding: 1rem; }
:host(.featured) { border: 2px solid var(--qc-accent, teal); }
.price { font-weight: 700; }
```

To let a parent change a child's look, offer a CSS variable, as `--qc-accent` does above. The parent sets the value, and the child decides where to use it.

The common mistake is to switch a component to `None` to override one style. All its rules then leak across the app. Check in the browser's developer tools which selector really matched.

### Animating what appears and disappears

A drawer that slides in, or a toast that fades out, tells the shopper what just changed. Without it, things jump, and people lose their place. Angular used to do this with the `@angular/animations` package. That package is **deprecated** (still works, but on its way out) since v20.2. New code uses plain CSS with two helpers: `animate.enter` and `animate.leave`.

**An everyday example:** a shop door with a soft closer doesn't vanish when you push it. It stays in the frame until it has finished closing, and only then is the doorway empty.

This is how it works:

1. You write `animate.enter="some-class"` on an element. Angular adds that class when the element enters the page.
2. You write `animate.leave="other-class"`. When `@if` or `@for` wants to remove the element, Angular adds the class and **waits**.
3. When the CSS animation or transition ends, Angular takes the element out of the page.

This small toast for QuickCart uses both.

```ts
@Component({
  selector: 'qc-toast',
  template: `
    @if (message()) {
      <p class="toast" animate.enter="toast-in" animate.leave="toast-out">{{ message() }}</p>
    }
  `,
  styles: `
    .toast { transition: opacity 200ms, translate 200ms; }
    .toast-in { @starting-style { opacity: 0; translate: 0 1rem; } }
    .toast-out { opacity: 0; translate: 0 1rem; }
    @media (prefers-reduced-motion: reduce) { .toast { transition-duration: 1ms; } }
  `,
})
export class Toast {
  readonly message = input<string>();
}
```

`@starting-style` is the CSS way to say where an element starts before its first paint. The last rule respects people who asked their device for less movement.

When you need JavaScript, for example an animation library, bind the event form: `(animate.leave)="collapse($event)"`. Call `$event.animationComplete()` when you finish, so Angular can remove the element. If you forget, Angular removes it anyway after a few seconds by default.

**Use it** for enter and leave effects, and for small state changes use ordinary CSS classes. **For page changes**, use view transitions in the router ([Chapter 7](#ng-routing)). Don't animate large lists on every data update. It costs work, and it tires the eyes.

**The mistake people make** is to expect a child component's leave animation to run when its parent removes it. Only animations in the same template run. Put `animate.leave` on the child's tag in the parent template instead. Also, you can't use the old package and the new helpers in the same component. So migrate one whole component at a time.

## Modern vs legacy, and the trade-offs

In real apps, you'll meet both the old and the new way. The row **Cons** tells you what your team will complain about.

### Built-in control flow versus `*ngIf`, `*ngFor` and `*ngSwitch`

| | Detail |
|---|---|
| **Why** | Built into the compiler. No imports, better type narrowing, `@empty`, and a **required** `track` that makes the 2,000-row bug hard to write |
| **When to use** | Always, in new code. Migrate old templates with `ng generate @angular/core:control-flow` |
| **When NOT to use** | Never use the old syntax in new code. The CDK's `*cdkVirtualFor` is a different directive and stays as it is |
| **Pros** | Easy-to-read blocks. Fewer imports. Keyed lists by default. Warnings for bad keys in development |
| **Cons** | Old tutorials and answers online still show `*ngFor`. A big migration makes a large change to review |

`*ngIf`, `*ngFor` and `*ngSwitch` are **deprecated since v20**. They still work. So plan the migration, and do not panic.

### Signal `input()`, `output()` and `model()` versus `@Input`, `@Output` and `EventEmitter`

| | Detail |
|---|---|
| **Why** | Inputs become read-only signals that you can use in `computed()`. `model()` makes two-way binding one line |
| **When to use** | All new components. Migrate with `ng generate @angular/core:signal-input-migration` and `@angular/core:output-migration` (check `ng generate @angular/core:` for the current list) |
| **When NOT to use** | Do not convert a stable old library by hand in the middle of a release. Use the migrations in a separate change |
| **Pros** | No `ngOnChanges`. Children cannot change inputs. Typed `$event`. Works well with OnPush and zoneless |
| **Cons** | Writing `product()` instead of `product` takes a week to learn. Some older test helpers expect decorator inputs |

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
| **Why** | Results are signals. So there are no `ngAfterViewInit` timing problems and no `!` assertions |
| **When to use** | Any time you need an element or child instance. Migrate with `@angular/core:signal-queries-migration` |
| **When NOT to use** | Do not use a query to pass data. Inputs and outputs do that |
| **Pros** | `.required` shows your intention clearly. Works with `computed()` |
| **Cons** | Easy to use when a template reference variable is enough |

### `ng-content` versus `ngTemplateOutlet`

| | `ng-content` | `ngTemplateOutlet` with a context |
|---|---|---|
| **Why** | Simple slots for fixed content | A recipe that the child can run many times, with data |
| **When to use** | Layout frames: cards, dialogs, page frames | Tables, lists, lazy tab panels, "draw this row" |
| **When NOT to use** | When the content must be created later or repeated | Simple one-time layout slots (too much) |
| **Pros** | No extra code. Easy to read | Lazy. Can repeat. Typed with a context guard |
| **Cons** | Content is always created. Shown only once | More code. Needs a guard for type safety |

### Class and style bindings versus `NgClass` and `NgStyle`

| | Detail |
|---|---|
| **Why** | Compiled directly. Nothing to import. The style guide recommends them |
| **When to use** | Always |
| **When NOT to use** | No real case in new code |
| **Pros** | Quick to read, quick to run, typed |
| **Cons** | Long class lists can get wordy. Move them into a `computed()` or the `host` property |

### How Angular compares with React, Vue and Svelte

| Concept | Angular 22 | React | Vue 3 | Svelte 5 |
|---|---|---|---|---|
| List identity | `track` in `@for` (required) | `key` prop (a warning if missing) | `:key` in `v-for` | Keyed `each` block with a key expression |
| Data down | `input()` | Props | `defineProps` | `$props()` |
| Events up | `output()` | Callback props such as `onChange` | `defineEmits` | Callback props |
| Two-way | `model()` with `[( )]` | Controlled value plus `onChange` | `v-model` with `defineModel()` | `bind:` with `$bindable()` |
| Slots | `ng-content` with `select` | `children` and element props | Named slots | Snippets |
| Recipe slots | `ngTemplateOutlet` with a context | Render props | Scoped slots | Snippets with parameters |

(Check each framework's docs for current syntax.)

"So with React, I'd have made the same mistakes?" asks Rohan.

"The very same," says Pooja. "Only the words are different."

Use **stable keys for lists** and **one owner for each value**. Send **data down and events up**, and use **slots for layout**. If you learn them in one framework, you know them in all four.

> **How to choose:**
>
> - Use `@if`, `@for` with `track item.id`, and `@switch`.
> - Pass data with `input()` and send events with `output()`.
> - Use `model()` only when the child cannot make a wrong value and the parent accepts whatever it suggests. If not, use a controlled input plus output.
> - Use `ng-content` for layout slots.
> - Use `ngTemplateOutlet` with a typed context when the child must draw something later or many times.
> - Never let a child change an object it was given.

## The production code

In each file, ask one question: who owns this value?

> [!CAUTION]
> Don't share one object that both a parent and a child can change. It is a very common team bug.

All files are Angular 22, standalone, strictly typed and OnPush by default. They use the v20+ file names (`product-card.ts`). Older projects call the same files `product-card.component.ts`. The `Product` types, `startingPrice`, `assertNever`, `ProductApi` and `CartStore` come from [Chapter 1](#ng-mental-model).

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

That `box.value` line in `commit()` is the same lesson as Raju's kettles, one level down. Say a shopper types 500 and the cap is 5. The model goes from 5 to 5, which isn't a change. So Angular won't rewrite the input. The component corrects its own element.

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

The select handlers do not cast the raw string. They look it up in a known list. So a tampered `<option>` value can never put an invalid `SortOrder` into the filters.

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

**`src/app/account/order-history.ts`**: the first consumer, Geeta's order history.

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

With `strictTemplates`, `order` is an `OrderSummary` and `i` is a `number`. If you misspell `order.total.amonut`, the build fails. Two years later, this same component shows the tables in QuickCart Admin, with 40 columns and virtual scrolling added.

### Production guardrails

- [ ] No `*ngIf`, `*ngFor` or `*ngSwitch` in new code. Old templates have a migration plan (`ng generate @angular/core:control-flow`).
- [ ] Every `@for` tracks a **stable, unique id**. Use `track $index` only for fixed lists of plain values. Use `track item` only when objects truly never change.
- [ ] Screen state ("in cart", "selected", "open") is **not** mixed into server data objects. Pass it separately.
- [ ] Images in lists have `width` and `height`. Only the first row loads at once.
- [ ] Lists above a few hundred items are split into pages (storefront) or use virtual scrolling (admin).
- [ ] Inputs use `input()` / `input.required()`, with `booleanAttribute` or a `numberAttribute` that has a safe fallback.
- [ ] Outputs use `output()`. Handler names say what they do.
- [ ] `model()` only where the child cannot make a wrong value. If not, a controlled input plus output.
- [ ] Each piece of state has **one owner**. Children never change objects they are given. Model types are `readonly`. Defaults are frozen.
- [ ] Signal queries (`viewChild`, `contentChildren`, ...), with `.required` where the element always exists.
- [ ] `ng-content` for layout slots. An `ng-template` plus outlet for anything lazy or repeated.
- [ ] Reusable template outlets have a `ngTemplateContextGuard`, so contexts are typed.
- [ ] Class and style bindings, not `NgClass` or `NgStyle`. `host` for the component's own element.
- [ ] The parent chooses heading levels. Reusable layout components never fix them.

## War stories

Three times, the code looked harmless in the review.

> **Production war story:** *The quantity that moved.* (QuickCart, month 4.) Someone made a well-meant code change to a cart list. It now used `track $index` "because the ids were strings and it looked simpler".
>
> - A shopper set quantity 4 on the third line, then removed the first line.
> - Every row moved up one place, but each row's stepper component stayed where it was.
> - So "4" now sat next to a different product.
> - The cart total was right, and the screen was wrong.
>
> Anjali's rule applied: the number on the screen must be the number we charge. The fix was one word, `track line.itemId`, and a lint rule that flags `track $index` in review.

> **Production war story:** *Duplicate keys from the marketplace.* (A common public pattern.) A list was tracked by `sku` (product code). It was unique for one seller, but not across sellers. When two sellers listed the same SKU, rows swapped content and one item disappeared. The developer console had shown a duplicate-key warning for weeks, and nobody read it. The fix: track by a key that is **always** unique (for example seller id plus SKU, or a listing id made by the server). Also fail CI on that warning in component tests.

> **Production war story:** *Three tabs, three requests.* (QuickCart, month 5.) The product page's Specs, Reviews and Questions tabs used `@if` around `<ng-content>`. So all three panels were created on load and made all three API calls on every product view. This tripled the traffic to the reviews service. Nobody noticed until the bill for the reviews service arrived. The fix was the `ng-template` tab pattern from this chapter. The lesson: **passed content belongs to the parent, and the parent always creates it.**

## Interview corner

Answer each one in your own words first, and begin with a customer. For example, tell them about Geeta's page before you say the word `track`.

**Q: Why does `@for` require `track`, and what should you track by?**
So Angular can match old rows to new items by identity. It can then reuse their DOM and component state, and does not destroy and create them again. Track by a stable, unique id from the data. Object identity fails when you fetch or rebuild data again. `$index` fails when the list changes order, adds items or filters, because state stays with positions. More in [Tier 1](#ng-interview-tier1).

**Q: When do you use `input()`, `output()` and `model()`?**
Use `input()` for data that the parent owns and the child shows (read-only signals that work with `computed()`). Use `output()` for events that the parent should react to. Use `model()` for real two-way state, where the child may change the value and the parent accepts it, such as a stepper with its own limits. If the parent may reject a change, use a controlled input plus output.

**Q: What's the difference between `viewChild` and `contentChild`?**
`viewChild` searches the component's own template. `contentChild` searches the content that the parent put between the component's tags. Both return signals. The `.required` forms are never undefined, but they throw an error if you read them too early. See [Tier 1](#ng-interview-tier1).

**Q: Why doesn't wrapping `<ng-content>` in `@if` make content lazy?**
The passed content is declared in the parent's template. So the parent creates it, wherever or whether the child shows it. To create it only when needed, pass an `ng-template` and draw it with `ngTemplateOutlet`, or use `@defer`. [Tier 2](#ng-interview-tier2) has more questions about speed.

**Q: Design a reusable table where consumers control cell rendering, with full type safety.**
A generic (works with any type) `DataTable<T>` owns the loop, keys, header, empty state and accessibility. Users pass an `ng-template` row recipe. The table finds it with `contentChild`. It draws it with `ngTemplateOutlet` and a context of `{ $implicit: row, index, first, last }`. A small directive has a static `ngTemplateContextGuard` and an input that lets the compiler work out `T`. This makes `let-row` strongly typed. This is a popular live-coding task in [the practical bank](#ng-interview-practical).

## Key takeaways

- Bindings compare with `Object.is`: **new objects count as changes, equal values do not.** Two of this chapter's three bugs came from this one rule.
- Use **property** bindings by default. Use `[attr.x]` for ARIA and attributes with no property. Use class and style bindings instead of `NgClass` and `NgStyle`.
- Use `@if` with `as`, `@switch` for one value with known cases, and `@let` to name and narrow values in templates. Real calculations go in `computed()`.
- `@for` **requires** `track`. Track by a stable id and keep screen state out of server objects. Then 2,000 rebuilt rows become zero.
- **Data down with `input()`, events up with `output()`, `model()` for real two-way state.** One owner for each value. A component that can be overruled should not keep its own copy.
- **Never change an object you were given.** Read-only types, new objects for changes and frozen defaults make the filter bug impossible.
- Signal queries: **view** is what you wrote, **content** is what your parent wrote.
- `ng-content` is for layout slots and is always created. `ngTemplateOutlet` with a typed context is for later or repeated drawing.

## Check your knowledge

**1. Why should you track list rows by a stable id and not by `$index`?**

<details><summary>Show answer</summary>

With `$index`, state stays with the position. When the list changes, a row's state can end up next to a different item.

</details>

**2. Which way does data travel with `input()` and `output()`?**

<details><summary>Show answer</summary>

`input()` carries data down from parent to child. `output()` sends an event up from child to parent.

</details>

**3. Does `@if` hide content with CSS when the condition is false?**

<details><summary>Show answer</summary>

No. It removes the content from the DOM, and adds it when the condition is true.

</details>

## Next steps

- [Chapter 3 · Directives, pipes and safe DOM work](#ng-directives-pipes)
- [Chapter 5 · Signals, the new reactive core](#ng-signals)

## Sources

- angular.dev, Control flow: https://angular.dev/guide/templates/control-flow
- angular.dev, Binding dynamic text, properties and attributes: https://angular.dev/guide/templates/binding
- angular.dev, Adding event listeners: https://angular.dev/guide/templates/event-listeners
- angular.dev, Variables in templates (`@let` and template reference variables): https://angular.dev/guide/templates/variables
- angular.dev, Two-way binding: https://angular.dev/guide/templates/two-way-binding
- angular.dev, Styling components: https://angular.dev/guide/components/styling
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
- angular.dev, Enter and leave animations: https://angular.dev/guide/animations
- angular.dev, Migrating away from the Animations package: https://angular.dev/guide/animations/migration
