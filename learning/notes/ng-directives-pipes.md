---
title: Chapter 3 · Directives, pipes and safe DOM work
track: Angular
date: 2026-12-01
summary: How a leaky zoom directive, a pipe that ran 40,000 times a minute and one trusted seller description taught QuickCart to write attribute and structural directives, compose behaviour with hostDirectives, keep pipes pure, touch the DOM only through SSR-safe render hooks, and let Angular's sanitiser do its job.
---

## In short

A directive owns **its own host element and nothing else**. A pipe should be **pure**, so Angular can skip it when its inputs haven't changed. You measure and write the DOM only in **render hooks**, through `Renderer2` and the `DOCUMENT` token, so the same code survives server-side rendering. And Angular's sanitiser is a guard you never send home with `bypassSecurityTrustHtml`. Three bugs from QuickCart's fifth month teach all four.

## The crisis

### Month 5, Tuesday: the page that got slower the longer you browsed

The complaint arrives at 09:12 on a Tuesday, in a chat window, in lower case: "your headphones page gets slower the more i look at it. is that a feature." By Thursday it will be the least of QuickCart's problems.

QuickCart is five months old. Shreya Bhat, the UX designer, has just delivered the spring redesign of the product card: **hover to zoom** the photo, a **was/now price** for the Spring Sale, and **richer seller descriptions** on product pages. Yash Saxena built most of it in a week. It ships on Monday.

**09:12, Tuesday.** A shopper's chat message: the "Headphones" page "gets slower the more I look at it". Riya Malhotra opens it (48 product cards) and records sixty seconds of ordinary browsing in Chrome DevTools. The flame chart is a wall of one function:

```text
Function                          Calls     Total
DiscountedPricePipe.transform     40,320  1,896 ms
  Intl.NumberFormat constructor   40,320  1,210 ms
```

Forty thousand price calculations in a minute, for 48 prices that never changed. Every hover takes 300 to 400 ms to respond.

**09:40.** She browses thirty category pages between two heap snapshots. The heap grows from **38 MB to 212 MB**, full of detached product cards. `getEventListeners(window)` in the console reports **1,440 `scroll` listeners**: thirty pages times 48 cards.

**10:05.** She opens Yash's zoom directive:

```ts
// zoom-on-hover.directive.ts — the month-5 version. Do not copy.
@Directive({ selector: '[appZoomOnHover]' })
export class ZoomOnHoverDirective implements OnInit {
  @Input() zoomSrc!: string;

  ngOnInit() {
    const img = document.querySelector('.product-image') as HTMLImageElement;
    img.addEventListener('mousemove', (e) => {
      const lens = document.querySelector('.zoom-lens') as HTMLElement;
      lens.style.backgroundImage = `url(${this.zoomSrc})`;
      lens.style.backgroundPosition = `${e.offsetX}px ${e.offsetY}px`;
    });
    window.addEventListener('scroll', () => {
      document.querySelector('.zoom-lens')?.classList.remove('visible');
    });
  }
}
```

Three bugs in fifteen lines:

1. `document.querySelector('.product-image')` searches the **whole page** and returns the **first** match, so all 48 directives attach to card number one. That explains Shreya's QA ticket, "zoom only works on the first product", closed as "can't reproduce" because Yash tested on a page with one image.
2. The `scroll` listener on `window` is **never removed**. Its closure holds the directive, the directive holds its card, and so every card from every visited page stays in memory.
3. With Zone.js, every `mousemove` and `scroll` listener tells Angular "something may have changed; check everything". That's what keeps running the price pipe.

