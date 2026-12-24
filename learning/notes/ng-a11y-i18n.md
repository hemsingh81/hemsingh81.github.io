---
title: Chapter 13 · Accessibility, internationalisation and design systems
track: Angular
date: 2026-12-01
summary: A check before launch, three new languages and three different buttons pushed QuickCart to plain HTML elements, focus control, live regions, Angular Aria and the CDK, design tokens with one shared component library, and translation at build time with @angular/localize.
---

Somebody presses **Add to cart** and listens. Silence. They press again. There is no error and no alarm, and nobody at QuickCart knows that anything is wrong. After this page, you can build screens that answer a keyboard and a screen reader. All your teams can share one button, and the shop is ready for new languages.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a screen reader understands your page
- Use plain HTML elements before ARIA
- Control keyboard focus and announce silent updates
- Share design tokens and components across apps
- Translate an app with `@angular/localize`

## In short

Some apps only work with a mouse, only speak English and have three different "Buy" buttons. Such an app is not ready for Europe. You'll repair all three.

## Words you need

| Word | Simple meaning |
|---|---|
| Accessibility (a11y) | Anyone can use the app, whatever their body or senses |
| Screen reader | Software that reads the screen aloud |
| WCAG | The world standard for accessible web pages |
| Focus | Which element the keyboard is on now |
| Focus trap | Tab stays inside a dialog |
| ARIA | Attributes that tell screen readers what something is |
| Live region | An area whose changes are read aloud |
| CDK | Angular's kit of behaviour without a look |
| Design token | A named design value, such as a colour |
| Design system | Shared rules and components for one look |
| i18n | Making an app ready for many languages |
| Locale | A language plus region, such as `de-DE` |
| ICU | A way to write plurals and word forms in text |
| RTL | Right-to-left writing, such as Arabic |

## The crisis

It starts with a video call. Read it slowly, and listen for what is missing.

### Monday, six weeks before the EU launch

Monday, 09:38. Pooja has the video call open on the big screen. The coffee is still too hot to drink.

Meera is telling the room that this call is "just a formality before Europe". Nobody in the room has ever watched a blind person try to buy something from QuickCart. In forty minutes, everyone will have.

It is year 3. QuickCart's shop launches in Germany and France in six weeks, and in Japan two months later. The European Accessibility Act has applied to online shops in the EU since 28 June 2025. So Meera books an outside accessibility audit (check) before a single euro changes hands.

**09:40.** The video call starts. The audit company's lead tester has used a screen reader every working day for twenty years. She shares her screen. The room hears NVDA, a free Windows screen reader, at a speed nobody else can follow. She opens the product page for QuickCart's best-selling noise-cancelling headphones and presses Tab.

> "Link, QuickCart home. Button. Button. Button."

The search, wishlist and account icons in the header have no names. To her they are three identical, unknown doors.

**09:47.** At checkout she needs a delivery country. The country picker is a custom dropdown that Rohan built in month 5: a `<div class="qc-select">` with a `(click)` handler and a hand-drawn arrow. Tab jumps straight over it. She finds the text "Germany" with NVDA's reading keys, but Enter does nothing.

> "I can't choose a country, so I can't buy anything. For me, your shop is closed."

**09:58.** Back on the product page, she presses **Add to cart**. Silence. The header badge changed from 0 to 1, but nothing told her. She presses again. Silence. Once more. The cart now holds **three** pairs of headphones at €299 each.

> "If I hadn't checked, I'd have paid €897 for one pair of headphones."

**10:06.** She opens a size guide. A modal (a box on top of the page) appears, but focus stays on the page behind it. Tab moves through links hidden under the cover. Escape does nothing.

**10:15.** Pooja, who leads the Storefront team, tries the same steps with only a keyboard. She cannot see where she is. The global CSS reset, copied from a blog post in launch month, starts with `*:focus { outline: none; }`.

Wednesday's written report lists **112 issues, 23 of them blockers**, each linked to WCAG:

| Finding | WCAG 2.2 criterion |
|---|---|
| Country dropdown cannot be used by keyboard | 2.1.1 Keyboard (A), 4.1.2 Name, Role, Value (A) |
| Cart updates not spoken | 4.1.3 Status Messages (AA) |
| No visible focus anywhere | 2.4.7 Focus Visible (AA) |
| Grey "was" prices, `#9ca3af` on white, about 2.5:1 | 1.4.3 Contrast (Minimum) (AA) |
| CarouselKit top slider plays by itself with no pause | 2.2.2 Pause, Stop, Hide (A) |
| Fixed "Free delivery" banner covers links that have focus | 2.4.11 Focus Not Obscured (Minimum) (AA) |

Rohan reads the dropdown finding twice. "That one is mine," he says quietly. "The plain select looked different on Windows and Mac, and the design asked for this exact look."

Simran, QuickCart's UX (user experience) designer, shakes her head. "The design said *make it look like this*. It never said *make it a div*. It never said how it should behave with a keyboard. That is my fault as much as yours. We will fix it together."

### Tuesday: the other two fires

Meera calls the launch meeting. Seema, the CFO (finance head), has a price from a translation company and one question: "How many strings (pieces of text)?"

Pooja runs a search. She finds about **3,100 English strings written into the code** across 640 templates, and **212 places** that join pieces of text in code:

```ts
// Real lines from the storefront, year 3
const badge = 'Only ' + stock + ' left!';
const price = '€' + product.price.toFixed(2);
const eta = 'Arrives ' + (date.getMonth() + 1) + '/' + date.getDate();
```

None of these can be translated. German puts words in a different order. French writes `1 299,00 €`. `3/4` means 3 April in Berlin and March 4 in New York. The yen has no decimal places, so `¥129,900.00` looks broken to every shopper in Tokyo.

Then Simran puts three screenshots next to each other:

- The **Storefront** team's `<qc-btn>`: a `<div>` with a click handler. You cannot focus it, and it has no role.
- The **Checkout** team's `.btn-primary`, copied from an old CSS framework, in a slightly different blue.
- **QuickCart Admin's** Angular Material buttons, in a third blue with rounder corners.

"I counted. There are **seventeen different blues** in our CSS and three button heights. We do not have a design system. We have a design rumour."

Meera asks her usual questions: "What does it cost? And what happens at 3 a.m.?"

You say, "At 3 a.m., a blind shopper in Lyon tries to buy a kettle and cannot. No alarm goes off, because nothing is *down*."

Suresh, the SRE (keeping the site running) lead, looks pained. "That is worse than an outage. At least an outage is loud."

The plan fits on one slide. Simran leads a six-week team with three streams: **fix the blockers**, **build one shared UI library on design tokens**, and **make every string translatable**.

This is that slide, with the problems each stream solves:

```mermaid
mindmap
  root((EU launch readiness))
    Fix the blockers
      Names for icon buttons
      A keyboard-proof country picker
      Announced cart updates
      Focus kept inside dialogs
      Visible focus and enough contrast
    One shared UI library
      Design tokens
      One Button for three teams
      One brand blue instead of seventeen
    Every string translatable
      3,100 hard-coded strings
      212 concatenations in code
      German, French and Japanese formats
```

## How it works in plain English

First, every shopper must be able to use the shop. Then all teams build the same button. And then that button learns German.

> [!IMPORTANT]
> Use a real button or link when you can. ARIA changes what is announced, but it adds no keyboard support.

### Why accessibility matters: people, business and law

**In plain English:** accessibility means anyone can use your shop, whatever their body, senses or situation. "It works for me" covers only one kind of shopper.

**The everyday analogy:** ramps in the pavement at road crossings. Wheelchair users fought for them. Now prams, suitcases and delivery trolleys use them all day. But everyone can see a missing ramp. A missing accessible name cannot be seen by any sighted person on your team. That is why nobody at QuickCart noticed for three years.

**People.** The World Health Organization estimates that about one in six people worldwide live with a serious disability. Add short-term cases: a broken wrist, a phone in bright sunlight, a parent holding a baby. Accessible design helps all of them.

**Business.** Every shopper who cannot finish checkout is lost money. Accessible sites are also usually easier to test, better for search (search engines read the same meaning as screen readers) and easier for everyone.

**Law.** In the EU, the **European Accessibility Act** (Directive (EU) 2019/882) has applied since 28 June 2025. It covers online shop services, among others. Very small companies that provide services are excused. Each member state enforces it and sets the penalties. The standard it relies on, EN 301 549, currently points at WCAG 2.1 AA.

Most teams aim for **WCAG 2.2 AA**. It keeps nearly all of 2.1 and adds rules such as minimum target size and focus not hidden.

In the **US**, courts and the Department of Justice have treated shop websites as covered by the ADA (disability law) in many cases. Lawsuits are common, and settlements usually point at WCAG 2.1 or 2.2 AA. This is not legal advice: talk to a lawyer about your markets.

**A worked example: what a closed shop costs.** Take an illustrative 10,000 checkout tries in launch week in Germany. Say just 2% of those shoppers depend on a keyboard or a screen reader. That is 200 people who meet Rohan's country picker and leave. At an illustrative average basket of €120, that is €24,000 of orders lost in one week, because of one `<div>`. No error is logged and no alarm goes off. To the server, those shoppers simply never pressed **Pay**.

> **Boundary check:** meeting WCAG is the minimum, not a promise of a good experience. A page can pass every rule and still be tiring to use. The EAA (European Accessibility Act) is aimed at services for consumers, so QuickCart Admin is outside it. But job law usually expects fair changes for staff (check with a lawyer). And PayGate's card `iframe` is still your checkout: a shopper cannot tell whose code failed them.

> **Aha!** WCAG's four principles spell **POUR**: content must be **Perceivable** (you can sense it), **Operable** (you can use it), **Understandable** and **Robust** (works with many tools). Every finding above breaks at least one.

### The accessibility tree: what assistive technology actually sees

**The everyday analogy:** a waiter reads the menu aloud to a guest who cannot see it. The waiter reads what is *written*: dish names, prices, "contains nuts", never the photos. But a waiter can make things up, and the browser cannot. If the tree says "button" with no name, that is all the shopper hears.

Your browser builds two trees from your HTML. One is the DOM. The other is the **accessibility tree**. There, every useful node has:

- a **role** (button, link, combobox);
- a **name** ("Add to cart");
- a **state** (expanded, checked, disabled);
- and sometimes a **value**.

Screen readers, voice control and switch devices read this tree, not your pixels.

```mermaid
flowchart LR
  subgraph WRITE["What you write"]
    DOM["HTML elements<br/>plus ARIA attributes"]
  end
  subgraph BUILD["What the browser builds"]
    AX["Accessibility tree<br/>role, name, state, value"]
  end
  subgraph READ["Who reads it"]
    SR["Screen readers<br/>NVDA, VoiceOver, TalkBack"]
    VC["Voice control<br/>says: click Add to cart"]
    SW["Switch devices and<br/>braille displays"]
  end
  DOM --> AX
  AX --> SR
  AX --> VC
  AX --> SW
```

