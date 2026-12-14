---
title: Chapter 13 · Accessibility, internationalisation and design systems
track: Angular
date: 2026-12-01
summary: How a pre-launch accessibility audit, three new languages and three different buttons pushed QuickCart to semantic HTML, focus management, live regions, Angular Aria and the CDK, design tokens with one shared component library, and build-time translation with @angular/localize.
---

## In short

An app that only works with a mouse, only speaks English and has three different "Buy" buttons isn't ready for Europe. This chapter fixes all three. You'll learn how assistive technology reads your page, why native HTML beats ARIA, how to manage focus and announce silent updates, where Angular Aria, the CDK and Angular Material fit, how design tokens and one shared `Button` end the "seventeen blues" problem, and how `@angular/localize` ships German, French and Japanese without a single string concatenation.

## The crisis

### Monday, six weeks before the EU launch

Monday, 09:38. Riya has the video call up on the big screen, the coffee is still too hot to drink, and Naina is telling the room that this call is "a formality before Europe". Nobody in the room has ever watched a blind person try to buy something from QuickCart. In forty minutes, everyone will have.

It's year 3. QuickCart's storefront launches in Germany and France in six weeks, and in Japan two months later. The European Accessibility Act has applied to e-commerce in the EU since 28 June 2025, so Naina Oberoi books an external accessibility audit before a single euro changes hands.

**09:40.** The video call starts. The audit firm's lead tester has used a screen reader every working day for twenty years. She shares her screen, and the room hears NVDA, a free Windows screen reader, at a speed nobody else can follow. She lands on the product page for QuickCart's best-selling noise-cancelling headphones and presses Tab.

> "Link, QuickCart home. Button. Button. Button."

The header's search, wishlist and account icons have no names. To her they're three identical mystery doors.

**09:47.** At checkout she needs a delivery country. The picker is a custom dropdown Yash Saxena built in month 5: a `<div class="qc-select">` with a `(click)` handler and a hand-drawn arrow. Tab jumps straight over it. She finds the text "Germany" with NVDA's reading keys, but Enter does nothing.

> "I can't choose a country, so I can't buy anything. For me, your shop is closed."

**09:58.** Back on the product page, she presses **Add to cart**. Silence. The header badge changed from 0 to 1, but nothing told her. She presses again. Silence. Once more. The cart now holds **three** pairs of headphones at €299 each.

> "If I hadn't checked, I'd have paid €897 for one pair of headphones."

**10:06.** She opens a size guide. A modal appears, but focus stays on the page behind it. Tab wanders through links hidden under the overlay. Escape does nothing.

**10:15.** Riya Malhotra, who leads the Storefront team, tries the same flow with just a keyboard. She can't see where she is. The global CSS reset, copied from a blog post in launch month, starts with `*:focus { outline: none; }`.

Wednesday's written report lists **112 issues, 23 of them blockers**, each mapped to WCAG:

| Finding | WCAG 2.2 criterion |
|---|---|
| Country dropdown unusable by keyboard | 2.1.1 Keyboard (A), 4.1.2 Name, Role, Value (A) |
| Cart updates not announced | 4.1.3 Status Messages (AA) |
| No visible focus anywhere | 2.4.7 Focus Visible (AA) |
| Grey "was" prices, `#9ca3af` on white, about 2.5:1 | 1.4.3 Contrast (Minimum) (AA) |
| CarouselKit hero auto-plays with no pause | 2.2.2 Pause, Stop, Hide (A) |
| Sticky "Free delivery" banner covers focused links | 2.4.11 Focus Not Obscured (Minimum) (AA) |

Yash reads the dropdown finding twice. "That one's mine," he says quietly. "The native select looked different on Windows and Mac, and the design asked for this exact look."

Shreya Bhat, QuickCart's UX designer, shakes her head. "The design said *make it look like this*. It never said *make it a div*, and it never said how it should behave with a keyboard. That's on me as much as you. We'll fix it together."

### Tuesday: the other two fires

Naina calls the launch meeting. Hema Wadhwa, the CFO, has a quote from a translation agency and one question: "How many strings?"

Riya runs a search: about **3,100 hard-coded English strings** across 640 templates, and **212 places** that glue text together in code:

```ts
// Real lines from the storefront, year 3
const badge = 'Only ' + stock + ' left!';
const price = '€' + product.price.toFixed(2);
const eta = 'Arrives ' + (date.getMonth() + 1) + '/' + date.getDate();
```

None of these can be translated. German orders words differently, French writes `1 299,00 €`, `3/4` means 3 April in Berlin and March 4 in New York, and the yen has no decimal places, so `¥129,900.00` looks broken to every shopper in Tokyo.

Then Shreya puts three screenshots side by side:

- The **Storefront** team's `<qc-btn>`: a `<div>` with a click handler. Not focusable, no role.
- The **Checkout** team's `.btn-primary`, copied from an old CSS framework, in a slightly different blue.
- **QuickCart Admin's** Angular Material buttons, in a third blue with rounder corners.

"I counted. There are **seventeen different blues** in our CSS and three button heights. We don't have a design system. We have a design rumour."

Naina asks her usual questions. "What does it cost? And what happens at 3 a.m.?"

"At 3 a.m.," you say, "a blind shopper in Lyon tries to buy a kettle and can't. Nobody gets paged, because nothing is *down*."

Chetan Mehta, the SRE lead, winces. "That's worse than an outage. At least an outage is loud."

The plan fits on one slide. Shreya leads a six-week squad with three streams: **fix the blockers**, **build one shared UI library on design tokens**, and **make every string translatable**.

Here's that slide, with the problems each stream takes on:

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

### Why accessibility matters: people, business and law

**In plain English:** accessibility means anyone can use your shop whatever their body, senses or situation. "Works for me" covers one kind of shopper.

**The everyday analogy:** kerb cuts at crossings. Wheelchair users fought for them; now prams, suitcases and delivery trolleys use them all day. Where the analogy breaks: a missing kerb cut is visible to everyone. A missing accessible name is invisible to every sighted person on your team, which is why nobody at QuickCart noticed for three years.

**People.** The World Health Organization estimates that roughly one in six people worldwide live with a significant disability. Add the situational cases: a broken wrist, a phone in bright sunlight, a parent holding a baby. Accessible design serves all of them.

**Business.** Every shopper who can't finish checkout is lost revenue. Accessible sites also tend to be easier to test, better for SEO (search engines read the same semantics screen readers do) and easier for everyone.

**Law.** In the EU, the **European Accessibility Act** (Directive (EU) 2019/882) has applied since 28 June 2025. It covers e-commerce services, among others, with an exemption for micro-enterprises providing services, and each member state enforces it and sets penalties. The harmonised standard it leans on, EN 301 549, currently points at WCAG 2.1 AA. Most teams target **WCAG 2.2 AA**, which keeps nearly all of 2.1 and adds criteria such as minimum target size and focus not obscured. In the **US**, courts and the Department of Justice have treated retail websites as covered by the ADA in many cases; lawsuits are common and settlements usually point at WCAG 2.1 or 2.2 AA. This isn't legal advice: talk to a lawyer about your markets.