**11:05.** Riya tries a quick server-side rendering spike, because marketing wants product pages in search results ([Chapter 12](#ng-ssr) does it properly). The server dies on the first request:

```text
ReferenceError: document is not defined
    at ZoomOnHoverDirective.ngOnInit
       (zoom-on-hover.directive.ts:7:17)
```

### Thursday: the description that asked for your password

**14:22.** A ticket from Ishita, one of QuickCart's most loyal customers: "On the 4K TV wall mount page, a box said my session had expired and asked me to sign in again. The font looked wrong so I didn't type anything. Is this you?"

It is not.

**14:40.** Riya opens the page. The seller's description contains a size chart and, near the bottom:

```html
<img src="x" onerror="/* loads a script from an outside domain */">
```

The image fails, `onerror` runs, and a script from an outside server draws a convincing sign-in box that posts whatever you type to that server.

**14:51.** Yash finds the binding. It's his, from month 4:

```ts
// seller-description.ts — the month-4 version. Do not copy.
protected readonly description = computed(() =>
  this.sanitizer.bypassSecurityTrustHtml(this.product().descriptionHtml),
);
```

He explains quietly. Shreya's size-chart tables had coloured cells. With plain `[innerHTML]` the colours vanished and the console said `WARNING: sanitizing HTML stripped some content`. A highly voted forum answer said to use `bypassSecurityTrustHtml`. The colours came back.

**15:03.** Vivek Chauhan clears the description through the API. The seller's account had been taken over with a reused password. The fake box was live for **3 hours and 10 minutes**, and QuickCart's logs show **37 customers** who viewed the page and then had an unusual sign-in. All of them get forced password resets and a personal email.

### The review

Naina Oberoi, the CTO, asks her usual question: "If this had started at 3 a.m., who would have noticed?" Nobody. Ishita noticed at 2 p.m., because of a font.

Riya writes three lines on the whiteboard:

1. **A directive reached outside its own element.**
2. **A pipe ran on every change-detection pass.**
3. **A binding switched off Angular's security.**

Yash looks at the floor. Riya doesn't let him stay there. "Every one of those is the top answer somewhere on the internet. So we're going to learn what's underneath them, and then the next top answer can't fool any of us."

## How it works in plain English

### Three kinds of directive

A **directive** is a class Angular attaches to an element to give it behaviour. Think of it as a **sticker**:

- A **component** is a directive that brings **its own template**, its own furniture. `qc-product-card` is one.
- An **attribute directive** changes how an **existing** element looks or behaves, like a "FRAGILE" sticker changes how everyone handles a box.
- A **structural directive** decides **whether, and how many times**, a piece of template is stamped into the page. It's a stencil, not a sticker.

```mermaid
flowchart LR
  D["Directive<br/>a class Angular attaches to an element"] --> C["Component<br/>brings its own template"]
  D --> A["Attribute directive<br/>changes an existing element"]
  D --> S["Structural directive<br/>stamps or removes a template"]
  C --> C1["qc-product-card<br/>qc-site-header"]
  A --> A1["qcZoomOnHover<br/>qcTooltip"]
  S --> S1["*qcHasPermission<br/>built-in: at-if, at-for"]
```

Where the analogy breaks: you can put any number of stickers on a box, but an element can host only **one component**. It can carry as many attribute directives as you like.

> **Aha!** Since Angular 17 the everyday structural jobs moved into the template language as `@if`, `@for` and `@switch` ([Chapter 2](#ng-templates)). You'll write far fewer structural directives than old tutorials suggest, and far more attribute directives, because they're the cleanest way to share behaviour.

A directive finds its elements with a CSS-like **selector**. `[qcTooltip]` matches any element with that attribute; `img[qcZoomOnHover]` matches only images, which stops someone zooming a `<div>`. The style guide asks you to **prefix** selectors (QuickCart uses `qc`) so they never clash with HTML or library attributes.

> **Boundary check:** a selector is matched **when the template is compiled**, against the markup you wrote. A directive never attaches to HTML inserted at runtime through `[innerHTML]` or a third-party widget, and `[attr.qcTooltip]` doesn't match `[qcTooltip]`: it's a plain attribute binding, not the directive's input.

### Attribute directives: you own your host, and only your host

Here's the rule Yash's directive broke:

> **A directive's world is its host element.** It may listen to its host, change its host's classes, styles and attributes, and measure its host. It never goes looking for other elements.

**The everyday analogy:** a lodger. You may repaint your own room, hang your own pictures and lock your own door. You may not wander the corridor opening other people's doors, which is exactly what `document.querySelector` does.

Angular gives you a declarative way to do all of that: the **`host` property** of `@Directive` (and `@Component`). Read its keys like template syntax, because that's what they are:

| Key | Meaning |
|---|---|
| `class: 'qc-x'` | A static attribute on the host |
| `'[class.qc-active]': 'active()'` | Toggle a class |
| `'[style.transform]': 'transform()'` | Set an inline style |
| `'[attr.aria-describedby]': 'id'` | Set an attribute; `null` removes it |
| `'(pointerenter)': 'onEnter()'` | Listen on the host |
| `'(document:keydown.escape)': 'close()'` | Listen on `window`, `document` or `body` |

Three things make this better than wiring listeners by hand:

1. **Angular removes every host listener on destroy**, global ones included. Yash's 1,440 leaked listeners can't happen.
2. **It works on the server.** Bindings render as plain attributes and classes; listeners attach only in the browser.
3. **Host bindings are change-detected like template bindings.** Read a signal there and the host updates when it changes.

**A real-life example:** the same 30-page browsing session, before and after Riya's rewrite.

| | Month-5 directive | Directive with `host` |
|---|---|---|
| Zoom works on card 37 | No, it zooms card 1 | Yes |
| `scroll` listeners after 30 pages | 1,440 | 0; it has none |
| Detached cards in the heap | Every visited card | None after garbage collection |
| Server render | `ReferenceError` | Renders the `qc-zoomable` class |

> **Boundary check:** "only your host" is a rule about **reaching**, not about reacting. Listening on `document:keydown.escape` is fine: it's declared, owned and removed on destroy. Searching the document for another element is not.

**Edge cases and exceptions:**

- **Global host listeners multiply.** Forty-eight zoomable images means 48 `document` keydown listeners. Each is cheap, but put global listeners on a single parent component when the count can reach thousands.
- **A host binding and a template binding set the same class or style.** The template binding generally wins over a directive's host binding; check the styling-precedence rules before two sources fight over one property.
- **High-frequency host events** (`pointermove`, `scroll`) schedule change detection on every event. Move them into a render hook with `Renderer2.listen`, as `ZoomOnHover` does below.

Inputs work as on components ([Chapter 2](#ng-templates)): `input()`, `input.required()`, an `alias` so the input can share the selector's name, and a `transform` such as `booleanAttribute`, which turns `<img qcZoomDisabled>` (an empty string) into `true`.

### Directive composition with `hostDirectives`

**In plain English:** a component can say "whenever I'm used, also apply these directives to my element". The person using the component gets the extra behaviour without writing anything.

Sooner or later one element needs several behaviours: "track hover and focus", "show a tooltip", "be a button". Older code reached for **inheritance** (`class InfoButton extends TooltipBase`), which breaks the moment you need two parents.

The **directive composition API** lets a component or directive include other directives **on its own host**, as if the user had written them in the template. Think **LEGO**: `Tooltip` is a brick, `InfoButton` snaps it on, and whoever writes `<button qcInfoButton hint="…">` gets a tooltip without knowing it exists.

```ts
@Component({
  selector: 'button[qcInfoButton]',
  hostDirectives: [{ directive: Tooltip, inputs: ['qcTooltip: hint'] }],
  template: `…`,
})
export class InfoButton {}
```

The rules are short:

- Host directives must be **standalone** (the default since v19), and their selectors are ignored.
- Their **inputs and outputs stay private** unless listed. `'qcTooltip: hint'` exposes the tooltip's `qcTooltip` input under the public name `hint`.
- They run **before** the host that includes them: constructors, lifecycle hooks and host bindings.
- The host can `inject()` them, and a host directive can have its own `hostDirectives`. That's how `Tooltip` gets hover and focus tracking from a tiny `FocusHover` brick.

Where the analogy breaks: LEGO bricks are visible on the outside of the model. Host directives aren't: nothing in the template tells a reader that `qcInfoButton` also brings a tooltip, focus tracking and their listeners. Document them on the component.

> **Boundary check:** composition shares **behaviour**, not **markup**. A host directive can't add elements to the template; if the brick needs its own DOM, it's a component, or it appends nodes itself and owns their cleanup, as `Tooltip` does.

> **Watch out!** Every host directive is a real instance on every element that uses the host. Six of them on a cell component in a 2,000-row table means 12,000 extra objects. Compose what every instance needs; let templates add the optional extras.

**Edge cases and exceptions:**

- **The same directive twice on one element**, once through `hostDirectives` and once in the template, is an error. Either compose it or let templates add it, not both.
- **Unexposed inputs are invisible.** `<button qcInfoButton [qcTooltip]="…">` fails to compile, because `InfoButton` exposes the tooltip's input only as `hint`.
- **The list is fixed at compile time.** You can't add a host directive conditionally. For behaviour only some instances need, let templates add the directive instead.

### Structural directives, `TemplateRef` and `ViewContainerRef`

**In plain English:** a structural directive holds a piece of template that isn't on the page yet, and decides when to print copies of it, and how many.

A structural directive gets two things through `inject()`:

- **`TemplateRef`**: the **stencil**, a compiled piece of template that's never shown by itself.
- **`ViewContainerRef`**: the **spot on the page** where stamped copies go. In the DOM it's an invisible comment node.

Stamping is `viewContainer.createEmbeddedView(template, context)`; removing everything is `viewContainer.clear()`. The **context** is an object the stamped copy can read, which is how `@for` hands you `$index`.

**A real-life example:** Gopal signs in to QuickCart Admin. His grants arrive 300 ms after the order page renders.

| Moment | `grant()` | What the directive does |
|---|---|---|
| First render | `null` | Stamps the `askLead` template |
| Grants arrive | `{ refunds:write, maxRefund: 500 }` | Clears, stamps the Refund button once |
| An unrelated signal changes | same `Grant` object | Nothing: the outcome didn't change |
| A support lead revokes the grant | `null` | Clears, stamps `askLead` again |

Re-stamping only when the outcome changes matters: a button stamped on every check would lose focus and any half-typed refund note.

```mermaid
flowchart LR
  T["TemplateRef<br/>the stencil, never shown alone"] --> D["Your directive<br/>decides when and how often"]
  D --> V["ViewContainerRef<br/>anchor comment in the DOM"]
  V --> E1["Embedded view 1<br/>with its context"]
  V --> E2["Embedded view 2<br/>with its context"]
```

By default the template type-checker doesn't know the context's shape, so `let grant` is typed `any`. A **static `ngTemplateContextGuard`** method fixes that. It's a TypeScript type guard the compiler reads; it never runs in the browser. With strict templates on ([Chapter 1](#ng-mental-model)), `grant.maxRefund` is then checked and autocompleted.

> **Boundary check:** a structural directive decides what is **rendered**, not what is **allowed**. Anyone with DevTools can call the refund endpoint directly, which is why the API re-checks every permission ([Chapter 7](#ng-routing) and [Chapter 9](#ng-http)).

### What the `*` really means

The asterisk is **sugar**. This:

```html
<button *qcHasPermission="'refunds:write'; let grant; else askLead">Refund</button>
```

compiles as:

```html
<ng-template [qcHasPermission]="'refunds:write'" let-grant [qcHasPermissionElse]="askLead">
  <button>Refund</button>
</ng-template>
```

The language inside the quotes is **microsyntax**:

| You write | It becomes | Meaning |
|---|---|---|
| the first expression | `[qcHasPermission]="…"` | Binds the input named like the selector |
| `else askLead` | `[qcHasPermissionElse]="askLead"` | `key value` binds the input selector + `Key` |
| `let grant` | `let-grant` | Reads `$implicit` from the context |
| `let i = index` | `let-i="index"` | Reads `context.index` |
| `'x' as grant` | `let-grant="qcHasPermission"` | Reads the context property named like the directive |

That last row is why good directives put the main value in the context **twice**, as `$implicit` and under their own name, so both `let grant` and `as grant` work. And one element can carry only **one** `*`; wrap the other in an `<ng-container>`.

> **Mini-challenge:** Riya writes `*qcHasPermission="'refunds:write' as grant; else askLead"`. What does it desugar to, and why does `grant` still work?

<details><summary>Answer</summary>

`<ng-template [qcHasPermission]="'refunds:write'" let-grant="qcHasPermission" [qcHasPermissionElse]="askLead">`. The `as` form reads the context property named like the directive. It works because `HasPermission` puts the grant in the context twice, as `$implicit` and as `qcHasPermission`. A directive that only set `$implicit` would leave `grant` undefined here.

</details>

### Pipes: pure, impure and the memo on the fridge

A **pipe** transforms a value for display, as in `{{ price | currency: 'EUR' }}`. It's a class with a `transform()` method. The interesting part is **when** Angular calls it.

A **pure** pipe (the default) works like a calculator with a sticky note on the fridge. At each place the pipe is used, Angular writes down the **arguments** it last passed and the **answer** it got. On the next check it compares the new arguments with the note: **values** for primitives, **references** for objects and arrays ("the very same object?", not "the same contents?"). If nothing changed, it reuses the answer and **doesn't call your pipe at all**.

```mermaid
sequenceDiagram
  participant CD as Change detection
  participant Slot as Binding slot memo
  participant Pipe as Pure pipe
  CD->>Slot: product A, promos v1
  Slot->>Pipe: first time, so call transform
  Pipe-->>Slot: 179.10
  CD->>Slot: product A, promos v1 again
  Slot-->>CD: same references, reuse 179.10
  CD->>Slot: product A, promos v2
  Slot->>Pipe: promos changed, call transform
  Pipe-->>Slot: 159.20
```

Where the analogy breaks: there isn't one fridge. Every place a pipe appears in a template, and every row of a `@for`, gets its **own** note. Forty-eight cards means 48 notes, and the same arguments at two call sites are computed twice.

An **impure** pipe (`pure: false`) has no sticky note. Angular calls it **every time it checks that view**. That's the 40,000. In month 5 the storefront ran on Zone.js with the old check-everything default ([Chapter 11](#ng-change-detection) tells that story), so every DOM event with a listener triggered a check of the whole tree ([Zone.js: a doorbell wired to every door](#ng-change-detection/h-zone-js-a-doorbell-wired-to-every-door)). Yash's mouse and scroll listeners kept that going at about **14 passes a second**:

> 48 prices × 14 passes a second × 60 seconds = **40,320 calls a minute**

Each call built a new `Intl.NumberFormat` and scanned 300 promotion rules: **1.9 seconds of main-thread work a minute** to produce the same 48 strings.

So why was it impure? Because of a **mutation**. The promotion service added rules with `this.rules.push(rule)`: same array, new contents. The pure pipe saw the same reference and kept the old price. Yash set `pure: false` and the price updated, in the way that removing the smoke alarm fixes the beeping.

> **Aha!** When a pure pipe shows a stale value, the bug is almost never the pipe. Someone **mutated** an object instead of replacing it. Replace it (`signal.update(list => [...list, rule])`) and the pure pipe updates by itself.

Impure is right only when the output depends on something **outside the arguments** that Angular can't see. The built-in `async` pipe is impure because it watches an Observable; `json`, `keyvalue` and `slice` are impure so they notice changes inside objects. In your own pipes, pass the hidden dependency in as an argument instead. The relative-time pipe below does exactly that with a clock.

> **Boundary check:** a pure pipe remembers **one** previous call per call site, not a cache of every answer. Flip between two arguments and it recomputes every time. And "pure" is a promise **you** make: if `transform` reads anything other than its arguments, Angular will happily show a stale answer.

**Edge cases and exceptions:**

- **A method call as an argument.** `product | discountedPrice: activePromos()` where `activePromos()` builds a new `Map` on each call defeats the memo: a new reference on every check. Pass a signal's value, which keeps its reference until it really changes.
- **Hidden injected state.** A pure translation pipe that reads the current language from a service won't re-run when the language changes. Pass the language in as an argument.
- **Setup per instance.** Each use of a pipe gets its own instance, per row. Heavy setup in the constructor, like building an `Intl` formatter, runs 48 times on a 48-card page; share formatters through a cache.

> **Try this yourself:** Put `console.count('pipe')` in a pure pipe, load the page and wiggle the mouse. Then set `pure: false` and repeat. The difference is what you'd pay in production.

### Built-in pipes worth knowing, and locale

Angular's pipes live in `@angular/common`; import each into the component that uses it.

| Pipe | What it does | Pure? |
|---|---|---|
| `async` | Subscribes to an Observable or Promise, shows the latest value, unsubscribes on destroy | No |
| `date` | Dates: `'mediumDate'`, `'shortTime'` or a pattern like `'d MMM y'` | Yes |
| `currency` | Money with a currency code, display style and digits | Yes |
| `number` | Numbers with digit rules like `'1.0-2'` | Yes |
| `percent` | `0.15` as `15%` | Yes |
| `keyvalue` | An object or Map as a sorted `{ key, value }` list for `@for` | No |
| `json` | Pretty-prints an object; for debugging only | No |
| `slice` | Part of an array or string | No |
| `i18nPlural` | A phrase by count: "No reviews", "One review", "12 reviews" | Yes |

```html
<p>{{ order.placedAt | date: 'd MMM y, HH:mm' }}</p>
<p>{{ rating | number: '1.1-1' }} stars · {{ reviewCount | i18nPlural: reviewPlural }}</p>
```

```ts
protected readonly reviewPlural: Record<string, string> = {
  '=0': 'No reviews yet',
  '=1': 'One review',
  other: '# reviews', // # becomes the number
};
```

These pipes are **locale-aware**. They use the app's `LOCALE_ID` (default `en-US`); for other locales you register the data once (`registerLocaleData(localeDe)` from `@angular/common/locales/de`) and set `LOCALE_ID` or pass a locale argument. The `currency` pipe's default code comes from the `DEFAULT_CURRENCY_CODE` token (`USD` unless you change it), and `DATE_PIPE_DEFAULT_OPTIONS` sets the date pipe's default time zone and format. [Chapter 4](#ng-di) sets these tokens per region; [Chapter 13](#ng-a11y-i18n) covers locales for the EU launch.

> **Boundary check:** built-in pipes format; they don't convert. `currency: 'USD'` puts a dollar sign on a euro amount without changing the number. The amount and its currency must travel together from the API, as `{ amountMinor, currency }` does in this track.

**A real-life example:** one price, three locales (output shown as the `currency` pipe renders it).

| `LOCALE_ID` | `{{ 1299 \| currency: 'EUR' }}` |
|---|---|
| `en-IE` | €1,299.00 |
| `de-DE` | 1.299,00 € |
| `fr-FR` | 1 299,00 € (the space is a narrow no-break space) |

Same number, same pipe, three answers. That's why prices travel as numbers and only become strings at the last moment, in the template.

**Edge cases and exceptions:**

- **Time zones on the server.** The `date` pipe defaults to the runtime's local zone. The browser and an SSR server in UTC can render "23:30" and "00:30" for the same order, and hydration shows one, then the other. Set a time zone with `DATE_PIPE_DEFAULT_OPTIONS`, or pass one explicitly.
- **Missing locale data.** Setting `LOCALE_ID` to `de` without registering its data throws a "missing locale data" error at runtime. Register it in the same place you set the token.
- **Currency digits.** The `currency` pipe uses each currency's standard digits, so JPY shows none. Don't force `'1.2-2'` on every currency.

### Pipe or `computed()`?

[Chapter 5](#ng-signals) introduces `computed()`, a signal derived from other signals and cached until one of them changes. Both are memoised derivations. So which one?

| | Pure pipe | `computed()` |
|---|---|---|
| Remembers by | Arguments at that spot in the template | The signals it read |
| Lives in | The template | The class: component, service, store |
| Best for | **Display formatting** reused in many templates | **State** that logic also needs |
| Other code can read it? | No | Yes |

> **Rule of thumb:** if the value is only for showing and the same transform appears in many templates, make it a pipe. If code also needs it (to disable a button, sort a list, count something), make it a `computed()`.

> **Boundary check:** a `computed()` lives in a class instance, so it's shared only by templates that can see that instance. A pipe is reusable across any template that imports it. If two unrelated components need the same derived **state**, put the `computed()` in a service, not in both components.

"Placed 3 minutes ago" is display: a pipe. "This order is late" is state, because the row turns red *and* a dashboard counts late orders: a `computed()`.

### Touching the DOM safely

**The everyday analogy:** renting a flat. You may hang pictures with the landlord's hooks (bindings and `Renderer2`), and you may measure the rooms (reads in a render hook). You may not knock through a wall because it's quicker (`nativeElement.innerHTML = …`), and you certainly don't do it during the viewing, when nobody lives there yet (on the server).

Most DOM changes should be **bindings**: `[class.x]`, `[style.y]`, `[attr.z]`, `@if`. Some jobs genuinely need the real element: measuring, focusing, handing it to a chart library. Angular gives you four tools:

1. **`ElementRef`**: a wrapper whose `nativeElement` is your host. The docs call direct DOM access a **last resort**: it couples you to the browser and invites XSS once people start setting `innerHTML` by hand. Reading your host's size is fine; writing through it is where trouble starts.
2. **`Renderer2`**: Angular's DOM API: `setStyle`, `addClass`, `setAttribute`, `setProperty`, `createElement`, `appendChild`, and `listen`, which returns a function that removes the listener. It goes through Angular's renderer, so it works with the server renderer and keeps writes auditable.
3. **The `DOCUMENT` token**: inject the document instead of using the global. The server gets a server-side document; tests can swap it.
4. **`PLATFORM_ID` with `isPlatformBrowser()`**: skip browser-only work on the server.

Why does direct DOM access break **server-side rendering (SSR)**? On the server your app runs in Node.js: no `window`, no global `document`, no layout engine. So:

- **Globals throw.** `document.querySelector` gives `ReferenceError: document is not defined`, which killed Riya's spike.
- **Layout doesn't exist.** `getBoundingClientRect()` has nothing to measure.
- **Nothing ends.** A `setInterval` or global listener started on the server keeps working for nobody, on every request.

```mermaid
flowchart TB
  Q["Do I need the real element?"] --> B["No: use a binding<br/>class, style, attr, at-if"]
  Q --> Y["Yes"]
  Y --> M["To measure, focus or start<br/>a third-party widget"]
  Y --> W["To write styles or nodes"]
  M --> H["Inside afterNextRender<br/>or afterEveryRender"]
  W --> R["Through Renderer2<br/>and the DOCUMENT token"]
  H --> C["Register cleanup<br/>with DestroyRef"]
  R --> C
```

**Edge cases and exceptions:**

- **A third-party library that touches `window` when it's imported** breaks SSR even if you never call it. Load it with a dynamic `import()` inside `afterNextRender`, so the server never evaluates it.
- **`ElementRef` on the server** is a node in a server-side DOM with no layout. Reading `clientWidth` there returns zero, which is worse than an error because nothing complains.
- **`Renderer2.setProperty(el, 'innerHTML', html)`** is not sanitised. Going through the renderer keeps you SSR-safe; it doesn't make HTML safe.

### Render hooks: `afterNextRender` and `afterEveryRender`

When is it safe to measure? After Angular has rendered, and only in a browser. That's what **render hooks** are:

- `afterNextRender(fn)` runs **once** after the next render: measure, focus, start a widget.
- `afterEveryRender(fn)` runs after **every** render; use it rarely. (It was called `afterRender` before v20.)
- Neither runs on the **server**, so browser APIs are safe inside.
- Both are called in an **injection context**, such as a constructor ([Chapter 4](#ng-di) explains the term), and are torn down with the component or directive that registered them.

The clever part is **phases**. Browsers read layout fast and write styles fast, but **alternating is slow**: write a style, then read a size, and the browser must recalculate layout right then. Do that across 48 cards and you get **layout thrashing**. Think of a kitchen before service: first **everyone checks** the fridge, then **everyone cooks**; nobody opens the fridge mid-plating. Angular runs each phase for all components together:

| Phase | Do | Don't |
|---|---|---|
| `earlyRead` | Read layout before anyone writes | Write |
| `write` | Write styles, attributes, nodes | Read layout |
| `mixedReadWrite` | The default for a plain function; both, if you must | Use it when you can split the work |
| `read` | Read layout after all writes | Write |

```mermaid
flowchart LR
  CD["Angular updates<br/>the DOM"] --> ER["earlyRead<br/>all components measure"]
  ER --> W["write<br/>all components write"]
  W --> MRW["mixedReadWrite<br/>default, use sparingly"]
  MRW --> R["read<br/>measure the result"]
  R --> P["Browser paints<br/>once"]
```

**A real-life example:** the category page equalises card heights. Each of 48 cards reads its height, then writes a CSS variable. Written as one `mixedReadWrite` callback per card, card 2's read comes after card 1's write, so the browser recalculates layout 48 times in one frame. Split into `earlyRead` and `write`, all 48 reads happen first and all 48 writes after: one layout. On a mid-range phone that can be the difference between a smooth scroll and a visible stutter (the exact cost depends on the page; measure it in the Performance panel).

Each phase receives the previous phase's return value, so a measurement flows straight into the write. **`afterRenderEffect()`** combines a render hook with a signal effect: it re-runs its phases after a render whenever a signal it read has changed. The tooltip below uses it to position itself only while open.

**Cleanup** goes through `DestroyRef.onDestroy(() => …)`: observers, global listeners, nodes appended to `<body>`, widget instances. If Angular didn't create it, Angular won't destroy it.

> **Boundary check:** render hooks run after Angular renders, and in a zoneless app Angular renders only when something tells it to. If nothing changes, `afterEveryRender` doesn't run, so it's not a timer. And a hook inside a component that hasn't rendered yet, such as one inside a `@defer` block still waiting, doesn't run at all.

> **Mini-challenge:** Yash's first tooltip measures its host in the `write` phase and sets the bubble's position in the `read` phase. It works. What's wrong, and when would you notice?

<details><summary>Answer</summary>

The phases are swapped. Reading layout in `write` happens after other components have written styles, which forces a synchronous layout; writing in `read` dirties layout again after everyone measured, so the next component's read is stale or forces another layout. With one tooltip you'd never notice. With dozens of components doing the same in one frame, you get layout thrashing: janky hovers on budget phones. Measure in `earlyRead`, write in `write`.

</details>

> **Legacy vs modern:** older code measured in `ngAfterViewInit`, often inside `setTimeout` "to wait for the DOM", and cleaned up in `ngOnDestroy`. `ngAfterViewInit` runs on the server too, the `setTimeout` is a guess, and nothing batches reads and writes across components. Render hooks fix all three.

### Sanitisation: the bouncer at the door

Thursday's attack is **cross-site scripting (XSS)**: getting your script to run inside someone else's site, where it can read the page, act as the signed-in user, or draw fake forms.

Angular's defence starts with one default: **every bound value is untrusted**.

- **Interpolation escapes.** `{{ product.name }}` containing `<b>Sale</b>` shows those literal characters. Text never becomes HTML.
- **Bindings into dangerous properties are sanitised** first.

Angular sorts dangerous bindings into four **security contexts**:

| Context | Used when | What Angular does |
|---|---|---|
| **HTML** | Binding to `innerHTML` | Sanitises: keeps safe tags, strips scripts, `on…` handler attributes, dangerous URLs and `style` attributes |
| **Style** | Binding CSS into `style` | Its own context |
| **URL** | `href` on a link, `src` on an image | Sanitises: a `javascript:` URL gets an `unsafe:` prefix so it can't run |
| **Resource URL** | A URL loaded and **run as code**, like `src` on `<script>` or `<iframe>` | Can't be sanitised, so untrusted values are **refused** with an error |

```mermaid
flowchart TB
  V["Seller description<br/>untrusted string"] --> B["Bound with innerHTML"]
  B --> S["Angular HTML sanitiser"]
  S --> K["Keeps p, ul, li, strong,<br/>table and other safe tags"]
  S --> X["Strips script tags, onerror<br/>and other handlers, javascript: URLs,<br/>style attributes"]
  X --> WARN["Dev-mode warning:<br/>sanitizing HTML stripped some content"]
  K --> SAFE["Safe HTML in the page"]
  BY["bypassSecurityTrustHtml"] -.->|"skips the sanitiser"| DOM["Raw HTML in the page<br/>onerror runs"]
```

The warning Yash saw wasn't a bug. It was the bouncer **doing its job**; the coloured cells were collateral damage, because the sanitiser strips `style` attributes along with everything dangerous.

Where the analogy breaks: a bouncer only checks people who come through **his** door. Angular's sanitiser checks Angular's bindings. HTML written through `nativeElement.innerHTML`, `Renderer2.setProperty`, or a third-party library that sets `innerHTML` itself walks in through the side entrance.

> **Aha!** A `<script>` tag inserted through `innerHTML` **never runs**; the HTML spec says so, and that fact lulls people. But `<img src="x" onerror="…">` runs its handler the moment the image fails to load. That was the wall-mount payload.

`DomSanitizer` has five methods that **switch the bouncer off** for one value: `bypassSecurityTrustHtml`, `…Style`, `…Script`, `…Url` and `…ResourceUrl`. Each returns a wrapper meaning "I, the developer, have personally checked this". Angular believes you. The names are long and scary on purpose. Legitimate uses exist (an embed URL **you** built from an allowlisted video ID), but a string a seller, customer, URL or editable API field can influence is **never** one of them. Wrapping the call in a `| trustHtml` pipe doesn't make it safe; it makes the bypass easier to use everywhere.

**Edge cases and exceptions:**

- **Video embeds.** Binding a seller's video URL to `<iframe [src]>` throws, because it's a resource URL. The right fix is to accept only a video **ID**, check it against a pattern, build the URL yourself from a fixed host, and only then mark that string as trusted.
- **Markdown descriptions.** A Markdown library turns text into HTML. Bind its output with plain `[innerHTML]` so Angular's sanitiser still runs; never bypass because "the library already escaped it".
- **Server-rendered pages** are sanitised on the server too, so a payload stripped there never reaches the browser's HTML.

> **Boundary check:** the sanitiser protects **the page**, not your data. The malicious description still sat in the database, and could reach an email template, a mobile app or a CSV export that has no Angular sanitiser at all. Validate and clean on the server as well; the server side is covered in [Security & Identity · OWASP Top 10 for web and APIs — Cross-site scripting](#sec-owasp-web-api/h-5-cross-site-scripting-when-a-note-becomes-a-program).

Sanitisation is the first line of defence. [Chapter 9](#ng-http) adds two more: a **Content Security Policy** (the browser refuses scripts from domains you didn't list) and **Trusted Types** (the browser refuses raw strings in dangerous sinks like `innerHTML`). With those in place, even this bypass would have been stopped by the browser.

> **Mini-challenge:** A seller's "website" field is bound as `<a [href]="seller.website">Visit store</a>`, and a seller enters `javascript:alert(document.cookie)`. What ends up in the DOM, and what happens on click?

<details><summary>Answer</summary>

The URL sanitiser rewrites it to `unsafe:javascript:alert(document.cookie)` and logs a dev-mode warning. The browser doesn't know an `unsafe:` scheme, so the click does nothing and no script runs. You should still validate on the API (only `https:` URLs) so the value never reaches a template.

</details>

> **Mini-challenge:** choose the tool for each job on the product page: (a) highlight the search term inside a product name, (b) move focus to the first invalid field after a failed submit, (c) show "Only 3 left" when stock is under 5, (d) show weights in kilograms or pounds by region.

<details><summary>Answer</summary>

(a) A pure pipe that returns **segments** (`{ text, match }[]`) rendered with `@for` and `<mark>`, not an HTML string bound with `[innerHTML]`; that keeps the product name text, never markup. (b) A render hook (`afterNextRender` with an `injector`) after the error summary renders, then `focus()`. (c) `@if (stock() < 5)`: a plain template condition, no directive. (d) A pure pipe with the unit system passed in as an argument (or read from the region token and passed in), because it's display formatting reused in many templates.

</details>

## Modern vs legacy, and the trade-offs

### Side by side

| Job | Legacy Angular | Modern Angular |
|---|---|---|
| Listen on the host | `@HostListener('mouseenter')` | `host: { '(mouseenter)': 'onEnter()' }` |
| Bind to the host | `@HostBinding('class.active')` | `host: { '[class.active]': 'active()' }` |
| Inputs | `@Input() zoom = 2` | `readonly zoom = input(2)` |
| Share behaviour | Base classes, mixins | `hostDirectives` |
| Conditional DOM | `*ngIf`, `*ngFor` (deprecated since v20) | `@if`, `@for`; custom structural directives for domain rules |
| Typed template context | None, variables are `any` | `static ngTemplateContextGuard` |
| Measure after render | `ngAfterViewInit` plus `setTimeout` | `afterNextRender` with phases |
| Clean up | `ngOnDestroy` plus a `Subject` | `DestroyRef.onDestroy`; host listeners clean themselves up |
| Find an element | `document.querySelector` | Bindings, `viewChild()`, `ElementRef` of your own host |
| Classes and styles | `NgClass`, `NgStyle` | `[class.x]` and `[style.y]` bindings, which the style guide prefers |
| Rich text | `bypassSecurityTrustHtml` "to make it work" | Structured content, or `[innerHTML]` with the sanitiser on |

### Why, when, pros and cons

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Attribute directive with `host` | Reusable behaviour with no DOM queries | Zoom, tooltips, autofocus, click-outside, copy-to-clipboard | It needs its own markup (make a component), or a class binding would do | SSR-safe, auto cleanup, tiny to test | Host listeners on `pointermove` or `scroll` schedule change detection per event |
| `hostDirectives` | Combine behaviours without inheritance | Design-system building blocks | Optional behaviour only some instances need | Explicit public API, reusable bricks | Hidden per-instance cost; behaviour less visible in templates |
| Custom structural directive | Domain rules decide if a template exists | Permissions, feature flags, custom repeaters | Plain if/for (use `@if`, `@for`); never as security | Reads like the domain, typed context | One `*` per element; microsyntax is unfamiliar |
| Pure pipe | Memoised display formatting | Money, dates, units, relative time | State logic needs (`computed()`); heavy work on big lists | Cached per call site, trivial to test | Reference checks hide mutations |
| Impure pipe | Output depends on hidden state | Almost never in app code | Anything you could pass as an argument | Always fresh | Runs on every check of its view |
| Render hooks and `Renderer2` | Browser-only DOM work, batched | Measuring, focus, widgets, observers | Computing state, or anything a binding can do | SSR-safe, no thrashing | What you create still needs cleanup |
| Sanitiser | XSS stays one of the most common web flaws | Always | The bypass, for anything users influence | On by default, contextual | Strips what designers want, tempting bypasses |

### How other frameworks compare

| | Angular | React | Vue | Svelte |
|---|---|---|---|---|
| Reusable DOM behaviour | Attribute directives | Hooks plus refs | Custom directives | Actions (`use:`) |
| Measure after render | `afterNextRender` phases | `useLayoutEffect` | `onMounted`, `nextTick` | `onMount`, `tick` |
| Display transforms | Pipes | Functions plus `useMemo` | Functions or computed (Vue 3 removed filters) | Functions |
| Raw HTML | `[innerHTML]`, **sanitised** | `dangerouslySetInnerHTML`, **not sanitised** | `v-html`, **not sanitised** | `{@html}`, **not sanitised** |

All four escape text by default, but only Angular sanitises its raw-HTML binding for you. Bypassing it throws away a real advantage.

### How to choose

> Use a **binding** if you can. If not, an **attribute directive** with `host`; a **component** if you need markup; `@if`, or a **structural directive** when the rule is domain logic. Format with **pure pipes**, derive state with **`computed()`**. Touch the DOM only in **render hooks**, through **`Renderer2`** and **`DOCUMENT`**. Never ask the sanitiser to look away.

The same rule as a decision tree:

```mermaid
flowchart TB
  start{"What does the job need?"}
  start -->|"change how an element<br/>looks or behaves"| b{"Can a binding do it?"}
  b -->|"yes"| bind["A binding<br/>class, style, attr"]
  b -->|"no"| m{"Does it need<br/>its own markup?"}
  m -->|"yes"| comp["A component"]
  m -->|"no"| s{"Does it decide whether<br/>a template is stamped?"}
  s -->|"yes"| sd["at-if, or a structural directive<br/>when the rule is domain logic"]
  s -->|"no"| ad["An attribute directive<br/>with host"]
  start -->|"show a value"| f{"Does other code<br/>need the value too?"}
  f -->|"yes"| cmp["computed"]
  f -->|"no, display only"| pp["A pure pipe"]
  start -->|"touch the real DOM"| rh["Render hooks, Renderer2<br/>and the DOCUMENT token"]
```

## The production code

All code targets Angular 22 with strict TypeScript and strict templates. File names follow the CLI's v20+ convention (`zoom-on-hover.ts`, `discounted-price-pipe.ts`); older projects use `zoom-on-hover.directive.ts` and `discounted-price.pipe.ts`. The storefront is zoneless (the default for new apps since v21), so signals, not Zone.js, update the screen. `DOCUMENT` is imported from `@angular/core`; older code imports it from `@angular/common`, so check the docs for your version.

### 1. ZoomOnHover: no leaks, SSR-safe, cheap on mouse move

**`src/app/catalog/zoom-on-hover.ts`**

```ts
import {
  DestroyRef,
  Directive,
  ElementRef,
  Renderer2,
  RendererStyleFlags2,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

/** Accepts `<img qcZoomOnHover>` (empty string) or `[qcZoomOnHover]="2.5"`. */
function toZoomScale(value: number | string | undefined): number {
  const scale = Number(value);
  return Number.isFinite(scale) && scale > 1 ? Math.min(scale, 4) : 2;
}

@Directive({
  selector: 'img[qcZoomOnHover]',
  host: {
    class: 'qc-zoomable',
    '[class.qc-zooming]': 'zooming()',
    '[style.transform]': 'transform()',
    '(pointerenter)': 'onEnter()',
    '(pointerleave)': 'onLeave()',
    '(document:keydown.escape)': 'onLeave()',
  },
})
export class ZoomOnHover {
  readonly scale = input(2, { alias: 'qcZoomOnHover', transform: toZoomScale });
  readonly disabled = input(false, { alias: 'qcZoomDisabled', transform: booleanAttribute });

  protected readonly zooming = signal(false);
  protected readonly transform = computed(() =>
    this.zooming() ? `scale(${this.scale()})` : null,
  );

  private readonly host = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Browser only. pointermove fires up to 60 times a second and only moves the
    // zoom origin, so it's a plain DOM listener: zoneless, it doesn't schedule
    // change detection. (On Zone.js, wrap it in NgZone.runOutsideAngular.)
    afterNextRender(() => {
      const img = this.host.nativeElement;
      const stop = this.renderer.listen(img, 'pointermove', (event: PointerEvent) => {
        if (!this.zooming() || img.clientWidth === 0) {
          return;
        }
        const x = (event.offsetX / img.clientWidth) * 100;
        const y = (event.offsetY / img.clientHeight) * 100;
        this.renderer.setStyle(
          img,
          'transform-origin',
          `${x.toFixed(1)}% ${y.toFixed(1)}%`,
          RendererStyleFlags2.DashCase,
        );
      });
      this.destroyRef.onDestroy(stop);
    });
  }

  protected onEnter(): void {
    this.zooming.set(!this.disabled());
  }

  protected onLeave(): void {
    this.zooming.set(false);
  }
}
```

**`src/styles/_zoom.scss`**

```scss
.qc-zoomable {
  transition: transform 150ms ease-out;
  cursor: zoom-in;
}

// Shreya's rule: motion is opt-out for people who ask their OS for less of it.
@media (prefers-reduced-motion: reduce) {
  .qc-zoomable {
    transition: none;
  }
}
```

Usage in `product-card.html`, inside a wrapper with `overflow: hidden`:

```html
<img
  [src]="product().imageUrl"
  [alt]="product().name"
  width="320"
  height="320"
  [qcZoomOnHover]="2.5"
  [qcZoomDisabled]="product().isPlaceholderImage"
/>
```

The directive touches **only its host**, every listener is a host listener or registered with `DestroyRef`, nothing runs on the server, and moving the mouse no longer triggers change detection.

> **Boundary check:** the zoom changes only a CSS `transform`, so the layout around the card never moves. If a design asked the zoom to resize the card itself, every `pointermove` would trigger layout for the whole grid, and no directive pattern would save you; change the design.

### 2. HasPermission: a typed structural directive for QuickCart Admin

**`src/app/auth/permission-service.ts`**

```ts
import { Injectable, signal } from '@angular/core';

export type Permission = 'orders:read' | 'refunds:write' | 'products:edit' | 'sellers:approve';

export interface Grant {
  readonly permission: Permission;
  /** Largest refund this person may issue, in the store currency; null means no limit. */
  readonly maxRefund: number | null;
}

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly grants = signal<ReadonlyMap<Permission, Grant>>(new Map());

  /** Called after sign-in with the grants the API returns. */
  setGrants(list: readonly Grant[]): void {
    this.grants.set(new Map(list.map((grant) => [grant.permission, grant])));
  }

  /** Reads a signal, so callers inside computed() stay up to date. */
  grantFor(permission: Permission): Grant | null {
    return this.grants().get(permission) ?? null;
  }
}
```

**`src/app/auth/has-permission.ts`**

```ts
import {
  Directive,
  TemplateRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Grant, Permission, PermissionService } from './permission-service';

export interface HasPermissionContext {
  /** `let grant` */
  readonly $implicit: Grant;
  /** `'refunds:write' as grant` */
  readonly qcHasPermission: Grant;
}

@Directive({ selector: '[qcHasPermission]' })
export class HasPermission {
  readonly qcHasPermission = input.required<Permission>();
  readonly qcHasPermissionElse = input<TemplateRef<unknown> | null>(null);

  private readonly permissions = inject(PermissionService);
  private readonly template = inject<TemplateRef<HasPermissionContext>>(TemplateRef);
  private readonly viewContainer = inject(ViewContainerRef);

  private readonly grant = computed(() => this.permissions.grantFor(this.qcHasPermission()));

  private renderedGrant: Grant | null = null;
  private renderedElse: TemplateRef<unknown> | null = null;

  /** Read by the template type-checker only. */
  static ngTemplateContextGuard(
    _directive: HasPermission,
    context: unknown,
  ): context is HasPermissionContext {
    return true;
  }

  constructor() {
    // An effect syncs signal state into a non-signal API (the ViewContainerRef).
    // It re-renders only when the outcome changes, so a shown view keeps its state.
    effect(() => {
      const grant = this.grant();
      const elseTemplate = this.qcHasPermissionElse();
      if (grant === this.renderedGrant && elseTemplate === this.renderedElse) {
        return;
      }

      this.viewContainer.clear();
      if (grant) {
        this.viewContainer.createEmbeddedView(this.template, {
          $implicit: grant,
          qcHasPermission: grant,
        });
      } else if (elseTemplate) {
        this.viewContainer.createEmbeddedView(elseTemplate);
      }

      this.renderedGrant = grant;
      this.renderedElse = elseTemplate;
    });
  }
}
```

**`src/app/admin/orders/order-actions.html`**

```html
<button
  type="button"
  class="qc-button qc-button-danger"
  *qcHasPermission="'refunds:write'; let grant; else askLead"
  (click)="refund.emit()"
>
  Issue refund
  @if (grant.maxRefund !== null) {
    <span class="qc-limit">up to {{ grant.maxRefund | currency: 'EUR' }}</span>
  }
</button>

<ng-template #askLead>
  <p class="qc-muted">Refunds need a support lead. Use "Escalate" instead.</p>
</ng-template>
```

`grant` is typed `Grant`, so a typo fails the build. And Pallavi Shah's standing rule still holds: **the API checks the permission again**. This directive is UX, not a lock ([Chapter 7](#ng-routing) covers guards, [Chapter 9](#ng-http) the API side).

### 3. Tooltip, built from bricks with `hostDirectives`

Here's how the three bricks below snap together:

```mermaid
classDiagram
  direction TB
  class InfoButton {
    +topic input, the accessible name
  }
  class Tooltip {
    +qcTooltip input, the hint text
    -bubble span appended to body
    afterRenderEffect positions it
  }
  class FocusHover {
    +active computed
    -hovered signal
    -focused signal
    dismissed signal, set by Escape
  }
  InfoButton *-- Tooltip : hostDirectives, qcTooltip exposed as hint
  Tooltip *-- FocusHover : hostDirectives
  Tooltip ..> FocusHover : injects it and reads active
```

**`src/app/ui/focus-hover.ts`**

```ts
import { Directive, computed, signal } from '@angular/core';

/** "Pointer is over me or focus is inside me", dismissible with Escape. */
@Directive({
  selector: '[qcFocusHover]',
  host: {
    '(pointerenter)': 'onPointer(true)',
    '(pointerleave)': 'onPointer(false)',
    '(focusin)': 'onFocus(true)',
    '(focusout)': 'onFocus(false)',
    '(keydown.escape)': 'dismissed.set(true)',
  },
})
export class FocusHover {
  private readonly hovered = signal(false);
  private readonly focused = signal(false);
  protected readonly dismissed = signal(false);

  readonly active = computed(() => !this.dismissed() && (this.hovered() || this.focused()));

  protected onPointer(inside: boolean): void {
    this.hovered.set(inside);
    if (!inside) {
      this.dismissed.set(false);
    }
  }

  protected onFocus(inside: boolean): void {
    this.focused.set(inside);
    if (!inside) {
      this.dismissed.set(false);
    }
  }
}
```

**`src/app/ui/tooltip.ts`**

```ts
import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ElementRef,
  Renderer2,
  afterRenderEffect,
  inject,
  input,
} from '@angular/core';
import { FocusHover } from './focus-hover';

let nextTooltipId = 0;

@Directive({
  selector: '[qcTooltip]',
  hostDirectives: [FocusHover],
  host: { '[attr.aria-describedby]': 'tooltipId' },
})
export class Tooltip {
  readonly qcTooltip = input.required<string>();

  protected readonly tooltipId = `qc-tooltip-${nextTooltipId++}`;

  private readonly focusHover = inject(FocusHover);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly document = inject(DOCUMENT);
  private bubble: HTMLElement | null = null;

  constructor() {
    // Browser only. Re-runs after a render when active() or the text changes.
    afterRenderEffect({
      earlyRead: () =>
        this.focusHover.active() ? this.host.nativeElement.getBoundingClientRect() : null,
      write: (rect) => {
        const box = rect();
        const bubble = this.ensureBubble();
        // textContent, never innerHTML: tooltip text is data, not markup.
        this.renderer.setProperty(bubble, 'textContent', this.qcTooltip());
        this.renderer.setProperty(bubble, 'hidden', box === null);
        if (box) {
          this.renderer.setStyle(bubble, 'top', `${box.bottom + 8}px`);
          this.renderer.setStyle(bubble, 'left', `${box.left + box.width / 2}px`);
        }
      },
    });

    // Angular didn't create the bubble, so Angular won't remove it. We do.
    inject(DestroyRef).onDestroy(() => {
      if (this.bubble) {
        this.renderer.removeChild(this.document.body, this.bubble);
        this.bubble = null;
      }
    });
  }

  private ensureBubble(): HTMLElement {
    if (!this.bubble) {
      const bubble: HTMLElement = this.renderer.createElement('span');
      this.renderer.setAttribute(bubble, 'id', this.tooltipId);
      this.renderer.setAttribute(bubble, 'role', 'tooltip');
      this.renderer.addClass(bubble, 'qc-tooltip'); // global CSS: position fixed, translateX(-50%)
      this.renderer.setProperty(bubble, 'hidden', true);
      this.renderer.appendChild(this.document.body, bubble);
      this.bubble = bubble;
    }
    return this.bubble;
  }
}
```

**`src/app/ui/info-button.ts`**

```ts
import { Component, input } from '@angular/core';
import { Tooltip } from './tooltip';

@Component({
  selector: 'button[qcInfoButton]',
  hostDirectives: [{ directive: Tooltip, inputs: ['qcTooltip: hint'] }],
  host: {
    type: 'button',
    class: 'qc-info-button',
    '[attr.aria-label]': 'topic()',
  },
  template: `
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" />
      <path d="M8 7v4M8 5h.01" stroke="currentColor" stroke-linecap="round" />
    </svg>
  `,
})
export class InfoButton {
  /** The accessible name, e.g. "About delivery estimates". */
  readonly topic = input.required<string>();
}
```

Usage on the product page:

```html
<p class="qc-delivery">
  Arrives Thursday
  <button
    qcInfoButton
    topic="About delivery estimates"
    hint="Based on stock in your nearest warehouse and the courier's last 30 days."
  ></button>
</p>
```

A screen reader announces the name ("About delivery estimates") and then the description (the hint). Keyboard users get the tooltip on focus and dismiss it with Escape, as WCAG's "content on hover or focus" rule asks. The `.qc-tooltip` CSS goes in the **global** stylesheet, because the bubble lives under `<body>`, outside any component's encapsulated styles. This version positions once when it opens; for edge flipping and scroll tracking, Shreya's design system uses the CDK Overlay ([Chapter 13](#ng-a11y-i18n)).

### 4. DiscountedPrice: a pure pipe with immutable inputs

**`src/app/pricing/promo-store.ts`**

```ts
import { Injectable, signal } from '@angular/core';

export interface Promo {
  readonly id: string;
  readonly categoryId: string;
  readonly percentOff: number;
}

/** Promotions by category. Always replaced, never mutated. */
export type PromoIndex = ReadonlyMap<string, Promo>;

@Injectable({ providedIn: 'root' })
export class PromoStore {
  private readonly promos = signal<PromoIndex>(new Map());
  readonly index = this.promos.asReadonly();

  replaceAll(list: readonly Promo[]): void {
    // A NEW Map, so every pure pipe that receives it sees a new reference.
    this.promos.set(new Map(list.map((promo) => [promo.categoryId, promo])));
  }
}
```

**`src/app/pricing/discounted-price-pipe.ts`**

```ts
import { Pipe, PipeTransform } from '@angular/core';
import { PromoIndex } from './promo-store';

export interface PricedProduct {
  readonly sku: string;
  readonly name: string;
  readonly categoryId: string;
  /** Integer minor units (cents). Never floats for money. */
  readonly priceMinor: number;
  /** 2 for EUR and USD, 0 for JPY. */
  readonly minorDigits: number;
  readonly currency: string;
}

/** Prices in major units, ready for the currency pipe. */
export interface PriceView {
  readonly was: number;
  readonly now: number;
  readonly percentOff: number;
}

@Pipe({ name: 'discountedPrice' })
export class DiscountedPricePipe implements PipeTransform {
  transform(product: PricedProduct, promos: PromoIndex): PriceView {
    const promo = promos.get(product.categoryId);
    const percentOff = promo ? Math.min(Math.max(promo.percentOff, 0), 90) : 0;
    const scale = 10 ** product.minorDigits;
    const nowMinor = Math.round((product.priceMinor * (100 - percentOff)) / 100);
    return { was: product.priceMinor / scale, now: nowMinor / scale, percentOff };
  }
}
```

**`src/app/catalog/category-page.html`** (excerpt)

```html
@let promos = promoIndex();

@for (product of products(); track product.sku) {
  @let price = product | discountedPrice: promos;
  <article class="qc-card">
    <h3>{{ product.name }}</h3>
    @if (price.percentOff > 0) {
      <span class="qc-badge">-{{ price.percentOff }}%</span>
      <s class="qc-was">{{ price.was | currency: product.currency }}</s>
    }
    <span class="qc-now">{{ price.now | currency: product.currency }}</span>
  </article>
}
```

The component exposes `protected readonly promoIndex = inject(PromoStore).index;` and imports `DiscountedPricePipe` and `CurrencyPipe`. After the fix: **48 calls on first render, 48 when promotions change, zero otherwise.** Because the pipe is pure, Angular hands back the **same** `PriceView` object on every check until an argument changes, so `@let price` creates nothing new per pass.

> **Boundary check:** the pipe's price is for **display**. The server computes what the shopper pays, and both sides must round the same way. 8,950 cents at 15% off is 7,607.5 cents. `Math.round` rounds halves up; .NET's `Math.Round` rounds halves to even by default. Here both give 7,608, but at 7,606.5 they split (7,607 against 7,606). A one-cent gap between the card and the basket is the kind of bug that reaches the CFO. The rounding modes themselves are compared in the [Fintech cheat sheet — Rounding modes](#fin-cheatsheet/h-rounding-modes).

### 5. Relative time: a pure pipe with a clock, or a `computed()`

The tempting version reads the clock inside an impure pipe (`transform(at) { return format(Date.now() - at); }` with `pure: false`). It runs on every check, and under zoneless it can **freeze**, because nothing tells Angular that time has passed. The fix is to make time an **input**: one shared clock signal ticks every 30 seconds.

**`src/app/shared/clock.ts`**

```ts
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly _now = signal(Date.now());
  readonly now = this._now.asReadonly();

  constructor() {
    // On the server the clock is set once, at request time. Never start timers there.
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }
    const id = setInterval(() => this._now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
```

**`src/app/shared/relative-time-pipe.ts`**

```ts
import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

const UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];

export function formatRelative(at: number, now: number, format: Intl.RelativeTimeFormat): string {
  const seconds = Math.round((at - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return format.format(Math.round(seconds / size), unit);
    }
  }
  return format.format(0, 'minute'); // "this minute" in English
}

@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  private readonly format = new Intl.RelativeTimeFormat(inject(LOCALE_ID), { numeric: 'auto' });

  /** Pure: re-runs only when `at` or `now` changes. */
  transform(at: number, now: number): string {
    return formatRelative(at, now, this.format);
  }
}
```

Option A, the pipe, for display-only text in many lists:

```html
<time [attr.datetime]="order.placedAtIso">{{ order.placedAt | relativeTime: clock.now() }}</time>
```

Option B, a `computed()`, when logic needs the same idea:

**`src/app/admin/orders/order-row.ts`**

```ts
import { Component, LOCALE_ID, computed, inject, input } from '@angular/core';
import { Clock } from '../../shared/clock';
import { formatRelative } from '../../shared/relative-time-pipe';

export interface OrderSummary {
  readonly id: string;
  readonly placedAt: number;
  readonly placedAtIso: string;
  readonly status: 'awaiting-dispatch' | 'dispatched' | 'delivered';
}

const LATE_AFTER_MS = 2 * 60 * 60 * 1000;

@Component({
  selector: 'qc-order-row',
  template: `
    <span class="qc-order-id">{{ order().id }}</span>
    <time [attr.datetime]="order().placedAtIso">{{ placedAgo() }}</time>
    @if (isLate()) {
      <span class="qc-badge qc-badge-warning">Late</span>
    }
  `,
  host: { '[class.qc-row-late]': 'isLate()' },
})
export class OrderRow {
  readonly order = input.required<OrderSummary>();

  private readonly clock = inject(Clock);
  private readonly format = new Intl.RelativeTimeFormat(inject(LOCALE_ID), { numeric: 'auto' });

  protected readonly placedAgo = computed(() =>
    formatRelative(this.order().placedAt, this.clock.now(), this.format),
  );

  protected readonly isLate = computed(
    () =>
      this.order().status === 'awaiting-dispatch' &&
      this.clock.now() - this.order().placedAt > LATE_AFTER_MS,
  );
}
```

Both update every 30 seconds, work zoneless, and do nothing in between. Option B wins here because "late" drives a class, a badge and, in [Chapter 5](#ng-signals), a dashboard counter.

### 6. Measuring the sticky header with `afterNextRender`

The product page has a sticky header with a sticky sub-navigation under it. The header's height changes when the promo banner collapses or a web font loads, and a hard-coded `64px` broke on the first phone with large text.

**`src/app/layout/site-header.ts`**

```ts
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Renderer2,
  RendererStyleFlags2,
  afterNextRender,
  inject,
} from '@angular/core';

@Component({
  selector: 'qc-site-header',
  templateUrl: './site-header.html',
  host: { class: 'qc-site-header' },
})
export class SiteHeader {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender({
      // 1. Measure before anyone writes in this frame.
      earlyRead: () => this.host.nativeElement.getBoundingClientRect().height,
      // 2. Publish it, then keep it current as the header resizes.
      write: (height) => {
        this.publishHeight(height);
        const observer = new ResizeObserver(([entry]) => {
          const box = entry?.borderBoxSize[0];
          if (box) {
            this.publishHeight(box.blockSize);
          }
        });
        observer.observe(this.host.nativeElement);
        this.destroyRef.onDestroy(() => observer.disconnect());
      },
    });
  }

  private publishHeight(height: number): void {
    this.renderer.setStyle(
      this.document.documentElement,
      '--qc-header-height',
      `${Math.ceil(height)}px`,
      RendererStyleFlags2.DashCase,
    );
  }
}
```

**`src/styles.scss`** (global)

```scss
:root {
  // A sensible default, so the server-rendered page and first paint don't jump.
  --qc-header-height: 4rem;
}

html {
  // Anchor links and focus scrolling stop below the sticky header.
  scroll-padding-top: var(--qc-header-height);
}

.qc-site-header {
  display: block;
  position: sticky;
  top: 0;
  z-index: 10;
}

.qc-subnav {
  position: sticky;
  top: var(--qc-header-height);
}
```

TypeScript measures; CSS lays out. No other component needs to know the header's height, and nothing runs on the server.

### 7. The safe product-description renderer

The real fix for Thursday wasn't a better bypass. It was a **better content model**. Sellers don't need to send HTML to get a coloured size chart. Vivek's API now accepts descriptions as **structured blocks**, and the storefront renders them with ordinary templates, where every string is escaped.

About 12,000 older listings still have HTML descriptions. The API runs an allowlist HTML sanitiser on those when they're written, and the storefront binds them with plain `[innerHTML]`, so Angular's sanitiser runs too. Two guards, neither switched off.

**`src/app/catalog/product-description.ts`**

```ts
import { Component, input } from '@angular/core';

export type DescriptionBlock =
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] }
  | {
      readonly kind: 'size-table';
      readonly columns: readonly string[];
      readonly rows: readonly (readonly string[])[];
      /** Column to highlight, picked by the seller from a list. */
      readonly highlightColumn: number | null;
    };

@Component({
  selector: 'qc-product-description',
  templateUrl: './product-description.html',
  styleUrl: './product-description.scss', // .qc-highlight uses our design tokens
})
export class ProductDescription {
  /** New listings: structured content. */
  readonly blocks = input<readonly DescriptionBlock[] | null>(null);
  /** Older listings: HTML, already allowlist-sanitised by the API. */
  readonly legacyHtml = input<string | null>(null);
}
```

**`src/app/catalog/product-description.html`**

```html
@if (blocks(); as list) {
  @for (block of list; track $index) {
    @switch (block.kind) {
      @case ('heading') {
        <h3>{{ block.text }}</h3>
      }
      @case ('paragraph') {
        <p>{{ block.text }}</p>
      }
      @case ('list') {
        <ul>
          @for (item of block.items; track $index) {
            <li>{{ item }}</li>
          }
        </ul>
      }
      @case ('size-table') {
        <table class="qc-size-table">
          <thead>
            <tr>
              @for (column of block.columns; track $index; let c = $index) {
                <th scope="col" [class.qc-highlight]="c === block.highlightColumn">{{ column }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of block.rows; track $index) {
              <tr>
                @for (cell of row; track $index; let c = $index) {
                  <td [class.qc-highlight]="c === block.highlightColumn">{{ cell }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      }
    }
  }
} @else if (legacyHtml(); as html) {
  <!-- Angular's HTML sanitiser runs here. No bypass, ever. -->
  <div class="qc-prose" [innerHTML]="html"></div>
}
```

If you need sanitised HTML **outside** a binding (a third-party editor that wants a string), ask the sanitiser instead of bypassing it:

```ts
import { SecurityContext, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

const sanitizer = inject(DomSanitizer); // inside an injection context
const clean: string = sanitizer.sanitize(SecurityContext.HTML, untrustedHtml) ?? '';
```

### Production guardrails

- [ ] **No `document` or `window` globals** in components, directives, pipes or services. Inject `DOCUMENT`; check `isPlatformBrowser(inject(PLATFORM_ID))`. ESLint's `no-restricted-globals` enforces it.
- [ ] **Directives touch only their host.** No `querySelector`; use `viewChild()` for your own template and inputs for the rest.
- [ ] **Every listener, observer, timer and appended node has an owner**: a host listener (Angular cleans it up) or a `DestroyRef.onDestroy`.
- [ ] **High-frequency events** that only change a style use `Renderer2.listen` inside a render hook, not `host`.
- [ ] **Measure and initialise in `afterNextRender`**, `earlyRead` for reads and `write` for writes. Never in the constructor, `ngOnInit` or `ngAfterViewInit`.
- [ ] **Pipes are pure.** Any `pure: false` needs a written reason in the PR. A stale pure pipe means a mutation upstream.
- [ ] **Money stays in integer minor units** until a locale-aware pipe formats it.
- [ ] **Structural directives** re-render only when the outcome changes and declare `ngTemplateContextGuard`.
- [ ] **Permission directives are UX only.** The API re-checks every permission.
- [ ] **`bypassSecurityTrust*` is banned by lint** (`no-restricted-syntax`), with an allowlist for the one or two reviewed exceptions.
- [ ] **User-generated rich text** is structured data where possible; HTML is allowlist-sanitised on the server and bound with plain `[innerHTML]`.
- [ ] **Dev-mode sanitiser warnings fail the end-to-end suite** ([Chapter 14](#ng-testing)).
- [ ] **Animated directives respect `prefers-reduced-motion`.**

## War stories

> **Production war story:** *The tooltips that outlived their pages.* A team appended tooltip bubbles to `<body>` to escape `overflow: hidden`, which is the right idea. They removed them on `mouseleave` but not on **destroy**. When a route changed while a tooltip was open, the bubble floated over the next page forever. **Lesson:** anything you append outside your host needs `DestroyRef` cleanup; "the user always moves the mouse away first" is not a lifecycle.

> **Production war story:** *The label that froze at "5 minutes ago".* After a move to zoneless, a dashboard's "updated 5 minutes ago" stopped changing. An impure pipe read `Date.now()`; under Zone.js, unrelated background timers had been triggering change detection often enough to look right. Zoneless removed the accidental heartbeat. **Lesson:** an impure pipe that "works" is usually leaning on someone else's change detection. Make time an explicit signal.

> **Production war story:** *`unsafe:` saved the day.* In year 2, a seller set their store website to a `javascript:` URL. Angular rendered it as `unsafe:javascript:…`, the click did nothing, and a dev-mode warning in a support engineer's console led to the report. Vivek added API validation (only `https:` URLs) that afternoon. **Lesson:** the sanitiser works every day you leave it on; validate at the API too.

## Interview corner

**Q: Pure vs impure pipes: what's the difference, and why do impure pipes hurt?**
A pure pipe runs only when its arguments change (by value for primitives, by reference for objects), and Angular caches the last result per call site. An impure pipe runs on every check of its view, which multiplies with rows and change-detection frequency. A stale pure pipe means a mutation upstream: replace, don't mutate. More in [Tier 1](#ng-interview-tier1).

**Q: How do you write a custom structural directive?**
Inject `TemplateRef` and `ViewContainerRef`, react to signal inputs in an `effect`, and call `createEmbeddedView(template, context)` or `clear()`. Support `else` with a second `TemplateRef` input, and add a static `ngTemplateContextGuard` to type the context. Know that `*` desugars to `<ng-template>` with microsyntax bindings. See [Tier 1](#ng-interview-tier1).

**Q: Why not `document.querySelector` in a directive?**
It escapes the host and finds the wrong element, breaks SSR (no global `document` in Node), bypasses the renderer, and the listeners attached to its result usually leak. Use host bindings, `viewChild()`, `ElementRef` for your own host, `Renderer2` for writes, render hooks for timing. Practise it in the [live-coding bank](#ng-interview-practical).

**Q: `afterNextRender` or `ngAfterViewInit` for measuring?**
`afterNextRender`: it runs only in the browser, after rendering, and its phases batch reads and writes across components to avoid layout thrashing. `ngAfterViewInit` also runs on the server and doesn't batch. See [Tier 2](#ng-interview-tier2).

**Q: A colleague wants `bypassSecurityTrustHtml` to keep a designer's styling. Your answer?**
No: any user-editable field becomes stored XSS. Change the content model (structured blocks styled by your CSS), allowlist-sanitise HTML on the server, keep Angular's sanitiser on, and add CSP and Trusted Types. A [Tier 3](#ng-interview-tier3) favourite.

## Check your understanding

1. Why did `document.querySelector('.product-image')` make all 48 zoom directives act on the first card?

<details><summary>Answer</summary>

It searches the whole document and returns the first match. Every directive ran the same search and got the same element. A directive should use its own host through `host` bindings or `ElementRef`.

</details>

2. A pure pipe shows an old price after a new promotion is added with `rules.push(rule)`. What's the bug, and what's the fix?

<details><summary>Answer</summary>

The array was mutated, so its reference didn't change and the pure pipe reused its memo. Replace the array (`signal.update(list => [...list, rule])`). Don't make the pipe impure.

</details>

3. What happens if you call `getBoundingClientRect()` in a constructor during SSR? And in `afterNextRender`?

<details><summary>Answer</summary>

In the constructor on the server there's no layout and, with globals, no `document` at all: an error or a meaningless zero. `afterNextRender` never runs on the server, and in the browser it runs after rendering, when layout exists.

</details>

4. Which of these does Angular's sanitiser stop: `<script>` in `[innerHTML]`, an `onerror` attribute in `[innerHTML]`, a `javascript:` URL in `[href]`, HTML set with `nativeElement.innerHTML`?

<details><summary>Answer</summary>

The first three: scripts and handler attributes are stripped, and the URL gets an `unsafe:` prefix. The last one bypasses Angular entirely, so nothing checks it.

</details>

5. "Order is late" drives a red row, a badge and a dashboard counter. Pipe or `computed()`?

<details><summary>Answer</summary>

`computed()`. Code needs the value, not just a template. A pipe can only feed the template it sits in.

</details>

6. You need hover and focus tracking on buttons, tabs and menu items. Base class or `hostDirectives`?

<details><summary>Answer</summary>

`hostDirectives` with a small `FocusHover` brick. Composition works across unrelated components, avoids single-inheritance limits and keeps the brick's inputs private unless exposed.

</details>

## Key takeaways

1. **Components bring a template, attribute directives change their host, structural directives stamp templates.** Built-in control flow replaced most structural directives.
2. **A directive owns its host and nothing else.** The `host` property gives listeners and bindings that clean themselves up and work on the server.
3. **Compose with `hostDirectives`**, exposing only the inputs and outputs you list.
4. **Structural directives** are `TemplateRef` + `ViewContainerRef` + a context typed by `ngTemplateContextGuard`; `*` is sugar for `<ng-template>`.
5. **Pure pipes memoise by argument reference.** Stale means mutation; impure means a bill that grows with every check.
6. **Pipe for display, `computed()` for state**, and time is an explicit signal, never a hidden `Date.now()`.
7. **No browser globals:** inject `DOCUMENT`, check `PLATFORM_ID`, write through `Renderer2`, measure in `afterNextRender` phases, clean up with `DestroyRef`.
8. **Angular sanitises HTML and URL bindings and refuses untrusted resource URLs.** Treat `bypassSecurityTrust*` as banned for user content; the safest HTML is no HTML.

Next: a year later, QuickCart's header says the cart is empty while the cart page shows three items, all because of one line in a `providers` array. On to [Chapter 4: Dependency injection in depth](#ng-di).

## Sources

- angular.dev: [Directives overview](https://angular.dev/guide/directives), [Attribute directives](https://angular.dev/guide/directives/attribute-directives), [Structural directives](https://angular.dev/guide/directives/structural-directives) and [Directive composition API](https://angular.dev/guide/directives/directive-composition-api)
- angular.dev: [Component host elements](https://angular.dev/guide/components/host-elements)
- angular.dev: [Pipes](https://angular.dev/guide/templates/pipes)
- angular.dev: [Component lifecycle](https://angular.dev/guide/components/lifecycle), covering `afterNextRender` and `afterEveryRender`
- angular.dev: [Server-side and hybrid rendering](https://angular.dev/guide/ssr)
- angular.dev: [Security](https://angular.dev/best-practices/security)
- angular.dev API: [Renderer2](https://angular.dev/api/core/Renderer2), [ElementRef](https://angular.dev/api/core/ElementRef), [DomSanitizer](https://angular.dev/api/platform-browser/DomSanitizer)
- angular.dev: [Angular coding style guide](https://angular.dev/style-guide)
- MDN: [Element.innerHTML, security considerations](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML), [Intl.RelativeTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/RelativeTimeFormat) and [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)
- web.dev: [Avoid large, complex layouts and layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- W3C WAI: [Understanding SC 1.4.13 Content on Hover or Focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)
- OWASP: [Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