| You write | Role | Focusable? | Enter and Space work? |
|---|---|---|---|
| `<div class="btn" (click)="add()">Add to cart</div>` | generic | No | No |
| `<button type="button" (click)="add()">Add to cart</button>` | button, named "Add to cart" | Yes | Yes, for free |

The `<div>` *looks* like a button. To the accessibility tree it is just text that reacts to mouse clicks. That is the whole audit in one row.

**A worked example: how the header search button got its name.** The browser works out each name from several sources in a fixed order of priority. This is what it found on the search icon, before and after the fix:

| Source, in precedence order | Before | After |
|---|---|---|
| `aria-labelledby` | none | none |
| `aria-label` | none | "Search" |
| Content inside the element | an `<svg>` with no title | hidden by `aria-hidden="true"` |
| `title` attribute | none | none |
| **Computed name** | **empty, so NVDA says "Button"** | **"Search, button"** |

> **Boundary check:** the DevTools Accessibility panel shows one browser's tree. NVDA with Firefox, VoiceOver with Safari and TalkBack with Chrome each read it a bit differently. So the panel tells you what you *sent*, not what every shopper *hears*.

**Edge cases and exceptions:**

- **`display: none` and `visibility: hidden`** remove an element from the tree. `opacity: 0` and moving off screen do not. That is why the `.qc-visually-hidden` class clips the text and does not hide it.
- **`aria-hidden="true"` on a parent** hides everything inside it, including buttons that can take focus. They then get focus but say nothing. That is the "blank page" war story below.

### Semantic HTML first, and the first rule of ARIA

**In plain English:** the browser already includes buttons, links, checkboxes and selects that work with keyboards, screen readers and voice control. Use them. Use ARIA only when HTML really has nothing that fits.

**The everyday analogy:** a real door and a door painted on a wall. They may look the same, but the painted one needs you to add hinges and a handle yourself. ARIA is a sign that says "this is a door". It does not add the hinges.

**ARIA** (Accessible Rich Internet Applications) is a set of attributes such as `role`, `aria-expanded` and `aria-label`. They change the accessibility tree by hand. It is a promise: if you write `role="button"`, you must add focus, Enter, Space and a name yourself. ARIA changes what the tree *says*. It never adds behaviour.

The W3C's *Using ARIA* note starts with **the first rule of ARIA**. If a plain HTML element already has the meaning and behaviour you need, use it. Do not change another element with ARIA. For example, "standard or express delivery" is a choice between two radio buttons. HTML already has them, so nobody has to write a `role`.

The Authoring Practices say it directly: no ARIA is better than bad ARIA, because wrong ARIA lies to the user. The other rules, in plain words:

- do not change the meaning of plain elements without need;
- every interactive ARIA control must work with a keyboard;
- never hide an element that can take focus with `aria-hidden="true"`;
- every interactive element needs an accessible name.

The header fix removed three blockers in ten minutes:

```html
<!-- Before: an unnamed icon button -->
<button (click)="openSearch()"><qc-icon name="search" /></button>

<!-- After: a name for the accessibility tree, and the icon hidden from it -->
<button type="button" (click)="openSearch()" aria-label="Search" i18n-aria-label="@@header.search">
  <qc-icon name="search" aria-hidden="true" />
</button>
```

> **Try this yourself:** In Chrome or Edge DevTools, select any button and open the **Accessibility** panel to see its role and name. Then do the same for a `<div>` with a click handler.

> **Boundary check:** plain elements have their own odd points. A `<button>` inside a `<form>` is `type="submit"` by default, so a click submits the form. A `disabled` button leaves the Tab order. So a tooltip (small help text) that explains *why* it is disabled cannot be reached by keyboard. When the explanation matters, use `aria-disabled="true"` and block the action in code.

**Edge cases and exceptions:**

- **Label in Name (WCAG 2.5.3).** Voice control users say what they *see*: "click Add to cart". Suppose the visible text is "Add to cart" but `aria-label="Purchase item"`. Then the command fails. An `aria-label` must contain the visible label, best at the start.

> **Mini-challenge:** Rohan's first "fix" for the dropdown is `<div role="button" tabindex="0" (click)="toggle()">Germany</div>`. NVDA now says "Germany, button". Is it fixed?

<details><summary>Answer</summary>

No. It can take focus and has a name. But `(click)` on a `<div>` does not fire on Enter or Space. Only a real `<button>` turns those keys into clicks. And the role is wrong: a country picker is a combobox or a select. Every bit of ARIA he adds is another promise to keep by hand.

</details>

### Keyboard support: Tab order, roving tabindex and active descendant

Keyboard users move *between* controls with Tab and Shift+Tab. *Inside* a group control (a toolbar, tab list, list box or grid) they use the arrow keys. A toolbar with twelve buttons should not need twelve Tab presses. There are two usual ways.

**Roving tabindex.** Exactly one item in the group has `tabindex="0"`. The others have `tabindex="-1"`. Arrow keys move the `0` and call `focus()` on the new item. Think of one "you are here" sticker moved along a row of doors.

```text
Toolbar:     [ Bold ]  [ Italic ]  [ Underline ]
tabindex:        0         -1           -1
             one Tab stop for the whole group

Press ArrowRight:
tabindex:       -1          0           -1
             Italic holds the sticker and the focus
```

**Active descendant.** Focus never leaves one element, usually a text box. Its `aria-activedescendant` attribute holds the `id` of the option that is "focused" in name only. The screen reader speaks that option. This suits a combobox, where the user keeps typing while moving through suggestions with the arrows.

> **Aha!** The best roving tabindex is one you do not write. Plain radio buttons with the same `name` already give you one Tab stop and arrow key movement. QuickCart's shoe size picker became styled `<input type="radio">` elements and lost 80 lines of custom keyboard code.

**A worked example: Pankaj's order status filters.** Admin's order screen has a toolbar of six status chips (small buttons) and then the orders table. The chips are New, Picking, Packed, Shipped, Delayed and Returned. Before roving tabindex, every chip was a Tab stop:

| Pankaj wants to reach | Tab presses before | Tab presses after |
|---|---|---|
| The **Delayed** chip | 5 | 1, then 4 ArrowRight |
| The first row of the table | 7 | 2 |

Over a ten-hour shift, that saves hundreds of key presses.

> **Boundary check:** focus order follows the **DOM order**, not the order you see. CSS `order`, `flex-direction: row-reverse` or grid placement can make them different, which fails WCAG 2.4.3 Focus Order. Never use a positive `tabindex` (1, 2, 3). It moves the element ahead of everything else on the page, and nobody can maintain it.

**Edge cases and exceptions:**

- **The sticker holder is deleted.** If the chip with `tabindex="0"` disappears, the whole group leaves the Tab order. Move the `0` to a neighbour first.
- **Active descendant and reused rows.** `aria-activedescendant` must point to an `id` that exists in the DOM. In a virtual scroll list (only visible rows exist), the active option may have been removed. Keep it rendered, or scroll it into view first.

### Focus management: route changes, dialogs and traps

**Focus** is the "you are here" mark for keyboard and screen reader users. Single-page apps break it in two common ways.

**The everyday analogy:** a museum guide says "this is the Egyptian room" as the group walks in. An app that changes the view without moving focus is like a guide who changes rooms silently. The group is left facing a wall.

**Route changes.** A normal page load makes the screen reader start from the top. In Angular, the router swaps components and nothing tells assistive technology. The link you clicked may be destroyed, so focus falls back to `<body>`.

The fix: give every route a `title` (Angular writes it to `document.title`). After each navigation, when the view has rendered, move focus to the main heading with `tabindex="-1"`. Skip the first navigation, because the browser handles the first load.

**Dialogs.** A modal has four jobs. Move focus *in*. Keep Tab going round *inside* (a **focus trap**). Close on Escape. Put focus *back* on the button that opened it. The plain `<dialog>` element opened with `showModal()` does most of this. The page behind cannot be used, Escape closes it, and focus moves in. The CDK's `Dialog` service (`@angular/cdk/dialog`) adds Angular support. It traps focus, puts it back on close and sets `role="dialog"` and `aria-modal`.

```mermaid
sequenceDiagram
  participant U as Keyboard user
  participant B as Size guide button
  participant D as Dialog
  participant P as Page behind
  U->>B: Enter
  B->>D: open, focus moves to the dialog heading
  D->>P: page becomes inert
  U->>D: Tab, Tab, Tab
  D->>D: focus cycles inside the trap
  U->>D: Escape
  D->>P: page interactive again
  D->>B: focus restored to the button
```

> **Watch out!** Only *modal* things trap focus. A cookie banner or chat box that traps focus fails WCAG 2.1.2 No Keyboard Trap. And when the focused element disappears (a shopper removes a cart line), move focus somewhere sensible, such as the next line or the cart heading.

**A worked example: removing cart lines.** Geeta's cart has three lines and she uses a keyboard. This is where focus goes each time she presses **Remove**:

| She removes | Focus moves to | What the screen reader says |
|---|---|---|
| Line 2 of 3 | Line 3's product name, now line 2 | "Kettle, link" plus "Removed headphones" from the live region |
| Line 2 of 2, the last one | Line 1's product name | "Toaster, link" plus "Removed kettle" |
| Line 1 of 1 | The cart heading | "Your cart is empty, heading level 1" |

Without this rule, focus falls to `<body>`, and her next Tab starts at the top of the page.

> **Boundary check:** move focus only when the user's situation changed: a new page, a dialog, or a deleted element. If you move it because data refreshed or a short message appeared, you pull a screen reader user away from what they were reading.

**Edge cases and exceptions:**

- **Query string navigation.** Category filters that write `?brand=sony` to the URL also fire `NavigationEnd`. Moving focus to the `<h1>` on every filter click is very annoying. Skip it when only the query string or fragment changed.
- **The opener is gone.** The button that opened a dialog may be destroyed while the dialog is open (the list rendered again). Then focus cannot go back to it. Put it on a stable parent, such as the section heading.

### Live regions: making silent updates audible

**In plain English:** sometimes the screen changes without the user moving there. Sighted people notice it from the side of their eye. A live region gives screen reader users the same side view.

**The everyday analogy:** a station loudspeaker. "The next train on platform 2 is the 10:15" waits for a quiet moment: **polite**. "Stand clear, this train does not stop here" cuts across everything: **assertive**. A station repeats itself, but a live region says each message once.

The silent cart is a **status message** problem (WCAG 4.1.3): something changed without moving focus. A **live region** is an element the screen reader watches. When its text changes, the reader speaks it. `aria-live="polite"` (or `role="status"`) waits for a pause, which suits "Added to cart". `aria-live="assertive"` (or `role="alert"`) interrupts, which suits "Payment failed".

Two traps catch everyone. The region must **already exist** before its text changes. A region that appears with text already inside is often not spoken. And regions spread across components compete with each other, and disappear with their components.