**A worked example: what a closed shop costs.** Take an illustrative 10,000 checkout attempts in launch week in Germany. If just 2% of those shoppers rely on a keyboard or a screen reader, that's 200 people who meet Yash's country picker and leave. At an illustrative average basket of €120, that's €24,000 of orders gone in one week, from one `<div>`. No error is logged and no alert fires: to the server, those shoppers simply never pressed **Pay**.

> **Boundary check:** WCAG conformance is a floor, not a guarantee of a good experience: a page can pass every criterion and still be exhausting. The EAA targets consumer services, so QuickCart Admin is outside it, but employment law generally expects reasonable adjustments for staff (check with a lawyer). And PayGate's card `iframe` is still your checkout: a shopper can't tell whose code failed them.

> **Aha!** WCAG's four principles spell **POUR**: content must be **Perceivable**, **Operable**, **Understandable** and **Robust**. Every audit finding above breaks at least one.

### The accessibility tree: what assistive technology actually sees

**The everyday analogy:** a waiter reading the menu aloud to a diner who can't see it. The waiter reads what's *written*: dish names, prices, "contains nuts", never the photos. Where the analogy breaks: a waiter can improvise. The browser can't; if the tree says "button" with no name, that's all the shopper hears.

Your browser builds two trees from your HTML. One is the DOM. The other is the **accessibility tree**, where every interesting node has a **role** (button, link, combobox), a **name** ("Add to cart"), a **state** (expanded, checked, disabled) and sometimes a **value**. Screen readers, voice control and switch devices read this tree, not your pixels.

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

The `<div>` *looks* like a button. To the accessibility tree it's text that happens to respond to mouse clicks. That's the whole audit in one row.

**A worked example: how the header search button got its name.** The browser computes each name from several sources in a fixed order of precedence. Here's what it found on the search icon, before and after the fix:

| Source, in precedence order | Before | After |
|---|---|---|
| `aria-labelledby` | none | none |
| `aria-label` | none | "Search" |
| Content inside the element | an `<svg>` with no title | hidden by `aria-hidden="true"` |
| `title` attribute | none | none |
| **Computed name** | **empty, so NVDA says "Button"** | **"Search, button"** |

> **Boundary check:** the DevTools Accessibility pane shows one browser's tree. NVDA with Firefox, VoiceOver with Safari and TalkBack with Chrome each read it slightly differently, so the pane tells you what you *sent*, not what every shopper *hears*.

**Edge cases and exceptions:**

- **`display: none` and `visibility: hidden`** remove an element from the tree; `opacity: 0` and off-screen positioning don't. That's why the `.qc-visually-hidden` class clips rather than hides.
- **`aria-hidden="true"` on an ancestor** hides everything inside, including focusable buttons, which then receive focus but announce nothing. That's the "blank page" war story below.

### Semantic HTML first, and the first rule of ARIA

**In plain English:** the browser already ships buttons, links, checkboxes and selects that work with keyboards, screen readers and voice control. Use them, and only reach for ARIA when HTML genuinely has nothing that fits.

**The everyday analogy:** a real door versus one painted on a wall. They can look identical, but the painted one needs you to fit hinges and a handle yourself. ARIA is the sign saying "this is a door"; it doesn't fit the hinges.

**ARIA** (Accessible Rich Internet Applications) is a set of attributes like `role`, `aria-expanded` and `aria-label` that edit the accessibility tree by hand. It's a promise: write `role="button"` and you must add focus, Enter, Space and a name yourself. ARIA changes what the tree *says*; it never adds behaviour.

The W3C's *Using ARIA* note opens with **the first rule of ARIA**: if a native HTML element already has the semantics and behaviour you need, use it instead of repurposing another element with ARIA. The Authoring Practices put the consequence bluntly: no ARIA is better than bad ARIA, because wrong ARIA lies to the user. The other rules, in plain words: don't change native semantics without need; every interactive ARIA control must work with a keyboard; never hide a focusable element with `aria-hidden="true"`; and every interactive element needs an accessible name.

The header fix cleared three blockers in ten minutes:

```html
<!-- Before: an unnamed icon button -->
<button (click)="openSearch()"><qc-icon name="search" /></button>

<!-- After: a name for the accessibility tree, and the icon hidden from it -->
<button type="button" (click)="openSearch()" aria-label="Search" i18n-aria-label="@@header.search">
  <qc-icon name="search" aria-hidden="true" />
</button>
```

> **Try this yourself:** In Chrome or Edge DevTools, select any button and open the **Accessibility** pane to see its computed role and name. Then do the same for a `<div>` with a click handler.

> **Boundary check:** native elements have their own quirks. A `<button>` inside a `<form>` defaults to `type="submit"` and submits on click, and a `disabled` button leaves the Tab order, so a tooltip explaining *why* it's disabled can't be reached by keyboard. When the explanation matters, use `aria-disabled="true"` and block the action in code instead.

**Edge cases and exceptions:**

- **Label in Name (WCAG 2.5.3).** Voice-control users say what they *see*: "click Add to cart". If the visible text is "Add to cart" but `aria-label="Purchase item"`, the command fails. An `aria-label` must contain the visible label, ideally at the start.

> **Mini-challenge:** Yash's first "fix" for the dropdown is `<div role="button" tabindex="0" (click)="toggle()">Germany</div>`. NVDA now says "Germany, button". Is it fixed?

<details><summary>Answer</summary>

No. It's focusable and named, but `(click)` on a `<div>` doesn't fire on Enter or Space; only a real `<button>` turns those keys into clicks. And it's the wrong role: a country picker is a combobox or a select. Every bit of ARIA he adds is another promise to keep by hand.

</details>

### Keyboard support: Tab order, roving tabindex and active descendant

Keyboard users move *between* widgets with Tab and Shift+Tab, and *within* a composite widget (a toolbar, tab list, listbox or grid) with the arrow keys. A toolbar with twelve buttons shouldn't cost twelve Tab presses. There are two standard techniques.

**Roving tabindex.** Exactly one item in the group has `tabindex="0"`; the rest have `tabindex="-1"`. Arrow keys move the `0` and call `focus()` on the new item. Think of a single "you are here" sticker moved along a row of doors.

```text
Toolbar:     [ Bold ]  [ Italic ]  [ Underline ]
tabindex:        0         -1           -1
             one Tab stop for the whole group

Press ArrowRight:
tabindex:       -1          0           -1
             Italic holds the sticker and the focus
```

**Active descendant.** Focus never leaves one element, usually a text input. Its `aria-activedescendant` attribute holds the `id` of the "virtually focused" option, which the screen reader announces. That's right for a combobox, where the user keeps typing while arrowing through suggestions.

> **Aha!** The best roving tabindex is the one you don't write. Native radio buttons sharing a `name` already give you one Tab stop and arrow-key navigation. QuickCart's shoe-size picker became styled `<input type="radio">` elements and lost 80 lines of custom keyboard code.

**A worked example: Gopal's order-status filters.** Admin's order screen has a toolbar of six status chips (New, Picking, Packed, Shipped, Delayed, Returned) and then the orders table. Before roving tabindex, every chip was a Tab stop:

| Gopal wants to reach | Tab presses before | Tab presses after |
|---|---|---|
| The **Delayed** chip | 5 | 1, then 4 ArrowRight |
| The first row of the table | 7 | 2 |

