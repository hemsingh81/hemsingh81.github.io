---
title: Chapter 13 · Accessibility, design systems and i18n
track: React
date: 2026-12-01
summary: PulseStream goes global in Spanish, Japanese and Hindi and fails its accessibility audit. The team learns semantic HTML and ARIA, focus and live regions, headless libraries, design tokens with Tailwind v4, one shared Button, and i18n with ICU messages and the Intl APIs.
---

Simran unplugs the mouse in the big meeting room. "And now," she says, "I'd like to buy a hoodie." The room goes quiet. After this chapter, you can build one shared set of parts that all your customers can use. It works with a keyboard, with a screen reader, in bright sun and in another language.

## Learning objectives

After reading this page, you'll be able to:

- Use built-in HTML first and add ARIA only when needed.
- Manage focus and announce important changes.
- Build one design system with tokens and variants.
- Translate text and format dates and prices correctly.
- Test accessibility with tools and with people.

## In short

Three topics are really one project:

- **accessibility** (people with any body or device can use the app);
- **design systems** (one shared set of UI parts and styles);
- **internationalisation**, or i18n (making the app work in many languages).

All need **one source of truth for how every piece of the screen is named, styled, worded and used.**

This chapter:

- fixes keyboard, screen reader and focus behaviour (mostly by using HTML correctly);
- replaces three Button styles with one Button that uses design tokens (named style values);
- makes the same components work in Spanish, Japanese and Hindi with ICU messages and the `Intl` APIs.

## Words you need

| Word | Simple meaning |
|---|---|
| Accessibility | People can use the app, whatever their body or device |
| Screen reader | A program that reads the screen aloud |
| Semantic HTML | Using the right HTML element for the job |
| ARIA | Extra attributes that tell screen readers what something is |
| Focus | The element that gets the keyboard input now |
| Modal | A window on top of the page that you must close first |
| Live region | A page area whose changes are read aloud |
| Headless library | Ready behaviour with no styles |
| Design token | A named style value, such as a colour |
| Locale | A language plus a region, such as `en-IN` |
| i18n | Short for internationalisation |
| RTL | Right-to-left writing, as in Arabic |
| WCAG | The main web accessibility rules |

## The crisis

The plan fits on one slide. On Monday, a report arrives that fits on no slide.

