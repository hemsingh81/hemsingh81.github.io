---
title: Chapter 13 · Accessibility, design systems and i18n
track: React
date: 2026-12-01
summary: PulseStream goes global in Spanish, Japanese and Hindi and fails its accessibility audit, so the team learns semantic HTML and ARIA, focus and live regions, headless libraries, design tokens with Tailwind v4, one shared Button, and i18n with ICU messages and the Intl APIs.
---

## In short

Accessibility, design systems and internationalisation are one project: **one source of truth for how every piece of UI is named, styled, worded and operated.** This chapter gets keyboard, screen-reader and focus behaviour right (mostly by using HTML properly), replaces three Button styles with one token-driven Button, and lets the same components speak Spanish, Japanese and Hindi through ICU messages and the `Intl` APIs.

## The crisis

**Year 3, two weeks after PulseStream Web moved to Next.js** ([Chapter 12](#react-server-components)).

Ishaan Kapoor (CEO) ends the all-hands with a slide that says only: **"Global. Seven weeks."** PulseStream will launch in Spanish, Japanese and Hindi, and Anushka Rathore's first worldwide Drop goes live the same night. Because PulseStream now sells in Spain, legal has commissioned an external accessibility audit.

Seven weeks is 35 working days. On Monday morning, that sounds like plenty.

**Monday, 09:30.** The audit lands: **212 issues, 31 critical.** The top of the list:

1. The size picker on every Drop page is a `div`-built dropdown. **It can't be reached with Tab, opened with Enter or moved with arrow keys.** Without a mouse, you can't buy a hoodie.
2. When a Drop's "flash tier" drops the price from ₹1,499 to ₹1,299, **screen readers say nothing.** "Only 12 left" and "Sold out" are silent too.
3. Closing the checkout modal sends focus to `body`, back at the top of the page.
4. There is no visible focus indicator: a launch-week CSS reset contains `outline: none`.

**10:15.** Avni Chaturvedi (product designer, design-system lead and the team's accessibility champion) unplugs the mouse in the big meeting room. "Tab." Focus vanishes. Twenty-three presses later it reaches the Buy button, because there's no skip link; the size picker is skipped entirely. She turns on VoiceOver: the dropdown is announced as *"Medium, group"*. She triggers a test price change. Nothing.

> **From the audit report:** "A blind tester in Madrid could not choose a size and abandoned the purchase."

**11:00.** Avni shows three screenshots: the Web team's `PrimaryButton`, PulseBoard's `Btn` and the Drops team's `className="cta"`. Three purples, three radii, three spinners; one is a `div`.

**14:00.** Mihir Agarwal (junior React developer) runs a **pseudo-localisation** build, which brackets every translatable string and makes it 40% longer:

- 340 hard-coded strings, a cart badge that says "1 items", and messages glued together like `"You have " + count + " items"`.
- Prices printed with `` `₹${(price / 100).toFixed(2)}` ``.
- `toLocaleDateString()` with no locale: the server (UTC, `en-US`) and Kunal's browser in Pune (`en-IN`, IST) disagree, and React logs hydration mismatches.
- "Buy now" wraps onto three lines in Japanese. In Hindi, the brand font has no Devanagari glyphs, and `line-height: 1` clips the vowel signs above the letters.

> **Ishaan:** "Can we buy one of those accessibility widgets? One script tag and done?"
>
> **Avni:** "An overlay can't make a `div` keyboard-operable. It adds a toolbar on top of a broken page."
>
> **Ira Deshpande (CTO):** "Seven weeks. What do we cut?"
>
> **You:** "Nothing on the audit list. We **delete** things instead: the custom dropdown, two of the three Buttons and every hard-coded string. Avni owns the design system, Tejas's Web Platform team owns i18n, and every new component ships with a keyboard test."

> **Aha!** Most accessibility bugs in React apps aren't React bugs. They're HTML bugs: someone rebuilt a `button`, `select` or `dialog` from `div`s and forgot the 30 behaviours the browser gives the real element for free.

## How it works in plain English

### 1. Why accessibility matters: people, business and law

**In plain English:** accessibility means people can use the product whatever body, senses, device or situation they bring to it.

**The everyday analogy:** a station's step-free ramp is built for wheelchairs, then used all day by prams, suitcases and sprained ankles. Where the analogy breaks: a ramp is visible; a missing keyboard handler is invisible to every mouse user, which is why audits find hundreds.

**People.** The World Health Organization estimates that about 1.3 billion people (roughly 1 in 6) live with a significant disability, and many more have *situational* limits, like Savita on her budget phone in bright sunlight with text zoomed to 200%.

**Business.** Everyone who can't operate the size picker is a lost sale.

**Law**, in general terms: **WCAG 2.2 Level AA** (the W3C's Web Content Accessibility Guidelines) is the usual technical target. The **European Accessibility Act** has applied to many products and services in the EU, **including e-commerce, since 28 June 2025**, with technical expectations generally aligned with WCAG through the standard EN 301 549. In the United States, lawsuits over inaccessible websites are common. This isn't legal advice: your legal team decides your obligations; your job is to build it right.

**A real-life worked example: four shoppers, one size picker.**

| Shopper | Limit | What the `div` dropdown does |
|---|---|---|
| A tester in Madrid | Blind, VoiceOver (permanent) | Hears "Medium, group"; can't open it |
| A creator with RSI | Keyboard only (permanent) | Tabs straight past it |
| Kunal, wrist in a cast after cricket | One hand (temporary) | Misses the small target |
| Savita, outdoors at noon | Glare, 200% zoom (situational) | Clipped, low-contrast chips |

Fix it for one, fix it for all four.

WCAG rests on four principles, **POUR**: content must be **Perceivable** (price changes are announced, not only shown), **Operable** with any input (the size picker works with a keyboard), **Understandable** (errors say what to fix) and **Robust** (real roles, names and states). WCAG 2.2 added criteria that hit React apps directly: **Focus Not Obscured**, **Target Size (Minimum)** (24 by 24 CSS pixels, with exceptions), **Dragging Movements**, **Accessible Authentication** and **Redundant Entry**.

> **Boundary check:** AA conformance is a floor, not proof of usability: a page can pass and still need forty Tab presses to reach Buy. And an audit is a snapshot unless tests guard it.

### 2. The accessibility tree: what assistive technology actually sees

**In plain English:** a screen reader never sees your pixels, only a simpler description the browser writes: what each thing is, its name and its state.

Your JSX becomes DOM. From the DOM, the browser builds the **accessibility tree** and hands it to the operating system. Screen readers, voice control and switch devices read that tree, not your pixels.

```mermaid
flowchart LR
  J["JSX in a component"] --> D["React DOM commits<br/>DOM nodes"]
  D --> A["Browser builds the<br/>accessibility tree"]
  A --> P["Platform accessibility API"]
  P --> S["Screen reader, voice control,<br/>switch device"]
```

Each node in that tree has four things:

| Property | Question it answers | Comes from |
|---|---|---|
| **Role** | What is it? | The element (`button`, `a`, `input`) or `role` |
| **Name** | What is it called? | Text content, `label`, `aria-label`, `aria-labelledby` |
| **State** | What condition is it in? | `disabled`, `checked`, `aria-expanded`, `aria-selected` |
| **Value** | What does it hold? | An input's value, a slider's position |

**The everyday analogy:** think of the DOM as a building and the accessibility tree as the floor plan read aloud over the phone. If the plan says "room" for every door, nobody finds the exit. Where the analogy breaks: NVDA, VoiceOver and TalkBack each read the plan in their own words and order.

**A real-life worked example: the size picker, heard.**

| | `div` dropdown | Native radios in a `fieldset` |
|---|---|---|
| Role | generic | radio, in a group |
| Name | "Medium" | "M", in group "Size" (from `legend`) |
| State | none | checked or not; disabled if sold out |
| VoiceOver says | "Medium, group" | "M, radio button, 3 of 6, Size" (wording varies) |

**Edge cases and exceptions:**

- **`display: none` removes a node from the tree.** For text only screen readers need, use an `sr-only` class.
- **`aria-hidden="true"` on a parent hides focusable children too**, so focus lands on something unnamed. Never wrap anything focusable in it.

React doesn't make anything accessible by itself; it renders DOM. JSX passes `aria-*` attributes through unchanged (hyphenated), and booleans become `"true"` or `"false"`.

### 3. Semantic HTML first, and the first rule of ARIA

**In plain English:** HTML already has buttons, links and choices with keyboard support built in. Use them; ARIA is a label for when nothing native fits.

**The everyday analogy:** a door painted on a wall. ARIA hangs a sign saying "DOOR" on the painting; nobody can walk through. Where the analogy breaks: script can cut a real door, but then you own the hinges forever.

Compare the two size pickers:

```tsx
// Before: what the audit found
<div className="dropdown" onClick={() => setOpen(!open)}>
  <span>{selected}</span>
</div>

// After: the browser does the work
<select value={selected} onChange={(event) => setSelected(event.target.value)}>
  {sizes.map((size) => <option key={size}>{size}</option>)}
</select>
```

A real `button` or `select` gives you focusability, Enter and Space activation, a role, a name, a disabled state, form participation and high-contrast styling for free. A `div` gives you a rectangle.

**ARIA** (Accessible Rich Internet Applications) is a set of attributes that change what the accessibility tree *says*. The **first rule of ARIA**, from the W3C's *Using ARIA* note: if a native element already has the semantics and behaviour you need, use it instead of adding a role to something else. The ARIA Authoring Practices Guide is blunter: "No ARIA is better than bad ARIA."

**ARIA changes semantics, never behaviour.** `role="button"` makes a screen reader say "button", but the element still isn't focusable, doesn't fire on Enter or Space and doesn't submit forms.

**A real-life worked example: faking one button.** Mihir lists what the Drops team's `div` "cta" needs: `tabIndex`, `role`, Enter, Space on key *up* without scrolling, a disabled state and `forced-colors` CSS. Six things a `button` gives free; deleting the `div` was cheaper.

| You need | Use | Not |
|---|---|---|
| An action | `button` | `div` with `role="button"` |
| Navigation | `a` with `href` | `span` with `onClick` |
| One choice from a few | Radio inputs in a `fieldset` | A custom dropdown |
| One choice from many | `select`, or a combobox from a library | A `div` list |
| A modal | `dialog` with `showModal()`, or a headless library | A positioned `div` |

> **Watch out!** `aria-label` on a plain `div` with no role is ignored by many screen readers: a name needs something to be the name *of*.

> **Boundary check:** a `select` can't show avatars or search asynchronously, and styles only a little (fully stylable `select` is arriving in some browsers; check support). When native can't do the job, move to a headless library, not a hand-rolled `div`.

**Edge cases and exceptions:**

- **A `button` in a `form` defaults to `type="submit"`**, so "Show size guide" submits checkout. The design-system Button defaults to `type="button"`.
- **An `a` without `href` isn't focusable.** No destination means it's a button.

> **Mini-challenge:** A contractor writes `<div role="button" tabIndex={0} onClick={buy}>Buy now</div>`. A keyboard user tabs to it and presses Space. What happens?

<details><summary>Answer</summary>

The page scrolls and nothing is bought. A `div`'s `onClick` fires only for pointer clicks, and Space's default on a page is to scroll. Use a real `button`.

</details>

### 4. Keyboard support and focus management

**In plain English:** focus is where keyboard input goes. When the page changes under the user, your code must move it on purpose.

**The everyday analogy:** the "you are here" dot on a shopping-centre map. Sending focus to `body` after a modal is a lift that always returns you to the ground-floor entrance. Where the analogy breaks: a screen-reader user can't glance around; they re-listen from the top.

**Tab order is DOM order.** `tabIndex={0}` adds an element to it, `tabIndex={-1}` makes it focusable from code only, and a positive `tabIndex` is never right. **Focus must be visible**: `:focus-visible` shows a ring for keyboard users without flashing it on mouse clicks.

**Modals** must move focus in on open, keep Tab inside, close on Escape and **return focus to the trigger**. The native `dialog` opened with `showModal()` uses the top layer, makes the rest of the page inert and closes on Escape; modern browsers also restore focus on close (verify across your support matrix). Headless libraries handle all four everywhere.

**Route changes in single-page apps** are silent: a client-side navigation swaps DOM, and focus stays on a link that may be gone. After navigation, update the document title and move focus to the new page's `h1` (rendered with `tabIndex={-1}`). PulseBoard's small `RouteFocusManager` does this in an effect keyed on `useLocation().pathname`, skipping the first render. Next.js App Router ships a route announcer; check its docs for what it covers.

**Roving tabindex** gives composite widgets (toolbars, tab lists, grids) a single Tab stop: one item has `tabIndex={0}`, the rest `-1`, and arrow keys move both focus and the `0`. PulseBoard's chart toolbar keeps the active index in state and button refs in an array.

```text
Tab --> [ Bold ] [ Italic ] [ Link ]   Tab --> next widget
        tabIndex 0   -1        -1
              --ArrowRight-->
        tabIndex -1  0         -1
```

The alternative is **`aria-activedescendant`**: real focus stays on one element (usually a text input), and the attribute points at the id of the option that is *visually* active. Comboboxes use it because the user must keep typing in the input while arrowing through suggestions.

> **Watch out!** In right-to-left layouts, ArrowRight moves *backwards*. Hand-rolled widgets forget; React Aria reads it from the locale.

**A real-life worked example: Kunal closes checkout with Escape.**

| Step | Before | After |
|---|---|---|
| Modal opens | Focus stays behind it | Focus on the modal heading |
| Tab six times | Walks into the page behind | Cycles inside the modal |
| Escape, then close | Nothing, then focus on `body` (23 Tabs back) | Closes; focus on "Checkout" |

> **Boundary check:** trap focus only in **modal** UI. Popovers, toasts and chat panels must let Tab leave. "Return focus to the trigger" assumes the trigger still exists.

**Edge cases and exceptions:**

- **The trigger unmounted** ("Add to bag" became "In your bag"). Focus the replacement or the nearest heading, never `body`.
- **Safari on macOS skips links and buttons on Tab by default.** Testers need the "Press Tab to highlight each item" setting or Option+Tab, or they log phantom bugs.

### 5. Live regions: making changes audible

**In plain English:** screen-reader users hear only what they're on, unless you mark an area "speak this when it changes".

**The everyday analogy:** a station announcer calls platform changes, not every passing train; "stand clear" interrupts. Where the analogy breaks: each screen reader queues messages its own way.

A screen reader reads what has focus, plus changes inside a **live region**: an element it watches and announces when the content changes.

| Markup | Behaviour | Use for |
|---|---|---|
| `aria-live="polite"` or `role="status"` | Waits until the user is idle | Price changes, "Added to cart", result counts |
| `aria-live="assertive"` or `role="alert"` | Interrupts immediately | "Sold out", payment failed |

Three rules make live regions work:

1. **The region must already be in the DOM, empty, before the message arrives.** A region mounted with its text is often not announced.
2. **Announce meaning, not every tick.** A viewer count must never be live; announce thresholds ("Only 10 left") and settled values.
3. **Debounce.** During a flash tier the price can change several times a second; announce where it settles.

```mermaid
sequenceDiagram
  participant S as Drop price stream
  participant L as LivePrice component
  participant A as Announcer at app root
  participant R as Screen reader
  S->>L: price 1499 to 1349
  S->>L: price 1349 to 1299 within 1 second
  Note over L: debounce timer restarts
  L->>A: announce Price dropped to ₹1,299.00
  A->>A: insert text into the polite region
  A-->>R: region changed
  R->>R: waits for a pause, then speaks
```

PulseStream keeps **one polite and one assertive region at the app root** and exposes an `announce()` function through context, so a page full of product cards doesn't create fifty competing regions. The code is in the production section.

**A real-life worked example: one flash tier, one sentence.** With `settleMs` at 1,500:

| Time | Price | `LivePrice` |
|---|---|---|
| 20:00:00.0 | ₹1,499 → ₹1,349 | Starts a 1.5 s timer |
| 20:00:00.6 | ₹1,349 → ₹1,299 | Cancels it, starts another |
| 20:00:02.1 | quiet | Announces "Price dropped to ₹1,299.00" once |

> **Boundary check:** a live region is a courtesy, not a guarantee; a busy screen reader may drop the message and nothing repeats it. "Sold out" must also be visible in the page, and regions never carry long text.

**Edge cases and exceptions:**

- **The same message twice** changes nothing, so nothing is spoken; the announcer re-keys the `span` to force a new node.
- **A region in a route that unmounts** loses its pending message; another reason they live at the root.

> **Mini-challenge:** The price goes ₹1,499 → ₹1,299, then 800 ms later back to ₹1,499. What is announced?

<details><summary>Answer</summary>

Nothing, correctly. The second change runs the cleanup, cancelling the timer, and the new effect sees the price equals `lastAnnounced` and returns early. The price never settled anywhere new.

</details>

### 6. `useId` and label associations

**In plain English:** labels find inputs by id, and a server-rendered id must match the browser's. `useId` guarantees that.

**The everyday analogy:** cloakroom tickets numbered by your place in the queue: two cloakrooms counting the same queue print the same ticket. `Math.random()` is a raffle. Where the analogy breaks: the queue is the component tree, so a server-only branch renumbers everyone after it.

Every input needs a `label` linked with `htmlFor`, and errors linked with `aria-describedby`. Those ids must be **unique on the page and identical on server and client**, or hydration breaks. `Math.random()` differs between the two; `useId` derives the id from the component's position in the tree, so both agree.

```tsx
// Inside the design system's TextField
const id = useId();
return (
  <>
    <label htmlFor={id}>{label}</label>
    <input id={id} aria-describedby={error ? `${id}-error` : undefined} aria-invalid={error ? true : undefined} />
    {error ? <p id={`${id}-error`}>{error}</p> : null}
  </>
);
```

Call `useId` once per component and add suffixes, treat the value as opaque, and **never use it for list keys**. Form errors and focus are covered in [Chapter 10](#react-forms).

**Edge cases and exceptions:**

- **Two React roots on one page** can collide. Give each an `identifierPrefix` when creating or hydrating it.
- **The id format has changed between React versions.** Never parse it or put it unescaped in a CSS selector.

### 7. Motion, contrast, zoom and target size

**In plain English:** usable for people who get dizzy, see faint text poorly, zoom to 200% or tap on a moving bus.

**The everyday analogy:** road signs: high contrast, big enough at speed, never flashing for fun. Where the analogy breaks: a sign has one size; your page must hold up at every zoom, in both themes.

- **Reduced motion.** Respect `prefers-reduced-motion`; Tailwind's `motion-safe:` and `motion-reduce:` variants make it one word. That includes the page animations of the stable `<ViewTransition>` in React 19.3.
- **Contrast.** WCAG AA needs **4.5:1** for normal text, **3:1** for large text and **3:1** for UI parts such as borders and focus rings. Check every token pair once, in the design system.
- **Zoom and reflow.** Text must resize to 200% and reflow at 320 CSS pixels wide. Use `rem` and never disable pinch zoom.
- **Target size.** At least 24 by 24 CSS pixels; PulseStream uses 44 for touch.
- **Forced colours.** Windows high-contrast mode replaces your colours: focus rings drawn with `box-shadow` disappear, real `outline`s survive.
- **Focus not obscured.** A sticky "Buy now" bar can hide the focused field; add `scroll-padding` equal to its height.

**A real-life worked example: the 400% test.** WCAG's reflow width, 320 CSS pixels, is a 1,280-pixel window at 400% zoom. Avni tries it: the fixed 360-pixel price-and-Buy row scrolls sideways; with `rem` sizes and `flex-wrap`, it stacks.

> **Boundary check:** reduced motion means less motion, not no feedback: keep short fades, drop parallax.

**Edge cases and exceptions:**

- **Hover states need contrast checks too:** `bg-accent/90` behind `text-accent-ink` can fail where the resting pair passed.
- **Autoplaying video is motion.** Anything moving on its own for over five seconds needs a pause control (WCAG's "Pause, Stop, Hide"), so ClipKit previews get one.

### 8. Headless component libraries vs building your own

**In plain English:** someone else's tested keyboard, focus and screen-reader logic, with your styles on top.

**The everyday analogy:** a **headless** library gives you behaviour and ARIA wiring with no styles: the engine and gearbox; you build the body. Where the analogy breaks: a body that blocks the mirrors (no focus ring, faint text) makes the car unsafe, however good the engine.

| Library | What it is | Notes |
|---|---|---|
| **React Aria** (Adobe) | Hooks (`useComboBox`) and React Aria Components | Deep behaviour: touch and pointer normalisation, RTL, locale-aware dates |
| **Radix UI** primitives | Unstyled primitives: Dialog, Popover, DropdownMenu, Select, Tabs and more | `asChild` renders your own element |
| **shadcn/ui** | Not a dependency: a CLI **copies component source** into your repo | Built on Radix primitives and Tailwind (check its docs for other bases); you own the code |
| Others | Ariakit, Headless UI, Base UI | Check each project's component list |

Why not build your own combobox? The APG behaviour list is long, and the hardest parts aren't even on it: **IME composition** (Japanese users press Enter to confirm a character conversion, which must not select an option), mobile screen readers that navigate by swipe, virtual keyboards, RTL arrow keys and async results.

PulseStream's decision: the six-option **size picker** becomes **native radio inputs** styled as chips (zero ARIA), and PulseBoard's async **"Invite a co-host"** search uses **React Aria's ComboBox**. The design system wraps both, so product teams never touch ARIA.

**A real-life worked example: one decision per widget.** The 4-option language switcher stays a native `select`; the checkout modal is a wrapped native `dialog`; only the async co-host search needed a library.

> **Boundary check:** headless covers behaviour, not appearance: contrast, focus rings, target size and labels are still yours. It's also a dependency with its own releases; keep its keyboard tests in your suite.

**Edge cases and exceptions:**

- **Copied shadcn/ui code doesn't get upstream fixes.** Record the copied version and re-diff on a schedule.
- **`asChild` needs a child that spreads props and `ref`**, or the trigger silently loses its ARIA wiring.

### 9. Anatomy of an accessible combobox

**In plain English:** a search box with suggestions, where typing stays in the box while arrows move a highlight.

**The everyday analogy:** you keep talking to a hotel concierge (focus stays in the input) while they point at a name on the board (`aria-activedescendant`). Where the analogy breaks: on touch screens, screen-reader users swipe straight to the board, so options must work when touched directly.

A combobox is a text input plus a popup listbox. Real DOM focus never leaves the input:

```mermaid
flowchart TB
  L["label for the input"] -.->|"names"| I["input role=combobox<br/>aria-expanded, aria-controls"]
  I -->|"aria-controls"| LB["ul role=listbox"]
  I -.->|"aria-activedescendant"| O2["li role=option<br/>aria-selected=true"]
  LB --> O1["li role=option"]
  LB --> O2
  LB --> O3["li role=option"]
  ST["role=status<br/>4 results"] -.->|"announces"| SR["Screen reader"]
```

| Key | Behaviour |
|---|---|
| ArrowDown / ArrowUp | Opens on the first / last option; when open, moves the highlight |
| Alt + ArrowDown | Opens without moving the highlight |
| Enter | Accepts the highlighted option and closes |
| Escape | Closes the list; if already closed, clears the input |
| Typing | Filters the options and announces the result count |

The production section has a complete hand-built version, so you can see every wire, and then the React Aria version PulseBoard actually ships.

**A real-life worked example: Anushka adds a co-host.**

| She | `isOpen` | `activeIndex` | She hears |
|---|---|---|---|
| Tabs in | false | -1 | "Co-host, combo box, collapsed" |
| Types "tok" | true | -1 | "1 result" (via ICU) |
| ArrowDown | true | 0 | "tokyo.thrift, 1 of 1" |
| Enter | false | -1 | "tokyo.thrift"; the value is set |

> **Boundary check:** `aria-activedescendant` support is uneven outside current desktop screen readers, which is why PulseBoard ships React Aria.

**Edge cases and exceptions:**

- **Enter with nothing highlighted** isn't prevented, so inside a `form` it submits. Decide deliberately.
- **Option ids follow the filtered index**, so typing renumbers them; that's why typing resets `activeIndex` to -1.

### 10. Design systems: tokens, variants and one Button

**In plain English:** the shared kit every team builds from (tokens, components, rules), so each decision is made once.

**The everyday analogy:** a restaurant chain's central kitchen: branches choose dishes, not how to make the sauce. Where the analogy breaks: a new sauce reaches every branch tomorrow; a renamed prop reaches a team only when it upgrades.

A design system is layered. Each layer may use only the layers below it:

```mermaid
flowchart TB
  subgraph DS["packages/ui, owned by Avni's team"]
    T1["Primitive tokens<br/>raw colours, sizes, fonts"]
    T2["Semantic tokens<br/>surface, ink, accent, danger, focus"]
    H["Headless behaviour<br/>native HTML, React Aria"]
    C["Components<br/>Button, TextField, Combobox, Dialog"]
  end
  subgraph APPS["Product teams"]
    P["Patterns<br/>DropCard, CheckoutSummary"]
    PG["Pages"]
  end
  T1 --> T2 --> C
  H --> C
  C --> P --> PG
```

- **Primitive tokens** are raw values (`--pulse-600`) that components never use. **Semantic tokens** give values a job (`--accent`, `--ink`, `--surface`); dark mode and future brands change only this layer.
- **Tailwind v4's `@theme`** turns semantic tokens into utilities: `--color-accent` becomes `bg-accent` and `outline-accent`. They stay CSS variables at runtime, so themes switch without re-rendering React.
- **Variants** (`primary`, `ghost`, `danger`) live in one typed map, hand-written or with a helper like `cva` (class-variance-authority). Product code picks a variant name, never a colour.
- **Polymorphism.** One Button renders a `button` for actions and an `a` for navigation, via a discriminated union on `href`. [Chapter 2](#react-components) compares the generic `as` prop and Radix-style `asChild`.
- **Documentation.** A catalogue such as Storybook (check its docs for the accessibility add-on) shows every variant and state; stories double as fixtures for interaction and **visual regression** tests ([Chapter 14](#react-testing)).
- **Versioning.** In the monorepo ([Chapter 17](#react-architecture)), `@pulse/ui` is a semver'd workspace package. A renamed prop is a **major** release with a codemod, after one release of development-only deprecation warnings; a tool such as Changesets keeps the changelog.

**A real-life worked example: three Buttons become one** (illustrative counts). A codemod moves 412 `PrimaryButton` and 186 `Btn` call sites to `Button`; the 57 `className="cta"` sites are done by hand, because 9 are `div`s. Release 1 warns in development; release 2, a major, deletes the old two.

> **Boundary check:** a design system is a product with owners, not a folder. Centralise too early and every screen waits on Avni's team.

**Edge cases and exceptions:**

- **Two copies of `@pulse/ui` in one bundle** mean two contexts; the monorepo's single-version policy prevents it.

> **Mini-challenge:** `<Button className="bg-danger">Cancel Drop</Button>` is red in development and purple in production. Why?

<details><summary>Answer</summary>

Both `bg-accent` (the primary variant) and `bg-danger` apply, and CSS picks the rule later in the **stylesheet**, not the `class` attribute; builds can order generated CSS differently. Use `variant="danger"`, or merge classes with `tailwind-merge`.

</details>

### 11. Theming and dark mode with CSS variables

**In plain English:** dark mode is new values for the same colour names, so switching is one attribute and no React work.

**The everyday analogy:** stage lighting: the crew changes the gels, nobody repaints the set. Where the analogy breaks: if the server doesn't know the choice, the first paint is wrong.

Don't re-render the tree through React context to switch colours. Put **semantic tokens in CSS variables**:

- Each token is defined once with the CSS `light-dark()` function, which picks a value from the element's `color-scheme` (supported in current major browsers; check your support matrix). `[data-theme="dark"]` forces `color-scheme: dark`; no attribute follows the OS.
- For an explicit choice, the server reads a cookie and renders `data-theme` on `html` so the first paint is right (this makes the layout dynamic), or a tiny blocking script in `head` sets it, with `suppressHydrationWarning` on `html`.
- `color-scheme` also makes native scrollbars and form controls follow. Check contrast **in both themes**.

**A real-life worked example: the white flash.** Anushka picked dark; her OS is light. With no `data-theme` from the server, the page painted light, then flipped. Now the server reads her cookie and renders `data-theme="dark"`.

> **Boundary check:** `light-dark()` takes colours only; images and illustrations need their own switch. And reading the cookie makes the layout dynamic, losing static caching for that HTML.

### 12. Internationalisation: the moving parts

**In plain English:** no sentence, number, date or price is baked into code, so a new language is a new file, not a rewrite.

**The everyday analogy:** adapting a recipe for another country: cups become grams, not just words translated. An ICU message is a recipe card with labelled blanks. Where the analogy breaks: your blanks are filled at runtime, with no cook to use judgement.

**i18n** (internationalisation) makes the code *able* to speak many languages; **l10n** (localisation) is the translations and formats themselves. Locales are BCP 47 tags such as `es-MX`, `ja-JP` and `hi-IN`.

**Never concatenate sentences.** Word order, plurals and grammatical gender differ by language. Use **ICU MessageFormat**, which FormatJS and (through a plugin) i18next both support:

```
{count, plural, =0 {Your cart is empty} one {# item in your cart} other {# items in your cart}}
{direction, select, down {Price dropped to {price}} up {Price went up to {price}} other {Price is now {price}}}
```

`plural` picks a branch by the language's **plural category** from Unicode CLDR data; `#` is the formatted number, and `=0` matches an exact value before categories are checked. `select` picks a branch by a string (direction, gender, status). `other` is always required and is the fallback. Languages don't share plural rules:

| Language | Categories (CLDR) | Surprise |
|---|---|---|
| English | one, other | "0 items" uses `other` |
| Spanish | one, other, and `many` for some very large round numbers in recent CLDR | A missing `many` branch falls back to `other` |
| Japanese | other only | No grammatical plural at all |
| Hindi | one, other | `one` covers **both 0 and 1** |

So a plural message picks its branch in a fixed order:

```mermaid
flowchart TB
  n["A count and the locale"] --> ex{"An exact branch<br/>such as =0 matches?"}
  ex -->|"yes"| use1["Use the exact branch"]
  ex -->|"no"| cat["Intl.PluralRules picks the<br/>CLDR category for the locale"]
  cat --> has{"The message has a branch<br/>for that category?"}
  has -->|"yes"| use2["Use it, with the count<br/>formatted in place"]
  has -->|"no"| oth["Fall back to other"]
```

> **Try this yourself:** In a browser console, run `new Intl.PluralRules("hi").select(0)`, then `new Intl.PluralRules("en").select(0)`. Then try `new Intl.NumberFormat("hi-IN", { style: "currency", currency: "INR" }).format(12345678)` and look at the digit grouping.

**The `Intl` APIs** are built into every modern browser and Node.js:

| API | Example | Watch for |
|---|---|---|
| `Intl.NumberFormat` | `₹1,23,45,678.00` in `hi-IN`, `￥1,299` in `ja-JP` | Lakh and crore grouping; the yen has no minor units |
| `Intl.DateTimeFormat` | A Drop start time in the viewer's time zone | Always pass `timeZone` on the server |
| `Intl.RelativeTimeFormat` | "in 3 hours", "明日" | In Hindi, "कल" means both "yesterday" and "tomorrow" |
| `Intl.ListFormat` | "Anushka, Kunal and 3 others" | Conjunctions differ by language |
| `Intl.Segmenter` | Truncating Japanese text at word boundaries | Japanese has no spaces between words |

> **Aha!** **The currency comes from the data; the format comes from the viewer.** A creator in Madrid prices a Drop in euros; Kunal in Pune sees euros, formatted the `en-IN` way.

**Hydration.** A date formatted with the server's default locale and time zone, then again in the browser, gives different text and a hydration error. Pass `locale` and `timeZone` explicitly.

**A real-life worked example: one price, three viewers.** A hoodie stored as `{ amountMinor: 129900, currency: "INR" }`:

| Locale | Shown |
|---|---|
| `en-IN` (Kunal) | ₹1,299.00 |
| `es-ES` (Madrid) | 1299,00 INR (comma decimal, ISO code, no grouping for four digits) |
| `ja-JP` | ₹1,299.00 |

A yen price `{ amountMinor: 1299, currency: "JPY" }` shows ￥1,299, not ￥12.99, because JPY has no minor digits. Check these in your own console.

> **Boundary check:** `Intl` output isn't frozen. A 2023 CLDR update put a narrow no-break space before "AM" in English times and broke exact-string tests. Never snapshot formatted strings across environments; a server and browser on different ICU data can disagree even with `locale` and `timeZone` set.

**Edge cases and exceptions:**

- **Unshipped locale:** `es-MX` falls back to `es` messages but keeps the region for formatting.
- **A key missing in one language** only warns at runtime; fail CI on it.

**Locale routing in Next.js.** The App Router has no built-in i18n routing, so the usual shape is:

```mermaid
flowchart LR
  K["Kunal opens pulsestream.com/drops/42"] --> PX["proxy.ts<br/>cookie, then Accept-Language"]
  PX -->|"redirect"| U["pulsestream.com/hi/drops/42"]
  U --> LL["locale layout<br/>html lang=hi"]
  LL --> MS["Load hi messages<br/>on the server"]
  MS --> SC["Server Components<br/>format with createIntl"]
  MS --> CC["Client Components get<br/>only the keys they need"]
```

- `app/[locale]/` is a dynamic segment, and `generateStaticParams` prerenders each locale.
- `proxy.ts` (it replaced `middleware.ts` in Next.js 16) redirects un-prefixed URLs using a `NEXT_LOCALE` cookie, then `Accept-Language`.
- The layout sets `lang` and `dir`, and the metadata API's `alternates.languages` publishes `hreflang` links. Libraries such as next-intl package this pattern.

**Loading messages per locale.** Each locale is a JSON file loaded with a dynamic `import()`, so the bundler splits them and Kunal never downloads Japanese. Server Components render most strings on the server; Client Components receive only the namespaces they use.

**Text expansion.** Spanish UI text often runs 20–30% longer than English. Never give text a fixed width; let buttons wrap.

**Typography.**

- **Hindi (Devanagari)** has vowel signs above and below the letters and a joining headline: it needs a taller line height, and letter-spacing breaks it.
- **Japanese** fonts hold thousands of glyphs: load them subset by `unicode-range` (CJK fonts in `next/font` usually need `preload: false`; check its docs). Set `lang="ja"` so the browser picks Japanese glyph shapes for characters shared with Chinese.

**RTL readiness.** No launch language is right-to-left, but Urdu and Arabic are on the roadmap:

- Set `dir` on `html` from the locale and use **CSS logical properties** (`margin-inline-start`). Tailwind's `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*` and `end-*` map to them; `rtl:` variants handle exceptions.
- Mirror directional icons, but not logos or media controls.
- Mark user-generated text, like chat messages and bios, with `dir="auto"`, and wrap usernames in `bdi`.

### 13. Testing accessibility

**In plain English:** tools find mechanical faults (a missing label); only people find judgement faults (is this announcement useful?).

**The everyday analogy:** a roadworthiness test: a machine checks the brakes, a person drives round the block. Where the analogy breaks: your page changes daily, so the machine runs on every pull request.

Automated tools find only part of real problems, so PulseStream tests in layers:

| Layer | Tool | Catches |
|---|---|---|
| Lint | `eslint-plugin-jsx-a11y` | Missing `alt`, click handlers on non-interactive elements |
| Component tests | Testing Library **role queries** | If a test can't find it by role and name, neither can a screen reader |
| Component tests | axe-core in Vitest | Missing names, broken ARIA references (no contrast: jsdom has no layout) |
| Page tests | Playwright with `@axe-core/playwright` | Real rendering, contrast and focus |
| Manual | Keyboard only; NVDA, VoiceOver and TalkBack; 200% zoom | Judgement: "is this announcement useful?" |

Avni's rule: **every new component ships with a keyboard test, and every release gets a screen-reader pass on the top five journeys.** [Chapter 14](#react-testing) wires this into CI.

**A real-life worked example: the audit's top four, by layer.** The `div` dropdown: lint and role queries. Focus sent to `body`: a Playwright keyboard test. `outline: none`: visual regression on a focused state or a manual pass, since axe doesn't judge focus visibility. The silent price: only the manual screen-reader pass.

> **Boundary check:** zero axe violations means "no detectable rule broken", not "accessible": two of the four worst findings were invisible to every tool.

**Edge cases and exceptions:**

- **`data-testid` queries pass for unnamed elements.** Prefer role queries.
- **PayFlex's payment iframe** may be skipped by tools; cover it in Playwright.

> **Mini-challenge:** Kunal's cart is empty. The Hindi message is `{count, plural, one {आपके कार्ट में # आइटम है} other {आपके कार्ट में # आइटम हैं}}`, with no `=0` branch. Which branch is used, and what does Kunal see?

<details><summary>Answer</summary>

The `one` branch, because Hindi's CLDR `one` category covers both 0 and 1. Kunal sees the singular sentence with "0" in it, which reads oddly. Add an explicit `=0` branch ("आपका कार्ट खाली है"); exact matches are checked before categories.

</details>

## Trade-offs and anti-patterns

### Native element vs custom widget vs headless library

| Option | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Native HTML | The browser implements behaviour | Almost always first | Rich options (avatars, async search) | Free, robust, fast | Limited `select` styling |
| React Aria | Deep, tested behaviour | Complex widgets, many locales | Two simple widgets | Best i18n and input handling | Bigger API; you write all styles |
| Radix primitives | Unstyled building blocks | Dialogs, menus, popovers, tabs | Widgets it lacks | Simple API, `asChild` | Fewer locale-aware widgets |
| shadcn/ui | Copy-in source | Bootstrapping fast | Can't maintain copied code | You own everything | Manual upgrades, drift |
| Build your own | Full control | Truly novel widgets | Comboboxes, date pickers, menus | No dependency | Months of edge cases |

### Design-system choices

| Choice | Options | Pick when |
|---|---|---|
| Token source | Tailwind `@theme` + CSS variables; CSS-in-JS theme objects | CSS variables always; runtime CSS-in-JS has costs with Server Components ([Chapter 2](#react-components)) |
| Variants | Typed maps; `cva` | Maps for a few components; a helper when compound variants multiply |
| Conflicting classes | `tailwind-merge`, or `className` for layout only | Merge if consumers override styles often |
| Polymorphism | Discriminated union on `href`; generic `as`; `asChild` slot | Union for button-or-link; `asChild` when wrapping router `Link` components |

With `cva`, the same map becomes `cva(base, { variants, defaultVariants })`, and `VariantProps<typeof buttonVariants>` derives the prop types (check its docs).

### i18n libraries

| | FormatJS / react-intl | i18next / react-i18next |
|---|---|---|
| Message syntax | ICU MessageFormat natively | Own JSON format with `_one` / `_other` plural keys; ICU via a plugin |
| Loading | You load messages; a CLI extracts and precompiles them | Plugins: HTTP backends, language detection, namespaces, lazy loading |
| Server Components | `createIntl` from `@formatjs/intl` needs no React context | An instance per request; check the docs for App Router patterns |
| Pick when | Translators work in ICU; strict `Intl` formatting | Namespaces and lazy loading at scale, or i18next already in use |

PulseStream Web chose **FormatJS**: the translation vendor works in ICU, and `createIntl` fits Server Components. PulseBoard kept its existing i18next setup, with ICU strings through the plugin.

> **Legacy vs modern:** Old design systems wrapped every component in `forwardRef`; in React 19 `ref` is a normal prop, so the Button below just spreads it. `defaultProps` no longer works on function components; use parameter defaults. HOCs like `injectIntl` and `withTranslation()` became hooks (`useIntl`, `useTranslation`), and class components' `componentDidUpdate` focus logic became a ref and an effect.

**Other frameworks.** The Angular track's CDK ships `FocusTrap`, `LiveAnnouncer` and roving-focus key managers, and Angular's built-in i18n builds one bundle per locale. Vue apps usually use vue-i18n.

### Common mistakes

- `role="button"` on a `div` without key handling; a positive `tabIndex`; `outline: none`.
- Placeholder text as the only label; `aria-hidden="true"` on something focusable.
- A live region mounted together with its first message, or a viewer counter made `assertive`.
- Concatenated strings, `toFixed(2)` prices, or the currency guessed from the locale.
- `toLocaleString()` without a locale and time zone in code that runs on server and client.
- Fixed-width buttons that cut off "Comprar ahora", and `margin-left` everywhere, so RTL becomes a rewrite.

> **How to choose:** Native element if it exists; otherwise a headless library's widget styled with your tokens; build your own only after reading the APG pattern, with keyboard, screen-reader and IME tests. Every colour in tokens, every string in ICU, every number, date and price through `Intl`.

> **Mini-challenge:** Aarav wants creators to schedule a Drop for "Friday 20:00". Native `datetime-local`, React Aria's date picker, or hand-built? And what's hard either way?

<details><summary>Answer</summary>

React Aria: locale-aware, keyboard-operable and time-zone-capable; hand-built is months of edge cases. The hard part is the zone: store an instant plus the creator's zone, and format it per viewer with `Intl.DateTimeFormat`.

</details>

## The production code

The slice of the monorepo that came out of the seven weeks: React 19.3, Next.js 16.4.x (latest patch), Tailwind CSS v4, strict TypeScript. Plain functions with typed props; no `React.FC`, which adds nothing typed props don't already give.

Here's how one colour travels through `tokens.css` to the Button, and why switching themes needs no React re-render:

```mermaid
flowchart LR
  subgraph PRIM["Primitive tokens, private"]
    p6["pulse-600"]
    p3["pulse-300"]
  end
  scheme{"color-scheme<br/>from data-theme or the OS"}
  acc["Semantic token accent<br/>light-dark picks one"]
  util["Tailwind theme inline block<br/>color-accent becomes bg-accent"]
  btn["Button primary variant<br/>bg-accent and text-accent-ink"]
  p6 -->|"light"| acc
  p3 -->|"dark"| acc
  scheme -.->|"chooses"| acc
  acc --> util --> btn
```

**packages/ui/src/tokens.css**

```css
/* Imported by each app after @import "tailwindcss". */

/* Remove Tailwind's default palette: only semantic colours exist in this codebase. */
@theme {
  --color-*: initial;
  --font-sans: "Inter Variable", system-ui, sans-serif;
  --radius-control: 0.75rem;
  --radius-card: 1.25rem;
}

/* Primitive tokens: raw values, private to this file (no utilities are generated). */
:root {
  --pulse-300: oklch(0.8 0.1 300);
  --pulse-600: oklch(0.52 0.22 300);
  --night-900: oklch(0.21 0.02 300);
  --night-950: oklch(0.16 0.02 300);
  --red-600: oklch(0.5 0.2 27);
  --red-300: oklch(0.78 0.12 27);
}

/* Semantic tokens: light-dark(light, dark) follows color-scheme, so each token is
   defined once. No data-theme attribute = follow the OS. Every pair is contrast-checked in CI. */
:root {
  color-scheme: light dark;
  --surface: light-dark(oklch(0.99 0.005 300), var(--night-950));
  --surface-raised: light-dark(oklch(1 0 0), var(--night-900));
  --ink: light-dark(oklch(0.22 0.03 300), oklch(0.96 0.01 300));
  --ink-muted: light-dark(oklch(0.42 0.03 300), oklch(0.78 0.02 300));
  --accent: light-dark(var(--pulse-600), var(--pulse-300));
  --accent-ink: light-dark(oklch(1 0 0), var(--night-950));
  --danger: light-dark(var(--red-600), var(--red-300));
  --danger-ink: light-dark(oklch(1 0 0), var(--night-950));
  --focus: light-dark(var(--pulse-600), var(--pulse-300));
}
[data-theme="light"] { color-scheme: light; }
[data-theme="dark"] { color-scheme: dark; }

/* Expose semantic tokens as utilities: bg-surface, text-ink, outline-focus ... */
@theme inline {
  --color-surface: var(--surface);
  --color-surface-raised: var(--surface-raised);
  --color-ink: var(--ink);
  --color-ink-muted: var(--ink-muted);
  --color-accent: var(--accent);
  --color-accent-ink: var(--accent-ink);
  --color-danger: var(--danger);
  --color-danger-ink: var(--danger-ink);
  --color-focus: var(--focus);
}

@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));

@layer base {
  /* Script-specific typography. Variable names follow Tailwind v4's defaults; check your version. */
  :root:lang(hi) {
    --font-sans: "Inter Variable", "Noto Sans Devanagari", system-ui, sans-serif;
    --text-sm--line-height: 1.7;
    --text-base--line-height: 1.75;
  }
  :root:lang(ja) {
    --font-sans: "Noto Sans JP", system-ui, sans-serif;
    line-break: strict;
  }
  html {
    scroll-padding-block-end: 5rem; /* the sticky Buy bar must not hide focused fields */
  }
}
```

**apps/web/src/app/globals.css**

```css
@import "tailwindcss";
@import "@pulse/ui/tokens.css";
/* Tailwind must scan the design-system package for class names too. */
@source "../../../../packages/ui/src";
```

**packages/ui/src/cx.ts**

```ts
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
```

**packages/ui/src/button.tsx**

```tsx
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./cx";

const variants = {
  primary: "bg-accent text-accent-ink hover:bg-accent/90",
  secondary: "border border-ink/25 bg-surface-raised text-ink hover:bg-ink/5",
  ghost: "bg-transparent text-ink hover:bg-ink/5",
  danger: "bg-danger text-danger-ink hover:bg-danger/90",
} as const;

const sizes = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-base",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

const base = cx(
  "inline-flex items-center justify-center gap-2 rounded-control text-center font-medium",
  "transition-colors motion-reduce:transition-none",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
);

type StyleProps = { variant?: ButtonVariant; size?: ButtonSize; className?: string };

export function buttonClasses({ variant = "primary", size = "md", className }: StyleProps): string {
  return cx(base, variants[variant], sizes[size], className);
}

type OwnProps = StyleProps & { children: ReactNode };

type NativeButtonProps = OwnProps &
  Omit<ComponentPropsWithRef<"button">, keyof OwnProps> & {
    href?: undefined;
    loading?: boolean;
    loadingLabel?: string;
  };

type LinkButtonProps = OwnProps & Omit<ComponentPropsWithRef<"a">, keyof OwnProps> & { href: string };

export type ButtonProps = NativeButtonProps | LinkButtonProps;

function isLink(props: ButtonProps): props is LinkButtonProps {
  return typeof props.href === "string";
}

export function Button(props: ButtonProps) {
  if (isLink(props)) {
    const { variant, size, className, children, ...anchorProps } = props;
    return (
      <a {...anchorProps} className={buttonClasses({ variant, size, className })}>
        {children}
      </a>
    );
  }

  const {
    variant,
    size,
    className,
    children,
    loading = false,
    loadingLabel = "Loading",
    disabled = false,
    type = "button", // never submit a form by accident
    onClick,
    ...buttonProps // includes ref: React 19 passes it like any other prop
  } = props;
  const blocked = loading || disabled;

  return (
    <button
      {...buttonProps}
      type={type}
      // aria-disabled keeps the button focusable and discoverable, unlike disabled.
      aria-disabled={blocked || undefined}
      onClick={(event) => {
        if (blocked) {
          event.preventDefault(); // also stops form submission
          return;
        }
        onClick?.(event);
      }}
      className={buttonClasses({ variant, size, className })}
    >
      {loading ? <Spinner /> : null}
      {loading ? <span className="sr-only">{loadingLabel} </span> : null}
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 motion-safe:animate-spin">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="40 60" />
    </svg>
  );
}
```

**packages/ui/src/live-announcer.tsx**

```tsx
"use client";

import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";

type Politeness = "polite" | "assertive";
export type Announce = (text: string, politeness?: Politeness) => void;
type Message = { id: number; text: string };

const AnnounceContext = createContext<Announce | null>(null);

export function LiveAnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState<Message | null>(null);
  const [assertive, setAssertive] = useState<Message | null>(null);
  const nextId = useRef(0);

  const announce = useCallback<Announce>((text, politeness = "polite") => {
    nextId.current += 1;
    const message = { id: nextId.current, text };
    if (politeness === "assertive") setAssertive(message);
    else setPolite(message);
  }, []);

  return (
    <AnnounceContext value={announce}>
      {children}
      {/* Regions exist, empty, from the first render; a new key re-announces repeats. */}
      <div role="status" className="sr-only">
        {polite ? <span key={polite.id}>{polite.text}</span> : null}
      </div>
      <div role="alert" className="sr-only">
        {assertive ? <span key={assertive.id}>{assertive.text}</span> : null}
      </div>
    </AnnounceContext>
  );
}

export function useAnnounce(): Announce {
  const announce = use(AnnounceContext);
  if (!announce) throw new Error("useAnnounce must be used inside LiveAnnouncerProvider");
  return announce;
}
```

**apps/web/src/i18n/money.ts**

```ts
export type Money = { amountMinor: number; currency: string };

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(locale: string, currency: string): Intl.NumberFormat {
  const key = `${locale}|${currency}`;
  let cached = formatters.get(key);
  if (!cached) {
    cached = new Intl.NumberFormat(locale, { style: "currency", currency });
    formatters.set(key, cached);
  }
  return cached;
}

/** Minor-unit digits from CLDR: INR 2, EUR 2, JPY 0. Keep in sync with PayFlex's table. */
function minorDigits(currency: string): number {
  return formatter("en", currency).resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatMoney({ amountMinor, currency }: Money, locale: string): string {
  return formatter(locale, currency).format(amountMinor / 10 ** minorDigits(currency));
}
```

**apps/web/src/features/drops/live-price.tsx**

```tsx
"use client";

import { useAnnounce } from "@pulse/ui/live-announcer";
import { useEffect, useEffectEvent, useRef } from "react";
import { useIntl } from "react-intl";
import { formatMoney, type Money } from "@/i18n/money";

type LivePriceProps = { price: Money; settleMs?: number };

export function LivePrice({ price, settleMs = 1500 }: LivePriceProps) {
  const intl = useIntl();
  const announce = useAnnounce();
  const { amountMinor, currency } = price;
  const lastAnnounced = useRef(amountMinor); // the first render is never announced

  // Effect Event (React 19.2): reads the latest locale and price without re-running the effect.
  const announceChange = useEffectEvent((previousMinor: number) => {
    const direction = amountMinor < previousMinor ? "down" : "up";
    const formatted = formatMoney({ amountMinor, currency }, intl.locale);
    announce(intl.formatMessage({ id: "price.changed" }, { direction, price: formatted }));
  });

  useEffect(() => {
    const previous = lastAnnounced.current;
    if (amountMinor === previous) return;
    // Debounce: during a flash tier the price can change several times a second.
    const timer = setTimeout(() => {
      announceChange(previous);
      lastAnnounced.current = amountMinor;
    }, settleMs);
    return () => clearTimeout(timer);
  }, [amountMinor, settleMs]);

  return (
    <span className="text-2xl font-semibold tabular-nums text-ink">
      {formatMoney(price, intl.locale)}
    </span>
  );
}
```

**apps/web/src/features/drops/size-picker.tsx**

```tsx
import { useId } from "react";

type Size = { code: string; label: string; inStock: boolean };

type SizePickerProps = {
  legend: string;
  soldOutLabel: string;
  sizes: readonly Size[];
  value: string | null;
  onChange: (code: string) => void;
};

/** Native radios: Tab enters the group once, arrow keys move, screen readers say
 *  "radio button, 3 of 6". Zero ARIA needed. */
export function SizePicker({ legend, soldOutLabel, sizes, value, onChange }: SizePickerProps) {
  const name = useId();

  return (
    <fieldset>
      <legend className="mb-2 font-medium text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {sizes.map((size) => (
          <label key={size.code}>
            <input
              type="radio"
              name={name}
              value={size.code}
              checked={value === size.code}
              disabled={!size.inStock}
              onChange={() => onChange(size.code)}
              className="peer sr-only"
            />
            <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-3 peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-disabled:line-through">
              {size.label}
              {size.inStock ? null : <span className="sr-only">, {soldOutLabel}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
```

The hand-built combobox keeps two pieces of state, `isOpen` and `activeIndex`. Together they form this small machine, which the keyboard test further down walks through:

```mermaid
stateDiagram-v2
  state "Open, nothing highlighted" as OpenNone
  state "Open, option highlighted" as OpenActive
  [*] --> Closed
  Closed --> OpenNone: typing filters the list
  Closed --> OpenNone: Alt and ArrowDown
  Closed --> OpenActive: ArrowDown or ArrowUp
  OpenNone --> OpenActive: ArrowDown or ArrowUp
  OpenActive --> OpenActive: arrows move the highlight and wrap
  OpenActive --> OpenNone: typing clears the highlight
  OpenActive --> Closed: Enter commits the option
  OpenNone --> Closed: Escape or blur
  OpenActive --> Closed: Escape or blur
  Closed --> Closed: Escape clears the input
```

**packages/ui/src/combobox.tsx** (hand-built, to see every wire)

```tsx
"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { cx } from "./cx";

export type ComboboxOption = { id: string; label: string };

type ComboboxProps = {
  label: string;
  options: readonly ComboboxOption[];
  value: ComboboxOption | null;
  onChange: (option: ComboboxOption | null) => void;
  resultsText: (count: number) => string; // localised, e.g. "4 results"
  placeholder?: string;
};

export function Combobox({ label, options, value, onChange, resultsText, placeholder }: ComboboxProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listboxId = `${id}-listbox`;
  const optionId = (index: number) => `${id}-option-${index}`;

  const [text, setText] = useState(value?.label ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const query = text.trim().toLocaleLowerCase();
  const filtered = query ? options.filter((o) => o.label.toLocaleLowerCase().includes(query)) : options;
  const showList = isOpen && filtered.length > 0;

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [id, activeIndex]);

  function commit(option: ComboboxOption) {
    setText(option.label);
    setIsOpen(false);
    setActiveIndex(-1);
    onChange(option);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Japanese, Chinese and Korean IMEs use Enter and arrows to pick characters.
    if (event.nativeEvent.isComposing) return;

    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (filtered.length === 0) return;
        const down = event.key === "ArrowDown";
        const last = filtered.length - 1;
        if (!isOpen) {
          setIsOpen(true);
          setActiveIndex(event.altKey ? -1 : down ? 0 : last);
          return;
        }
        setActiveIndex((i) => (down ? (i >= last ? 0 : i + 1) : i <= 0 ? last : i - 1));
        return;
      }
      case "Enter": {
        const option = filtered[activeIndex];
        if (isOpen && option) {
          event.preventDefault();
          commit(option);
        }
        return;
      }
      case "Escape": {
        if (isOpen) {
          setIsOpen(false);
          setActiveIndex(-1);
        } else {
          setText("");
          onChange(null);
        }
        return;
      }
    }
  }

  return (
    <div className="relative grid gap-1">
      <label htmlFor={inputId} className="font-medium text-ink">
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listboxId}
        aria-activedescendant={showList && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value);
          setIsOpen(true);
          setActiveIndex(-1);
          if (value) onChange(null);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setIsOpen(false);
          setActiveIndex(-1);
        }}
        className="min-h-11 rounded-control border border-ink/30 px-3 focus-visible:outline-2 focus-visible:outline-focus"
      />
      <ul
        id={listboxId}
        role="listbox"
        aria-label={label}
        hidden={!showList}
        className="absolute top-full z-10 max-h-64 w-full overflow-auto rounded-control bg-surface-raised shadow-lg"
      >
        {filtered.map((option, index) => (
          <li
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            // Keep focus in the input: without this, the input blurs and closes the list first.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => commit(option)}
            className={cx("px-3 py-2", index === activeIndex && "bg-accent text-accent-ink")}
          >
            {option.label}
          </li>
        ))}
      </ul>
      <div role="status" className="sr-only">
        {isOpen ? resultsText(filtered.length) : ""}
      </div>
    </div>
  );
}
```

**apps/board/src/features/cohosts/cohost-picker.tsx** (what PulseBoard ships; shape only, check the React Aria docs)

```tsx
import { Button, ComboBox, Input, Label, ListBox, ListBoxItem, Popover } from "react-aria-components";

type Creator = { id: string; handle: string };

export function CohostPicker({ creators, onPick }: { creators: Creator[]; onPick: (id: string) => void }) {
  return (
    <ComboBox defaultItems={creators} onSelectionChange={(key) => key !== null && onPick(String(key))}>
      <Label>Co-host</Label>
      <div className="flex">
        <Input className="min-h-11 flex-1" />
        <Button aria-label="Show suggestions">▾</Button>
      </div>
      <Popover>
        {/* The ComboBox filters defaultItems and hands the result to the ListBox. */}
        <ListBox>
          {(creator: Creator) => (
            <ListBoxItem id={creator.id} className="px-3 py-2 data-[focused]:bg-accent data-[focused]:text-accent-ink">
              {creator.handle}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
```

**apps/web/src/i18n/config.ts**

```ts
export const locales = ["en", "es", "ja", "hi"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

const rtlLanguages = new Set(["ar", "fa", "he", "ur"]);

export function textDirection(locale: string): "ltr" | "rtl" {
  const language = locale.split("-")[0] ?? locale;
  return rtlLanguages.has(language) ? "rtl" : "ltr";
}
```

**apps/web/messages/en.json, es.json, ja.json and hi.json** (excerpts; real ones come from professional translators)

```json
{
  "cart.count": "{count, plural, =0 {Your cart is empty} one {# item in your cart} other {# items in your cart}}",
  "price.changed": "{direction, select, down {Price dropped to {price}} up {Price went up to {price}} other {Price is now {price}}}"
}
```

```json
{
  "cart.count": "{count, plural, =0 {Tu carrito está vacío} one {# artículo en tu carrito} other {# artículos en tu carrito}}",
  "price.changed": "{direction, select, down {El precio bajó a {price}} up {El precio subió a {price}} other {El precio ahora es {price}}}"
}
```

```json
{
  "cart.count": "{count, plural, =0 {カートは空です} other {カートに#点の商品があります}}",
  "price.changed": "{direction, select, down {価格が{price}に下がりました} up {価格が{price}に上がりました} other {現在の価格は{price}です}}"
}
```

```json
{
  "cart.count": "{count, plural, =0 {आपका कार्ट खाली है} one {आपके कार्ट में # आइटम है} other {आपके कार्ट में # आइटम हैं}}",
  "price.changed": "{direction, select, down {कीमत घटकर {price} हो गई} up {कीमत बढ़कर {price} हो गई} other {अब कीमत {price} है}}"
}
```

**apps/web/src/i18n/messages.ts**

```ts
import "server-only";
import type { Locale } from "./config";

export type Messages = Record<string, string>;

// One dynamic import per locale = one chunk per locale.
const loaders: Record<Locale, () => Promise<Messages>> = {
  en: () => import("../../messages/en.json").then((m) => m.default),
  es: () => import("../../messages/es.json").then((m) => m.default),
  ja: () => import("../../messages/ja.json").then((m) => m.default),
  hi: () => import("../../messages/hi.json").then((m) => m.default),
};

export function getMessages(locale: Locale): Promise<Messages> {
  return loaders[locale]();
}

/** Client Components receive only the namespaces they use. */
export function pickMessages(messages: Messages, prefixes: readonly string[]): Messages {
  return Object.fromEntries(
    Object.entries(messages).filter(([key]) => prefixes.some((prefix) => key.startsWith(prefix))),
  );
}
```

Server Components skip React context: `apps/web/src/i18n/server.ts` wraps `createIntl` (from `@formatjs/intl`) in React's `cache()`, giving each request one formatter per locale.

**apps/web/src/i18n/intl-client-provider.tsx**

```tsx
"use client";

import type { ReactNode } from "react";
import { IntlProvider } from "react-intl";

type IntlClientProviderProps = { locale: string; messages: Record<string, string>; children: ReactNode };

export function IntlClientProvider({ locale, messages, children }: IntlClientProviderProps) {
  return (
    <IntlProvider
      locale={locale}
      messages={messages}
      defaultLocale="en"
      onError={(error) => console.warn(error.message)} // missing keys: report, never throw
    >
      {children}
    </IntlProvider>
  );
}
```

**apps/web/src/app/[locale]/layout.tsx** (Next.js requires default exports for layouts)

```tsx
import { LiveAnnouncerProvider } from "@pulse/ui/live-announcer";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isLocale, locales, textDirection } from "@/i18n/config";
import { IntlClientProvider } from "@/i18n/intl-client-provider";
import { getMessages, pickMessages } from "@/i18n/messages";
import "../globals.css";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

type LocaleLayoutProps = { children: ReactNode; params: Promise<{ locale: string }> };

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const messages = await getMessages(locale);

  return (
    <html lang={locale} dir={textDirection(locale)}>
      <body className="bg-surface font-sans text-ink antialiased">
        <IntlClientProvider locale={locale} messages={pickMessages(messages, ["cart.", "drop.", "price."])}>
          <LiveAnnouncerProvider>{children}</LiveAnnouncerProvider>
        </IntlClientProvider>
      </body>
    </html>
  );
}
```

The `proxy.ts` redirect is about twenty lines: if the first path segment passes `isLocale`, continue; otherwise redirect to the cookie's or `Accept-Language`'s locale. Copy the shape from the Next.js internationalization guide.

**packages/ui/src/combobox.test.tsx** (the keyboard test and the axe test; [Chapter 14](#react-testing) covers the setup)

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Combobox, type ComboboxOption } from "./combobox";

const creators: ComboboxOption[] = [
  { id: "c1", label: "Anushka Rathore" },
  { id: "c2", label: "madrid.makes" },
  { id: "c3", label: "tokyo.thrift" },
  { id: "c4", label: "pune.sneakers" },
];

function Harness() {
  const [value, setValue] = useState<ComboboxOption | null>(null);
  return (
    <>
      <Combobox label="Co-host" options={creators} value={value} onChange={setValue} resultsText={(n) => `${n} results`} />
      <p>Chosen: {value?.label ?? "nobody"}</p>
    </>
  );
}

async function axeViolations(container: Element): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    rules: { "color-contrast": { enabled: false } }, // jsdom has no layout; Playwright checks contrast
  });
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom doesn't implement it
});

describe("Combobox", () => {
  it("has no detectable WCAG A/AA violations, closed or open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    expect(await axeViolations(container)).toEqual([]);

    await user.click(screen.getByRole("combobox", { name: "Co-host" }));
    await user.keyboard("{ArrowDown}");
    expect(await axeViolations(container)).toEqual([]);
  });

  it("works with the keyboard alone", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.tab();
    const input = screen.getByRole("combobox", { name: "Co-host" });
    expect(input).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("option", { name: "Anushka Rathore", selected: true })).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByText("Chosen: madrid.makes")).toBeInTheDocument();
    expect(input).toHaveValue("madrid.makes");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).toHaveFocus();
  });

  it("filters as you type, announces the count and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("combobox", { name: "Co-host" });

    await user.type(input, "tok");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("1 results");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
```

> **Watch out!** The harness says "1 results" on purpose: the component doesn't own grammar. In the app, `resultsText` is an ICU plural message.

### Production guardrails

- [ ] No `onClick` on a `div` (lint rule); every interactive element has a `:focus-visible` style.
- [ ] Modals return focus to their trigger; route changes focus the `h1` and update the title.
- [ ] One polite and one assertive region at the root; counters never live; announcements debounced.
- [ ] Every input has a `label`; errors linked with `useId` and `aria-describedby`.
- [ ] Colours only from semantic tokens, contrast-checked in both themes; 44 px touch targets.
- [ ] One Button, TextField and Combobox in `@pulse/ui`, each with stories, keyboard, axe and visual tests.
- [ ] No hard-coded strings (lint rule); ICU plurals; money as `{ amountMinor, currency }` through `Intl`; dates pass `timeZone`.
- [ ] Correct `lang` and `dir`; `dir="auto"` on user text; logical CSS properties.
- [ ] Pseudo-localisation in CI and a screen-reader pass on the top five journeys before each release.

## War stories

> **Production war story: the overlay that fixed nothing.** A pattern seen across the industry: a company installs a one-line accessibility overlay, announces compliance and keeps getting complaints, because an overlay can't add keyboard support to a `div` dropdown. The fix is always the same boring work: semantic HTML, labels and focus, tested with real assistive technology.

> **Production war story: the viewer count that wouldn't shut up.** During a Drop rehearsal, a well-meaning engineer put the live viewer count inside `aria-live="assertive"` "so blind viewers know it's popular". A screen-reader tester heard "twelve thousand four hundred and one … four hundred and nine …" every second and never reached the Buy button. The fix: counters are never live; thresholds ("Only 10 left") are polite, and "Sold out" is assertive, once.

> **Production war story: Enter means "convert", not "choose".** PulseBoard's first hand-built co-host search selected the highlighted option on Enter. Japanese creators press Enter to confirm a kana-to-kanji conversion, so every search instantly picked a random suggestion. Spanish and Hindi testers never saw it. The fix was one line (`if (event.nativeEvent.isComposing) return;`), then a switch to React Aria, which had handled composition all along.

## Interview corner

**Q: What is the first rule of ARIA, and what does it mean in a React codebase?**
Use a native element if it has the semantics and behaviour you need. ARIA changes what assistive technology hears, never how the element behaves, so `role="button"` still needs focus and key handling. In React: `button` for actions, `a` for navigation, headless libraries for complex widgets. More in [Tier 1](#react-interview-tier1).

**Q: How do you make a live-updating price accessible without spamming screen readers?**
Mount one polite region, empty, at the app root behind an `announce()` function. Debounce until the price settles, announce meaningful changes, never stream counters, and keep the assertive region for urgent events like "Sold out". More in [Tier 2](#react-interview-tier2).

**Q: Seven teams, three Button styles. How do you build the design system?**
Semantic tokens as CSS variables, headless behaviour underneath, one typed component per concept with variants instead of booleans, stories as tests, semver with codemods, and lint rules that block raw colours. More in [Tier 3](#react-interview-tier3).

**Q: Why can't you just concatenate translated strings?**
Word order, plural categories and gender agreement differ by language: Japanese has no grammatical plural, and Hindi's `one` includes zero. Use ICU messages with `plural` and `select`, and format numbers, currency and dates with `Intl`. Try the live exercise in [Live coding](#react-interview-practical).

## Check your understanding

1. What does ARIA change about an element, and what does it never change?

<details><summary>Answer</summary>

Semantics (role, name, state). Never behaviour: focus, key handling and form participation come from a native element or your code.

</details>

2. A live region is mounted together with its first message. What's likely?

<details><summary>Answer</summary>

Silence: screen readers announce changes to regions they were already watching. Mount it empty first.

</details>

3. Kunal's Hindi cart count is 0; the message has only `one` and `other`. Which runs?

<details><summary>Answer</summary>

`one`, which in Hindi covers 0 and 1. Add `=0`, checked before categories.

</details>

4. Why `useId` rather than `Math.random()`?

<details><summary>Answer</summary>

Ids must match on server and client; `useId` derives them from tree position, random values don't match.

</details>

5. A `ThemeContext` passing colours, or CSS-variable tokens with `data-theme` on `html`?

<details><summary>Answer</summary>

Tokens: no React re-render, and native controls follow `color-scheme`.

</details>

6. axe reports zero violations. Name two audit findings it could not have caught.

<details><summary>Answer</summary>

The silent price change and the invisible focus ring; both need a person, or a visual test of the focused state.

</details>

## Key takeaways

1. **Native HTML first**; ARIA changes semantics, never behaviour.
2. **Focus is state you manage**: visible rings, modals that return focus, focus moved on route changes.
3. **Live regions must exist before they speak.** Announce meaning, debounce, never counters.
4. **Headless libraries for complex widgets**: IME, mobile screen readers and RTL are where hand-built ones fail.
5. **Tokens drive everything**: semantic CSS variables through Tailwind v4 `@theme`, one Button, variants not booleans.
6. **ICU messages and `Intl`**, never concatenation. Currency from the data, format from the viewer.
7. **Test in layers**: role queries, axe, and real screen readers used by humans.

## Sources

- W3C, Web Content Accessibility Guidelines (WCAG) 2.2: https://www.w3.org/TR/WCAG22/
- W3C WAI, ARIA Authoring Practices Guide (APG): https://www.w3.org/WAI/ARIA/apg/
- W3C, Using ARIA (the rules of ARIA use): https://www.w3.org/TR/using-aria/
- MDN Web Docs, Accessibility: https://developer.mozilla.org/en-US/docs/Web/Accessibility
- web.dev, Learn Accessibility: https://web.dev/learn/accessibility
- Directive (EU) 2019/882, the European Accessibility Act (EUR-Lex): https://eur-lex.europa.eu/eli/dir/2019/882/oj
- World Health Organization, Disability fact sheet: https://www.who.int/news-room/fact-sheets/detail/disability-and-health
- react.dev, `useId`: https://react.dev/reference/react/useId
- react.dev, `useEffectEvent` and `<ViewTransition>`: https://react.dev/reference/react
- React Aria (Adobe): https://react-spectrum.adobe.com/react-aria/
- Radix UI Primitives: https://www.radix-ui.com/primitives
- shadcn/ui: https://ui.shadcn.com/
- Tailwind CSS v4, Theme variables and Dark mode: https://tailwindcss.com/docs/theme and https://tailwindcss.com/docs/dark-mode
- FormatJS and react-intl: https://formatjs.github.io/
- i18next and react-i18next: https://www.i18next.com/ and https://react.i18next.com/
- Unicode CLDR: https://cldr.unicode.org/
- MDN Web Docs, `Intl`: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl
- MDN Web Docs, CSS logical properties and values: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values
- Next.js docs, Internationalization guide: https://nextjs.org/docs/app/guides/internationalization
- Testing Library, `ByRole` queries: https://testing-library.com/docs/queries/byrole/
- Deque axe-core: https://github.com/dequelabs/axe-core
- Playwright, Accessibility testing: https://playwright.dev/docs/accessibility-testing