Over a ten-hour shift, that's hundreds of saved key presses.

> **Boundary check:** focus order follows **DOM order**, not visual order. CSS `order`, `flex-direction: row-reverse` or grid placement can make the two disagree, which fails WCAG 2.4.3 Focus Order. And never use a positive `tabindex` (1, 2, 3): it jumps the element ahead of everything else on the page and no one can maintain it.

**Edge cases and exceptions:**

- **The sticker holder is deleted.** If the chip holding `tabindex="0"` disappears, the whole group leaves the Tab order. Move the `0` to a neighbour first.
- **Active descendant and recycled rows.** `aria-activedescendant` must point to an `id` that exists in the DOM. With a virtual-scroll list, the active option may have been recycled out; keep it rendered or scroll it in first.

### Focus management: route changes, dialogs and traps

**Focus** is the "you are here" marker for keyboard and screen-reader users. Single-page apps break it in two classic ways.

**The everyday analogy:** a museum guide who says "this is the Egyptian room" as the group walks in. An app that swaps the view without moving focus is a guide who changes rooms silently and leaves the group facing a corridor wall.

**Route changes.** A traditional page load makes the screen reader start from the top. In Angular, the router swaps components and nothing tells assistive technology. The link you clicked may be destroyed, so focus falls back to `<body>`. The fix: give every route a `title` (Angular writes it to `document.title`), and after each navigation, once the view has rendered, move focus to the main heading with `tabindex="-1"`. Skip the first navigation; the browser handles the initial load.

**Dialogs.** A modal has four jobs: move focus *in*, keep Tab cycling *inside* (a **focus trap**), close on Escape, and put focus *back* on the opener. The native `<dialog>` element opened with `showModal()` does most of this: the page behind becomes inert, Escape closes it and focus moves in. The CDK's `Dialog` service (`@angular/cdk/dialog`) adds Angular wiring: it traps focus, restores it on close and sets `role="dialog"` and `aria-modal`.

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

> **Watch out!** Only *modal* things trap focus. A cookie banner or chat widget that traps focus fails WCAG 2.1.2 No Keyboard Trap. And when the focused element disappears (a shopper removes a cart line), move focus somewhere sensible, such as the next line or the cart heading.

**A worked example: removing cart lines.** Ishita's cart has three lines and she's using a keyboard. Here's where focus goes each time she presses **Remove**:

| She removes | Focus moves to | What the screen reader says |
|---|---|---|
| Line 2 of 3 | Line 3's product name, now line 2 | "Kettle, link" plus "Removed headphones" from the live region |
| Line 2 of 2, the last one | Line 1's product name | "Toaster, link" plus "Removed kettle" |
| Line 1 of 1 | The cart heading | "Your cart is empty, heading level 1" |

Without the rule, focus falls to `<body>` and her next Tab starts at the top of the page.

> **Boundary check:** move focus only when the user's context changed: a new page, a dialog, a deleted element. Moving it because data refreshed or a toast appeared yanks a screen-reader user away from what they were reading.

**Edge cases and exceptions:**

- **Query-string navigations.** Category filters that write `?brand=sony` to the URL fire `NavigationEnd` too. Moving focus to the `<h1>` on every filter click is maddening; skip it when only the query string or fragment changed.
- **The opener is gone.** If the button that opened a dialog was destroyed while the dialog was open (the list re-rendered), focus can't be restored to it. Restore to a stable ancestor, such as the section heading.

### Live regions: making silent updates audible

**In plain English:** when something changes on screen without the user moving there, sighted people notice it out of the corner of their eye. A live region is how you give screen-reader users the same corner of the eye.

**The everyday analogy:** a station's public address. "The next train on platform 2 is the 10:15" waits for a gap: **polite**. "Stand clear, this train does not stop here" cuts across everything: **assertive**. Where the analogy breaks: a station repeats itself; a live region says each message once.

The silent cart is a **status message** problem (WCAG 4.1.3): something changed without moving focus. A **live region** is an element the screen reader watches; when its text changes, it reads it out. `aria-live="polite"` (or `role="status"`) waits for a pause, which suits "Added to cart". `aria-live="assertive"` (or `role="alert"`) interrupts, which suits "Payment failed".

Two gotchas catch everyone. The region must **already exist** before its text changes; one that appears with text inside is often not announced. And regions scattered through components fight each other and die with their components.

The CDK's `LiveAnnouncer` (`@angular/cdk/a11y`) solves both. It keeps one visually hidden live element attached to the document; `announce(message, politeness)` clears it and sets the new text after a short delay so screen readers notice, and returns a `Promise` that resolves once the text is in place.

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

**A worked example: the €897 headphones, replayed.** With the fix, the lead tester presses **Add to cart** twice in quick succession, on purpose:

| Time | What happens | What she hears |
|---|---|---|
| 0.4 s | Server confirms; badge says 1 | "Headphones added to cart. Items in cart: 1" |
| 1.0 s | Server confirms; badge says 2 | "Headphones added to cart. Items in cart: 2" |

She now *knows* she has two pairs. The announcement didn't stop the double add; it made it audible.

> **Boundary check:** announcements are fleeting. A screen-reader user can't scroll back to re-hear "Payment failed". Anything the shopper must act on also needs persistent text on the page, ideally next to the control, with focus moved there if it blocks progress.

**Edge cases and exceptions:**

- **Identical messages.** Setting the same text twice may not be announced the second time, because nothing changed. `LiveAnnouncer` clears the region first, which is one reason to use it rather than hand-rolling.
- **Floods.** Twenty polite messages a second get queued or dropped. Announce the result ("Showing 48 TVs"), not every step.

> **Aha!** "Items in cart: 1" phrases the count as a label, which avoids plural rules entirely. That matters, because `$localize` in TypeScript doesn't support ICU plurals.

### Seeing and moving: contrast, focus, motion, zoom and reflow

**The everyday analogy:** road signs, designed for an older driver at night in fog. Nobody complains they're too clear on a sunny afternoon.

| Check | WCAG 2.2 AA target | QuickCart fix |
|---|---|---|
| Normal text contrast | at least **4.5:1** | "Was" prices moved from `#9ca3af` (about 2.5:1) to `#4b5563` (about 7.5:1) |
| Large text, about 24px, or 18.66px bold | at least **3:1** | Headings checked in both themes |
| Focus rings, control borders, meaningful icons | at least **3:1** (1.4.11) | A 3px focus-token outline with offset |
| Focus visible and not obscured (2.4.7, 2.4.11) | Always visible, never fully covered | Removed `outline: none`; `scroll-padding-block-end` under the sticky banner |
| Target size (2.5.8) | At least **24 × 24 CSS px**, with exceptions | Buttons are 44px tall |
| Reflow (1.4.10) | Usable at **320 CSS px** wide (1280px at 400% zoom) with no sideways scrolling | Fixed widths removed from product grids |
| Resize text (1.4.4) | Works at **200%** | `rem` everywhere, no fixed-height text boxes |
| Pause, Stop, Hide (2.2.2) | Auto-moving content over 5 seconds can be paused | CarouselKit autoplay off; a visible pause button |

