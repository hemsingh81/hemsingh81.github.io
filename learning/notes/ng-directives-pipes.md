---
title: Chapter 3 · Directives, pipes and safe DOM work
track: Angular
date: 2026-12-01
summary: A zoom directive that leaked memory, a pipe that ran 40,000 times a minute and one trusted seller description teach QuickCart to write attribute and structural directives, combine behaviour with hostDirectives, keep pipes pure, touch the DOM only in SSR-safe render hooks, and let Angular's sanitiser do its job.
---

A page shows 48 prices. None of them changes. So why does the page calculate forty thousand prices in one minute? After this chapter, you can answer that question. You can also write directives and pipes that do only their own job, and show a stranger's text without danger.

## Learning objectives

After reading this page, you'll be able to:

- Explain the three kinds of directive
- Write a directive that changes only its own host element
- Choose between a pipe and `computed()`
- Keep pipes pure and touch the DOM in a way that works on the server
- Explain why you should not bypass Angular's sanitiser

## In short

Three bugs from QuickCart's fifth month teach four rules:

- A directive owns **its own host element and nothing else**.
- A pipe should be **pure**, so Angular can skip it when its inputs have not changed.
- Measure and write the DOM only in **render hooks**, through `Renderer2` and the `DOCUMENT` token. Then the same code also works with server-side rendering.
- Angular's sanitiser (cleaner of unsafe HTML) is a guard. Never send it home with `bypassSecurityTrustHtml`.

## Words you need

| Word | Simple meaning |
|---|---|
| Directive | A class that adds behaviour to an element |
| Host element | The element that the directive is placed on |
| Pipe | A small function that changes how a value is shown |
| Pure | Gives the same result for the same inputs, with no side effects |
| DOM | The browser's live tree of elements on the page |
| SSR | Server-side rendering: the server builds the HTML |
| Listener | Code that runs when an event happens |
| Memory leak | Memory that is never freed |
| Render hook | A function Angular runs after it draws the screen |
| Signal | A value that tells its readers when it changes |
| XSS | An attack that runs a stranger's script inside your site |
| Sanitise | Remove unsafe parts from HTML or a URL |
| Zone.js | A library that told Angular when to check the screen |

## The crisis

Tuesday is the harmless part of this week.

### Month 5, Tuesday: the page that got slower the longer you browsed

The complaint arrives at 09:12 on a Tuesday, in a chat window, with no capital letters: "your headphones page gets slower the more i look at it. is that a feature." By Thursday it will be QuickCart's smallest problem.

QuickCart is five months old. Simran, the UX designer, has just delivered the spring redesign of the product card:

- **hover to zoom** the photo;
- a **was/now price** for the Spring Sale;
- **richer seller descriptions** on product pages.

Rohan built most of it in a week. It goes live on Monday.

**09:12, Tuesday.** A shopper's chat message says the "Headphones" page "gets slower the more I look at it". Pooja opens it (48 product cards). She records sixty seconds of normal browsing in Chrome DevTools. The flame chart (a picture of where time goes) is one long wall of one function:

```text
Function                          Calls     Total
DiscountedPricePipe.transform     40,320  1,896 ms
  Intl.NumberFormat constructor   40,320  1,210 ms
```

There were forty thousand price calculations in one minute, for 48 prices that never changed. Every hover takes 300 to 400 ms to respond.

**09:40.** She takes two heap snapshots (pictures of memory), and browses thirty category pages between them. The heap (memory in use) grows from **38 MB to 212 MB**. It is full of product cards that are no longer on the page. `getEventListeners(window)` in the console shows **1,440 `scroll` listeners**: thirty pages times 48 cards.

**10:05.** She opens Rohan's zoom directive:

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

There are three bugs in fifteen lines:

1. `document.querySelector('.product-image')` searches the **whole page** and returns the **first** match. So all 48 directives attach to card number one. This explains Simran's QA ticket, "zoom only works on the first product". It was closed as "can't reproduce" because Rohan tested on a page with one image.
2. The `scroll` listener on `window` is **never removed**. It keeps a link to the directive, and the directive keeps its card. So every card from every visited page stays in memory.
3. With Zone.js, every `mousemove` and `scroll` listener tells Angular "something may have changed, check everything". This keeps running the price pipe.