The CDK's `LiveAnnouncer` (`@angular/cdk/a11y`) solves both. It keeps one hidden live element attached to the document. `announce(message, politeness)` clears it and sets the new text after a short delay, so screen readers notice. It returns a `Promise` that resolves when the text is in place.

```mermaid
sequenceDiagram
  participant S as Shopper
  participant C as Add to cart button
  participant St as CartStore
  participant LA as LiveAnnouncer
  participant SR as Screen reader
  S->>C: Enter
  C->>St: add product
  St->>St: API succeeds, lines updated
  St->>LA: announce, polite
  LA->>SR: live region text changes
  SR->>S: Headphones added to cart. Items in cart: 1
```

**A worked example: the €897 headphones, again.** With the fix, the lead tester presses **Add to cart** twice quickly, on purpose:

| Time | What happens | What she hears |
|---|---|---|
| 0.4 s | Server confirms; badge says 1 | "Headphones added to cart. Items in cart: 1" |
| 1.0 s | Server confirms; badge says 2 | "Headphones added to cart. Items in cart: 2" |

Now she *knows* she has two pairs. The message did not stop the double add. It let her hear it.

> **Boundary check:** spoken messages disappear quickly. A screen reader user cannot scroll back to hear "Payment failed" again. Anything the shopper must act on also needs text that stays on the page, best next to the control. If it blocks progress, move focus there.

**Edge cases and exceptions:**

- **Identical messages.** If you set the same text twice, it may not be spoken the second time, because nothing changed. `LiveAnnouncer` clears the region first. That is one reason to use it and not write your own.
- **Floods.** Twenty polite messages a second get queued or dropped. Speak the result ("Showing 48 TVs"), not every step.

> **Aha!** "Items in cart: 1" writes the count as a label, so you need no plural rules at all. That matters, because `$localize` in TypeScript does not support ICU plurals.

### Seeing and moving: contrast, focus, motion, zoom and reflow

**The everyday analogy:** road signs are designed for an older driver at night in fog. Nobody complains that they are too clear on a sunny afternoon.

| Check | WCAG 2.2 AA target | QuickCart fix |
|---|---|---|
| Normal text contrast | at least **4.5:1** | "Was" prices changed from `#9ca3af` (about 2.5:1) to `#4b5563` (about 7.6:1) |
| Large text, about 24px, or 18.66px bold | at least **3:1** | Headings checked in both themes |
| Focus rings, control borders, meaningful icons | at least **3:1** (1.4.11) | A 3px focus-token outline with offset |
| Focus visible and not hidden (2.4.7, 2.4.11) | Always visible, never fully covered | Removed `outline: none`. Added `scroll-padding-block-end` under the fixed banner. |
| Target size (2.5.8) | At least **24 × 24 CSS px**, with exceptions | Buttons are 44px tall |
| Reflow (1.4.10) | Usable at **320 CSS px** wide (1280px at 400% zoom) with no sideways scrolling | Fixed widths removed from product grids |
| Resize text (1.4.4) | Works at **200%** | `rem` everywhere, no text boxes with a fixed height |
| Pause, Stop, Hide (2.2.2) | Content that moves by itself for over 5 seconds can be paused | CarouselKit autoplay off, plus a visible pause button |

Two media queries belong in every style sheet. `prefers-reduced-motion: reduce` turns off parallax (layers moving at different speeds), auto-play and big movements, for people with balance disorders. `forced-colors: active` detects Windows contrast themes. There your colours are replaced, and things drawn only with a background colour or `box-shadow` can disappear. Use real borders and outlines.

**A worked example: why the grey "was" price failed.** Contrast is the ratio `(L1 + 0.05) / (L2 + 0.05)`. L1 and L2 are the brightness (relative luminance) of the lighter and darker colours. It runs from 0 (black) to 1 (white):

| Colours | Darker luminance | Ratio | 4.5:1 for normal text? |
|---|---|---|---|
| `#9ca3af` on white | about 0.364 | 1.05 / 0.414 = **about 2.5:1** | Fails |
| `#4b5563` on white | about 0.089 | 1.05 / 0.139 = **about 7.6:1** | Passes |
| `#1d4ed8` on white | about 0.107 | 1.05 / 0.157 = **about 6.7:1** | Passes |

> **Boundary check:** the formula uses only two colours. Text over a photo has a different ratio at every pixel. Thin fonts are harder to read than their ratio suggests. Placeholder text counts as text. WCAG excuses disabled controls and logos, but "excused" does not mean "readable".

**Edge cases and exceptions:**

- **A focus ring in the same colour as the button.** A blue outline pressed against a blue button cannot be seen. Use `outline-offset` so the ring sits on the page background, or use a ring with two colours.
- **`prefers-reduced-motion` does not mean "no movement".** A short fade to confirm "added to cart" is fine. Parallax is not.

### Three layers of help: Angular Aria, the CDK and Angular Material

Think of furniture.

- The **CDK** is a box of good hinges and drawer rails.
- **Angular Aria** is ready-built, unpainted cabinets: the doors open correctly, and you choose the paint.
- **Angular Material** is a finished kitchen in Material Design style.

Kitchen cabinets do not change after fitting, but these libraries release new versions. Your design system gets their changes, good and bad, every time you upgrade.

| Layer | What it gives you | Styling | Use it for |
|---|---|---|---|
| **Angular Aria** (`@angular/aria`, stable in v22) | Directives with no look, which follow WAI-ARIA patterns: roles, states, keyboard behaviour, focus | None. You design every pixel. | Your own design system: patterns such as listbox, combobox, tabs and menus. Check the Angular Aria docs for the current list. |
| **Angular CDK** | Building blocks: overlay, a11y (`FocusTrap`, `LiveAnnouncer`, `FocusMonitor`, key managers), virtual scroll, drag and drop, layout, text direction | None | Pop-ups, spoken messages, focus tools, big lists, drag and drop |
| **Angular Material** | Finished, accessible components | Material Design, styled with design tokens | Internal tools such as QuickCart Admin |

> **Legacy vs modern:** Before Angular Aria, teams either took Material's look, or built behaviour by hand on CDK key managers. They often got the keyboard behaviour slightly wrong. Libraries with no look in other ecosystems (React Aria, Radix, Headless UI) proved the idea: keep *behaviour* apart from *looks*. Angular Aria brings it to Angular, built and tested by the Angular team.

> **Boundary check:** none of these layers makes your *content* accessible. A perfectly built combobox labelled "Select", with options "Option 1, Option 2", still fails the shopper. Libraries give you correct behaviour. Names, labels, error messages and order are still your job.

### Anatomy of an accessible combobox

First ask if you need one. For a short fixed list such as "Sort by", a plain `<select>` already works with keyboards and screen readers, and is good on phones. Browsers are adding a select you can style with CSS (check current support). QuickCart's "Sort by" went back to a plain select that afternoon.

The delivery country picker is different. It has 40-plus countries, and shoppers want to type "Fr" and pick France. That is an **editable combobox with list autocomplete**. The WAI-ARIA Authoring Practices (APG) define its rules:

| Part | Markup |
|---|---|
| Text input | `role="combobox"`, `aria-expanded`, `aria-controls` (the list), `aria-autocomplete="list"`, `aria-activedescendant` (the active option) |
| Pop-up list | `role="listbox"` with an accessible name |
| Each option | `role="option"`, a unique `id`, `aria-selected` on the chosen one |
| Label | A real `<label for>` connected to the input |

Keys:

- **Down Arrow** opens the list or moves down.
- **Up Arrow** moves up.
- **Enter** accepts and closes.
- **Escape** closes and brings back the last value.
- **Typing** filters.
- **Tab** closes and moves on.

```mermaid
sequenceDiagram
  participant U as Shopper
  participant I as Input, role combobox
  participant L as Listbox
  U->>I: types Fr
  I->>L: filter to France, open
  U->>I: Down Arrow
  I->>I: activedescendant moves, focus stays in the input
  U->>I: Enter
  I->>L: close
  I->>I: value France, aria-expanded false
```

**A worked example: "Fr" to France, one key at a time.** The list has 42 countries in alphabetical order. This is the component's state after each key:

| Key | Input text | Options shown | `aria-expanded` | Active option |
|---|---|---|---|---|
| F | F | 3: Finland, France, South Africa | true | Finland, the first match |
| r | Fr | 2: France, South Africa | true | France |
| Enter | France | none, the list closes | false | none; the value is now `FR` |

Two surprises. "South Africa" stays for "Fr", because the filter uses `includes` and "Africa" contains "fr" (APG allows this product choice). Also, typing already selects the first match, so Down Arrow after "Fr" moves to South Africa.

> **Boundary check:** an editable combobox is right for 40 or more options with typing. For under about ten options, a plain `<select>` or radio buttons are simpler and better on phones. There, the system's own picker is much easier to use than any custom pop-up.

**Edge cases and exceptions:**

- **Accents.** A shopper who types "Osterreich" will not find "Österreich" with plain `includes`. Clean both sides first: `s.normalize('NFD').replace(/\p{Diacritic}/gu, '')`.
- **Fixed option IDs.** If option IDs come from their position, filtering gives `option-0` to a different country each time. Screen readers that watch `aria-activedescendant` may miss the change. So section 1 builds each ID from the option's value.

> **Mini-challenge:** A teammate deletes the `(mousedown)="$event.preventDefault()"` on each option because it looks "useless". What breaks, and for whom?

<details><summary>Answer</summary>

Mouse users. Pressing on an option moves focus off the text box. So `(blur)` runs `close()` and hides the list before the `click` arrives. Keyboard users are fine, so a keyboard-only test misses it.

</details>

The production code builds it twice: once by hand with signals, so you see every moving part, and once with Angular Aria, which is what you would release.

### Testing accessibility: robots plus humans

Automatic checks find only part of the problem. A tool can tell that an image has no `alt` text. It cannot tell that the `alt` says "image123.jpg". QuickCart uses four layers:

**The everyday analogy:** a smoke alarm and a fire inspector. The alarm (axe, lint) is always on and catches the obvious problems. The inspector (a person with a screen reader) finds the blocked exit behind the boxes.