Two media queries belong in every stylesheet. `prefers-reduced-motion: reduce` turns off parallax, auto-play and big transitions for people with vestibular disorders. `forced-colors: active` detects Windows contrast themes, where your colours are replaced and anything drawn only with background colour or `box-shadow` can vanish. Use real borders and outlines.

**A worked example: why the grey "was" price failed.** Contrast is the ratio `(L1 + 0.05) / (L2 + 0.05)`, where L1 and L2 are the relative luminances of the lighter and darker colours, from 0 (black) to 1 (white):

| Colours | Darker luminance | Ratio | 4.5:1 for normal text? |
|---|---|---|---|
| `#9ca3af` on white | about 0.364 | 1.05 / 0.414 = **about 2.5:1** | Fails |
| `#4b5563` on white | about 0.089 | 1.05 / 0.139 = **about 7.6:1** | Passes |
| `#1d4ed8` on white | about 0.107 | 1.05 / 0.157 = **about 6.7:1** | Passes |

> **Boundary check:** the formula knows only two colours. Text over a photo has a different ratio at every pixel, thin fonts read worse than their ratio suggests, and placeholder text counts as text. WCAG exempts disabled controls and logos, but "exempt" doesn't mean "readable".

**Edge cases and exceptions:**

- **A focus ring the same colour as the button.** A blue outline flush against a blue button is invisible. Use `outline-offset` so the ring sits on the page background, or a two-tone ring.
- **`prefers-reduced-motion` isn't "no motion".** A short fade confirming "added to cart" is fine; parallax isn't.

### Three layers of help: Angular Aria, the CDK and Angular Material

Think of furniture. The **CDK** is a box of quality hinges and drawer runners. **Angular Aria** is pre-assembled, unpainted cabinets: the doors open correctly, you choose the paint. **Angular Material** is a finished kitchen in Material Design style. Where the analogy breaks: kitchen cabinets don't change after installation, but these libraries ship new versions. Your design system inherits their updates, good and bad, every time you upgrade.

| Layer | What it gives you | Styling | Use it for |
|---|---|---|---|
| **Angular Aria** (`@angular/aria`, stable in v22) | Headless directives implementing WAI-ARIA patterns: roles, states, keyboard interaction, focus | None; you bring every pixel | Your own design system: patterns such as listbox, combobox, tabs and menus. Check the Angular Aria docs for the current list. |
| **Angular CDK** | Primitives: overlay, a11y (`FocusTrap`, `LiveAnnouncer`, `FocusMonitor`, key managers), virtual scroll, drag-drop, layout, bidi | None | Popovers, announcements, focus utilities, big lists, drag-and-drop |
| **Angular Material** | Finished, accessible components | Material Design, themed with design tokens | Internal tools such as QuickCart Admin |

> **Legacy vs modern:** Before Angular Aria, teams either took Material's look or rebuilt behaviour by hand on CDK key managers, often getting the keyboard model subtly wrong. Headless libraries elsewhere (React Aria, Radix, Headless UI) proved the model: separate *behaviour* from *paint*. Angular Aria brings it to Angular, built and tested by the Angular team.

> **Boundary check:** none of these layers makes your *content* accessible. A perfectly built combobox labelled "Select" with options "Option 1, Option 2" still fails the shopper. Libraries give you correct behaviour; names, labels, error messages and order are still yours.

### Anatomy of an accessible combobox

First ask whether you need one. For a short fixed list like "Sort by", a native `<select>` is keyboard-ready, screen-reader-ready and mobile-friendly, and browsers are adding a customisable select you can style with CSS (check current support). QuickCart's "Sort by" went back to native that afternoon.

The delivery country picker is different: 40-plus countries, and shoppers want to type "Fr" and pick France. That's an **editable combobox with list autocomplete**, and the WAI-ARIA Authoring Practices (APG) define its contract:

| Part | Markup |
|---|---|
| Text input | `role="combobox"`, `aria-expanded`, `aria-controls` (the list), `aria-autocomplete="list"`, `aria-activedescendant` (the active option) |
| Popup | `role="listbox"` with an accessible name |
| Each option | `role="option"`, a unique `id`, `aria-selected` on the chosen one |
| Label | A real `<label for>` connected to the input |

Keys: **Down Arrow** opens the list or moves down; **Up Arrow** moves up; **Enter** accepts and closes; **Escape** closes and restores the last value; **typing** filters; **Tab** closes and moves on.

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

**A worked example: "Fr" to France, keystroke by keystroke.** The list has 42 countries in alphabetical order. Here's the component's state after each key:

| Key | Input text | Options shown | `aria-expanded` | Active option |
|---|---|---|---|---|
| F | F | 3: Finland, France, South Africa | true | Finland, the first match |
| r | Fr | 2: France, South Africa | true | France |
| Enter | France | none, the list closes | false | none; the value is now `FR` |

Two surprises: "South Africa" survives "Fr" because the filter uses `includes` and "Africa" contains "fr" (a product choice APG allows), and because typing already activates the first match, Down Arrow after "Fr" moves to South Africa.

> **Boundary check:** an editable combobox is the right pattern for 40 or more options with typing. For under about ten options, a native `<select>` or radio buttons are simpler and better on phones, where the operating system's own picker is far easier to use than any custom popup.

**Edge cases and exceptions:**

- **Accents.** A shopper typing "Osterreich" won't find "Österreich" with plain `includes`. Normalise both sides first: `s.normalize('NFD').replace(/\p{Diacritic}/gu, '')`.
- **Stable option IDs.** If option IDs come from their position, filtering gives `option-0` to a different country each time, and screen readers that watch `aria-activedescendant` may not notice the change. That's why section 1 builds each ID from the option's value.

> **Mini-challenge:** A teammate deletes the `(mousedown)="$event.preventDefault()"` on each option as "pointless". What breaks, and for whom?

<details><summary>Answer</summary>

Mouse users. Pressing on an option moves focus off the input, so `(blur)` runs `close()` and hides the list before the `click` arrives. Keyboard users are fine, which is why a keyboard-only test misses it.

</details>

The production code builds it twice: by hand with signals, so you see every moving part, and with Angular Aria, which is what you'd ship.

### Testing accessibility: robots plus humans

Automated checks find only part of the problem. A tool can tell that an image has no `alt` text; it can't tell that the `alt` says "image123.jpg". QuickCart uses four layers:

**The everyday analogy:** a smoke alarm and a fire inspector. The alarm (axe, lint) is always on and catches the obvious; the inspector (a human with a screen reader) finds the blocked exit behind the boxes.

1. **Lint.** angular-eslint's template accessibility rules (for example `alt-text`, `click-events-have-key-events`, `interactive-supports-focus`, `label-has-associated-control`; check its docs for the current list) catch the `<div (click)>` before review.
2. **Component tests** query by **role and name**, the way a screen reader finds things: `getByRole('combobox', { name: 'Delivery country' })`. If a test can't find it by role, neither can a blind shopper. [Chapter 14](#ng-testing) goes deep.
3. **Page scans.** `@axe-core/playwright` runs Deque's axe-core rules on real pages, tagged for WCAG A and AA.
4. **Humans.** Before every major release: keyboard-only, 200% and 400% zoom, Windows contrast themes, and screen readers (**NVDA** with Firefox or Chrome, **VoiceOver** with Safari on macOS and iOS, **TalkBack** on Android). Twice a year QuickCart pays disabled shoppers for usability sessions; nothing else finds the "technically valid but exhausting" problems.