**11:05.** Marketing wants product pages in search results. So Pooja does a quick test of server-side rendering ([Chapter 12](#ng-ssr) does it properly). The server crashes on the first request:

```text
ReferenceError: document is not defined
    at ZoomOnHoverDirective.ngOnInit
       (zoom-on-hover.directive.ts:7:17)
```

### Thursday: the description that asked for your password

**14:22.** A support ticket arrives from Geeta, one of QuickCart's most loyal customers. "On the 4K TV wall mount page, a box said my session had expired and asked me to sign in again. The font looked wrong so I didn't type anything. Is this you?"

It is not.

**14:40.** Pooja opens the page. The seller's description contains a size chart. Near the bottom it also contains:

```html
<img src="x" onerror="/* loads a script from an outside domain */">
```

The image fails to load, so `onerror` runs. A script from an outside server draws a realistic sign-in box. Whatever you type goes to that server.

**14:51.** Rohan finds the binding. It is his own code, from the week before:

```ts
// seller-description.ts — the month-4 version. Do not copy.
protected readonly description = computed(() =>
  this.sanitizer.bypassSecurityTrustHtml(this.product().descriptionHtml),
);
```

He explains quietly. Simran's size chart tables had coloured cells. With plain `[innerHTML]`, the colours disappeared, and the console said `WARNING: sanitizing HTML stripped some content`. A popular forum answer said to use `bypassSecurityTrustHtml`. The colours came back.

**15:03.** Amit removes the description through the API. Someone had taken over the seller's account using a password that the seller also used elsewhere. The fake box was live for **3 hours and 10 minutes**.

QuickCart's logs show **37 customers** who saw the page and then had an unusual sign-in. All of them must reset their password, and each gets a personal email.

### The review

Meera, the CTO, asks her usual question: "If this had started at 3 a.m., who would have noticed?" The answer is nobody. Geeta noticed at 2 p.m., because a font looked wrong.

Pooja writes three lines on the whiteboard:

1. **A directive reached outside its own element.**
2. **A pipe ran on every change-detection pass.**
3. **A binding switched off Angular's security.**

Rohan looks at the floor. Pooja does not leave him like that. "Each of those is the top answer somewhere on the internet. So we will learn how these things work inside. Then the next top answer cannot fool any of us."

## How it works in plain English

> [!WARNING]
> Turning off the sanitiser for content from other people can let their script run inside your site.

### Three kinds of directive

A **directive** is a class that Angular attaches to an element to give it behaviour. Think of it as a **sticker**:

- A **component** is a directive that brings **its own template** (its own furniture). `qc-product-card` is one.
- An **attribute directive** changes how an **existing** element looks or behaves. A "FRAGILE" sticker changes how everyone handles a box.
- A **structural directive** decides **whether, and how many times**, a piece of template is put on the page. It is like a stamp, not a sticker.

```mermaid
flowchart LR
  D["Directive<br/>a class Angular attaches to an element"] --> C["Component<br/>brings its own template"]
  D --> A["Attribute directive<br/>changes an existing element"]
  D --> S["Structural directive<br/>stamps or removes a template"]
  C --> C1["qc-product-card<br/>qc-site-header"]
  A --> A1["qcZoomOnHover<br/>qcTooltip"]
  S --> S1["*qcHasPermission<br/>built-in: at-if, at-for"]
```

"So a component is a directive too?" asks Rohan.

"Yes, one with its own furniture," says Pooja. "That's why an element can have only **one component**, but as many attribute directives as you like. Two sets of furniture don't fit into one room."

> **Aha!** Since Angular 17, the common structural jobs are part of the template language: `@if`, `@for` and `@switch` ([Chapter 2](#ng-templates)). So you write far fewer structural directives than old tutorials suggest. You write far more attribute directives, because they are the cleanest way to share behaviour.

A directive finds its elements with a **selector**, like in CSS. `[qcTooltip]` matches any element with that attribute. `img[qcZoomOnHover]` matches only images, so nobody can zoom a `<div>`. The style guide asks you to add a **prefix** to selectors (QuickCart uses `qc`). Then they never clash with HTML or library attributes.

> **Boundary check:** (where this stops) a selector is matched **when the template is compiled**, against the HTML you wrote. A directive never attaches to HTML added while the app runs through `[innerHTML]` or a third-party widget. For example, a photo inside a seller's description never gets Rohan's zoom. Also, `[attr.qcTooltip]` does not match `[qcTooltip]`: it is a plain attribute binding, not the directive's input.

### Attribute directives: you own your host, and only your host

Here is the rule that Rohan's directive broke:

> **A directive's world is its host element.** It may listen to its host, change its host's classes, styles and attributes, and measure its host. It never searches for other elements.

**An everyday example:** a lodger (someone who rents one room). You may paint your own room, hang your own pictures and lock your own door. You may not walk along the hall opening other people's doors. `document.querySelector` does exactly that.

Angular lets you do all of this by declaring it: the **`host` property** of `@Directive` (and `@Component`). Read its keys like template syntax, because they are:

| Key | Meaning |
|---|---|
| `class: 'qc-x'` | A fixed attribute on the host |
| `'[class.qc-active]': 'active()'` | Toggle a class |
| `'[style.transform]': 'transform()'` | Set an inline style |
| `'[attr.aria-describedby]': 'id'` | Set an attribute; `null` removes it |
| `'(pointerenter)': 'onEnter()'` | Listen on the host |
| `'(document:keydown.escape)': 'close()'` | Listen on `window`, `document` or `body` |

This is better than adding listeners by hand, for three reasons:

1. **Angular removes every host listener when the directive is destroyed**, global ones too. Rohan's 1,440 leaked listeners cannot happen.
2. **It works on the server.** Bindings are written as plain attributes and classes. Listeners attach only in the browser.
3. **Host bindings are checked like template bindings.** Read a signal there, and the host updates when the signal changes.

**A real-life example:** the same 30-page browsing session, before and after Pooja's rewrite.

| | Month-5 directive | Directive with `host` |
|---|---|---|
| Zoom works on card 37 | No, it zooms card 1 | Yes |
| `scroll` listeners after 30 pages | 1,440 | 0; it has none |
| Detached cards in the heap | Every visited card | None after garbage collection |
| Server render | `ReferenceError` | Outputs the `qc-zoomable` class |

> **Boundary check:** "only your host" is a rule about **reaching** for things, not about reacting to events. Listening on `document:keydown.escape` is fine: it is declared, owned and removed on destroy. Searching the document for another element is not.

**Edge cases and exceptions:**

- **Global host listeners add up.** Forty-eight zoomable images mean 48 `document` keydown listeners. Each one is cheap. But if there can be thousands, put the global listener on one parent component.
- **A host binding and a template binding set the same class or style.** The template binding usually wins over a directive's host binding. Check the style priority rules before two sources fight over one property.
- **Very frequent host events** (`pointermove`, `scroll`) start change detection on every event. Move them into a render hook with `Renderer2.listen`, as `ZoomOnHover` does below.

Inputs work as on components ([Chapter 2](#ng-templates)):

- `input()` and `input.required()`;
- an `alias`, so the input can have the same name as the selector;
- a `transform` such as `booleanAttribute`, which turns `<img qcZoomDisabled>` (an empty string) into `true`.

### Directive composition with `hostDirectives`

**In plain English:** a component can say "whenever someone uses me, also add these directives to my element". The user of the component gets the extra behaviour without writing anything.

Sooner or later, one element needs several behaviours: "track hover and focus", "show a tooltip", "be a button". Older code used **inheritance** (`class InfoButton extends TooltipBase`). This fails as soon as you need two parents.

The **directive composition API** lets a component or directive add other directives **to its own host**, as if the user had written them in the template. Think of **LEGO**. `Tooltip` is a brick, and `InfoButton` clips it on. Whoever writes `<button qcInfoButton hint="…">` gets a tooltip without knowing about it.

```ts
@Component({
  selector: 'button[qcInfoButton]',
  hostDirectives: [{ directive: Tooltip, inputs: ['qcTooltip: hint'] }],
  template: `…`,
})
export class InfoButton {}
```

The rules are short:

- Host directives must be **standalone** (the default since v19). Their selectors are ignored.
- Their **inputs and outputs stay private** unless you list them. `'qcTooltip: hint'` shows the tooltip's `qcTooltip` input to the outside as `hint`.
- They run **before** the host that includes them: constructors, lifecycle hooks and host bindings.
- The host can `inject()` them. A host directive can also have its own `hostDirectives`. That is how `Tooltip` gets hover and focus tracking from a tiny `FocusHover` brick.

On a LEGO model, you can see every brick. Here you can't. Nothing in the template tells a reader that `qcInfoButton` also brings a tooltip, focus tracking and their listeners. Write this down on the component.

> **Boundary check:** composition shares **behaviour**, not **HTML**. A host directive cannot add elements to the template. If the brick needs its own DOM, make it a component. Or it can add nodes itself and remove them itself, as `Tooltip` does.

> **Watch out!** Every host directive is a real object on every element that uses the host. Six of them on a cell component in a table with 2,000 rows means 12,000 extra objects. Add by composition only what every instance needs. Let templates add the optional extras.

**Edge cases and exceptions:**

- **The same directive twice on one element** (once through `hostDirectives` and once in the template) is an error. Do one or the other, not both.
- **Inputs that you did not list are invisible.** `<button qcInfoButton [qcTooltip]="…">` fails to compile, because `InfoButton` shows the tooltip's input only as `hint`.
- **The list is fixed when the code is compiled.** You cannot add a host directive only sometimes. If only some instances need a behaviour, let templates add the directive.

### Structural directives, `TemplateRef` and `ViewContainerRef`

**In plain English:** a structural directive holds a piece of template that is not yet on the page. It decides when to make copies of it, and how many.

A structural directive gets two things through `inject()`:

- **`TemplateRef`**: the **stamp**. It is a compiled piece of template that is never shown by itself.
- **`ViewContainerRef`**: the **place on the page** where the copies go. In the DOM it is an invisible comment node.

`viewContainer.createEmbeddedView(template, context)` makes a copy. `viewContainer.clear()` removes everything. The **context** is an object that the copy can read. This is how `@for` gives you `$index`.

**A real-life example:** Pankaj signs in to QuickCart Admin. His permissions arrive 300 ms after the order page is drawn.

| Moment | `grant()` | What the directive does |
|---|---|---|
| First render | `null` | Stamps the `askLead` template |
| Permissions arrive | `{ refunds:write, maxRefund: 500 }` | Clears, then creates the Refund button once |
| A signal that has nothing to do with this changes | same `Grant` object | Nothing: the result did not change |
| A support lead removes the permission | `null` | Clears, then shows `askLead` again |

"It's one small button," says Rohan. "Why not build it again at every check?"

"Because Pankaj is working with it," says Pooja. "A new button loses the focus, and his half-typed refund note too. So draw again only when the result changes."

```mermaid
flowchart LR
  T["TemplateRef<br/>the stencil, never shown alone"] --> D["Your directive<br/>decides when and how often"]
  D --> V["ViewContainerRef<br/>anchor comment in the DOM"]
  V --> E1["Embedded view 1<br/>with its context"]
  V --> E2["Embedded view 2<br/>with its context"]
```

By default, the template type checker does not know what is in the context, so `let grant` has the type `any`. A **static `ngTemplateContextGuard`** method fixes this. It is a TypeScript type guard that the compiler reads. It never runs in the browser. With strict templates on ([Chapter 1](#ng-mental-model)), `grant.maxRefund` is then checked and autocompleted.

> **Boundary check:** a structural directive decides what is **shown**, not what is **allowed**. Anyone with DevTools can call the refund endpoint directly. That is why the API checks every permission again ([Chapter 7](#ng-routing) and [Chapter 9](#ng-http)).

### What the `*` really means

The asterisk is **syntax sugar** (a short way to write something). This:

```html
<button *qcHasPermission="'refunds:write'; let grant; else askLead">Refund</button>
```

compiles as:

```html
<ng-template [qcHasPermission]="'refunds:write'" let-grant [qcHasPermissionElse]="askLead">
  <button>Refund</button>
</ng-template>
```

The text inside the quotes is a small language called **microsyntax**:

| You write | It becomes | Meaning |
|---|---|---|
| the first expression | `[qcHasPermission]="…"` | Fills the input with the same name as the selector |
| `else askLead` | `[qcHasPermissionElse]="askLead"` | `key value` fills the input named selector + `Key` |
| `let grant` | `let-grant` | Reads `$implicit` from the context |
| `let i = index` | `let-i="index"` | Reads `context.index` |
| `'x' as grant` | `let-grant="qcHasPermission"` | Reads the context property named like the directive |

The last row is why good directives put the main value in the context **twice**: as `$implicit` and under their own name. Then both `let grant` and `as grant` work. Also, one element can have only **one** `*`. Put the other one on an `<ng-container>` around it.

> **Mini-challenge:** Pooja writes `*qcHasPermission="'refunds:write' as grant; else askLead"`. What is the long form (without `*`), and why does `grant` still work?

<details><summary>Answer</summary>

`<ng-template [qcHasPermission]="'refunds:write'" let-grant="qcHasPermission" [qcHasPermissionElse]="askLead">`. The `as` form reads the context property with the directive's name. It works because `HasPermission` puts the grant in the context twice, as `$implicit` and as `qcHasPermission`. If a directive set only `$implicit`, `grant` would be undefined here.

</details>

### Pipes: pure, impure and the memo on the fridge

A **pipe** changes a value for display, as in `{{ price | currency: 'EUR' }}`. It is a class with a `transform()` method. The important question is **when** Angular calls it.

A **pure** pipe (the default) is like a calculator with a note on the fridge.

- At each place where the pipe is used, Angular writes down the last **arguments** and the **answer**.
- On the next check, it compares the new arguments with the note.
- It compares **values** for simple types, and **references** for objects and arrays ("the same object?", not "the same contents?").
- If nothing changed, it reuses the answer and **does not call your pipe at all**.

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

But there isn't only one fridge. Every place where a pipe appears in a template, and every row of a `@for`, has its **own** note. Forty-eight cards mean 48 notes. The same arguments used in two places are calculated twice.

An **impure** pipe (`pure: false`) has no note. Angular calls it **every time it checks that view**. This caused the 40,000 calls.

In month 5, the storefront used Zone.js with the old check-everything default ([Chapter 11](#ng-change-detection) tells that story). So every DOM event with a listener started a check of the whole tree ([Zone.js: a doorbell wired to every door](#ng-change-detection/h-zone-js-a-doorbell-wired-to-every-door)). Rohan's mouse and scroll listeners kept this going at about **14 checks a second**:

> 48 prices × 14 passes a second × 60 seconds = **40,320 calls a minute**

Each call built a new `Intl.NumberFormat` and searched 300 promotion rules. That was **1.9 seconds of main-thread work a minute**, to produce the same 48 strings.

So why was it impure? Because of a **mutation** (changing an object in place). The promotion service added rules with `this.rules.push(rule)`: the same array with new contents.

The pure pipe saw the same reference and kept the old price. Rohan set `pure: false` and the price updated. That is like removing the smoke alarm to stop the noise.

> **Aha!** When a pure pipe shows an old value, the pipe is almost never the problem. Someone **changed** an object instead of replacing it. Replace it (`signal.update(list => [...list, rule])`), and the pure pipe updates by itself.

Impure is right only when the result depends on something **outside the arguments** that Angular cannot see.

- The built-in `async` pipe is impure because it watches an Observable.
- `json`, `keyvalue` and `slice` are impure so they notice changes inside objects.

In your own pipes, pass the hidden value in as an argument. The relative-time pipe below does this with a clock.

> **Boundary check:** a pure pipe remembers **one** earlier call for each place, not every answer. If you switch between two arguments, it calculates again each time. Also, "pure" is a promise **you** make. If `transform` reads anything other than its arguments, Angular will show an old answer.

**Edge cases and exceptions:**

- **A method call as an argument.** In `product | discountedPrice: activePromos()`, suppose `activePromos()` builds a new `Map` on each call. The memory is useless: there is a new reference on every check. Pass a signal's value. It keeps the same reference until it really changes.
- **Hidden injected state.** A pure translation pipe that reads the current language from a service does not run again when the language changes. Pass the language as an argument.
- **Setup for each instance.** Each use of a pipe gets its own instance, on each row. Heavy setup in the constructor, such as building an `Intl` formatter, runs 48 times on a page with 48 cards. Share formatters through a cache.

> **Try this yourself:** Put `console.count('pipe')` in a pure pipe, load the page and move the mouse around. Then set `pure: false` and do it again. The difference is what you would pay in production.

### Built-in pipes worth knowing, and locale

Angular's pipes are in `@angular/common`. Import each one into the component that uses it.

| Pipe | What it does | Pure? |
|---|---|---|
| `async` | Subscribes to an Observable or Promise, shows the newest value, unsubscribes on destroy | No |
| `date` | Dates: `'mediumDate'`, `'shortTime'` or a pattern like `'d MMM y'` | Yes |
| `currency` | Money with a currency code, display style and digits | Yes |
| `number` | Numbers with digit rules like `'1.0-2'` | Yes |
| `percent` | `0.15` as `15%` | Yes |
| `keyvalue` | An object or Map as a sorted list of `{ key, value }` for `@for` | No |
| `json` | Shows an object in a readable form. For debugging only | No |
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

These pipes know the **locale** (language and country). They use the app's `LOCALE_ID` (default `en-US`).

- For other locales, register the data once (`registerLocaleData(localeDe)` from `@angular/common/locales/de`). Then set `LOCALE_ID` or pass a locale argument.
- The default currency code of the `currency` pipe comes from the `DEFAULT_CURRENCY_CODE` token (`USD` unless you change it).
- `DATE_PIPE_DEFAULT_OPTIONS` sets the default time zone and format of the date pipe.

[Chapter 4](#ng-di) sets these tokens for each region. [Chapter 13](#ng-a11y-i18n) covers locales for the EU launch.

> **Boundary check:** built-in pipes format values. They do not convert them. `currency: 'USD'` puts a dollar sign on a euro amount and does not change the number. The amount and its currency must come together from the API, as `{ amountMinor, currency }` does in this track.

**A real-life example:** one price in three locales (the output as the `currency` pipe shows it).

| `LOCALE_ID` | `{{ 1299 \| currency: 'EUR' }}` |
|---|---|
| `en-IE` | €1,299.00 |
| `de-DE` | 1.299,00 € |
| `fr-FR` | 1 299,00 € (the space is a narrow no-break space) |

Same number, same pipe, three answers. That is why prices are sent as numbers. They become text only at the last moment, in the template.

**Edge cases and exceptions:**

- **Time zones on the server.** The `date` pipe uses the local zone of the machine by default. The browser may show "23:30" while an SSR server in UTC shows "00:30" for the same order. During hydration, the user sees one, then the other. Set a time zone with `DATE_PIPE_DEFAULT_OPTIONS`, or pass one.
- **Missing locale data.** If you set `LOCALE_ID` to `de` without registering its data, you get a "missing locale data" error while running. Register it where you set the token.
- **Currency digits.** The `currency` pipe uses each currency's normal number of decimals, so JPY shows none. Do not force `'1.2-2'` on every currency.

### Pipe or `computed()`?

[Chapter 5](#ng-signals) explains `computed()`: a signal made from other signals, saved until one of them changes. Both a pipe and `computed()` remember results. So which one should you use?

| | Pure pipe | `computed()` |
|---|---|---|
| Remembers by | Arguments at that place in the template | The signals it read |
| Lives in | The template | The class: component, service, store |
| Best for | **Display formatting** reused in many templates | **State** that logic also needs |
| Other code can read it? | No | Yes |

> **Simple rule:** if the value is only shown, and many templates need the same change, make it a pipe. If code also needs it (to disable a button, sort a list, count something), make it a `computed()`.

> **Boundary check:** a `computed()` lives in a class instance. So only templates that can see that instance can share it. A pipe can be reused in any template that imports it. If two unrelated components need the same calculated **state**, put the `computed()` in a service, not in both components.

"Placed 3 minutes ago" is only for display: a pipe. "This order is late" is state, because the row turns red *and* a dashboard counts late orders: a `computed()`.

### Touching the DOM safely

**An everyday example:** renting a flat. You may hang pictures on the owner's hooks (bindings and `Renderer2`). You may measure the rooms (reading in a render hook). You may not break a wall because it is faster (`nativeElement.innerHTML = …`). And you do not do it when nobody lives there yet (on the server).

Most DOM changes should be **bindings**: `[class.x]`, `[style.y]`, `[attr.z]`, `@if`. Some jobs really need the element itself: measuring, focusing, giving it to a chart library. Angular gives you four tools:

1. **`ElementRef`**: a wrapper around your host element, in `nativeElement`. The docs call direct DOM access a **last resort**. It ties you to the browser and invites XSS once people set `innerHTML` by hand. Reading your host's size is fine. Writing through it causes problems.
2. **`Renderer2`**: Angular's DOM API: `setStyle`, `addClass`, `setAttribute`, `setProperty`, `createElement`, `appendChild`, and `listen`, which returns a function that removes the listener. It goes through Angular's renderer. So it works with the server renderer and writes are easy to review.
3. **The `DOCUMENT` token**: inject the document instead of using the global one. The server gets a server document. Tests can replace it.
4. **`PLATFORM_ID` with `isPlatformBrowser()`**: skip browser-only work on the server.

"On my laptop, `document` was always there," says Rohan.

"Because there was always a browser," says Pooja. "On the server, your app runs in Node.js. There's no `window`, no global `document` and no layout engine."

So with **server-side rendering (SSR)**, three things go wrong:

- **Globals throw errors.** `document.querySelector` gives `ReferenceError: document is not defined`. This stopped Pooja's test.
- **Layout does not exist.** `getBoundingClientRect()` has nothing to measure.
- **Nothing ends.** A `setInterval` or global listener started on the server keeps running for nobody, for every request.

For example, Geeta opens a page with a countdown and closes it a minute later. If the server started that countdown too, it still counts for her at midnight.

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

- **A third-party library that uses `window` as soon as you import it** breaks SSR, even if you never call it. Load it with a dynamic `import()` inside `afterNextRender`, so the server never runs it.
- **`ElementRef` on the server** is a node in a server DOM with no layout. `clientWidth` there is zero. That is worse than an error, because nothing complains.
- **`Renderer2.setProperty(el, 'innerHTML', html)`** is not sanitised. Using the renderer keeps SSR safe, but it does not make HTML safe.

### Render hooks: `afterNextRender` and `afterEveryRender`

When is it safe to measure? After Angular has drawn the screen, and only in a browser. That is what **render hooks** are for:

- `afterNextRender(fn)` runs **once** after the next drawing: measure, focus, start a widget.
- `afterEveryRender(fn)` runs after **every** drawing. Use it rarely. (Before v20 it was called `afterRender`.)
- Neither runs on the **server**, so browser APIs are safe inside.
- Both are called in an **injection context**, such as a constructor ([Chapter 4](#ng-di) explains the term). They are removed with the component or directive that registered them.

The clever part is **phases** (steps). Browsers read layout fast and write styles fast. But **switching between them is slow**. If you write a style and then read a size, the browser must calculate the layout again at once. Do that on 48 cards and you get **layout thrashing** (the browser recalculates again and again).

Think of a kitchen: first **everyone checks** the fridge, then **everyone cooks**. Nobody opens the fridge in the middle of serving. Angular runs each phase for all components together:

| Phase | Do | Don't |
|---|---|---|
| `earlyRead` | Read layout before anyone writes | Write |
| `write` | Write styles, attributes, nodes | Read layout |
| `mixedReadWrite` | The default for a plain function. Both, if you must | Use it when you can split the work |
| `read` | Read layout after all writes | Write |

```mermaid
flowchart LR
  CD["Angular updates<br/>the DOM"] --> ER["earlyRead<br/>all components measure"]
  ER --> W["write<br/>all components write"]
  W --> MRW["mixedReadWrite<br/>default, use sparingly"]
  MRW --> R["read<br/>measure the result"]
  R --> P["Browser paints<br/>once"]
```

**A real-life example:** the category page makes all cards the same height. Each of 48 cards reads its height and then writes a CSS variable.

- One `mixedReadWrite` callback per card: card 2 reads after card 1 wrote. The browser calculates layout 48 times in one frame.
- Split into `earlyRead` and `write`: all 48 reads happen first, then all 48 writes. Layout is calculated once.

On a mid-range phone, this can be the difference between a smooth scroll and a visible jerk. (The exact cost depends on the page. Measure it in the Performance panel.)

Each phase receives the return value of the phase before. So a measurement goes straight into the write. **`afterRenderEffect()`** joins a render hook with a signal effect. It runs its phases again after a drawing whenever a signal it read has changed. The tooltip below uses it to place itself only while it is open.

**Cleanup** goes through `DestroyRef.onDestroy(() => …)`: observers, global listeners, nodes added to `<body>`, widget instances. If Angular did not create it, Angular will not destroy it.

> **Boundary check:** render hooks run after Angular draws. In a zoneless app, Angular draws only when something tells it to. If nothing changes, `afterEveryRender` does not run, so it is not a timer. A hook inside a component that has not been drawn yet, for example inside a `@defer` block that is still waiting, does not run at all.

> **Mini-challenge:** Rohan's first tooltip measures its host in the `write` phase and sets the bubble's position in the `read` phase. It works. What is wrong, and when would you notice?

<details><summary>Answer</summary>

The phases are the wrong way round.

- Reading layout in `write` happens after other components wrote styles. This forces the browser to calculate layout at once.
- Writing in `read` makes the layout out of date after everyone measured. So the next component reads old values or forces another layout.

With one tooltip you never notice. With many components doing this in one frame, you get layout thrashing: jerky hovers on cheap phones. Measure in `earlyRead`, write in `write`.

</details>

> **Legacy vs modern:** older code measured in `ngAfterViewInit`, often inside `setTimeout` "to wait for the DOM", and cleaned up in `ngOnDestroy`. `ngAfterViewInit` also runs on the server. The `setTimeout` is a guess. Nothing groups reads and writes across components. Render hooks fix all three.

### Sanitisation: the bouncer at the door

Thursday's attack is **cross-site scripting (XSS)**: making your script run inside someone else's site. There it can read the page, act as the signed-in user, or draw fake forms.

Angular's defence starts with one rule: **no bound value is trusted**. (A bouncer is a guard who checks people at a door.)

- **Interpolation escapes.** `{{ product.name }}` with `<b>Sale</b>` inside shows those characters as they are. Text never becomes HTML.
- **Bindings into risky properties are sanitised** first.

Angular puts risky bindings into four groups, called **security contexts**:

| Context | Used when | What Angular does |
|---|---|---|
| **HTML** | Binding to `innerHTML` | Sanitises: keeps safe tags, removes scripts, `on…` event attributes, dangerous URLs and `style` attributes |
| **Style** | Binding CSS into `style` | Its own context |
| **URL** | `href` on a link, `src` on an image | Sanitises: a `javascript:` URL gets an `unsafe:` prefix so it can't run |
| **Resource URL** | A URL that is loaded and **run as code**, like `src` on `<script>` or `<iframe>` | It cannot be cleaned, so untrusted values are **refused** with an error |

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

The warning Rohan saw was not a bug. The bouncer was **doing its job**. The coloured cells were lost as a side effect, because the sanitiser removes `style` attributes together with everything dangerous.

"So my size chart must stay grey?" asks Simran.

"No," says Pooja. "But the colour has to come from our own CSS, not from a stranger's HTML."

But this bouncer stands at only one door: Angular's bindings. HTML written through `nativeElement.innerHTML`, `Renderer2.setProperty`, or a third-party library that sets `innerHTML` itself comes in through a side door.

> **Aha!** A `<script>` tag added through `innerHTML` **never runs**. The HTML standard says so, and this fact makes people relax. But `<img src="x" onerror="…">` runs its code as soon as the image fails to load. That was the attack on the wall mount page.

`DomSanitizer` has five methods that **switch the guard off** for one value: `bypassSecurityTrustHtml`, `…Style`, `…Script`, `…Url` and `…ResourceUrl`.

- Each returns a wrapper that means "I, the developer, have checked this myself". Angular believes you.
- The names are long and scary on purpose.
- There are correct uses, for example an embed URL that **you** built from an allowed video ID.
- A string that a seller, customer, URL or editable API field can change is **never** one of them.
- Putting the call inside a `| trustHtml` pipe does not make it safe. It only makes the bypass easier to use everywhere.

**Edge cases and exceptions:**

- **Video embeds.** Binding a seller's video URL to `<iframe [src]>` throws an error, because it is a resource URL. The right fix is to accept only a video **ID** and check it against a pattern. Build the URL yourself from a fixed host. Only then mark that string as trusted.
- **Markdown descriptions.** A Markdown library turns text into HTML. Bind its output with plain `[innerHTML]`, so Angular's sanitiser still runs. Never bypass because "the library already escaped it".
- **Server-rendered pages** are sanitised on the server too. So an attack removed there never reaches the browser's HTML.

> **Boundary check:** the sanitiser protects **the page**, not your data. The bad description was still in the database. It could reach an email template, a mobile app or a CSV export, which have no Angular sanitiser. Check and clean on the server too. The server side is covered in [Security & Identity · OWASP Top 10 for web and APIs — Cross-site scripting](#sec-owasp-web-api/h-5-cross-site-scripting-when-a-note-becomes-a-program).

Sanitisation is the first line of defence. [Chapter 9](#ng-http) adds two more:

- a **Content Security Policy** (the browser refuses scripts from domains you did not list);
- **Trusted Types** (the browser refuses plain strings in risky places like `innerHTML`).

With those on, the browser would have stopped even this bypass.

> **Mini-challenge:** A seller's "website" field is bound as `<a [href]="seller.website">Visit store</a>`. A seller types `javascript:alert(document.cookie)`. What is in the DOM, and what happens on click?

<details><summary>Answer</summary>

The URL sanitiser changes it to `unsafe:javascript:alert(document.cookie)` and logs a warning in development mode. The browser does not know an `unsafe:` scheme, so the click does nothing and no script runs. Still check it in the API (only `https:` URLs), so the value never reaches a template.

</details>

> **Mini-challenge:** Choose the tool for each job on the product page:
> (a) highlight the search word inside a product name;
> (b) move focus to the first wrong field after a failed submit;
> (c) show "Only 3 left" when stock is under 5;
> (d) show weights in kilograms or pounds by region.

<details><summary>Answer</summary>

- (a) A pure pipe that returns **pieces** (`{ text, match }[]`), shown with `@for` and `<mark>`. Do not build an HTML string and bind it with `[innerHTML]`. This keeps the product name as text, never as HTML.
- (b) A render hook (`afterNextRender` with an `injector`) after the error summary is drawn, then `focus()`.
- (c) `@if (stock() < 5)`: a plain template condition, no directive.
- (d) A pure pipe with the unit system passed as an argument (or read from the region token and passed in). It is display formatting used in many templates.

</details>

## Modern vs legacy, and the trade-offs

Start with the simplest tool that works.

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

"Seven tools," says Rohan. "Which column do I learn first?"

"**When NOT to use**," says Pooja. "All our trouble in month 5 came from there."

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Attribute directive with `host` | Reusable behaviour with no DOM searches | Zoom, tooltips, autofocus, click-outside, copy to clipboard | It needs its own HTML (make a component), or a class binding is enough | Safe with SSR, cleans up itself, very easy to test | Host listeners on `pointermove` or `scroll` start change detection for each event |
| `hostDirectives` | Combine behaviours without inheritance | Building blocks of a design system | Optional behaviour that only some instances need | Clear public API, reusable bricks | Hidden cost per instance. Behaviour is harder to see in templates |
| Custom structural directive | Business rules decide if a template exists | Permissions, feature flags, custom repeaters | Plain if/for (use `@if`, `@for`). Never as security | Reads like the business, typed context | One `*` per element. Microsyntax is unfamiliar |
| Pure pipe | Saved display formatting | Money, dates, units, relative time | Logic needs the state (`computed()`). Heavy work on big lists | Saved per place, very easy to test | Reference checks hide changes made in place |
| Impure pipe | The result depends on hidden state | Almost never in app code | Anything you could pass as an argument | Always up to date | Runs on every check of its view |
| Render hooks and `Renderer2` | Browser-only DOM work, grouped | Measuring, focus, widgets, observers | Calculating state, or anything a binding can do | Safe with SSR, no thrashing | What you create still needs cleanup |
| Sanitiser | XSS is still one of the most common web flaws | Always | The bypass, for anything users can change | On by default, depends on context | Removes what designers want, so people are tempted to bypass it |

### How other frameworks compare

| | Angular | React | Vue | Svelte |
|---|---|---|---|---|
| Reusable DOM behaviour | Attribute directives | Hooks plus refs | Custom directives | Actions (`use:`) |
| Measure after render | `afterNextRender` phases | `useLayoutEffect` | `onMounted`, `nextTick` | `onMount`, `tick` |
| Display transforms | Pipes | Functions plus `useMemo` | Functions or computed (Vue 3 removed filters) | Functions |
| Raw HTML | `[innerHTML]`, **sanitised** | `dangerouslySetInnerHTML`, **not sanitised** | `v-html`, **not sanitised** | `{@html}`, **not sanitised** |

All four escape text by default. Only Angular also cleans its raw HTML binding for you. For example, with `v-html` in Vue, nobody has to switch a guard off, because there is no guard. If you bypass Angular's, you throw away a real advantage.

### How to choose

> Use a **binding** if you can. If not, use an **attribute directive** with `host`, or a **component** if you need HTML. Use `@if`, or a **structural directive** when the rule is business logic. Format with **pure pipes** and calculate state with **`computed()`**. Touch the DOM only in **render hooks**, through **`Renderer2`** and **`DOCUMENT`**. Never ask the sanitiser to look away.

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

Seven small, complete examples. Behind each one, somebody had a bad day.

> [!IMPORTANT]
> Hiding a button with a permission directive is not security. The API must still check the permission.

All code is for Angular 22 with strict TypeScript and strict templates.

- File names follow the CLI's v20+ style (`zoom-on-hover.ts`, `discounted-price-pipe.ts`). Older projects use `zoom-on-hover.directive.ts` and `discounted-price.pipe.ts`.
- The storefront is zoneless (the default for new apps since v21). So signals, not Zone.js, update the screen.
- `DOCUMENT` is imported from `@angular/core`. Older code imports it from `@angular/common`, so check the docs for your version.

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

// Simran's rule: motion is opt-out for people who ask their OS for less of it.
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

The directive touches **only its host**. Every listener is a host listener or is registered with `DestroyRef`. Nothing runs on the server, and moving the mouse no longer starts change detection.

> **Boundary check:** the zoom changes only a CSS `transform`, so the layout around the card never moves. Suppose a design wanted the zoom to make the card bigger. Then every `pointermove` would recalculate the layout of the whole grid, and no directive pattern could help. Change the design.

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

`grant` has the type `Grant`, so a spelling mistake fails the build. Anjali's rule still applies: **the API checks the permission again**. This directive helps the user experience. It is not a lock ([Chapter 7](#ng-routing) covers guards, [Chapter 9](#ng-http) the API side).

### 3. Tooltip, built from bricks with `hostDirectives`

This is how the three bricks below fit together:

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

A screen reader reads the name ("About delivery estimates") and then the description (the hint). Keyboard users see the tooltip when the button gets focus and close it with Escape. The WCAG rule "content on hover or focus" asks for this.

The `.qc-tooltip` CSS goes in the **global** stylesheet, because the bubble sits under `<body>`, outside any component's own styles. This version sets the position once when it opens. To flip at screen edges and follow scrolling, Simran's design system uses the CDK Overlay ([Chapter 13](#ng-a11y-i18n)).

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

The component provides `protected readonly promoIndex = inject(PromoStore).index;` and imports `DiscountedPricePipe` and `CurrencyPipe`. After the fix, there are **48 calls on first drawing, 48 when promotions change, and zero at other times.** The pipe is pure. So Angular returns the **same** `PriceView` object on every check until an argument changes. So `@let price` creates nothing new on each check.

> **Boundary check:** the pipe's price is only for **display**. The server calculates what the shopper pays, and both sides must round the same way.
>
> - 8,950 cents at 15% off is 7,607.5 cents.
> - `Math.round` rounds halves up. .NET's `Math.Round` rounds halves to the even number by default.
> - Here both give 7,608. But at 7,606.5 they differ (7,607 against 7,606).
>
> The rounding modes are compared in the [Fintech cheat sheet — Rounding modes](#fin-cheatsheet/h-rounding-modes).

"The card and the basket differ by one cent," says Rohan. "Does anybody care?"

"One cent, times how many orders?" asks Seema.

### 5. Relative time: a pure pipe with a clock, or a `computed()`

The tempting version reads the clock inside an impure pipe (`transform(at) { return format(Date.now() - at); }` with `pure: false`). It runs on every check. Under zoneless it can **freeze**, because nothing tells Angular that time has passed. For example, the page says "5 minutes ago" through the whole lunch break. The fix is to make time an **input**: one shared clock signal ticks every 30 seconds.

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

Both update every 30 seconds, work without zones, and do nothing in between. Option B is better here, because "late" also controls a class, a badge and, in [Chapter 5](#ng-signals), a dashboard counter.

### 6. Measuring the sticky header with `afterNextRender`

The product page has a sticky header (it stays at the top) with a sticky sub-menu under it. The header's height changes when the offer banner closes or a web font loads. A fixed `64px` broke on the first phone with large text.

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

TypeScript measures, and CSS arranges. No other component needs to know the header's height, and nothing runs on the server.

### 7. The safe product-description renderer

The real fix for Thursday was not a better bypass. It was a **better way to store the content**. Sellers do not need to send HTML to get a coloured size chart.

Vivek's API now accepts descriptions as **structured blocks** (typed pieces of data). The storefront shows them with normal templates, where every string is escaped.

About 12,000 older listings still have HTML descriptions. For those, the API runs an HTML sanitiser with an allowlist (list of allowed tags) when they are saved. The storefront binds them with plain `[innerHTML]`, so Angular's sanitiser runs too. There are two guards, and neither is switched off.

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

Sometimes you need sanitised HTML **outside** a binding (a third-party editor that wants a string). Then ask the sanitiser to clean it. Do not bypass it:

```ts
import { SecurityContext, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

const sanitizer = inject(DomSanitizer); // inside an injection context
const clean: string = sanitizer.sanitize(SecurityContext.HTML, untrustedHtml) ?? '';
```

### Production guardrails

- [ ] **No global `document` or `window`** in components, directives, pipes or services. Inject `DOCUMENT` and check `isPlatformBrowser(inject(PLATFORM_ID))`. The ESLint rule `no-restricted-globals` enforces it.
- [ ] **Directives touch only their host.** No `querySelector`. Use `viewChild()` for your own template and inputs for the rest.
- [ ] **Every listener, observer, timer and added node has an owner**: a host listener (Angular cleans it up) or a `DestroyRef.onDestroy`.
- [ ] **Very frequent events** that only change a style use `Renderer2.listen` inside a render hook, not `host`.
- [ ] **Measure and set up in `afterNextRender`**, with `earlyRead` for reads and `write` for writes. Never in the constructor, `ngOnInit` or `ngAfterViewInit`.
- [ ] **Pipes are pure.** Any `pure: false` needs a written reason in the PR (pull request). An old value from a pure pipe means something changed an object in place earlier.
- [ ] **Money stays in whole minor units** (cents) until a locale-aware pipe formats it.
- [ ] **Structural directives** draw again only when the result changes, and declare `ngTemplateContextGuard`.
- [ ] **Permission directives are for user experience only.** The API checks every permission again.
- [ ] **Lint bans `bypassSecurityTrust*`** (`no-restricted-syntax`), with an allowlist for the one or two reviewed exceptions.
- [ ] **Rich text written by users** is structured data where possible. HTML is cleaned with an allowlist on the server and bound with plain `[innerHTML]`.
- [ ] **Sanitiser warnings in development mode fail the end-to-end tests** ([Chapter 14](#ng-testing)).
- [ ] **Animated directives respect `prefers-reduced-motion`.**

## War stories

A bubble, a clock and a link. Three small things, until somebody looked closely.

> **Production war story:** *The tooltips that lived longer than their pages.* A team added tooltip bubbles to `<body>` to get around `overflow: hidden`. That is the right idea. They removed them on `mouseleave` but not on **destroy**. If the page changed while a tooltip was open, the bubble stayed over the next page for ever. **Lesson:** anything you add outside your host needs `DestroyRef` cleanup. "The user always moves the mouse away first" is not a cleanup plan.

> **Production war story:** *The label that stopped at "5 minutes ago".* After a move to zoneless, a dashboard's "updated 5 minutes ago" stopped changing. An impure pipe read `Date.now()`. Under Zone.js, other background timers started change detection often enough to look correct. Zoneless removed this accidental heartbeat. **Lesson:** an impure pipe that "works" usually depends on change detection that something else starts. Make time a clear signal.

> **Production war story:** *`unsafe:` saved the day.* In year 2, a seller set their store website to a `javascript:` URL. Angular showed it as `unsafe:javascript:…`, and the click did nothing. A warning in a support engineer's console led to the report. Vivek added an API check (only `https:` URLs) that afternoon. **Lesson:** the sanitiser works every day that you leave it on. Check in the API too.

## Interview corner

A few sentences are enough for each answer. Start with a number or a person. For example, begin the first one with 48 prices and forty thousand calculations.

**Q: Pure vs impure pipes: what's the difference, and why do impure pipes hurt?**
A pure pipe runs only when its arguments change (by value for simple types, by reference for objects). Angular saves the last result for each place. An impure pipe runs on every check of its view. This multiplies with the number of rows and how often checks happen. An old value in a pure pipe means something changed an object in place earlier. Replace it, do not change it. More in [Tier 1](#ng-interview-tier1).

**Q: How do you write a custom structural directive?**
Inject `TemplateRef` and `ViewContainerRef`. React to signal inputs in an `effect`, and call `createEmbeddedView(template, context)` or `clear()`. Support `else` with a second `TemplateRef` input. Add a static `ngTemplateContextGuard` to give the context a type. Know that `*` is a short form of `<ng-template>` with microsyntax bindings. See [Tier 1](#ng-interview-tier1).

**Q: Why not `document.querySelector` in a directive?**
It goes outside the host and finds the wrong element. It breaks SSR (Node has no global `document`). It goes around the renderer, and listeners added to the result usually leak. Use host bindings, `viewChild()`, `ElementRef` for your own host, `Renderer2` for writes, and render hooks for timing. Practise it in the [live-coding bank](#ng-interview-practical).

**Q: `afterNextRender` or `ngAfterViewInit` for measuring?**
`afterNextRender`. It runs only in the browser, after drawing, and its phases group reads and writes across components to avoid layout thrashing. `ngAfterViewInit` also runs on the server and does not group them. See [Tier 2](#ng-interview-tier2).

**Q: A colleague wants `bypassSecurityTrustHtml` to keep a designer's styling. Your answer?**
No. Any field that a user can edit becomes stored XSS (a saved attack that hits every visitor). Change how the content is stored (structured blocks, styled by your CSS). Clean HTML on the server with an allowlist. Keep Angular's sanitiser on, and add CSP and Trusted Types. This is a popular [Tier 3](#ng-interview-tier3) question.

## Check your understanding

1. Why did `document.querySelector('.product-image')` make all 48 zoom directives act on the first card?

<details><summary>Answer</summary>

It searches the whole document and returns the first match. Every directive ran the same search and got the same element. A directive should use its own host, through `host` bindings or `ElementRef`.

</details>

2. A pure pipe shows an old price after a new promotion is added with `rules.push(rule)`. What is the bug, and what is the fix?

<details><summary>Answer</summary>

The array was changed in place, so its reference did not change, and the pure pipe reused its saved result. Replace the array (`signal.update(list => [...list, rule])`). Do not make the pipe impure.

</details>

3. What happens if you call `getBoundingClientRect()` in a constructor during SSR? And in `afterNextRender`?

<details><summary>Answer</summary>

In the constructor on the server there is no layout and, with globals, no `document` at all. You get an error or a zero that means nothing. `afterNextRender` never runs on the server. In the browser it runs after drawing, when layout exists.

</details>

4. Which of these does Angular's sanitiser stop: `<script>` in `[innerHTML]`, an `onerror` attribute in `[innerHTML]`, a `javascript:` URL in `[href]`, HTML set with `nativeElement.innerHTML`?

<details><summary>Answer</summary>

The first three: scripts and event attributes are removed, and the URL gets an `unsafe:` prefix. The last one goes around Angular completely, so nothing checks it.

</details>

5. "Order is late" controls a red row, a badge and a dashboard counter. Pipe or `computed()`?

<details><summary>Answer</summary>

`computed()`. Code needs the value, not only a template. A pipe can only feed the template it is in.

</details>

6. You need hover and focus tracking on buttons, tabs and menu items. Base class or `hostDirectives`?

<details><summary>Answer</summary>

`hostDirectives` with a small `FocusHover` brick. Composition works across unrelated components. It avoids the limit of one parent class, and keeps the brick's inputs private unless you list them.

</details>

## Key takeaways

1. **Components bring a template, attribute directives change their host, structural directives stamp templates.** Built-in control flow replaced most structural directives.
2. **A directive owns its host and nothing else.** The `host` property gives listeners and bindings that clean up by themselves and work on the server.
3. **Compose with `hostDirectives`**, and show only the inputs and outputs that you list.
4. **Structural directives** are `TemplateRef` + `ViewContainerRef` + a context typed by `ngTemplateContextGuard`. `*` is a short form of `<ng-template>`.
5. **Pure pipes remember results by argument reference.** An old value means something was changed in place. An impure pipe costs more with every check.
6. **Pipe for display, `computed()` for state.** Time is a clear signal, never a hidden `Date.now()`.
7. **No browser globals:** inject `DOCUMENT`, check `PLATFORM_ID`, write through `Renderer2`, measure in `afterNextRender` phases, clean up with `DestroyRef`.
8. **Angular cleans HTML and URL bindings and refuses untrusted resource URLs.** Treat `bypassSecurityTrust*` as banned for user content. The safest HTML is no HTML.

Next: a year later, QuickCart's header says the cart is empty, but the cart page shows three items. The cause is one line in a `providers` array. Go to [Chapter 4: Dependency injection in depth](#ng-di).

## Next steps

- [Chapter 4 · Dependency injection in depth](#ng-di)
- [Chapter 12 · SSR, hydration and Core Web Vitals](#ng-ssr)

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