**Year 3, two weeks after PulseStream Web moved to Next.js** ([Chapter 12](#react-server-components)).

Rajesh (CEO) ends the all-company meeting with one slide: **"Global. Seven weeks."** PulseStream will start in Spanish, Japanese and Hindi. Priya's first worldwide Drop goes live on the same night. PulseStream now sells in Spain. So the legal team has asked an outside company for an accessibility audit (check).

Seven weeks is 35 working days. On Monday morning, that sounds like a lot.

**Monday, 09:30.** The audit results arrive: **212 problems, 31 of them critical.** At the top of the list:

1. The size picker on every Drop page is a dropdown built from `div`s. **You cannot reach it with Tab, open it with Enter or move in it with arrow keys.** Without a mouse, you cannot buy a hoodie.
2. A Drop's "flash tier" (a short price cut) lowers the price from ₹1,499 to ₹1,299. **Screen readers say nothing.** "Only 12 left" and "Sold out" are also silent.
3. When the checkout modal closes, focus goes to `body`, back at the top of the page.
4. You cannot see where the focus is. A CSS reset added for the launch contains `outline: none`.

**10:15.** Simran is the product designer, design system lead and the team's accessibility champion. She unplugs the mouse in the big meeting room.

- She presses "Tab" and the focus disappears. After 23 presses it reaches the Buy button, because there is no skip link (a link that jumps past the menu).
- The size picker is skipped completely.
- She turns on VoiceOver (Apple's screen reader). It calls the dropdown *"Medium, group"*.
- She makes a test price change. Nothing is said.

> **From the audit report:** "A blind tester in Madrid could not choose a size and gave up the purchase."

**11:00.** Simran shows three screenshots: the Web team's `PrimaryButton`, PulseBoard's `Btn` and the Drops team's `className="cta"`. There are three purples, three corner shapes and three loading spinners. One of the buttons is a `div`.

**14:00.** Rohan (junior React developer) runs a **pseudo-localisation** build. This is a fake translation: it puts brackets around every text that needs translation and makes it 40% longer. He finds:

- There are 340 texts written directly in the code. A cart badge says "1 items". Messages are joined from pieces, like `"You have " + count + " items"`.
- Prices printed with `` `₹${(price / 100).toFixed(2)}` ``.
- `toLocaleDateString()` with no locale. The server (UTC, `en-US`) and Raju's browser in Pune (`en-IN`, IST) get different results. React logs hydration mismatches.
- "Buy now" breaks into three lines in Japanese. In Hindi, the brand font has no Devanagari letters (the Hindi script). And `line-height: 1` cuts off the vowel marks above the letters.

> **Rajesh:** "Can we buy one of those accessibility widgets? We add one script and we are done?"
>
> **Simran:** "An overlay (an extra layer added on top) cannot make a `div` work with the keyboard. It adds a toolbar on top of a broken page."
>
> **Meera (CTO):** "Seven weeks. What do we cut?"
>
> **You:** "We cut nothing from the audit list. Instead we **delete** things: the custom dropdown, two of the three Buttons and every text written in the code. Simran owns the design system. Karan's Web Platform team owns i18n. Every new component comes with a keyboard test."

> **Aha!** Most accessibility bugs in React apps are not React bugs. They are HTML bugs. Someone rebuilt a `button`, `select` or `dialog` from `div`s. They forgot the 30 behaviours that the browser gives the real element for free.

## How it works in plain English

Start with four customers who want the same hoodie. After that, every rule here has a customer behind it.

> [!IMPORTANT]
> ARIA tells assistive tools what something is. It does not make it work with a keyboard.

### 1. Why accessibility matters: people, business and law

**In plain English:** accessibility means people can use the product, whatever their body, senses, device or situation.

**The everyday analogy:** a ramp at a station is built for wheelchairs. Then people with prams, suitcases and hurt ankles use it all day. You can see a ramp. But a missing keyboard handler is invisible to everyone who uses a mouse. That is why audits find hundreds of them.

**People.** The World Health Organization estimates that about 1.3 billion people (about 1 in 6) live with a significant disability. Many more have limits from their *situation*. For example, Geeta uses a cheap phone in bright sun with text zoomed to 200%.

**Business.** Each person who cannot use the size picker is a lost sale. For example, the tester in Madrid had already found the hoodie. Only the size was missing.

**Law**, in general terms:

- **WCAG 2.2 Level AA** (the Web Content Accessibility Guidelines from W3C, the web standards group) is the usual technical target.
- The **European Accessibility Act** has applied to many products and services in the EU, **including e-commerce, since 28 June 2025**. Its technical rules generally follow WCAG through the standard EN 301 549.
- In the United States, court cases about websites that are not accessible are common.

This is not legal advice. Your legal team decides your duties. Your job is to build it correctly.

**A real-life worked example: four shoppers, one size picker.**

| Shopper | Limit | What the `div` dropdown does |
|---|---|---|
| A tester in Madrid | Blind, uses VoiceOver (permanent) | Hears "Medium, group" and cannot open it |
| A creator with RSI (pain from repeated movement) | Keyboard only (permanent) | Tab jumps past it |
| Raju, wrist in a cast after cricket | One hand (temporary) | Misses the small target |
| Geeta, outside at noon | Strong sunlight, 200% zoom (situation) | Small buttons are cut off and faint |

If you fix it for one person, you fix it for all four.

WCAG has four main ideas, called **POUR**:

- **Perceivable:** people can notice it (price changes are spoken, not only shown).
- **Operable:** it works with any input (the size picker works with a keyboard).
- **Understandable:** error messages say what to fix.
- **Robust:** elements have real roles, names and states.

WCAG 2.2 added rules that affect React apps directly. They are **Focus Not Obscured** and **Target Size (Minimum)** (24 by 24 CSS pixels, with exceptions). They are also **Dragging Movements**, **Accessible Authentication** and **Redundant Entry** (not asking for the same data twice).

> **Boundary check:** AA is the lowest level to aim for. It does not prove the app is easy to use. A page can pass and still need forty Tab presses to reach Buy. An audit only shows one moment, unless tests protect the result.

"So when we have AA, we're finished?" asks Rajesh.

"We're finished when the customer has the hoodie," says Simran.

### 2. The accessibility tree: what assistive technology actually sees

**In plain English:** a screen reader never sees your pixels. It gets a simpler description that the browser writes: what each thing is, its name and its state.

Your JSX becomes DOM. From the DOM, the browser builds the **accessibility tree** and gives it to the operating system. Screen readers, voice control and switch devices (input by one or a few buttons) read this tree, not your pixels.

```mermaid
flowchart LR
  J["JSX in a component"] --> D["React DOM commits<br/>DOM nodes"]
  D --> A["Browser builds the<br/>accessibility tree"]
  A --> P["Platform accessibility API"]
  P --> S["Screen reader, voice control,<br/>switch device"]
```

Each item in that tree has four things:

| Property | Question it answers | Comes from |
|---|---|---|
| **Role** | What is it? | The element (`button`, `a`, `input`) or `role` |
| **Name** | What is it called? | Text content, `label`, `aria-label`, `aria-labelledby` |
| **State** | What condition is it in? | `disabled`, `checked`, `aria-expanded`, `aria-selected` |
| **Value** | What does it hold? | An input's value, a slider's position |

**The everyday analogy:** the DOM is a building. The accessibility tree is the building plan read aloud over the phone. If the plan says "room" for every door, nobody finds the exit. And NVDA, VoiceOver and TalkBack (three screen readers) each read the plan in their own words and order.

**A real-life worked example: how the size picker sounds.**

| | `div` dropdown | Native radios in a `fieldset` |
|---|---|---|
| Role | generic (no meaning) | radio button, in a group |
| Name | "Medium" | "M", in group "Size" (from `legend`) |
| State | none | checked or not; disabled if sold out |
| VoiceOver says | "Medium, group" | "M, radio button, 3 of 6, Size" (words may differ) |

**Edge cases and exceptions:**

- **`display: none` removes an element from the tree.** For text that only screen readers need, use an `sr-only` class.
- **`aria-hidden="true"` on a parent also hides children that can take focus.** Then focus lands on something with no name. Never put anything focusable inside it.

React does not make anything accessible by itself. It only creates DOM. JSX passes `aria-*` attributes through unchanged (with the hyphen). True and false become `"true"` or `"false"`.

### 3. Semantic HTML first, and the first rule of ARIA

**In plain English:** HTML already has buttons, links and choices that work with a keyboard. Use them. ARIA is only a label for when no built-in element fits.

**The everyday analogy:** a door painted on a wall. ARIA puts a sign saying "DOOR" on the painting. Nobody can walk through it. With JavaScript you can make a real door, but then you must look after it forever.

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

A real `button` or `select` gives you all of this for free:

- it can take focus;
- Enter and Space work;
- it has a role, a name and a disabled state;
- it works in forms;
- it works with high-contrast styling.

A `div` gives you only a box.

**ARIA** (Accessible Rich Internet Applications) is a set of attributes that change what the accessibility tree *says*. The W3C note *Using ARIA* gives the **first rule of ARIA**: if a built-in element already has the meaning and behaviour you need, use it.

Do not add a role to something else. The ARIA Authoring Practices Guide says it more strongly: "No ARIA is better than bad ARIA."

**ARIA changes meaning, never behaviour.** With `role="button"`, a screen reader says "button". But the element still cannot take focus, does not react to Enter or Space and does not submit forms.

**A real-life worked example: making a fake button.** Rohan lists what the Drops team's `div` "cta" needs:

- `tabIndex`;
- `role`;
- Enter;
- Space when the key is released, without scrolling;
- a disabled state;
- `forced-colors` CSS.

A `button` gives these six things for free. Deleting the `div` was less work.

| You need | Use | Not |
|---|---|---|
| An action | `button` | `div` with `role="button"` |
| Going to another page | `a` with `href` | `span` with `onClick` |
| One choice from a few | Radio inputs in a `fieldset` | A custom dropdown |
| One choice from many | `select`, or a combobox (search box with a list) from a library | A list of `div`s |
| A modal | `dialog` with `showModal()`, or a headless library | A `div` placed on top |

> **Watch out!** Many screen readers ignore `aria-label` on a plain `div` with no role. A name needs something to be the name *of*.

> **Boundary check:** a `select` cannot show pictures or search on a server, and you can style it only a little. (Fully stylable `select` is arriving in some browsers; check support.) When the built-in element cannot do the job, use a headless library, not a `div` you write yourself.

**Edge cases and exceptions:**

- **A `button` inside a `form` has `type="submit"` by default.** So "Show size guide" would submit checkout. The design system Button has `type="button"` by default.
- **An `a` with no `href` cannot take focus.** If it goes nowhere, it is a button.

> **Mini-challenge:** A contractor writes `<div role="button" tabIndex={0} onClick={buy}>Buy now</div>`. A keyboard user tabs to it and presses Space. What happens?

<details><summary>Answer</summary>

The page scrolls and nothing is bought. The `onClick` of a `div` runs only for mouse or touch clicks. On a page, Space scrolls by default. Use a real `button`.

</details>

### 4. Keyboard support and focus management

**In plain English:** focus is where keyboard input goes. When the page changes for the user, your code must move focus on purpose.

**The everyday analogy:** the "you are here" dot on a shopping mall map. Sending focus to `body` after a modal is like a lift that always takes you back to the front door. And the way back is long, because a screen reader user cannot look around. They must listen again from the top.

**Tab order is the DOM order.**

- `tabIndex={0}` adds an element to the Tab order.
- `tabIndex={-1}` lets only code focus it.
- A positive `tabIndex` is never right.

**You must be able to see the focus.** `:focus-visible` shows a ring for keyboard users without showing it on mouse clicks.

**Modals** must do four things:

- move focus inside when they open;
- keep Tab inside;
- close on Escape;
- **give focus back to the button that opened them**.

The built-in `dialog` opened with `showModal()` uses the top layer, makes the rest of the page inert (switched off) and closes on Escape. Modern browsers also give focus back on close (check this on all browsers you support). Headless libraries do all four everywhere.

**Page changes in single-page apps** are silent. A change in the browser swaps the DOM, and focus may stay on a link that is gone. After a page change, update the document title and move focus to the new page's `h1` (with `tabIndex={-1}`).

PulseBoard's small `RouteFocusManager` does this in an effect that runs when `useLocation().pathname` changes. It skips the first render. Next.js App Router has a built-in route announcer (it speaks page changes). Check its docs for what it covers.

**Roving tabindex** gives a group of controls (toolbars, tab lists, grids) only one Tab stop. One item has `tabIndex={0}` and the others have `-1`. Arrow keys move both the focus and the `0`. PulseBoard's chart toolbar keeps the active number in state and the button refs in a list.

```text
Tab --> [ Bold ] [ Italic ] [ Link ]   Tab --> next widget
        tabIndex 0   -1        -1
              --ArrowRight-->
        tabIndex -1  0         -1
```

The other way is **`aria-activedescendant`**. The real focus stays on one element (usually a text input). The attribute holds the id of the option that *looks* active. Comboboxes use it, because the user must keep typing while moving through suggestions with the arrows.

> **Watch out!** In right-to-left layouts, ArrowRight moves *back*. Widgets you write yourself often forget this. React Aria gets it from the locale.

**A real-life worked example: Raju closes checkout with Escape.**

| Step | Before | After |
|---|---|---|
| Modal opens | Focus stays behind it | Focus is on the modal heading |
| Tab six times | Moves into the page behind | Goes round inside the modal |
| Escape, then close | Nothing happens, then focus is on `body` (23 Tabs to get back) | It closes; focus is on "Checkout" |

> **Boundary check:** keep focus inside only for **modal** windows. Popovers, toasts (short pop-up messages) and chat panels must let Tab leave. For example, somebody who types in the chat must be able to Tab on to the Buy button. "Give focus back" assumes the opening button still exists.

**Edge cases and exceptions:**

- **The opening button is gone** ("Add to bag" became "In your bag"). Focus the new button or the nearest heading, never `body`.
- **Safari on macOS skips links and buttons on Tab by default.** Testers need the "Press Tab to highlight each item" setting, or Option+Tab. Otherwise they report bugs that are not real.

### 5. Live regions: making changes audible

**In plain English:** screen reader users hear only what they are on. To have something else spoken, you must mark an area "read this when it changes".

**The everyday analogy:** a station speaker announces a change of platform, not every train that passes. "Stand back" interrupts at once. But each screen reader puts messages in order in its own way.

A screen reader reads the focused item. It also reads changes inside a **live region**. This is an element that it watches and reads aloud when the content changes.

| Markup | Behaviour | Use for |
|---|---|---|
| `aria-live="polite"` or `role="status"` | Waits until the user is not busy | Price changes, "Added to cart", number of results |
| `aria-live="assertive"` or `role="alert"` | Interrupts at once | "Sold out", payment failed |

Live regions need three rules:

1. **The region must already be in the DOM, empty, before the message arrives.** A region that appears together with its text is often not read.
2. **Announce what matters, not every change.** Never make a viewer count live. Announce limits ("Only 10 left") and values that have stopped changing. For example, one more viewer is not news. "Sold out" is.
3. **Debounce (wait until changes stop).** During a flash tier, the price can change several times a second. Announce where it stops.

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

PulseStream keeps **one polite and one urgent region at the root of the app**. It offers an `announce()` function through context. So a page with many product cards does not create fifty regions that compete. The code is in the production section.

**A real-life worked example: one flash tier, one sentence.** `settleMs` (the wait time) is 1,500:

| Time | Price | `LivePrice` |
|---|---|---|
| 20:00:00.0 | ₹1,499 → ₹1,349 | Starts a 1.5 s timer |
| 20:00:00.6 | ₹1,349 → ₹1,299 | Cancels it and starts a new one |
| 20:00:02.1 | no change | Says "Price dropped to ₹1,299.00" once |

> **Boundary check:** a live region does not promise anything. A busy screen reader may drop the message, and nothing repeats it. "Sold out" must also be visible on the page. Regions never hold long text.

**Edge cases and exceptions:**

- **The same message twice** changes nothing, so nothing is spoken. The announcer changes the `key` of the `span` to make a new element.
- **A region inside a page that unmounts** loses its waiting message. This is another reason to put regions at the root.

> **Mini-challenge:** The price goes from ₹1,499 to ₹1,299. After 800 ms it goes back to ₹1,499. What is announced?

<details><summary>Answer</summary>

Nothing, and this is correct. The second change runs the cleanup, which cancels the timer. The new effect sees that the price equals `lastAnnounced` and stops. The price never stayed at a new value.

</details>

### 6. `useId` and label associations

**In plain English:** a label finds its input by an id. The id made on the server must match the one in the browser. `useId` makes sure of this.

**The everyday analogy:** coat tickets are numbered by your place in the line. Two counters that count the same line print the same number. `Math.random()` is like drawing a lottery number. Here, the line is the component tree. So a part that renders only on the server changes the number of everyone after it.

Every input needs a `label` linked with `htmlFor`. Errors are linked with `aria-describedby`. These ids must be **unique on the page and the same on server and client**, or hydration breaks.

"I use `Math.random()`, and it works on my laptop," says Rohan.

"It works on each side," says Karan. "But the server draws one number, and the browser draws another."

`useId` builds the id from the component's place in the tree, so both sides agree.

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

Call `useId` once in each component and add endings to it. Do not try to understand the value. **Never use it as a list key.** [Chapter 10](#react-forms) covers form errors and focus.

**Edge cases and exceptions:**

- **Two React roots on one page** can make the same id. Give each an `identifierPrefix` when you create or hydrate it.
- **The id format has changed between React versions.** Never read parts of it, and never put it in a CSS selector without escaping it.

### 7. Motion, contrast, zoom and target size

**In plain English:** the app must work for people who get dizzy, see faint text badly, zoom to 200% or tap on a moving bus.

**The everyday analogy:** road signs have strong colours, are big enough to read while driving and never flash for fun. But a sign has one size. Your page must work at every zoom level, in light and dark themes.

- **Reduced motion.** Respect `prefers-reduced-motion`. Tailwind's `motion-safe:` and `motion-reduce:` make this one word. This includes page animations from the stable `<ViewTransition>` in React 19.3.
- **Contrast** (difference between text and background). WCAG AA needs **4.5:1** for normal text, **3:1** for large text and **3:1** for UI parts such as borders and focus rings. Check every colour pair once, in the design system.
- **Zoom and reflow** (content moving to fit). Text must grow to 200% and fit a width of 320 CSS pixels. Use `rem` and never turn off pinch zoom.
- **Target size.** At least 24 by 24 CSS pixels. PulseStream uses 44 for touch.
- **Forced colours.** Windows high-contrast mode replaces your colours. Focus rings drawn with `box-shadow` disappear. Real `outline`s stay.
- **Focus not obscured.** A "Buy now" bar fixed to the screen can hide the focused field. Add `scroll-padding` equal to the height of the bar.

**A real-life worked example: the 400% test.** WCAG's reflow width of 320 CSS pixels is the same as a 1,280-pixel window at 400% zoom. Simran tries it. The price-and-Buy row has a fixed width of 360 pixels, so it scrolls sideways. With `rem` sizes and `flex-wrap`, it stacks in two lines.

> **Boundary check:** reduced motion means less movement, not no feedback. Keep short fades and remove parallax (layers moving at different speeds).

**Edge cases and exceptions:**

- **Hover states also need a contrast check.** `bg-accent/90` behind `text-accent-ink` can fail where the normal colours passed.
- **Video that plays by itself is motion.** Anything that moves by itself for more than five seconds needs a pause button (WCAG's "Pause, Stop, Hide"). So ClipKit previews get one.

### 8. Headless component libraries vs building your own

**In plain English:** you use someone else's tested keyboard, focus and screen reader code, and add your own styles.

**The everyday analogy:** a **headless** library gives you behaviour and ARIA with no styles. It is like getting the engine of a car, and you build the body. But a body that blocks the mirrors (no focus ring, faint text) makes the car unsafe, however good the engine is.

| Library | What it is | Notes |
|---|---|---|
| **React Aria** (Adobe) | Hooks (`useComboBox`) and React Aria Components | Very complete behaviour: the same for touch and mouse, right-to-left, dates for each locale |
| **Radix UI** primitives | Basic parts with no styles: Dialog, Popover, DropdownMenu, Select, Tabs and more | `asChild` renders your own element |
| **shadcn/ui** | Not a dependency: a command-line tool **copies component code** into your repo | Built on Radix primitives and Tailwind (check its docs for other bases); you own the code |
| Others | Ariakit, Headless UI, Base UI | Check each project's component list |

Why not build your own combobox? The APG (ARIA Authoring Practices Guide) list of behaviours is long. The hardest parts are not even on it:

- **IME composition** (input tools for languages such as Japanese: the user presses Enter to confirm a character, and this must not select an option);
- mobile screen readers that move by swiping;
- on-screen keyboards;
- right-to-left arrow keys;
- results that arrive later.

PulseStream decided this:

- The six-option **size picker** becomes **built-in radio inputs** that look like chips (no ARIA at all).
- PulseBoard's **"Invite a co-host"** search, with results from the server, uses **React Aria's ComboBox**.
- The design system wraps both, so product teams never touch ARIA.

**A real-life worked example: one decision for each control.** The 4-option language switcher stays a built-in `select`. The checkout modal is a wrapped built-in `dialog`. Only the co-host search needed a library.

> **Boundary check:** headless covers behaviour, not looks. Contrast, focus rings, target size and labels are still your job. It is also a dependency with its own releases. Keep keyboard tests for it in your own tests.

**Edge cases and exceptions:**

- **Copied shadcn/ui code does not get fixes from the original.** Write down which version you copied and compare again on a schedule.
- **`asChild` needs a child that passes on props and `ref`.** If it does not, the trigger silently loses its ARIA connections.

### 9. Anatomy of an accessible combobox

**In plain English:** a search box with suggestions. You keep typing in the box while the arrow keys move a highlight.

**The everyday analogy:** you keep talking to a hotel helper (focus stays in the input) while they point at a name on a board (`aria-activedescendant`). But on touch screens, screen reader users swipe straight to the board. So options must also work when touched.

A combobox is a text input with a popup list. The real DOM focus never leaves the input:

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
| ArrowDown / ArrowUp | Opens on the first / last option. When open, moves the highlight. |
| Alt + ArrowDown | Opens without moving the highlight |
| Enter | Selects the highlighted option and closes |
| Escape | Closes the list. If it is already closed, clears the input. |
| Typing | Filters the options and announces the number of results |

The production section has a full version built by hand, so you can see every connection. Then it shows the React Aria version that PulseBoard really uses.

**A real-life worked example: Priya adds a co-host.**

| She | `isOpen` | `activeIndex` | She hears |
|---|---|---|---|
| Tabs in | false | -1 | "Co-host, combo box, collapsed" |
| Types "tok" | true | -1 | "1 result" (via ICU) |
| ArrowDown | true | 0 | "tokyo.thrift, 1 of 1" |
| Enter | false | -1 | "tokyo.thrift"; the value is set |

> **Boundary check:** support for `aria-activedescendant` is not equal outside current desktop screen readers. That is why PulseBoard uses React Aria.

**Edge cases and exceptions:**

- **Enter with nothing highlighted** is not blocked, so inside a `form` it submits. Decide what you want.
- **Option ids follow the position in the filtered list.** So typing changes the numbers. That is why typing sets `activeIndex` back to -1.

### 10. Design systems: tokens, variants and one Button

**In plain English:** a design system is a shared kit that every team builds from (tokens, components, rules). Each decision is made only once.

**The everyday analogy:** a restaurant chain has one central kitchen. Each branch chooses its dishes, but not how to make the sauce. A new sauce reaches every branch tomorrow. A renamed prop reaches a team only when it upgrades.

"Does anybody really see the difference between three purples?" asks Rajesh.

"Maybe not," says Simran. "But today we repair every button three times."

A design system has layers. Each layer may use only the layers below it:

```mermaid
flowchart TB
  subgraph DS["packages/ui, owned by Simran's team"]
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

- **Primitive tokens** are raw values (`--pulse-600`) that components never use directly. **Semantic tokens** give a value a job (`--accent`, `--ink`, `--surface`). Dark mode and future brands change only this layer. For example, Simran changes `--accent` once, and every primary button follows.
- **Tailwind v4's `@theme`** turns semantic tokens into utility classes: `--color-accent` becomes `bg-accent` and `outline-accent`. They stay CSS variables while the app runs, so themes change without rendering React again.
- **Variants** (`primary`, `ghost`, `danger`) are in one typed list. You can write it by hand or use a helper such as `cva` (class-variance-authority). Product code chooses a variant name, never a colour.
- **Polymorphism** (one component, different elements). One Button renders a `button` for actions and an `a` for links. A discriminated union (a type that depends on `href`) controls this. [Chapter 2](#react-components) compares the generic `as` prop and the Radix-style `asChild`.
- **Documentation.** A catalogue such as Storybook (check its docs for the accessibility add-on) shows every variant and state. The same stories are used as test data for interaction tests and **visual regression** tests (comparing screenshots) ([Chapter 14](#react-testing)).
- **Versioning.** In the monorepo (one repository for many projects, [Chapter 17](#react-architecture)), `@pulse/ui` is a workspace package with semantic versions. A renamed prop is a **major** release with a codemod. Before that, one release shows deprecation warnings in development only. A tool such as Changesets keeps the change history.

**A real-life worked example: three Buttons become one** (illustrative counts).

- A codemod moves 412 `PrimaryButton` and 186 `Btn` uses to `Button`.
- The 57 `className="cta"` uses are changed by hand, because 9 of them are `div`s.
- Release 1 shows warnings in development. Release 2, a major one, deletes the old two.

> **Boundary check:** a design system is a product with owners, not a folder. If you centralise too early, every screen waits for Simran's team.

**Edge cases and exceptions:**

- **Two copies of `@pulse/ui` in one bundle** mean two contexts. The monorepo rule of one version for each package stops this.

> **Mini-challenge:** `<Button className="bg-danger">Cancel Drop</Button>` is red in development and purple in production. Why?

<details><summary>Answer</summary>

Both `bg-accent` (the primary variant) and `bg-danger` apply. CSS uses the rule that comes later in the **stylesheet**, not in the `class` attribute. Different builds can put the CSS in a different order. Use `variant="danger"`, or join classes with `tailwind-merge`.

</details>

### 11. Theming and dark mode with CSS variables

**In plain English:** dark mode gives new values to the same colour names. So you switch with one attribute and React does nothing.

**The everyday analogy:** in a theatre, workers change the colour filters on the lights. Nobody paints the set again. But if the server does not know the choice, the first screen is wrong.

"Does React draw the whole page again when I choose dark?" asks Rohan.

"It doesn't have to," says Karan. "One attribute changes, and the browser does the rest."

So do not re-render the tree through React context to change colours. Put **semantic tokens in CSS variables**:

- Each token is defined once with the CSS `light-dark()` function. It picks a value from the element's `color-scheme` (supported in current major browsers; check the browsers you support). `[data-theme="dark"]` forces `color-scheme: dark`. With no attribute, it follows the operating system.
- If the user chose a theme, there are two options. The server reads a cookie and sets `data-theme` on `html`, so the first screen is right (this makes the layout dynamic). Or a tiny blocking script in `head` sets it, with `suppressHydrationWarning` on `html`.
- `color-scheme` also changes the built-in scrollbars and form controls. Check contrast **in both themes**.

**A real-life worked example: the white flash.** Priya chose dark, but her operating system is set to light. The server sent no `data-theme`. So the page appeared light and then changed. Now the server reads her cookie and sends `data-theme="dark"`.

> **Boundary check:** `light-dark()` works only with colours. Images and drawings need their own switch. Also, reading the cookie makes the layout dynamic, so that HTML can no longer be cached as static.

### 12. Internationalisation: the moving parts

**In plain English:** no sentence, number, date or price is written into the code. So a new language is a new file, not a new program.

**The everyday analogy:** you change a recipe for another country. You change cups to grams, not only the words. An ICU message is a recipe card with labelled empty spaces. But here, the spaces are filled while the app runs, with no cook to think about it.

- **i18n** (internationalisation) makes the code *able* to speak many languages.
- **l10n** (localisation) is the actual translations and formats.
- Locales are written as BCP 47 tags (a standard code), such as `es-MX`, `ja-JP` and `hi-IN`.

**Never join sentences from pieces.** Word order, plurals and grammatical gender differ between languages. For example, the cart badge said "1 items". English needs two forms there, and Japanese needs only one. Use **ICU MessageFormat**. FormatJS supports it, and i18next supports it through a plugin:

```
{count, plural, =0 {Your cart is empty} one {# item in your cart} other {# items in your cart}}
{direction, select, down {Price dropped to {price}} up {Price went up to {price}} other {Price is now {price}}}
```

- `plural` picks a part by the language's **plural category** (from Unicode CLDR data, a shared database of language rules). `#` is the formatted number. `=0` matches an exact value and is checked before categories.
- `select` picks a part by a word (direction, gender, status).
- `other` is always required and is the fallback.

Languages do not share the same plural rules:

| Language | Categories (CLDR) | Surprise |
|---|---|---|
| English | one, other | "0 items" uses `other` |
| Spanish | one, other, and `many` for some very large round numbers in recent CLDR | If the `many` part is missing, `other` is used |
| Japanese | other only | No grammatical plural at all |
| Hindi | one, other | `one` covers **both 0 and 1** |

So a plural message chooses its part in a fixed order:

```mermaid
flowchart TB
  n["A count and the locale"] --> ex{"An exact branch<br/>such as =0 matches?"}
  ex -->|"yes"| use1["Use the exact branch"]
  ex -->|"no"| cat["Intl.PluralRules picks the<br/>CLDR category for the locale"]
  cat --> has{"The message has a branch<br/>for that category?"}
  has -->|"yes"| use2["Use it, with the count<br/>formatted in place"]
  has -->|"no"| oth["Fall back to other"]
```

> **Try this yourself:** In a browser console, run `new Intl.PluralRules("hi").select(0)`, then `new Intl.PluralRules("en").select(0)`. Then try `new Intl.NumberFormat("hi-IN", { style: "currency", currency: "INR" }).format(12345678)` and look at how the digits are grouped.

**The `Intl` APIs** are built into every modern browser and into Node.js:

| API | Example | Watch for |
|---|---|---|
| `Intl.NumberFormat` | `₹1,23,45,678.00` in `hi-IN`, `￥1,299` in `ja-JP` | Lakh and crore grouping (Indian style); the yen has no minor units (no small coins like paise) |
| `Intl.DateTimeFormat` | A Drop start time in the viewer's time zone | Always pass `timeZone` on the server |
| `Intl.RelativeTimeFormat` | "in 3 hours", "明日" | In Hindi, "कल" means both "yesterday" and "tomorrow" |
| `Intl.ListFormat` | "Priya, Raju and 3 others" | Words like "and" differ by language |
| `Intl.Segmenter` | Cutting Japanese text short between words | Japanese has no spaces between words |

> **Aha!** **The currency comes from the data. The format comes from the viewer.** A creator in Madrid sets a Drop price in euros. Raju in Pune sees euros, written the `en-IN` way.

**Hydration.** The server formats a date with its own default locale and time zone. The browser then formats it again. The text differs, and you get a hydration error. Always pass `locale` and `timeZone`.

**A real-life worked example: one price, three viewers.** A hoodie is stored as `{ amountMinor: 129900, currency: "INR" }`:

| Locale | Shown |
|---|---|
| `en-IN` (Raju) | ₹1,299.00 |
| `es-ES` (Madrid) | 1299,00 INR (comma for decimals, currency code, no grouping for four digits) |
| `ja-JP` | ₹1,299.00 |

A yen price `{ amountMinor: 1299, currency: "JPY" }` shows ￥1,299, not ￥12.99. This is because JPY has no minor digits. Check these in your own console.

> **Boundary check:** `Intl` output can change over time. A 2023 CLDR update put a narrow no-break space before "AM" in English times. It broke tests that compared exact text. Never compare formatted text across different environments. A server and browser with different ICU data can give different results even with `locale` and `timeZone` set.

**Edge cases and exceptions:**

- **A locale you do not ship:** `es-MX` uses the `es` messages but keeps the region for formatting.
- **A key missing in one language** only gives a warning while the app runs. Make CI fail on it.

**Language in the URL in Next.js.** The App Router has no built-in i18n routing. So the usual design is:

```mermaid
flowchart LR
  K["Raju opens pulsestream.com/drops/42"] --> PX["proxy.ts<br/>cookie, then Accept-Language"]
  PX -->|"redirect"| U["pulsestream.com/hi/drops/42"]
  U --> LL["locale layout<br/>html lang=hi"]
  LL --> MS["Load hi messages<br/>on the server"]
  MS --> SC["Server Components<br/>format with createIntl"]
  MS --> CC["Client Components get<br/>only the keys they need"]
```

- `app/[locale]/` is a dynamic segment (a changing part of the URL). `generateStaticParams` prerenders each locale.
- `proxy.ts` (it replaced `middleware.ts` in Next.js 16) redirects URLs with no language. It uses a `NEXT_LOCALE` cookie, then the `Accept-Language` header.
- The layout sets `lang` and `dir` (writing direction). The metadata API's `alternates.languages` publishes `hreflang` links (they tell search engines about other language versions). Libraries such as next-intl package this pattern.

**Loading messages for each locale.** Each locale is a JSON file loaded with a dynamic `import()`. So the bundler splits them, and Raju never downloads Japanese. Server Components render most texts on the server. Client Components get only the groups of texts they use.

**Longer text.** Spanish screen text is often 20–30% longer than English. Never give text a fixed width. Let buttons break onto two lines.

**Fonts and letters.**

- **Hindi (Devanagari)** has vowel marks above and below letters, and a line joining letters at the top. It needs taller lines. Extra space between letters breaks it.
- **Japanese** fonts have thousands of characters. Load only parts of them with `unicode-range` (CJK fonts, for Chinese, Japanese and Korean, in `next/font` usually need `preload: false`; check its docs). Set `lang="ja"`, so the browser shows Japanese shapes for characters shared with Chinese.

**Getting ready for right-to-left (RTL).** No launch language is right-to-left, but Urdu and Arabic are planned:

- Set `dir` on `html` from the locale and use **CSS logical properties** (`margin-inline-start`, which follows the writing direction). Tailwind's `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*` and `end-*` use them. Use `rtl:` variants for special cases.
- Mirror icons that show direction, but not logos or media buttons.
- Mark text written by users, such as chat messages and bios, with `dir="auto"`. Wrap usernames in `bdi`.

### 13. Testing accessibility

**In plain English:** tools find mechanical faults (a missing label). Only people find faults that need judgement (is this message useful?).

**The everyday analogy:** a car safety check: a machine checks the brakes, and a person drives around the street. But your page changes every day, so the machine runs on every pull request.

Automatic tools find only some of the real problems. So PulseStream tests in layers:

| Layer | Tool | Catches |
|---|---|---|
| Lint | `eslint-plugin-jsx-a11y` | Missing `alt`, click handlers on elements that are not interactive |
| Component tests | Testing Library **role queries** | If a test cannot find it by role and name, a screen reader cannot either |
| Component tests | axe-core in Vitest | Missing names, broken ARIA links (no contrast check: jsdom, a fake browser, has no layout) |
| Page tests | Playwright with `@axe-core/playwright` | Real rendering, contrast and focus |
| By hand | Keyboard only; NVDA, VoiceOver and TalkBack; 200% zoom | Judgement: "is this message useful?" |

Simran has one rule: **every new component comes with a keyboard test, and every release gets a screen reader check on the top five user paths.** [Chapter 14](#react-testing) adds this to CI.

**A real-life worked example: the audit's top four, by layer.**

- The `div` dropdown: lint and role queries catch it.
- Focus sent to `body`: a Playwright keyboard test.
- `outline: none`: a screenshot test of a focused element, or a check by hand. axe does not judge if focus is visible.
- The silent price change: only the check by hand with a screen reader.

> **Boundary check:** zero axe errors means "no rule that a tool can detect is broken". It does not mean "accessible". Two of the four worst problems were invisible to every tool.

**Edge cases and exceptions:**

- **`data-testid` queries pass even for elements with no name.** Use role queries.
- **Tools may skip PayFlex's payment iframe** (a page inside a page). Cover it in Playwright.

> **Mini-challenge:** Raju's cart is empty. The Hindi message is `{count, plural, one {आपके कार्ट में # आइटम है} other {आपके कार्ट में # आइटम हैं}}`, with no `=0` part. Which part is used, and what does Raju see?

<details><summary>Answer</summary>

The `one` part, because Hindi's CLDR `one` category covers both 0 and 1. Raju sees the sentence for one item with "0" in it, which reads strangely. Add an `=0` part ("आपका कार्ट खाली है"). Exact matches are checked before categories.

</details>

## Trade-offs and anti-patterns

The cheapest control is the one that you do not build. So read the first table from the top.

### Native element vs custom widget vs headless library

"I'd like to build our own menu," says Rohan. "How long can that take?"

"Read the last row, the last cell," says Simran.

| Option | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Native HTML | The browser does the behaviour | Almost always first | Rich options (pictures, server search) | Free, reliable, fast | Little `select` styling |
| React Aria | Deep, tested behaviour | Complex controls, many locales | Two simple controls | Best i18n and input handling | Bigger API; you write all styles |
| Radix primitives | Building parts with no styles | Dialogs, menus, popovers, tabs | Controls it does not have | Simple API, `asChild` | Fewer controls that know the locale |
| shadcn/ui | Code you copy in | Starting fast | You cannot look after copied code | You own everything | Upgrades by hand; copies move apart from the original |
| Build your own | Full control | Truly new controls | Comboboxes, date pickers, menus | No dependency | Months of special cases |

### Design-system choices

| Choice | Options | Pick when |
|---|---|---|
| Where tokens live | Tailwind `@theme` + CSS variables; CSS-in-JS theme objects | Always CSS variables. CSS-in-JS that runs in the browser has costs with Server Components ([Chapter 2](#react-components)). |
| Variants | Typed maps; `cva` | Maps for a few components. A helper when many variants combine. |
| Classes that conflict | `tailwind-merge`, or `className` for layout only | Merge if users of the component often change styles |
| Polymorphism | Discriminated union on `href`; generic `as`; `asChild` slot | A union for button-or-link. `asChild` when wrapping router `Link` components. |

With `cva`, the same list becomes `cva(base, { variants, defaultVariants })`. `VariantProps<typeof buttonVariants>` creates the prop types (check its docs).

### i18n libraries

| | FormatJS / react-intl | i18next / react-i18next |
|---|---|---|
| Message format | ICU MessageFormat built in | Its own JSON format with `_one` / `_other` plural keys; ICU through a plugin |
| Loading | You load messages. A command-line tool collects and compiles them. | Plugins: loading from a server, finding the language, namespaces (groups), lazy loading |
| Server Components | `createIntl` from `@formatjs/intl` needs no React context | One instance per request. Check the docs for App Router patterns. |
| Choose when | Translators work in ICU; you want strict `Intl` formatting | You need namespaces and lazy loading in a large app, or already use i18next |

PulseStream Web chose **FormatJS**. The translation company works in ICU, and `createIntl` fits Server Components. PulseBoard kept its i18next setup, with ICU texts through the plugin.

"Two libraries?" asks Meera. "Is that on purpose?"

"Yes," says Karan. "The translators see the same kind of text in both. Only the code around it is different."

> **Legacy vs modern:** Old design systems wrapped every component in `forwardRef`. In React 19, `ref` is a normal prop, so the Button below just passes it on. `defaultProps` no longer works on function components; use default values in the parameters. Wrapper functions like `injectIntl` and `withTranslation()` became hooks (`useIntl`, `useTranslation`). Focus logic in a class component's `componentDidUpdate` became a ref and an effect.

**Other frameworks.** The Angular track's CDK (component kit) has `FocusTrap`, `LiveAnnouncer` and classes for keyboard focus movement. Angular's built-in i18n builds one bundle for each locale. Vue apps usually use vue-i18n.

### Common mistakes

- `role="button"` on a `div` with no key handling; a positive `tabIndex`; `outline: none`.
- Placeholder text as the only label; `aria-hidden="true"` on something that can take focus.
- A live region that appears together with its first message, or a viewer count made `assertive`.
- Texts joined from pieces, prices made with `toFixed(2)`, or the currency guessed from the locale.
- `toLocaleString()` with no locale and time zone in code that runs on server and client.
- Fixed-width buttons that cut off "Comprar ahora", and `margin-left` everywhere, so RTL needs a full rewrite.

> **How to choose:** Use a built-in element if one exists. If not, use a headless library's control with your tokens. Build your own only after reading the APG pattern, with keyboard, screen reader and IME tests. Put every colour in tokens and every text in ICU. Format every number, date and price with `Intl`.

> **Mini-challenge:** Mohan wants creators to schedule a Drop for "Friday 20:00". Should you use the built-in `datetime-local`, React Aria's date picker, or build your own? And what is hard in every case?

<details><summary>Answer</summary>

Choose React Aria. It knows the locale, works with the keyboard and handles time zones. Building it yourself means months of special cases. The hard part is the time zone. Store the exact moment plus the creator's time zone. Format it for each viewer with `Intl.DateTimeFormat`.

</details>

## The production code

Three Buttons went into these seven weeks, and one came out. Follow one colour on its way from a token to that button.

> [!TIP]
> Do not build a sentence by joining translated pieces. Word order differs between languages, so translate whole messages.

This is the part of the monorepo that came out of the seven weeks: React 19.3, Next.js 16.4.x (latest patch), Tailwind CSS v4 and strict TypeScript. We use simple functions with typed props. No `React.FC`, which adds nothing that typed props do not already give.

This shows how one colour moves from `tokens.css` to the Button, and why changing themes needs no React re-render:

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

The hand-built combobox keeps two pieces of state, `isOpen` and `activeIndex`. Together they make this small state machine (a set of states and moves between them). The keyboard test further down walks through it:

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

Server Components do not use React context. `apps/web/src/i18n/server.ts` wraps `createIntl` (from `@formatjs/intl`) in React's `cache()`. So each request gets one formatter for each locale.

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

The `proxy.ts` redirect is about twenty lines. If the first part of the path passes `isLocale`, continue. If not, redirect to the locale from the cookie or from `Accept-Language`. Copy the shape from the Next.js internationalization guide.

**packages/ui/src/combobox.test.tsx** (the keyboard test and the axe test; [Chapter 14](#react-testing) covers the setup)

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Combobox, type ComboboxOption } from "./combobox";

const creators: ComboboxOption[] = [
  { id: "c1", label: "Priya" },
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
    expect(screen.getByRole("option", { name: "Priya", selected: true })).toBeInTheDocument();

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

> **Watch out!** The test setup says "1 results" on purpose: the component does not handle grammar. In the app, `resultsText` is an ICU plural message.

### Production guardrails

"Nine boxes," says Mohan. "Which one will always need a person?"

"The last one," says Simran. "Somebody has to listen."

- [ ] No `onClick` on a `div` (lint rule). Every interactive element has a `:focus-visible` style.
- [ ] Modals give focus back to the button that opened them. Page changes move focus to the `h1` and update the title.
- [ ] One polite and one urgent live region at the root. Counters are never live. Messages are debounced.
- [ ] Every input has a `label`. Errors are linked with `useId` and `aria-describedby`.
- [ ] Colours come only from semantic tokens, with contrast checked in both themes. Touch targets are 44 px.
- [ ] One Button, TextField and Combobox in `@pulse/ui`, each with stories and keyboard, axe and screenshot tests.
- [ ] No texts written into the code (lint rule). ICU plurals. Money as `{ amountMinor, currency }` formatted with `Intl`. Dates pass `timeZone`.
- [ ] Correct `lang` and `dir`; `dir="auto"` on text from users; logical CSS properties.
- [ ] Pseudo-localisation in CI, and a screen reader check on the top five user paths before each release.

## War stories

In all three stories, somebody wanted to help. Look at what the customer heard or typed, not at what the team meant.

> **Production war story: the overlay that fixed nothing.** This happens in many companies. A company adds a one-line accessibility overlay and announces that it now follows the rules. Complaints keep coming, because an overlay cannot add keyboard support to a `div` dropdown. The fix is always the same plain work: semantic HTML, labels and focus, tested with real screen readers and similar tools.

> **Production war story: the viewer count that would not stop talking.** During a Drop practice run, an engineer meant well. They put the live viewer count inside `aria-live="assertive"` "so blind viewers know it is popular". A screen reader tester heard "twelve thousand four hundred and one … four hundred and nine …" every second. The tester never reached the Buy button. The fix: counters are never live. Limits ("Only 10 left") are polite. "Sold out" is urgent, and said once.

> **Production war story: Enter means "convert", not "choose".** PulseBoard's first hand-built co-host search selected the highlighted option on Enter. Japanese creators press Enter to confirm a change from kana to kanji (two Japanese writing systems). So every search picked a random suggestion at once. Spanish and Hindi testers never saw this. The fix was one line (`if (event.nativeEvent.isComposing) return;`). Then the team moved to React Aria, which had handled this all along.

## Interview corner

"Our checker finds zero errors," says the interviewer. "So the page is accessible?"

"No rule that a tool can check is broken," you say. "Now I'd unplug the mouse."

Answer the next questions with a short example, too.

**Q: What is the first rule of ARIA, and what does it mean in a React codebase?**
If a built-in element has the meaning and behaviour you need, use it. ARIA changes what screen readers say. It never changes how the element behaves. So `role="button"` still needs focus and key handling. In React, use `button` for actions, `a` for links, and headless libraries for complex controls. More in [Tier 1](#react-interview-tier1).

**Q: How do you make a live-updating price accessible without spamming screen readers?**
Put one polite region, empty, at the root of the app, behind an `announce()` function. Wait until the price stops changing. Announce only changes that matter and never read counters. Keep the urgent region for events like "Sold out". More in [Tier 2](#react-interview-tier2).

**Q: Seven teams have three Button styles. How do you build the design system?**
- Semantic tokens as CSS variables.
- Headless behaviour below.
- One typed component for each idea, with variants and not many true/false props.
- Stories used as tests.
- Semantic versions with codemods.
- Lint rules that block raw colours.

More in [Tier 3](#react-interview-tier3).

**Q: Why can you not just join translated pieces of text?**
Word order, plural categories and gender rules differ between languages. Japanese has no grammatical plural, and Hindi's `one` includes zero. Use ICU messages with `plural` and `select`. Format numbers, money and dates with `Intl`. Try the live exercise in [Live coding](#react-interview-practical).

## Check your understanding

1. What does ARIA change about an element, and what does it never change?

<details><summary>Answer</summary>

ARIA changes the meaning (role, name, state). It never changes behaviour. Focus, key handling and working in forms come from a built-in element or from your code.

</details>

2. A live region appears together with its first message. What will probably happen?

<details><summary>Answer</summary>

Nothing is said. Screen readers announce changes only in regions they were already watching. Put the empty region on the page first.

</details>

3. Raju's Hindi cart count is 0. The message has only `one` and `other`. Which part is used?

<details><summary>Answer</summary>

`one`, which in Hindi covers 0 and 1. Add `=0`, which is checked before the categories.

</details>

4. Why use `useId` and not `Math.random()`?

<details><summary>Answer</summary>

Ids must be the same on server and client. `useId` builds them from the position in the tree. Random values do not match.

</details>

5. Which is better: a `ThemeContext` that passes colours, or CSS variable tokens with `data-theme` on `html`?

<details><summary>Answer</summary>

The tokens: React does not re-render, and built-in controls follow `color-scheme`.

</details>

6. axe reports zero errors. Name two audit problems it could not have found.

<details><summary>Answer</summary>

The silent price change and the invisible focus ring. Both need a person, or a screenshot test of the focused element.

</details>

## Key takeaways

1. **Built-in HTML first.** ARIA changes meaning, never behaviour.
2. **You must manage focus:** visible rings, modals that give focus back, and focus moved on page changes.
3. **Live regions must exist before they speak.** Announce what matters, wait for values to settle, never counters.
4. **Headless libraries for complex controls.** Hand-built ones fail on IME, mobile screen readers and right-to-left.
5. **Tokens control everything:** semantic CSS variables through Tailwind v4 `@theme`, one Button, variants not true/false props.
6. **ICU messages and `Intl`**, never joined pieces. The currency comes from the data and the format from the viewer.
7. **Test in layers:** role queries, axe, and real screen readers used by people.

## Next steps

- [Chapter 14 · Testing strategy](#react-testing)
- [Chapter 17 · Architecture at scale and migrations](#react-architecture)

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