1. **Lint** (a code checker). angular-eslint's template accessibility rules catch the `<div (click)>` before review. Examples are `alt-text`, `click-events-have-key-events`, `interactive-supports-focus` and `label-has-associated-control`. Check its docs for the current list.
2. **Component tests** search by **role and name**, the way a screen reader finds things: `getByRole('combobox', { name: 'Delivery country' })`. If a test cannot find it by role, a blind shopper cannot either. [Chapter 14](#ng-testing) goes deep.
3. **Page scans.** `@axe-core/playwright` runs Deque's axe-core rules on real pages, set for WCAG A and AA.
4. **People.** Before every major release, test with keyboard only, 200% and 400% zoom, and Windows contrast themes. Use screen readers: **NVDA** with Firefox or Chrome, **VoiceOver** with Safari on macOS and iOS, and **TalkBack** on Android. Twice a year QuickCart pays disabled shoppers to test the app. Nothing else finds the problems that pass the rules but are tiring to use.

**A worked example: which layer would have caught the audit's findings?**

| Finding | Lint | Role-based tests | axe scan | Human pass |
|---|---|---|---|---|
| Country `<div>` unusable by keyboard | Yes: `interactive-supports-focus` | Yes: no `combobox` role to find | Partly | Yes |
| Cart updates not spoken | No | Only if a test watches `LiveAnnouncer` | No | Yes |
| `outline: none` everywhere | No | No | No | Yes, in seconds |
| Grey "was" prices | No | No | Yes | Yes |
| Carousel plays by itself | No | No | No | Yes |
| Fixed banner hides focus | No | No | No | Yes |

Four of the six needed a person. Tool sellers' own studies say automatic checks find between a third and about half of real issues.

> **Boundary check:** a green axe run means "no rule fired", not "accessible". It also only checks the states your test opened. The dialog, the error, the empty cart and every language each need their own scan. Automate what a rule can catch, so people spend time on what only people can judge.

> 🔗 **Deep dive:** where do these scans sit in the pipeline, and how do they block a release? See [Ch 14 · Testing strategy — Visual regression and accessibility checks](#ng-testing/h-visual-regression-and-accessibility-checks).

### Design systems: tokens, theming and one Button

A **design system** is a shared language for the screen: named design decisions, the components that use them, and the docs and rules that keep everyone the same. For example, "the main button" is one decision: one colour, one height, one focus ring. The seventeen blues happened because nobody had decided, in one place, what "the brand blue" was.

**The everyday analogy:** a paint shop's colour cards. "Harbour Blue 700" means the same paint in every branch. So two painters working on two halves of one hall still match. Seventeen blues is what happens when every painter mixes by eye.

**Design tokens** are those named decisions, in three levels:

- **Primitive** tokens are raw values (`--qc-blue-700: #1d4ed8`).
- **Semantic** tokens say what a value is *for* (`--qc-color-action: var(--qc-blue-700)`).
- **Component** tokens, which are optional, are settings for one component (`--qc-button-bg`).

Components use only semantic or component tokens. So a theme (dark mode, Admin's compact layout) just changes the semantic level.

```mermaid
flowchart TB
  subgraph P["Primitive tokens"]
    P1["qc-blue-700"]
    P2["qc-blue-400"]
    P3["qc-space-3"]
  end
  subgraph S["Semantic tokens"]
    S1["color-action"]
    S2["color-focus"]
    S3["space-control"]
  end
  subgraph C["Component tokens"]
    C1["button-bg"]
    C2["button-padding"]
  end
  P1 -->|"light theme"| S1
  P2 -.->|"dark theme"| S1
  P1 --> S2
  P3 --> S3
  S1 --> C1
  S3 --> C2
  C1 --> BTN["Button, Combobox,<br/>Material bridge"]
  C2 --> BTN
```

> **Aha!** Put tokens in **CSS custom properties**, not only in SCSS variables. SCSS variables disappear when the code is compiled. Custom properties live in the browser. They pass down to children, can be limited to one part of the page (`[data-density='compact']`), switch while running for dark mode, and show in DevTools.

**A worked example: one token, two themes.** This is how the primary Button's background is worked out:

| Layer | Light theme | Dark theme |
|---|---|---|
| Button reads | `--_bg`, which uses `--qc-color-action` if empty | the same |
| Semantic token | `--qc-color-action: var(--qc-blue-700)` | `--qc-color-action: var(--qc-blue-400)` |
| Painted colour | `#1d4ed8`, about 6.7:1 with white text | `#60a5fa`, about 7:1 with slate-900 text |

The Button's CSS never changed. Only one level of tokens was changed.

> **Boundary check:** tokens make staying the same cheap. They do not make it correct. Every text and background *pair* still needs a contrast check in every theme. Renaming a token breaks every team that uses it. So give the library versions, and keep old names as aliases for one release.

> **Mini-challenge:** A Checkout developer in a hurry writes `color: var(--qc-blue-700)` for a "Change address" link. Light mode looks perfect. What happens in dark mode?

<details><summary>Answer</summary>

The link stays `#1d4ed8` on the slate-900 background. That is about 2.7:1, far below 4.5:1. Primitive tokens do not change with the theme. Only semantic ones do. The fix is `var(--qc-color-action)`. A stylelint rule that bans primitive tokens outside the token file catches it before review.

</details>

A **shared component library** puts one version of each control in one place. It is a `ui` library that Storefront, Checkout and Admin all import. [Chapter 15](#ng-micro-frontends) makes it a proper monorepo library. Simran's rules for it:

- **Improve plain elements. Do not wrap them.** The Button's selector is `button[qcButton], a[qcButton]`. So `<button qcButton>` keeps focus, Enter and Space, `disabled` and form submit. A `<qc-button>` wrapper would hide the real button inside, break `type="submit"` and confuse every test.
- **Variants (versions) are signal inputs. Styling uses host classes**, set through the `host` property.
- **No outer margins.** The parent handles the layout.
- **Every component comes with docs, accessibility notes and a test harness** (a helper for tests).

Docs live in a component gallery. Storybook supports Angular and is the usual choice (check its docs for the current builder setup). Visual regression tests take a screenshot of every version in both themes. So if a token change turns every button purple, CI fails before customers see it ([Chapter 14](#ng-testing)).

### Internationalisation with @angular/localize

**Internationalisation** (i18n: there are 18 letters between the i and the n) makes the app *able* to work in many languages and formats. **Localisation** (l10n) does it for one locale, such as German in Germany (`de-DE`).

Angular's built-in tool, `@angular/localize`, works at **build time**:

**The everyday analogy:** you print a guidebook in separate language editions. You do not hire a translator to stand next to every reader. Each edition is fast to read and cannot miss a page. But changing one sentence means printing every edition again. For QuickCart, "printing again" is a CI run of a few minutes.

1. **Mark** text with `i18n` attributes in templates and `$localize` tagged strings in TypeScript.
2. **Extract** (collect the text) with `ng extract-i18n` into a standard format such as XLIFF, an XML format that translation tools understand.
3. **Translate** into one file for each locale (`messages.de.xlf`).
4. **Build** with `"localize": true`. The CLI compiles the app **once**. Then it puts each locale's translations into its own copy, with its own `base href` and `LOCALE_ID`.
5. **Serve** each copy from a sub-path: `/de/`, `/fr/`, `/ja/`.

```mermaid
flowchart LR
  subgraph DEV["Developers"]
    M["Mark text<br/>i18n and $localize"]
    X["ng extract-i18n<br/>messages.xlf"]
  end
  subgraph TR["Translators"]
    T["messages.de.xlf<br/>messages.fr.xlf<br/>messages.ja.xlf"]
  end
  subgraph CI["CI build"]
    B["Compile once,<br/>inline each locale"]
    O["dist: en, de, fr, ja"]
  end
  M --> X
  X --> T
  T --> B
  B --> O
  O --> FD["Azure Front Door"]
  FD -.->|"path /de/ and more"| SHOP["Shopper gets their locale"]
```

Translations are built in, so there is **no lookup while running** and no flash of untranslated text. The price: changing language loads a different copy (a full page load to `/fr/...`), and each new locale is one more output.

**Sending users to their language at the edge.** The shop sits behind **Azure Front Door** ([Chapter 16](#ng-azure-deploy) covers the setup, and [`#services-gateways`](#services-gateways) covers Front Door itself).

- Paths that start with `/de/`, `/fr/`, `/ja/` or `/en/` go straight to the origin and are cached by path.
- Only the plain root `/` is redirected. A `qc_locale` cookie comes first (the shopper's own choice wins). Then the `Accept-Language` header. If neither, `/en/`.

For example, a French speaker in Germany chooses French once. The cookie remembers it, and on the next visit, `/` leads to `/fr/`.

Front Door rule sets support conditions on cookies and request headers with a URL redirect action. Check Microsoft Learn for the exact setup. Direct links are never redirected: a German shopper who opens a shared `/fr/` link gets French, plus a visible language switcher.

> **Boundary check:** `@angular/localize` translates what is in your **code and templates**. Product names, descriptions and delivery messages come from the API. So they need translated data from the product list, chosen by the shopper's locale. For example, every button on the page is German, and the product is still called "Noise-cancelling headphones". Seema's 3,100 strings were the easy half.

> **Watch out!** Never choose the language from the IP address location alone. A French speaker in Germany, a tourist in Japan and a VPN user would all get the wrong language, with no easy way out.

### ICU messages: plurals and selects

Languages count in different ways. English has "1 item" and "2 items". French treats 0 as singular too. Japanese does not change the noun. Polish has several forms that depend on the last digits. `count === 1 ? 'item' : 'items'` cannot handle this.

**ICU message format** (from the International Components for Unicode project) puts the rules inside the translation. Templates support two kinds:

- **plural**: `=0` and `=1` match exact numbers. `one`, `few`, `many` and `other` are the language's **plural groups** from Unicode CLDR data. Translators add the ones their language needs.
- **select**: picks text by a string value.

This is how a plural message picks its text while running:

```mermaid
flowchart TB
  n1["The count arrives"] --> q1{"Does an exact case match?<br/>=0 or =1"}
  q1 -->|"yes"| e1["Use the exact text<br/>Your cart is empty"]
  q1 -->|"no"| c1["The locale's CLDR rules<br/>pick a category"]
  c1 --> k1["one, few, many or other"]
  k1 --> q2{"Did the translator<br/>write that category?"}
  q2 -->|"yes"| t1["Use it<br/>Polish adds few and many"]
  q2 -->|"no"| o1["Use other<br/>Japanese needs only other"]
```

**A worked example: one badge, four languages.** This is which group CLDR picks for each count (the exact `=0` case wins first, in every language):

| Count | English | French | Polish | Japanese |
|---|---|---|---|---|
| 0 | `=0` | `=0` | `=0` | `=0` |
| 1 | `=1` | `=1` | `=1` | `=1` |
| 2 | other | other | few | other |
| 5 | other | other | many | other |
| 22 | other | other | few | other |

Polish 22 is "few" again because the rule looks at the last digit (2 to 4, except 12 to 14). No short if/else in TypeScript would ever get that right.

> **Boundary check:** ICU picks the right *form for a number*. It does not handle gender or grammar case across a whole sentence. So a translator may still need a `select` on a product type, or a different sentence.

```html
@let count = itemCount();
<span i18n="@@cart.badge.items">{count, plural, =0 {Your cart is empty} =1 {1 item in your cart} other {{{count}} items in your cart}}</span>
```

> **Watch out!** ICU works in **templates**. `$localize` in TypeScript supports placeholders (gaps for values) but not ICU plurals. In code, write around the plural ("Items in cart: 3"), or move the message into a template.

### Locale data, money, dates and time zones

The `currency`, `number`, `percent` and `date` pipes format by the active `LOCALE_ID` using CLDR data. With `@angular/localize`, the CLI sets `LOCALE_ID` and adds each locale's data for you. A runtime approach calls `registerLocaleData()` itself. Three rules keep money and time correct:

**The everyday analogy:** the price label and the cash drawer. The locale is the handwriting on the label. The currency is what is really in the drawer. A German shop worker and a Japanese one write €1,299 differently, and both take euros.

1. **Locale is not currency.** A Japanese speaker in Germany pays in euros. The API returns each price with its currency code. The locale only decides how it is *written*. The `currency` pipe uses each currency's normal decimals, so JPY shows none.
2. **Never format by hand.** `'€' + price.toFixed(2)` is wrong in French and German.
3. **Time zones are data.** Angular's `date` pipe takes a fixed offset such as `'+0900'` (plus a few short names). This ignores daylight saving (summer clock change). Check the DatePipe docs for your version. For named zones such as `Europe/Berlin` or `Asia/Tokyo`, use `Intl.DateTimeFormat` with `timeZone`, wrapped in a small pure pipe (below).

For example, a sale starts at 09:00 in Berlin, in January and again in July. One fixed offset can't be right for both days, because the clocks moved in between.

"So if the page is in Japanese, the price is in yen?" asks Seema.

"No. The language decides how a price is written," says Pooja. "It never decides the price."

| Value | `en-US` | `de` | `fr` | `ja` |
|---|---|---|---|---|
| `1299` EUR | €1,299.00 | 1.299,00 € | 1 299,00 € | €1,299.00 |
| `129900` JPY | ¥129,900 | 129.900 ¥ | 129 900 ¥ | yen sign, 129,900, no decimals |
| Short date | month/day/year | day.month.year | day/month/year | year/month/day |

Exact symbols and spaces come from CLDR and can change between versions. Test with real data.

**Edge cases and exceptions:**

- **Unclear symbols.** "$" can mean US, Canadian or Australian dollars. Where shoppers could see more than one, use the `currency` pipe with `'code'` display (USD 1,299.00), or a locale that makes it clear.
- **Times that do not exist.** On the night in spring when clocks move forward, 02:30 in Berlin never happens. Save exact moments in UTC plus an IANA zone ID, and let `Intl` do the sums.
- **Server and browser disagree.** Node's ICU data and the browser's can format one date with different spaces or short names. So text changes during hydration ([Ch 12 · Why hydration mismatches happen](#ng-ssr/h-why-hydration-mismatches-happen)). Fix the Node version and test SSR output for each locale.

### Runtime i18n: when Transloco is the better fit

Runtime libraries such as **Transloco** (a community project) work the opposite way. There is one build. Translation files (usually JSON) are downloaded while running. Templates use keys, such as `{{ 'cart.title' | transloco }}`.

They are good when:

- users must change language **without a reload** (Admin's support agents switch between German and English during a call);
- translations change more often than you release;
- you need dozens of locales.

Their costs:

- a lookup for each string;
- files to load before the first screen;
- missing keys that only show while running, and do not fail the build.

QuickCart uses `@angular/localize` for the shop, where search matters. It is testing Transloco for Admin.

> **Boundary check:** "runtime" is not free freedom. Every string is a key lookup. The translation file must arrive before the first meaningful paint. A typing mistake in a key shows the raw key ("cart.titel") to a shopper instead of failing a build. Add a CI check that every key exists in every locale file.

### Text expansion, scripts and right-to-left readiness

**Text gets longer.** Roughly, German and French screen text is often a fifth to a third longer than English. Short labels can double ("Cart" becomes "Warenkorb"). Use `min-inline-size` and not fixed widths. Let text wrap, and use `hyphens: auto`, which only works when the `lang` attribute is right.

**A worked example: pseudo-localisation** (a fake test language). Before any German arrived, Pooja added a fake locale. It puts brackets around every message, uses accented look-alike letters and makes it a third longer: "Add to cart" becomes "[Àđđ ţö çåŕţ ·····]".

One afternoon with it found 31 cut-off buttons and 9 unmarked strings, which stayed in plain English.

**Writing systems differ.** Japanese needs its own font list (switch it with `:lang(ja)`) and looks wrong in fake italics. It is typed through an **input method editor** (IME). While the IME is building characters, Enter means "confirm these characters", not "submit". Any code that acts on Enter must check `event.isComposing` first.

**Direction differs.** QuickCart has no right-to-left locale yet. But the new library is **ready for right-to-left (RTL)**, because adding it later costs much more:

| Physical CSS (avoid) | Logical CSS (use) |
|---|---|
| `margin-left`, `padding-right` | `margin-inline-start`, `padding-inline-end` |
| `left: 0` | `inset-inline-start: 0` |
| `text-align: left` | `text-align: start` |
| `width`, `height` | `inline-size`, `block-size` |

Setting `dir="rtl"` on `<html>` then mirrors the layout. The CDK's `Directionality` service (`@angular/cdk/bidi`) tells components the current direction. CDK pop-ups follow it, and "next" arrows can flip with the `:dir(rtl)` selector.

**Edge cases and exceptions:**

- **Not every icon flips.** Back and next arrows mirror in right-to-left. A play button, a clock, a phone number and the QuickCart logo do not.
- **Mixed directions.** A product name in Latin letters inside a right-to-left sentence can mix up its punctuation. Wrap user text in `<bdi>` so the browser keeps its direction separate.

> **Mini-challenge:** A product card says `Only {{ stock }} left!` with an `i18n` attribute. The Japanese and Polish translators both complain. What is wrong, and what should it be?

<details><summary>Answer</summary>

The number is not in an ICU plural. So every language is forced into English grammar, and there is no way to add the forms Polish needs for "a few" and "many". Use an ICU plural with a custom ID:

```html
@let left = stock();
<p i18n="@@product.lowStock">{left, plural, =1 {Only 1 left!} other {Only {{left}} left!}}</p>
```

Japanese can use only `other`. Polish can add `few` and `many`.

</details>

## Modern vs legacy, and the trade-offs

Every option here looks good in its **Pros** row. The **Cons** row tells you what somebody has to look after next year.

### Native HTML vs ARIA on generic elements

"My dropdown looked the same on Windows and Mac," says Rohan.

"It did," says Simran. "Now read the last row. That's what we took on for it."

| | Native element (`<button>`, `<select>`, `<dialog>`) | `<div>` plus ARIA plus scripts |
|---|---|---|
| **Why** | Behaviour, meaning and keyboard support built in and tested by browsers | Full control |
| **When to use** | Always, when one exists | Patterns HTML does not have: filtering combobox, tree, grid |
| **When NOT to use** | When it really cannot do the job | When a plain element exists |
| **Pros** | Free keyboard support, forms, phone pickers, contrast themes | Any look, any behaviour |
| **Cons** | Some are hard to style | You own every key press and screen reader oddity forever |

### Angular Aria vs CDK vs Material vs hand-rolled

"Which one do we take?" asks Meera.

"Angular Aria for the shop, because it must look like us," says Simran. "And Material for Admin. Pankaj wants a table that works, not a brand."

| | Angular Aria | CDK primitives | Angular Material | Hand-rolled |
|---|---|---|---|---|
| **Why** | Correct ARIA patterns, your styling | Building blocks | Finished components quickly | Learning |
| **When to use** | A design system with your brand | Overlays, spoken messages, focus, virtual scroll, drag and drop | Internal tools | Rarely in production |
| **When NOT to use** | Material's look is fine | Aria already has the pattern | The brand must not look like Material | Any of the others fits |
| **Pros** | Keyboard and ARIA handled | Mature, flexible | Theming with tokens, test harnesses included | Total control |
| **Cons** | Newer. You write all the CSS. | You put the patterns together | Fixed style, heavier | Easy to get slightly wrong |

Another way to see the same choice: who provides the behaviour, and who provides the look. The positions are judgement calls. The old `.btn-primary` classes from the crisis sit in the corner nobody should want:

```mermaid
quadrantChart
  title Who supplies the behaviour and who supplies the look
  x-axis You write the styling --> Styling included
  y-axis You build the behaviour --> Behaviour included
  quadrant-1 Finished components
  quadrant-2 Headless patterns
  quadrant-3 Do it yourself
  quadrant-4 Paint only
  Angular Material: [0.85, 0.85]
  Angular Aria: [0.15, 0.8]
  CDK primitives: [0.25, 0.55]
  Built by hand: [0.1, 0.1]
  Copied CSS framework classes: [0.75, 0.2]
```

### Design tokens and one library vs per-team styles

| | Tokens as CSS custom properties, one library | SCSS variables per app | Each team styles its own |
|---|---|---|---|
| **When to use** | More than one app or team | One small app, no runtime theming | Throwaway prototypes |
| **Pros** | Runtime theming, consistent accessibility | Simple, zero runtime cost | No coordination |
| **Cons** | Needs an owner, versioning, governance | Duplicated, no runtime switching | Seventeen blues |

### @angular/localize vs runtime i18n

"My support agents switch languages in the middle of a call," says Divya.

"With the shop's way, that's a new page load," says Pooja. "So for Admin, we're testing the other one."

| | `@angular/localize` | Runtime library (Transloco and others) |
|---|---|---|
| **Why** | Translations built in at build time | One build, language chosen while running |
| **When to use** | Public apps where search matters, with a few locales | Instant language change, many or often edited locales |
| **When NOT to use** | Language must change without reload | First paint matters most and locales are few |
| **Pros** | Zero lookup cost, build fails on missing translations, first-party | Instant switching, lazy JSON, one deploy |
| **Cons** | One output per locale; `ng serve` serves one locale; switching reloads | Runtime cost, missing keys found at runtime, community-maintained |

React's versions (react-intl, i18next) and Vue I18n are libraries that work while the app runs. Angular is unusual because it offers its own build-time choice.

### Legacy vs modern code

"Which old line do I look for first?" asks Rohan.

"The last one," says Simran. "With it, nobody who uses a keyboard can see where they are."

| Legacy | Modern Angular 22 |
|---|---|
| `@HostBinding('attr.aria-expanded')` | `host: { '[attr.aria-expanded]': 'open()' }` |
| `@HostListener('keydown', ['$event'])` | `host: { '(keydown)': 'onKeydown($event)' }` |
| `@Input() options`, `@Output() valueChange` | `input.required()`, `model()` |
| `*ngFor` with `trackBy` | `@for (o of filtered(); track o.value)` |
| `ng xi18n` | `ng extract-i18n` |
| Material Sass theming with `mat.define-light-theme` | Token-based `mat.theme` and system CSS variables (check the theming guide) |
| `*:focus { outline: none }` | `:focus-visible` outlines from a focus token |

> **How to choose:**
>
> - Plain element first.
> - If HTML has none, use **Angular Aria** for your own design system, or **Material** for internal tools.
> - Use **CDK** building blocks for overlays, spoken messages and focus.
> - Write your own only to learn.
> - For language: **`@angular/localize`** for public apps with a few locales. Use a **runtime library** when users must change language without a reload.

> **Mini-challenge:** QuickCart's seller site will launch in English and German only. Marketing wants to change its welcome text several times a week without a release. Sellers never change language during a session. Which i18n approach, and why?

<details><summary>Answer</summary>

A runtime library. The main reason is that the **text changes more often than the code**. With `@angular/localize`, every small wording change needs a release. Behind a login, search and first paint matter less. Add the CI key check so a missing German key cannot reach a seller.

</details>

## The production code

The country picker comes first, because it closed the shop for one customer. Notice how much of it is about keys, and how little about looks.

> [!TIP]
> Give translators a description with each marked text. It tells them where the words are used.

All code targets Angular 22 with the CLI's v20+ file names (`combobox.ts`, `combobox.html`). Older projects use the `.component.ts` ending. The code works the same.

### 1. The accessible combobox, hand-built with signals

The delivery country picker, rebuilt to the APG pattern with active descendant, so focus never leaves the text box.

**src/app/ui/combobox/combobox.ts**

```ts
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  signal,
} from '@angular/core';

export interface ComboboxOption {
  readonly value: string;
  readonly label: string;
}

let nextId = 0;

@Component({
  selector: 'qc-combobox',
  templateUrl: './combobox.html',
  styleUrl: './combobox.scss',
})
export class Combobox {
  readonly label = input.required<string>();
  readonly options = input.required<readonly ComboboxOption[]>();
  readonly value = model<string | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly inputId = `qc-combobox-${nextId++}`;
  protected readonly listboxId = `${this.inputId}-listbox`;
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);

  private readonly selectedLabel = computed(
    () => this.options().find((o) => o.value === this.value())?.label ?? '',
  );

  // Derived but writable: resets to the chosen label when the value changes,
  // and the shopper can still type over it.
  protected readonly query = linkedSignal(() => this.selectedLabel());

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    if (!q || q === this.selectedLabel().toLocaleLowerCase()) return this.options();
    return this.options().filter((o) => o.label.toLocaleLowerCase().includes(q));
  });

  protected readonly activeId = computed(() => {
    const option = this.filtered()[this.activeIndex()];
    return this.open() && option ? this.optionId(option.value) : null;
  });

  constructor() {
    // DOM work after render: keep the active option visible in a scrolling list.
    afterRenderEffect(() => {
      const id = this.activeId();
      if (id) this.host.nativeElement.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  // Built from the value, not the position, so filtering never gives one ID to two countries.
  protected optionId(value: string): string {
    return `${this.inputId}-option-${value}`;
  }

  protected onInput(text: string): void {
    this.query.set(text);
    this.open.set(true);
    this.activeIndex.set(this.filtered().length > 0 ? 0 : -1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.isComposing) return; // a Japanese IME owns Enter and arrows while composing

    const count = this.filtered().length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!this.open()) {
          this.openAtSelection();
          return;
        }
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.activeIndex.update((i) => (count === 0 ? -1 : (i + step + count) % count));
        return;
      }
      case 'Enter': {
        const option = this.filtered()[this.activeIndex()];
        if (this.open() && option) {
          event.preventDefault(); // don't submit the checkout form
          this.choose(option);
        }
        return;
      }
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.close();
        }
        return;
      case 'Tab':
        this.close();
        return;
    }
  }

  protected choose(option: ComboboxOption): void {
    this.value.set(option.value);
    this.query.set(option.label);
    this.open.set(false);
    this.activeIndex.set(-1);
  }

  protected close(): void {
    this.open.set(false);
    this.activeIndex.set(-1);
    this.query.set(this.selectedLabel());
  }

  private openAtSelection(): void {
    const selected = this.filtered().findIndex((o) => o.value === this.value());
    this.open.set(true);
    this.activeIndex.set(selected >= 0 ? selected : 0);
  }
}
```

No `changeDetection` line is needed. OnPush is the default in v22, and all state here is a signal.

**src/app/ui/combobox/combobox.html**

```html
<label class="qc-combobox__label" [for]="inputId">{{ label() }}</label>

<input
  #field
  class="qc-combobox__input"
  type="text"
  role="combobox"
  autocomplete="off"
  aria-autocomplete="list"
  [id]="inputId"
  [value]="query()"
  [attr.aria-expanded]="open()"
  [attr.aria-controls]="listboxId"
  [attr.aria-activedescendant]="activeId()"
  (input)="onInput(field.value)"
  (keydown)="onKeydown($event)"
  (blur)="close()"
/>

<ul class="qc-combobox__listbox" role="listbox" [id]="listboxId" [attr.aria-label]="label()" [hidden]="!open()">
  @for (option of filtered(); track option.value; let i = $index) {
    <li
      role="option"
      class="qc-combobox__option"
      [id]="optionId(option.value)"
      [attr.aria-selected]="option.value === value()"
      [class.qc-combobox__option--active]="i === activeIndex()"
      (mousedown)="$event.preventDefault()"
      (click)="choose(option)"
    >
      {{ option.label }}
    </li>
  } @empty {
    <li class="qc-combobox__empty" role="presentation" i18n="@@combobox.noMatches">No matches</li>
  }
</ul>
```

The `(mousedown)` handler stops the text box losing focus when a mouse user clicks an option. So `(blur)` does not close the list before the click arrives. Option IDs come from each option's value.

So "France" keeps the same ID however the list is filtered. The screen reader sees `aria-activedescendant` change whenever the active country changes.

**src/app/ui/combobox/combobox.scss**

```scss
:host { display: grid; gap: var(--qc-space-1); position: relative; }

.qc-combobox__input {
  min-block-size: 2.75rem;
  padding-inline: var(--qc-space-3);
  border: 1px solid var(--qc-color-border-strong);
  border-radius: var(--qc-radius-control);
  font: inherit;
  &:focus-visible { outline: 3px solid var(--qc-color-focus); outline-offset: 2px; }
}

.qc-combobox__listbox {
  position: absolute;
  inset-block-start: 100%;
  inset-inline: 0;
  max-block-size: 16rem;
  overflow-y: auto;
  margin: var(--qc-space-1) 0 0;
  padding: var(--qc-space-1);
  list-style: none;
  border: 1px solid var(--qc-color-border-strong);
  background: var(--qc-color-surface);
}

.qc-combobox__option { padding: var(--qc-space-2) var(--qc-space-3); cursor: pointer; }
.qc-combobox__option[aria-selected='true'] { font-weight: 600; }

// More than colour: an outline survives Windows contrast themes.
.qc-combobox__option--active {
  background: var(--qc-color-action-subtle);
  outline: 2px solid var(--qc-color-focus);
  outline-offset: -2px;
}
```

### 2. The same combobox with Angular Aria (shape only)

In production, QuickCart uses Angular Aria for the behaviour and keeps its own styles. The names below follow the Angular Aria combobox guide at the time of writing. **Shape only — check the Angular Aria docs for the exact API in your version.**

**src/app/checkout/country-picker.html**

```html
<label [for]="inputId" i18n="@@checkout.country">Delivery country</label>
<div ngCombobox class="qc-combobox">
  <input ngComboboxInput class="qc-combobox__input" [id]="inputId" />
  <ng-template ngComboboxPopupContainer>
    <div ngListbox class="qc-combobox__listbox">
      @for (country of countries(); track country.code) {
        <div ngOption class="qc-combobox__option" [value]="country.code" [label]="country.name">
          {{ country.name }}
        </div>
      }
    </div>
  </ng-template>
</div>
```

The exact names are not the point. Roles, `aria-activedescendant`, keyboard handling and selection come from a tested library. Your component shrinks to data and CSS.

### 3. Announcing cart changes with LiveAnnouncer

**src/app/cart/cart-announcer.ts**

```ts
import { Injectable, inject } from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';

@Injectable({ providedIn: 'root' })
export class CartAnnouncer {
  private readonly liveAnnouncer = inject(LiveAnnouncer);

  // "Items in cart: 3" avoids plural rules, which $localize can't express in code.
  added(productName: string, itemCount: number): Promise<void> {
    return this.liveAnnouncer.announce(
      $localize`:@@cart.announce.added:${productName}:productName: added to cart. Items in cart: ${itemCount}:itemCount:`,
      'polite',
    );
  }

  failed(productName: string): Promise<void> {
    return this.liveAnnouncer.announce(
      $localize`:@@cart.announce.failed:Sorry, ${productName}:productName: could not be added. Please try again.`,
      'assertive',
    );
  }
}
```

The cart store ([Chapter 10](#ng-state) has the full version) speaks only after the server confirms. Announcing an optimistic update that later fails is worse than saying nothing.

**src/app/cart/cart-store.ts** (the `add` method)

```ts
withMethods((store, api = inject(CartApi), announcer = inject(CartAnnouncer)) => ({
  async add(productId: string, productName: string): Promise<void> {
    patchState(store, { saving: true });
    try {
      const cart = await firstValueFrom(api.addLine(productId, 1));
      patchState(store, { lines: cart.lines, saving: false });
      void announcer.added(productName, store.itemCount());
    } catch {
      patchState(store, { saving: false });
      void announcer.failed(productName);
    }
  },
})),
```

The cart link in the header puts the count in its name, with an ICU plural in the template, where plurals belong:

**src/app/layout/cart-link.html**

```html
@let count = cart.itemCount();
<a routerLink="/cart" class="qc-cart-link">
  <qc-icon name="cart" aria-hidden="true" />
  <span class="qc-visually-hidden" i18n="@@header.cartLink">{count, plural, =0 {Cart, empty} =1 {Cart, 1 item} other {Cart, {{count}} items}}</span>
  <span class="qc-cart-link__badge" aria-hidden="true">{{ count }}</span>
</a>
```

### 4. Focus after every route change

**src/app/core/route-focus.ts**

```ts
import {
  DOCUMENT,
  EnvironmentProviders,
  Injector,
  afterNextRender,
  inject,
  provideEnvironmentInitializer,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, skip } from 'rxjs';

/** After each client-side navigation, move focus to the new page's main heading. */
export function provideRouteFocus(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const router = inject(Router);
    const document = inject(DOCUMENT);
    const injector = inject(Injector);

    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1), // the browser handles the first page load
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        // Wait for the new view to reach the DOM. Never runs on the server.
        afterNextRender(
          () => {
            const target =
              document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main');
            if (!target) return;
            if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
            target.focus();
          },
          { injector },
        );
      });
  });
}
```

Add `provideRouteFocus()` to the `providers` in `app.config.ts`. Give every route a translated title:

```ts
{
  path: 'cart',
  title: $localize`:@@route.cart.title:Your cart | QuickCart`,
  loadComponent: () => import('./cart/cart-page').then((m) => m.CartPage),
},
```

### 5. One Button for every team

**src/app/ui/button/button.ts**

```ts
import {
  Component,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  isDevMode,
} from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

@Component({
  // Enhance the native element instead of wrapping it.
  selector: 'button[qcButton], a[qcButton]',
  template: '<ng-content />',
  styleUrl: './button.scss',
  host: {
    '[class]': 'hostClasses()',
    '[attr.type]': 'isNativeButton ? type() : null',
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly block = input(false, { transform: booleanAttribute });
  // Defaults to "button" so a button inside a form never submits it by accident.
  readonly type = input<'button' | 'submit' | 'reset'>('button');

  private readonly host = inject<ElementRef<HTMLButtonElement | HTMLAnchorElement>>(ElementRef);
  protected readonly isNativeButton = this.host.nativeElement.tagName === 'BUTTON';

  protected readonly hostClasses = computed(() =>
    ['qc-btn', `qc-btn--${this.variant()}`, `qc-btn--${this.size()}`, this.block() ? 'qc-btn--block' : '']
      .filter(Boolean)
      .join(' '),
  );

  constructor() {
    if (isDevMode()) {
      afterNextRender(() => {
        const el = this.host.nativeElement;
        const name = el.getAttribute('aria-label') ?? el.getAttribute('aria-labelledby') ?? el.textContent?.trim();
        if (!name) console.warn('[qcButton] No accessible name. Add text or aria-label.', el);
      });
    }
  }
}
```

You use it as plain HTML, which is the point:

```html
<button qcButton (click)="addToCart()" i18n="@@product.addToCart">Add to cart</button>
<button qcButton variant="secondary" type="submit" i18n="@@checkout.continue">Continue to payment</button>
<a qcButton variant="ghost" routerLink="/help/returns" i18n="@@product.returns">Returns policy</a>
<button qcButton variant="ghost" size="sm" aria-label="Remove item" i18n-aria-label="@@cart.remove">
  <qc-icon name="trash" aria-hidden="true" />
</button>
```

**src/app/ui/button/button.scss**

```scss
:host {
  --_bg: var(--qc-button-bg, var(--qc-color-action));
  --_fg: var(--qc-button-fg, var(--qc-color-on-action));
  --_border: var(--qc-button-border, transparent);

  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--qc-space-2);
  min-block-size: 2.75rem; // 44px, well above the 24px minimum target size
  padding-inline: var(--qc-space-4);
  border: 1px solid var(--_border);
  border-radius: var(--qc-radius-control);
  background: var(--_bg);
  color: var(--_fg);
  font: 600 1rem / 1.2 var(--qc-font-body);
  text-decoration: none;
  cursor: pointer;
  transition: background-color var(--qc-duration-fast) ease;
}

:host(:focus-visible) { outline: 3px solid var(--qc-color-focus); outline-offset: 2px; }
:host(.qc-btn--secondary) { --_bg: var(--qc-color-surface); --_fg: var(--qc-color-action); --_border: var(--qc-color-action); }
:host(.qc-btn--ghost) { --_bg: transparent; --_fg: var(--qc-color-action); }
:host(.qc-btn--danger) { --_bg: var(--qc-color-danger); --_fg: var(--qc-color-on-danger); }
:host(.qc-btn--sm) { min-block-size: 2.25rem; padding-inline: var(--qc-space-3); font-size: 0.875rem; }
:host(.qc-btn--lg) { min-block-size: 3.25rem; padding-inline: var(--qc-space-5); }
:host(.qc-btn--block) { inline-size: 100%; }
:host([disabled]) { opacity: 0.55; cursor: not-allowed; }

@media (forced-colors: active) { :host { border-color: ButtonText; } }
@media (prefers-reduced-motion: reduce) { :host { transition: none; } }
```

Protection against double submit does not belong in a button's CSS. It belongs in the action, as [Chapter 6](#ng-rxjs) showed with `exhaustMap` on the Refund button.

> **Boundary check:** the `:host([disabled])` style only means something on `<button>`. An `<a qcButton disabled>` *looks* disabled but can still take focus and be clicked, because links have no disabled state. Do not disable links. If you must, set `aria-disabled="true"`, remove the `href` and block the click.

### 6. Design tokens

**src/styles/tokens.scss**

```scss
// Tier 1: primitive tokens. Components never use these directly.
:root {
  --qc-blue-700: #1d4ed8;
  --qc-blue-400: #60a5fa;
  --qc-blue-50: #eff6ff;
  --qc-slate-900: #0f172a;
  --qc-slate-800: #1e293b;
  --qc-slate-400: #94a3b8;
  --qc-slate-200: #e2e8f0;
  --qc-gray-900: #111827;
  --qc-gray-600: #4b5563;
  --qc-white: #ffffff;
  --qc-red-700: #b91c1c;
  --qc-red-300: #fca5a5;
}

// Tier 2: semantic tokens, light theme by default.
:root {
  --qc-color-surface: var(--qc-white);
  --qc-color-text: var(--qc-gray-900);
  --qc-color-text-muted: var(--qc-gray-600); // about 7.5:1 on white
  --qc-color-border-strong: var(--qc-gray-600);
  --qc-color-action: var(--qc-blue-700); // about 6.7:1 with white text
  --qc-color-action-subtle: var(--qc-blue-50);
  --qc-color-on-action: var(--qc-white);
  --qc-color-danger: var(--qc-red-700);
  --qc-color-on-danger: var(--qc-white);
  --qc-color-focus: var(--qc-blue-700);
  --qc-space-1: 0.25rem;
  --qc-space-2: 0.5rem;
  --qc-space-3: 0.75rem;
  --qc-space-4: 1rem;
  --qc-space-5: 1.5rem;
  --qc-radius-control: 0.5rem;
  --qc-font-body: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --qc-duration-fast: 150ms;
  color-scheme: light;
}

@mixin dark-tokens {
  --qc-color-surface: var(--qc-slate-900);
  --qc-color-text: var(--qc-slate-200);
  --qc-color-text-muted: var(--qc-slate-400); // about 7:1 on slate-900
  --qc-color-border-strong: var(--qc-slate-400);
  --qc-color-action: var(--qc-blue-400);
  --qc-color-action-subtle: var(--qc-slate-800);
  --qc-color-on-action: var(--qc-slate-900);
  --qc-color-danger: var(--qc-red-300);
  --qc-color-on-danger: var(--qc-slate-900);
  --qc-color-focus: var(--qc-blue-400);
  color-scheme: dark;
}

// Follow the OS unless the user picked light explicitly.
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) { @include dark-tokens; }
}
:root[data-theme='dark'] { @include dark-tokens; }

// Admin's dense tables: same components, tighter spacing.
[data-density='compact'] {
  --qc-space-2: 0.375rem;
  --qc-space-3: 0.5rem;
  --qc-space-4: 0.75rem;
}

:lang(ja) {
  --qc-font-body: 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', system-ui, sans-serif;
}

// Focus must never hide under the sticky delivery banner (WCAG 2.4.11).
html { scroll-padding-block-end: 4rem; }

.qc-visually-hidden {
  position: absolute !important;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

QuickCart Admin uses Angular Material. Its theme creates system tokens as CSS variables. Admin's theme points the main ones (primary, on-primary, error) at QuickCart's semantic tokens.

So Material and the shared library always agree. Material's mixin and token names differ by version, so follow the Angular Material theming guide for the exact syntax. A stylelint rule such as `color-no-hex` on component styles (token files excepted) stops an eighteenth blue from ever being merged.

### 7. Marking text for translation

**src/app/catalog/product-card.html**

```html
@let p = product();
@let left = p.stock;
<article class="qc-product-card">
  <h3>{{ p.name }}</h3>

  <p class="qc-product-card__price">
    {{ p.price.amount | currency: p.price.currency }}
    @if (p.wasPrice) {
      <s>
        <span class="qc-visually-hidden" i18n="@@product.wasPrice">Was</span>
        {{ p.wasPrice.amount | currency: p.wasPrice.currency }}
      </s>
    }
  </p>

  @if (left > 0 && left <= 5) {
    <p i18n="@@product.lowStock">{left, plural, =1 {Only 1 left!} other {Only {{left}} left!}}</p>
  }

  <p i18n="@@product.delivery">{p.deliveryMethod, select, express {Express delivery} standard {Standard delivery} pickup {Click and collect} other {Delivery}}</p>

  <button qcButton (click)="add.emit(p)" i18n="product card|Adds this product to the cart@@product.addToCart">
    Add to cart
  </button>
</article>
```

An `i18n` value has three optional parts: a **meaning** before `|`, a **description** after it, and a **custom ID** after `@@`. Descriptions give translators context. Custom IDs keep translations linked when someone fixes a typing mistake in the English.

Without them, the ID is a code made from the text, and every edit loses the translation.

**src/app/core/zoned-date-pipe.ts**

```ts
import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/** Formats a date in a named IANA time zone, such as Europe/Berlin or Asia/Tokyo. */
@Pipe({ name: 'zonedDate' })
export class ZonedDatePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);
  private readonly formatters = new Map<string, Intl.DateTimeFormat>();

  transform(
    value: string | number | Date | null | undefined,
    timeZone: string,
    dateStyle: 'short' | 'medium' | 'long' = 'medium',
  ): string {
    if (value === null || value === undefined) return '';
    const key = `${timeZone}|${dateStyle}`;
    let formatter = this.formatters.get(key);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(this.locale, { dateStyle, timeStyle: 'short', timeZone });
      this.formatters.set(key, formatter);
    }
    return formatter.format(new Date(value));
  }
}
```

```html
<p i18n="@@order.deliveryWindow">Delivery window starts {{ order.windowStart | zonedDate: order.warehouseTimeZone }}</p>
```

### 8. The build configuration

**angular.json** (the storefront project, trimmed to the i18n parts)

```json
{
  "projects": {
    "storefront": {
      "projectType": "application",
      "i18n": {
        "sourceLocale": { "code": "en-US", "subPath": "en" },
        "locales": {
          "de": { "translation": "src/locale/messages.de.xlf", "subPath": "de" },
          "fr": { "translation": "src/locale/messages.fr.xlf", "subPath": "fr" },
          "ja": { "translation": "src/locale/messages.ja.xlf", "subPath": "ja" }
        }
      },
      "architect": {
        "build": {
          "builder": "@angular/build:application",
          "options": {
            "browser": "src/main.ts",
            "localize": true,
            "i18nMissingTranslation": "error"
          },
          "configurations": {
            "production": { "outputHashing": "all" },
            "development": { "localize": ["de"], "optimization": false, "sourceMap": true }
          }
        },
        "extract-i18n": {
          "builder": "@angular/build:extract-i18n",
          "options": { "buildTarget": "storefront:build", "format": "xlf2", "outputPath": "src/locale" }
        }
      }
    }
  }
}
```

`"i18nMissingTranslation": "error"` makes a missing German string fail the build and not quietly release English. The `development` setup builds one locale, because `ng serve` serves one at a time. Check the angular.dev i18n guide for the full list of options in your version.

**Edge cases and exceptions:**

- **Absolute file paths.** `<img src="/assets/logo.svg">` ignores the `/de/` base href and only works by luck. Use relative paths so each locale finds its own copy.
- **Everything for each locale.** Each locale folder needs its own server bundle for SSR and its own service worker scope. It also needs its own entry in the Front Door cache rules. Adding Japanese is a build setting. Running it is an operations change.

```bash
ng add @angular/localize            # adds the $localize global and its types
ng extract-i18n                     # writes src/locale/messages.xlf
ng build --configuration production # dist/storefront/browser/en, de, fr, ja
```

### Production guardrails

"Can't a robot tick these boxes for us?" asks Meera.

"Some of them," says Simran. "A robot sees that a button has a name. It doesn't notice when the name makes no sense."

- [ ] No clickable `<div>` or `<span>`. angular-eslint template accessibility rules run in CI.
- [ ] Every interactive element has a role, a name and keyboard support. Buttons with only an icon have an `aria-label`.
- [ ] No `outline: none` without a `:focus-visible` replacement. Focus never hides under fixed elements.
- [ ] Route changes move focus to the main heading. Every route has a translated `title`.
- [ ] Modals use `<dialog>` with `showModal()` or the CDK `Dialog`: focus goes in and is trapped, Escape closes, focus is put back.
- [ ] Status changes are spoken through `LiveAnnouncer`, politely by default, after the server confirms.
- [ ] Contrast is checked from tokens in both themes: 4.5:1 for text, 3:1 for UI components.
- [ ] Layout works at 320 CSS px and 200% text; `prefers-reduced-motion` and `forced-colors` are handled.
- [ ] Group controls use Angular Aria or follow the APG pattern exactly. Keyboard code ignores `event.isComposing`.
- [ ] axe scans run in Playwright for key pages in every locale. A person tests with a screen reader before each major release.
- [ ] Components use semantic tokens only. The shared Button improves plain elements and uses `type="button"` by default.
- [ ] No joining of strings for text that users see. Every message has a custom `@@` ID and a description.
- [ ] Builds fail on missing translations. Plurals use ICU in templates.
- [ ] Prices carry their currency code. Named time zones go through `Intl.DateTimeFormat`.
- [ ] Only `/` is redirected by language (cookie, then `Accept-Language`). Direct links never are.
- [ ] New CSS uses logical properties.

## War stories

In the first story, every word is translated correctly, and orders still go to the wrong region.

> **Production war story:** *The Enter key that chose for you.* Two weeks after the Japan launch, support sees orders going to the wrong prefecture (region). The prefecture combobox in the address form acted on Enter. But Japanese shoppers press Enter to *confirm* characters in their IME. So the first Enter picked whatever option happened to be active. One `if (event.isComposing) return;` fixed it.
>
> **Lesson:** keyboard handling is part of internationalisation. Test with a real IME, not only with translated strings.

This is the same Enter key, before and after the fix:

```mermaid
sequenceDiagram
  participant S as Shopper in Japan
  participant IME as Input method editor
  participant CB as Prefecture combobox
  S->>IME: types a prefecture name
  IME->>CB: composing text fills the input, the list filters
  S->>IME: Enter to confirm the characters
  IME->>CB: keydown Enter with isComposing true
  alt before the fix
    CB->>CB: picks whichever option is active
    Note over S,CB: the order goes to the wrong prefecture
  else after the fix
    CB->>CB: isComposing is true, so return early
  end
```

> **Production war story:** *The page that went blank for screen readers.* This is a common pattern. A hand-made modal sets `aria-hidden="true"` on everything next to the dialog when it opens. An error path closes the dialog without removing it. Sighted users see a normal page. Screen reader users hear nothing, because the whole app is hidden from the accessibility tree.
>
> **Lesson:** use `<dialog>` with `showModal()`, the `inert` attribute or the CDK `Dialog`. Run an axe check after closing every modal.

> **Production war story:** *"Weiter zur Zah".* The German build was released on time. But on small phones, the old checkout button with a fixed width cut "Weiter zur Zahlung" (continue to payment) in half. A hidden-overflow rule also pushed the price summary under the fixed footer.
>
> **Lesson:** test layouts with your longest language, or with pseudo-localised text made a third longer on purpose. Use `min-inline-size` and not fixed widths.

## Interview corner

"Your scan is green, so your shop is accessible?" asks the interviewer.

"It means that no rule fired," you say. "I'd still like to know if somebody can buy a kettle."

Practise these answers. Say what the user experiences, then how you fix it.

**Q: What is the first rule of ARIA?**
If a plain element already has the meaning and behaviour you need, use it. ARIA only changes what the accessibility tree *says*. It adds no keyboard support, so `role="button"` on a `<div>` is a promise you must keep by hand. More in [Tier 1](#ng-interview-tier1).

**Q: A cart badge updates but screen reader users do not notice. How do you fix it?**
It is a status message (WCAG 4.1.3). Use the CDK's `LiveAnnouncer`, politely, after the server confirms. Or keep a `role="status"` area that exists before the text changes. Do not move focus. See [Tier 2](#ng-interview-tier2).

**Q: Angular Aria, the CDK or Angular Material?**
Use Material for internal tools where its look is fine. Use Angular Aria for a design system with your brand, because it gives ARIA patterns and keyboard behaviour with no look. Use CDK building blocks for overlays, focus traps, spoken messages, virtual scroll and drag and drop. Plain elements beat all three when they exist. More in [Tier 3](#ng-interview-tier3).

**Q: Build-time `@angular/localize` or runtime Transloco?**
Build-time puts translations into the code: no cost while running, and missing translations fail the build. But there is one output for each locale, and changing language needs a reload. Runtime gives one build and instant change, but costs lookups and file loading, and missing keys are found while running. Public shop: build-time. Admin, where users switch during a session: runtime.

**Q: Design a Button API for three teams.**
Use an attribute selector on plain `<button>` and `<a>`. Add `variant` and `size` signal inputs that become host classes. `type` should default to `"button"`. Use semantic design tokens and no outer margins. Add a check in development mode for an accessible name. Give docs, a test harness and a visual test for each version. Practise it in the [practical bank](#ng-interview-practical).

## Check your understanding

1. A `<span>` with a `(click)` handler shows a bin icon. Name two things a screen reader user cannot do with it.

<details><summary>Answer</summary>

Reach it with Tab, and press it with Enter or Space. They also hear no role or name. Use a named `<button type="button">` with the icon set to `aria-hidden`.

</details>

2. You show "Added to cart" by adding a brand new `<div aria-live="polite">` with the text already inside. Why might nobody hear it?

<details><summary>Answer</summary>

Screen readers watch existing areas for *changes*. An area that arrives with its text already inside is often not spoken. `LiveAnnouncer` keeps one area attached and changes its text.

</details>

3. Which would you choose for "Sort by" with five options: a custom combobox, Angular Aria's listbox, or a plain `<select>`?

<details><summary>Answer</summary>

The plain `<select>`. No typing or filtering is needed, and keyboard, screen reader and phone picker support come for free.

</details>

4. What happens to the build if the German translation file is missing `@@product.lowStock`?

<details><summary>Answer</summary>

With `"i18nMissingTranslation": "error"`, the build fails. Without it, the German build quietly releases the English text for that message.

</details>

5. A Japanese speaker living in Munich opens `/ja/`. What currency does she pay in, and how is the price written?

<details><summary>Answer</summary>

Euros, because the price carries its currency code. The `ja` locale only decides how it is written.

</details>

6. An `aria-label="Purchase"` sits on a button whose visible text is "Add to cart". Which users does this hurt most?

<details><summary>Answer</summary>

Voice control users: "click Add to cart" does not match the name "Purchase". The name must contain the visible label (WCAG 2.5.3).

</details>

## Key takeaways

1. **Accessibility is people, business and law.** The EAA has applied to EU online shops since 28 June 2025. Aim for WCAG 2.2 AA.
2. **Assistive technology reads the accessibility tree**, and plain elements fill it in correctly for free. ARIA describes; it never adds behaviour.
3. **Tab between controls, arrows inside them**, using roving tabindex or `aria-activedescendant`.
4. **Control focus on purpose**: after route changes, around dialogs, and when the focused element disappears.
5. **Silent updates need a voice**: `LiveAnnouncer`, polite, after the server confirms.
6. **Use the right layer**: plain elements first, then Angular Aria or Material, with CDK building blocks underneath.
7. **Design tokens as CSS custom properties** plus **one library that improves plain elements** end the seventeen blues.
8. **`@angular/localize` compiles once and builds in each locale.** Use ICU for plurals and custom IDs for stability, and fail the build on missing translations.
9. **Locale is not currency, and time zones are data.**
10. **Plan for longer text, IMEs and right-to-left** from the first day.

Next: the shop speaks three new languages and works with a keyboard. But a release breaks the coupon field while 2,400 unit tests all pass. Go to [Chapter 14: Testing strategy](#ng-testing).

## Next steps

- [Chapter 14 · Testing strategy](#ng-testing)
- [Chapter 8 · Enterprise forms: reactive forms and Signal Forms](#ng-forms)
- [Chapter 12 · SSR, hydration and Core Web Vitals](#ng-ssr)

## Sources

- angular.dev: [Accessibility in Angular](https://angular.dev/best-practices/a11y)
- angular.dev: [Internationalization (i18n) guide](https://angular.dev/guide/i18n), including preparing templates, ICU expressions, custom IDs, merging translations and deploying multiple locales
- angular.dev: Angular Aria guide and API reference (start from [angular.dev](https://angular.dev))
- Angular CDK documentation: A11y (`LiveAnnouncer`, `FocusTrap`, `FocusMonitor`, key managers), Overlay, Dialog and Bidi ([material.angular.dev](https://material.angular.dev))
- Angular Material documentation: Theming guide and design tokens ([material.angular.dev](https://material.angular.dev))
- W3C: [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
- W3C: [Using ARIA](https://www.w3.org/TR/using-aria/)
- W3C WAI: [ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/), especially the [Combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- EUR-Lex: [Directive (EU) 2019/882, the European Accessibility Act](https://eur-lex.europa.eu/eli/dir/2019/882/oj)
- World Health Organization: Disability fact sheet ([who.int](https://www.who.int))
- MDN Web Docs: ARIA live regions, `:focus-visible`, `prefers-reduced-motion`, `forced-colors`, CSS logical properties, `Intl.DateTimeFormat` and `<dialog>` ([developer.mozilla.org](https://developer.mozilla.org))
- web.dev: Learn Accessibility ([web.dev](https://web.dev))
- Deque: [axe-core](https://github.com/dequelabs/axe-core)
- Playwright docs: [Accessibility testing](https://playwright.dev/docs/accessibility-testing)
- Testing Library: [Queries and ByRole](https://testing-library.com/docs/)
- NV Access: [NVDA screen reader](https://www.nvaccess.org/)
- Unicode CLDR: [Common Locale Data Repository](https://cldr.unicode.org/), including the plural rules charts
- Transloco ([github.com/jsverse/transloco](https://github.com/jsverse/transloco))
- Microsoft Learn: [Azure Front Door documentation](https://learn.microsoft.com/azure/frontdoor/), including rule sets and match conditions