**A worked example: which layer would have caught the audit's findings?**

| Finding | Lint | Role-based tests | axe scan | Human pass |
|---|---|---|---|---|
| Country `<div>` unusable by keyboard | Yes: `interactive-supports-focus` | Yes: no `combobox` role to find | Partly | Yes |
| Cart updates not announced | No | Only if a test spies on `LiveAnnouncer` | No | Yes |
| `outline: none` everywhere | No | No | No | Yes, in seconds |
| Grey "was" prices | No | No | Yes | Yes |
| Carousel auto-plays | No | No | No | Yes |
| Sticky banner hides focus | No | No | No | Yes |

Four of the six needed a human. Vendors' own studies put automated coverage somewhere between a third and about half of real issues.

> **Boundary check:** a green axe run means "no rule fired", not "accessible", and it only scans the states your test opened: the dialog, the error, the empty cart and every locale need their own scan. Automate what a rule can catch, so people spend their time on what only people can judge.

> 🔗 **Deep dive:** where these scans sit in the pipeline, and how they gate a release, is in [Ch 14 · Testing strategy — Visual regression and accessibility checks](#ng-testing/h-visual-regression-and-accessibility-checks).

### Design systems: tokens, theming and one Button

A **design system** is a shared language for UI: named design decisions, the components that use them, and the docs and rules that keep everyone consistent. The seventeen blues happened because nobody had decided, in one place, what "the brand blue" was.

**The everyday analogy:** a paint shop's colour cards. "Harbour Blue 700" means the same tin in every branch, so two decorators painting two halves of one hall still match. Seventeen blues is what happens when every decorator mixes by eye.

**Design tokens** are those named decisions, in three tiers. **Primitive** tokens are raw values (`--qc-blue-700: #1d4ed8`). **Semantic** tokens say what a value is *for* (`--qc-color-action: var(--qc-blue-700)`). Optional **component** tokens are per-component hooks (`--qc-button-bg`). Components use only semantic or component tokens, so a theme (dark mode, Admin's compact density) just remaps the semantic tier.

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

> **Aha!** Put tokens in **CSS custom properties**, not just SCSS variables. SCSS variables vanish at compile time. Custom properties live in the browser, cascade, can be scoped to a subtree (`[data-density='compact']`), switch at runtime for dark mode and show up in DevTools.

**A worked example: one token, two themes.** Here's how the primary Button's background resolves:

| Layer | Light theme | Dark theme |
|---|---|---|
| Button reads | `--_bg`, which falls back to `--qc-color-action` | the same |
| Semantic token | `--qc-color-action: var(--qc-blue-700)` | `--qc-color-action: var(--qc-blue-400)` |
| Painted colour | `#1d4ed8`, about 6.7:1 with white text | `#60a5fa`, about 7:1 with slate-900 text |

The Button's CSS never changed. Only one tier of tokens was remapped.

> **Boundary check:** tokens make consistency cheap; they don't make it correct. Every foreground and background *pair* still needs a contrast check in every theme, and renaming a token is a breaking change for every team that uses it, so version the library and keep deprecated aliases for a release.

> **Mini-challenge:** A Checkout developer, in a hurry, writes `color: var(--qc-blue-700)` for a "Change address" link. Light mode looks perfect. What happens in dark mode?

<details><summary>Answer</summary>

The link stays `#1d4ed8` on the slate-900 surface, which is about 2.7:1, well below 4.5:1. Primitive tokens don't change with the theme; only semantic ones do. The fix is `var(--qc-color-action)`, and a stylelint rule that bans primitive tokens outside the token file catches it before review.

</details>

A **shared component library** puts one implementation of each widget in one place: a `ui` library that Storefront, Checkout and Admin all import ([Chapter 15](#ng-micro-frontends) turns it into a proper monorepo library). Shreya's rules for it:

- **Enhance native elements; don't wrap them.** The Button's selector is `button[qcButton], a[qcButton]`, so `<button qcButton>` keeps focus, Enter and Space, `disabled` and form submission. A `<qc-button>` wrapper would hide the real button inside, break `type="submit"` and confuse every test.
- **Variants are signal inputs; styling is host classes** set through the `host` property.
- **No outer margins.** Layout belongs to the parent.
- **Every component ships with docs, accessibility notes and a test harness.**

Docs live in a component gallery; Storybook supports Angular and is the common choice (check its docs for the current builder setup). Visual regression tests screenshot every variant in both themes, so a token change that turns every button purple fails CI instead of surprising customers ([Chapter 14](#ng-testing)).

### Internationalisation with @angular/localize

**Internationalisation** (i18n: 18 letters between the i and the n) makes the app *able* to speak many languages and formats. **Localisation** (l10n) does it for one locale, such as German in Germany (`de-DE`).

Angular's built-in tool, `@angular/localize`, works at **build time**:

**The everyday analogy:** printing a guidebook in separate language editions rather than hiring an interpreter to stand next to every reader. Each edition is fast to read and can't be missing a page, but changing one sentence means reprinting every edition. Where the analogy breaks: QuickCart's "reprint" is a CI run of a few minutes, not a print run.

1. **Mark** text with `i18n` attributes in templates and `$localize` tagged strings in TypeScript.
2. **Extract** with `ng extract-i18n` into a standard format such as XLIFF, an XML format translation tools understand.
3. **Translate** into one file per locale (`messages.de.xlf`).
4. **Build** with `"localize": true`. The CLI compiles the app **once**, then inlines each locale's translations into its own copy, with its own `base href` and `LOCALE_ID`.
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

Translations are inlined, so there's **no runtime lookup** and no flash of untranslated text. The price: switching language loads a different copy (a full page load to `/fr/...`), and each new locale is another output.

**Routing locales at the edge.** The storefront sits behind **Azure Front Door** ([Chapter 16](#ng-azure-deploy) covers the infrastructure; [`#services-gateways`](#services-gateways) covers Front Door itself). Paths starting `/de/`, `/fr/`, `/ja/` or `/en/` go straight to the origin and cache per path. Only the bare root `/` is redirected: first by a `qc_locale` cookie (an explicit choice wins), then by the `Accept-Language` header, falling back to `/en/`. Front Door rule sets support cookie and request-header conditions with a URL redirect action; check Microsoft Learn for the exact configuration. Deep links are never redirected: a German shopper opening a shared `/fr/` link gets French plus a visible language switcher.

> **Boundary check:** `@angular/localize` translates what's in your **code and templates**. Product names, descriptions and delivery messages come from the API, so they need translated data from the catalogue, chosen by the locale the shopper is on. Hema's 3,100 strings were the easy half.

> **Watch out!** Never choose language from IP geolocation alone. A French speaker in Germany, a tourist in Japan and a VPN user all get the wrong language with no obvious way out.

### ICU messages: plurals and selects

Languages count differently. English has "1 item" and "2 items". French treats 0 as singular too. Japanese doesn't change the noun. Polish has several forms depending on the last digits. `count === 1 ? 'item' : 'items'` can't cope.

**ICU message format** (from the International Components for Unicode project) puts the rules in the translation. Templates support two kinds. **plural**: `=0` and `=1` match exact numbers, while `one`, `few`, `many` and `other` are the language's **plural categories** from Unicode CLDR data, and translators add whichever their language needs. **select** picks text by a string value.

Here's how a plural message picks its text at runtime:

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

**A worked example: one badge, four languages.** Here's which category CLDR picks for each count (the exact `=0` case wins first, in every language):

| Count | English | French | Polish | Japanese |
|---|---|---|---|---|
| 0 | `=0` | `=0` | `=0` | `=0` |
| 1 | `=1` | `=1` | `=1` | `=1` |
| 2 | other | other | few | other |
| 5 | other | other | many | other |
| 22 | other | other | few | other |

Polish 22 is "few" again because the rule looks at the last digit (2 to 4, except 12 to 14). No ternary in TypeScript would ever have got that right.

> **Boundary check:** ICU picks the right *form for a number*. It doesn't handle grammatical gender or case across a whole sentence, so a translator may still need a `select` on a product type, or a rephrase.

```html
@let count = itemCount();
<span i18n="@@cart.badge.items">{count, plural, =0 {Your cart is empty} =1 {1 item in your cart} other {{{count}} items in your cart}}</span>
```

> **Watch out!** ICU works in **templates**. `$localize` in TypeScript supports placeholders but not ICU plurals. In code, phrase around the plural ("Items in cart: 3") or move the message into a template.

### Locale data, money, dates and time zones

The `currency`, `number`, `percent` and `date` pipes format by the active `LOCALE_ID` using CLDR data. With `@angular/localize`, the CLI sets `LOCALE_ID` and includes each locale's data automatically; a runtime approach calls `registerLocaleData()` itself. Three rules keep money and time honest:

**The everyday analogy:** the price label and the till. The locale is the handwriting on the label; the currency is what's actually in the till. A German shop assistant and a Japanese one write €1,299 differently, and both take euros.

1. **Locale is not currency.** A Japanese speaker in Germany pays in euros. The API returns each price with its currency code; the locale only decides how it's *written*. The `currency` pipe uses each currency's standard decimals, so JPY shows none.
2. **Never format by hand.** `'€' + price.toFixed(2)` is wrong in French and German.
3. **Time zones are data.** Angular's `date` pipe takes a fixed offset such as `'+0900'` (plus a few abbreviations), which ignores daylight saving; check the DatePipe docs for your version. For named zones like `Europe/Berlin` or `Asia/Tokyo`, use `Intl.DateTimeFormat` with `timeZone`, wrapped in a small pure pipe (below).

| Value | `en-US` | `de` | `fr` | `ja` |
|---|---|---|---|---|
| `1299` EUR | €1,299.00 | 1.299,00 € | 1 299,00 € | €1,299.00 |
| `129900` JPY | ¥129,900 | 129.900 ¥ | 129 900 ¥ | yen sign, 129,900, no decimals |
| Short date | month/day/year | day.month.year | day/month/year | year/month/day |

Exact symbols and spacing come from CLDR and can change between versions; test with real data.

**Edge cases and exceptions:**

- **Ambiguous symbols.** "$" means US, Canadian or Australian dollars. Where shoppers could see more than one, use the `currency` pipe with `'code'` display (USD 1,299.00), or a locale that disambiguates.
- **Times that don't exist.** On the spring daylight-saving night, 02:30 in Berlin never happens. Store instants in UTC plus an IANA zone ID, and let `Intl` do the arithmetic.
- **Server and browser disagree.** Node's ICU data and the browser's can format one date with different spaces or abbreviations, so text changes during hydration ([Ch 12 · Why hydration mismatches happen](#ng-ssr/h-why-hydration-mismatches-happen)). Pin Node and test SSR output per locale.

### Runtime i18n: when Transloco is the better fit

Runtime libraries such as **Transloco** (a community project) take the opposite approach: one build, translation files (usually JSON) fetched at runtime, and keys in templates like `{{ 'cart.title' | transloco }}`. They shine when users must switch language **without a reload** (Admin's support agents flip between German and English mid-call), when translations change more often than you deploy, or when you need dozens of locales. They cost a lookup per string, files to load before first paint, and missing keys that surface at runtime rather than failing the build. QuickCart uses `@angular/localize` for the SEO-critical Storefront and is evaluating Transloco for Admin.

> **Boundary check:** "runtime" isn't free flexibility. Every string is a key lookup, the translation file must arrive before the first meaningful paint, and a typo in a key shows the raw key ("cart.titel") to a shopper instead of failing a build. Add a CI check that every key exists in every locale file.

### Text expansion, scripts and right-to-left readiness

**Text grows.** As a rule of thumb, German and French UI text often runs a fifth to a third longer than English, and short labels can double ("Cart" becomes "Warenkorb"). Use `min-inline-size` instead of fixed widths, let text wrap, and use `hyphens: auto`, which only works when the `lang` attribute is right.

**A worked example: pseudo-localisation.** Before any German arrived, Riya added a fake locale that brackets every message, swaps in accented look-alikes and pads it by a third: "Add to cart" becomes "[Àđđ ţö çåŕţ ·····]". An afternoon with it found 31 clipped buttons and 9 unmarked strings, which stayed plain English.

**Scripts differ.** Japanese needs its own font stack (switch it with `:lang(ja)`) and looks wrong in synthetic italics. It's typed through an **input method editor** (IME), and while the IME is composing, Enter means "confirm these characters", not "submit". Any handler that acts on Enter must check `event.isComposing` first.

**Direction differs.** QuickCart has no right-to-left locale yet, but the new library is **RTL-ready**, because retrofitting costs far more:

| Physical CSS (avoid) | Logical CSS (use) |
|---|---|
| `margin-left`, `padding-right` | `margin-inline-start`, `padding-inline-end` |
| `left: 0` | `inset-inline-start: 0` |
| `text-align: left` | `text-align: start` |
| `width`, `height` | `inline-size`, `block-size` |

Setting `dir="rtl"` on `<html>` then mirrors the layout. The CDK's `Directionality` service (`@angular/cdk/bidi`) tells components the current direction, CDK overlays respect it, and "next" arrows can flip with the `:dir(rtl)` selector.

**Edge cases and exceptions:**

- **Not every icon flips.** Back and next arrows mirror in right-to-left; a play button, a clock, a phone number and the QuickCart logo don't.
- **Mixed-direction text.** A product name in Latin script inside a right-to-left sentence can scramble its punctuation. Wrap user-supplied text in `<bdi>` so the browser isolates its direction.

> **Mini-challenge:** A product card says `Only {{ stock }} left!` with an `i18n` attribute. The Japanese and Polish translators both complain. What's wrong, and what should it be?

<details><summary>Answer</summary>

The number isn't in an ICU plural, so every language is forced into English grammar, with no way to add the forms Polish needs for a few versus many. Use an ICU plural with a custom ID:

```html
@let left = stock();
<p i18n="@@product.lowStock">{left, plural, =1 {Only 1 left!} other {Only {{left}} left!}}</p>
```

Japanese can use just `other`; Polish can add `few` and `many`.

</details>

## Modern vs legacy, and the trade-offs

### Native HTML vs ARIA on generic elements

| | Native element (`<button>`, `<select>`, `<dialog>`) | `<div>` plus ARIA plus scripts |
|---|---|---|
| **Why** | Behaviour, semantics and keyboard support built in and tested by browsers | Full control |
| **When to use** | Always, when one exists | Patterns HTML lacks: filtering combobox, tree, grid |
| **When NOT to use** | When it truly can't do the job | When a native element exists |
| **Pros** | Free keyboard support, forms, mobile pickers, contrast themes | Any look, any behaviour |
| **Cons** | Some are hard to style | You own every keystroke and screen-reader quirk forever |

### Angular Aria vs CDK vs Material vs hand-rolled

| | Angular Aria | CDK primitives | Angular Material | Hand-rolled |
|---|---|---|---|---|
| **Why** | Correct ARIA patterns, your styling | Building blocks | Finished components fast | Learning |
| **When to use** | A branded design system | Overlays, announcements, focus, virtual scroll, drag-drop | Internal tools | Rarely in production |
| **When NOT to use** | Material's look is fine | Aria already has the pattern | Brand must not look like Material | Any of the others fits |
| **Pros** | Keyboard and ARIA handled | Mature, flexible | Token theming, harnesses included | Total control |
| **Cons** | Newer; you write all CSS | You assemble patterns | Opinionated look, heavier | Easy to get subtly wrong |

Another way to see the same choice: who supplies the behaviour, and who supplies the look. The placements are judgement calls, and the old `.btn-primary` classes from the crisis sit in the corner nobody should want:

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

| | `@angular/localize` | Runtime library (Transloco and others) |
|---|---|---|
| **Why** | Translations inlined at build time | One build, language chosen at runtime |
| **When to use** | Public, SEO-critical apps with a handful of locales | Instant switching, many or frequently edited locales |
| **When NOT to use** | Language must change without reload | First paint matters most and locales are few |
| **Pros** | Zero lookup cost, build fails on missing translations, first-party | Instant switching, lazy JSON, one deploy |
| **Cons** | One output per locale; `ng serve` serves one locale; switching reloads | Runtime cost, missing keys found at runtime, community-maintained |

React's equivalents (react-intl, i18next) and Vue I18n are runtime libraries; Angular is unusual in offering a first-party build-time option.

### Legacy vs modern code

| Legacy | Modern Angular 22 |
|---|---|
| `@HostBinding('attr.aria-expanded')` | `host: { '[attr.aria-expanded]': 'open()' }` |
| `@HostListener('keydown', ['$event'])` | `host: { '(keydown)': 'onKeydown($event)' }` |
| `@Input() options`, `@Output() valueChange` | `input.required()`, `model()` |
| `*ngFor` with `trackBy` | `@for (o of filtered(); track o.value)` |
| `ng xi18n` | `ng extract-i18n` |
| Material Sass theming with `mat.define-light-theme` | Token-based `mat.theme` and system CSS variables (check the theming guide) |
| `*:focus { outline: none }` | `:focus-visible` outlines from a focus token |

> **How to choose:** Native element first. If HTML has none, **Angular Aria** for your own design system or **Material** for internal tools, with **CDK** primitives for overlays, announcements and focus. Hand-roll only to learn. For language: **`@angular/localize`** for public apps with a few locales; a **runtime library** when users must switch without a reload.

> **Mini-challenge:** QuickCart's seller portal will launch in English and German only. Marketing wants to reword its onboarding copy several times a week without a deploy, and sellers never switch language mid-session. Which i18n approach, and why?

<details><summary>Answer</summary>

A runtime library. The deciding factor is that the **text changes more often than the code**: with `@angular/localize`, every wording tweak is a release. Behind sign-in, SEO and first paint matter less. Add the CI key check so a missing German key can't reach a seller.

</details>

## The production code

All code targets Angular 22 with the CLI's v20+ file names (`combobox.ts`, `combobox.html`). Older projects use the `.component.ts` suffix; the code works the same.

### 1. The accessible combobox, hand-built with signals

The delivery country picker, rebuilt to the APG pattern with active descendant, so focus never leaves the input.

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

No `changeDetection` line is needed: OnPush is the default in v22, and every piece of state here is a signal.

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

The `(mousedown)` handler stops the input losing focus when a mouse user clicks an option, so `(blur)` doesn't close the list before the click lands. Option IDs come from each option's value, so "France" keeps the same ID however the list is filtered, and the screen reader sees `aria-activedescendant` change whenever the active country does.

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

In production, QuickCart uses Angular Aria for the behaviour and keeps its own styles. The names below follow the Angular Aria combobox guide at the time of writing; **shape only — check the Angular Aria docs for the exact API in your version.**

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

The point isn't the exact names. Roles, `aria-activedescendant`, keyboard handling and selection come from a tested library, and your component shrinks to data and CSS.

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

The cart store ([Chapter 10](#ng-state) has the full version) announces only after the server confirms. Announcing an optimistic update that later fails is worse than silence.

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

The header's cart link carries the count in its name, with an ICU plural in the template where plurals belong:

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

Add `provideRouteFocus()` to the `providers` in `app.config.ts`, and give every route a translated title:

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

Usage stays plain HTML, which is the point:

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

Double-submit protection doesn't belong in a button's CSS; it belongs in the action, as [Chapter 6](#ng-rxjs) showed with `exhaustMap` on the Refund button.

> **Boundary check:** the `:host([disabled])` style only means something on `<button>`. An `<a qcButton disabled>` *looks* disabled but stays focusable and clickable, because links have no disabled state. Don't disable links; if you must, set `aria-disabled="true"`, remove the `href` and block the click.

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

QuickCart Admin uses Angular Material, whose theme emits system tokens as CSS variables. Admin's theme points the main ones (primary, on-primary, error) at QuickCart's semantic tokens, so Material and the shared library always agree. Material's mixin and token names vary by version, so follow the Angular Material theming guide for the exact syntax. A stylelint rule such as `color-no-hex` on component styles (token files exempt) stops an eighteenth blue from ever being merged.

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

An `i18n` value has three optional parts: a **meaning** before `|`, a **description** after it, and a **custom ID** after `@@`. Descriptions give translators context. Custom IDs keep translations attached when someone fixes a typo in the English; without them the ID is a hash of the text, and every edit orphans the translation.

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

`"i18nMissingTranslation": "error"` makes a missing German string fail the build instead of quietly shipping English. The `development` configuration builds one locale, because `ng serve` serves one at a time. Check the angular.dev i18n guide for the full option list in your version.

**Edge cases and exceptions:**

- **Absolute asset paths.** `<img src="/assets/logo.svg">` ignores the `/de/` base href and works only by accident. Use relative paths so each locale finds its own copy.
- **Per-locale everything.** Each locale folder needs its own server bundle for SSR, its own service-worker scope and its own entry in the Front Door cache rules. Adding Japanese is a build flag; running it is an operations change.

```bash
ng add @angular/localize            # adds the $localize global and its types
ng extract-i18n                     # writes src/locale/messages.xlf
ng build --configuration production # dist/storefront/browser/en, de, fr, ja
```

### Production guardrails

- [ ] No clickable `<div>` or `<span>`; angular-eslint template accessibility rules run in CI.
- [ ] Every interactive element has a role, a name and keyboard support; icon-only buttons have an `aria-label`.
- [ ] No `outline: none` without a `:focus-visible` replacement; focus never hides under sticky elements.
- [ ] Route changes move focus to the main heading; every route has a translated `title`.
- [ ] Modals use `<dialog>` with `showModal()` or the CDK `Dialog`: focus in, trapped, Escape closes, focus restored.
- [ ] Status changes are announced through `LiveAnnouncer`, polite by default, after the server confirms.
- [ ] Contrast is checked from tokens in both themes: 4.5:1 for text, 3:1 for UI components.
- [ ] Layout works at 320 CSS px and 200% text; `prefers-reduced-motion` and `forced-colors` are handled.
- [ ] Composite widgets use Angular Aria or follow the APG pattern exactly; keyboard handlers ignore `event.isComposing`.
- [ ] axe scans run in Playwright for key pages in every locale; a manual screen-reader pass precedes each major release.
- [ ] Components use semantic tokens only; the shared Button enhances native elements and defaults to `type="button"`.
- [ ] No string concatenation for user-facing text; every message has a custom `@@` ID and a description.
- [ ] Builds fail on missing translations; plurals use ICU in templates.
- [ ] Prices carry their currency code; named time zones go through `Intl.DateTimeFormat`.
- [ ] Only `/` is redirected by locale (cookie, then `Accept-Language`); deep links never are.
- [ ] New CSS uses logical properties.

## War stories

> **Production war story:** *The Enter key that chose for you.* Two weeks after the Japan launch, support sees orders going to the wrong prefecture. The address form's prefecture combobox acted on Enter, but Japanese shoppers press Enter to *confirm* characters in their IME, so the first Enter picked whichever option happened to be active. One `if (event.isComposing) return;` fixed it. **Lesson:** keyboard handling is part of internationalisation. Test with a real IME, not just translated strings.

Here's the same Enter key, before and after the fix:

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

> **Production war story:** *The page that went blank for screen readers.* A common pattern in the wild: a hand-rolled modal sets `aria-hidden="true"` on every sibling of the dialog when it opens, and an error path closes the dialog without removing it. Sighted users see a normal page; screen-reader users hear nothing, because the whole app is hidden from the accessibility tree. **Lesson:** use `<dialog>` with `showModal()`, the `inert` attribute or the CDK `Dialog`, and run an axe check after closing every modal.

> **Production war story:** *"Weiter zur Zah".* The German build shipped on time, but on small phones the old fixed-width checkout button cut "Weiter zur Zahlung" (continue to payment) in half, and a hidden-overflow rule slid the price summary under the sticky footer. **Lesson:** test layouts with your longest locale, or with pseudo-localised strings that are deliberately a third longer, and use `min-inline-size` instead of fixed widths.

## Interview corner

**Q: What is the first rule of ARIA?**
If a native element already has the semantics and behaviour you need, use it. ARIA only changes what the accessibility tree *says*; it adds no keyboard support, so `role="button"` on a `<div>` is a promise you must keep by hand. More in [Tier 1](#ng-interview-tier1).

**Q: A cart badge updates but screen-reader users don't notice. How do you fix it?**
It's a status message (WCAG 4.1.3). Use the CDK's `LiveAnnouncer`, politely, after the server confirms, or a persistent `role="status"` region that exists before the text changes. Don't move focus. See [Tier 2](#ng-interview-tier2).

**Q: Angular Aria, the CDK or Angular Material?**
Material for internal tools where its look is fine; Angular Aria for a branded design system, because it provides ARIA patterns and keyboard behaviour unstyled; CDK primitives for overlays, focus traps, announcements, virtual scroll and drag-drop. Native elements beat all three when they exist. More in [Tier 3](#ng-interview-tier3).

**Q: Build-time `@angular/localize` or runtime Transloco?**
Build-time inlines translations: no runtime cost and missing translations fail the build, but one output per locale and a reload to switch. Runtime gives one build and instant switching, at the cost of lookups, file loading and missing keys found at runtime. Public storefront: build-time. Admin with mid-session switching: runtime.

**Q: Design a Button API for three teams.**
An attribute selector on native `<button>` and `<a>`; `variant` and `size` signal inputs mapped to host classes; `type` defaulting to `"button"`; semantic design tokens; no outer margins; a dev-mode accessible-name check; docs, a harness and visual regression per variant. Practise it in the [practical bank](#ng-interview-practical).

## Check your understanding

1. A `<span>` with a `(click)` handler shows a trash icon. Name two things a screen-reader user can't do with it.

<details><summary>Answer</summary>

Reach it with Tab, and activate it with Enter or Space. They also hear no role or name. Use a named `<button type="button">` with the icon `aria-hidden`.

</details>

2. You show "Added to cart" by inserting a brand-new `<div aria-live="polite">` with the text already inside. Why might nobody hear it?

<details><summary>Answer</summary>

Screen readers watch existing regions for *changes*; one that arrives with its text often isn't announced. `LiveAnnouncer` keeps one region attached and changes its text.

</details>

3. Which would you choose for "Sort by" with five options: a custom combobox, Angular Aria's listbox, or a native `<select>`?

<details><summary>Answer</summary>

The native `<select>`: no typing or filtering needed, and keyboard, screen-reader and phone-picker support come free.

</details>

4. What happens to the build if the German translation file is missing `@@product.lowStock`?

<details><summary>Answer</summary>

With `"i18nMissingTranslation": "error"`, the build fails. Without it, the German build quietly ships the English text for that message.

</details>

5. A Japanese speaker living in Munich opens `/ja/`. What currency does she pay in, and how is the price written?

<details><summary>Answer</summary>

Euros: the price carries its currency code. The `ja` locale only decides how it's written.

</details>

6. An `aria-label="Purchase"` sits on a button whose visible text is "Add to cart". Which users does this hurt most?

<details><summary>Answer</summary>

Voice-control users: "click Add to cart" doesn't match the name "Purchase". The name must contain the visible label (WCAG 2.5.3).

</details>

## Key takeaways

1. **Accessibility is people, business and law.** The EAA has applied to EU e-commerce since 28 June 2025; target WCAG 2.2 AA.
2. **Assistive technology reads the accessibility tree**, and native elements fill it in correctly for free. ARIA describes; it never behaves.
3. **Tab between widgets, arrows within them**, using roving tabindex or `aria-activedescendant`.
4. **Manage focus on purpose**: after route changes, around dialogs, and when the focused element disappears.
5. **Silent updates need a voice**: `LiveAnnouncer`, polite, after the server confirms.
6. **Use the right layer**: native first, then Angular Aria or Material, with CDK primitives underneath.
7. **Design tokens as CSS custom properties** plus **one library that enhances native elements** end the seventeen blues.
8. **`@angular/localize` compiles once and inlines each locale.** ICU for plurals, custom IDs for stability, and fail the build on missing translations.
9. **Locale is not currency, and time zones are data.**
10. **Plan for longer text, IMEs and right-to-left** from day one.

Next: the storefront speaks three new languages and works with a keyboard, but a release breaks the coupon field while 2,400 unit tests stay green. On to [Chapter 14: Testing strategy](#ng-testing).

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
