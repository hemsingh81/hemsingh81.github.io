---
title: Chapter 2 · Components, props, composition and styling
track: React
date: 2026-12-01
summary: How PulseStream went from 14 copies of Card, a 23-boolean ProductCard and a Drop timer that turned red on every page to typed, composable components — props, slots, compound components, render props vs hooks, polymorphic components, controlled APIs, and Tailwind CSS v4 vs CSS Modules vs CSS-in-JS.
---

## In short

A component is a function from props to UI. The hard part isn't writing one; it's designing its **API** so that it stays small while the product grows. This chapter replaces boolean flags with **typed variants**, "show this?" flags with **slots** and `children`, and one giant component with **compound components** that share state through Context. Then it fixes the other leak: **CSS** that escapes its component. You'll compare global CSS, CSS Modules, Tailwind CSS v4 and CSS-in-JS, and leave with a decision table.

## The crisis

**Month 2. Monday, 10:00.**

Avni Chaturvedi joined two weeks ago as product designer; she'll go on to lead the design system. Her first fortnight went on a UI inventory, and now she pins it to the wall: **14 card components** (`Card`, `CardV2`, `ProductTile`, `DropCard`, `MiniCard`, `CreatorCard` and eight more), using **9 border radii, 6 shadows and 4 slightly different purples**.

Then she opens `ProductCard.tsx`, the busiest of them:

```tsx
// ProductCard.tsx, month 2 (abridged; the real file is 640 lines)
type ProductCardProps = {
  product: Product;
  isCompact?: boolean;     showBadge?: boolean;     hasTimer?: boolean;
  isDrop?: boolean;        isSoldOut?: boolean;     showPrice?: boolean;
  showOldPrice?: boolean;  isOnSale?: boolean;      showRating?: boolean;
  showCreator?: boolean;   showAvatar?: boolean;    isHorizontal?: boolean;
  isFeatured?: boolean;    showWishlist?: boolean;  hasQuickBuy?: boolean;
  isLoading?: boolean;     showStock?: boolean;     isLowStock?: boolean;
  isPreorder?: boolean;    hideImage?: boolean;     isDarkCard?: boolean;
  showShipping?: boolean;  isClickable?: boolean;
};
```

> **Avni:** "How many different cards can this draw?"
>
> **Tejas Iyengar (senior React developer):** "Twenty-three booleans. Two to the 23rd: **8,388,608**."
>
> **Avni:** "And how many did I design?"
>
> **Tejas:** "Six."

**11:30.** Ishaan Kapoor (CEO) wants a "Mega Drop card" for Anushka Rathore's headphones Drop (countdown, "Hot" badge, creator avatar, stock bar) on the home feed, her profile, search and the checkout upsell. By Friday.

Tejas types `isMegaDrop?: boolean;`, then `showStockBar?: boolean;`. Twenty-five. Avni says nothing, loudly.

**Tuesday, 16:20.** On the search page, a sold-out jacket shows a **Quick buy** button: the page passes `isSoldOut` *and* `hasQuickBuy`, and nobody ever decided what that combination means. In an hour, 41 viewers tap it, and Sid's checkout API rejects every one with `409 Conflict`.

**Wednesday, 21:00.** Anushka's headphones Drop page opens for pre-registration. The countdown says **2d 04h 13m**. On some phones it's **bright red and bold**, the style reserved for the final 60 seconds.

**21:20.** Kunal, in Pune, sees red and assumes the Drop is closing. So do hundreds of others: **212 support tickets** in two hours. QA can't reproduce it; every fresh page load shows a calm grey timer.

**23:40.** Tejas compares the `<head>` on a "red" phone and a "grey" one. The red phones have one extra `<style>` tag, from the **checkout** route, where someone styled the payment-session countdown weeks ago:

```css
/* checkout.css: imported by the lazy-loaded checkout route */
.timer {
  color: #d92d20;
  font-weight: 700;
}
```

The Drop page also uses `.timer`. In a single-page app, a lazy route's CSS is injected on first visit and **never removed**, so anyone who had visited checkout once got a red Drop timer. QA always started from a fresh tab.

**Thursday, 10:00. The post-mortem.**

> **Ira Deshpande (CTO):** "A sold-out Quick buy button and a red timer. Different bugs?"
>
> **You:** "Same root cause: our components have no boundaries. Their *props* leak into a soup of flags nobody can reason about, and their *styles* leak across the whole app. We fix the API with composition and typed variants, and we fix the CSS with scoping and tokens."
>
> **Avni:** "I want six cards built from one set of parts, styled from one set of tokens."
>
> **Ishaan:** "And the Mega Drop card by Friday?"
>
> **Tejas:** "Friday. Built from parts, not from a twenty-fourth boolean."

> **Aha!** A boolean prop is a fork in your component's code. Twenty-three of them is 8 million paths through one file, and you've tested maybe twenty. Every refactor in this chapter is about **cutting paths that should never exist**.

## How it works in plain English

### 1. Components are functions of props

A **component** is a JavaScript function that returns JSX. **Props** (short for properties) are the single object React passes as its first argument. That's it:

```tsx
export function PriceTag({ amount, currency }: { amount: number; currency: string }) {
  return <span>{new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount)}</span>;
}

// <PriceTag amount={2499} currency="INR" /> calls PriceTag({ amount: 2499, currency: 'INR' })
```

Three rules shape everything else:

1. **Props are read-only.** A component never changes its own props. To change something, the parent passes new props, or the component keeps its own state ([Chapter 3](#react-state)).
2. **Data flows one way: down.** Parents pass data to children. Children talk back by calling functions they were given, such as `onBuy(dropId)`.
3. **`children` is just a prop.** Whatever you put between the tags arrives as `props.children`. That one fact powers most of composition.

Think of a component as a **vending machine**. Props are the buttons you press. The same buttons always give the same snack. The machine never rewires its own buttons. And a good machine has a few clearly labelled buttons, not 23 unlabelled switches on the back panel.

### 2. Typing props strictly with TypeScript

TypeScript turns your props into a **contract** that the editor checks on every use.

#### `type` or `interface`?

| | `type` | `interface` |
|---|---|---|
| Unions (variants) | Yes | No |
| Extending | With `&` | With `extends` |
| Declaration merging | No | Yes (rarely wanted for props) |

Both work. PulseStream uses **`type`** for props, because the best props types are unions, which an `interface` can't be. Pick one convention and stick to it.

#### Required, optional and defaults

```tsx
type AvatarProps = {
  src: string;                    // required: forget it and TypeScript errors
  alt: string;                    // required: accessibility isn't optional
  size?: 'sm' | 'md' | 'lg';      // optional, with a small set of allowed values
};

export function Avatar({ src, alt, size = 'md' }: AvatarProps) {  // default as a parameter default
  return <img src={src} alt={alt} className={`avatar avatar-${size}`} />;
}
```

Make a prop **required** unless there's a sensible default; every optional prop is one a caller can forget.

> **Legacy vs modern:** `Avatar.defaultProps = { size: 'md' }` and `Avatar.propTypes = {...}` were the old way. React 19 **removed** both for function components. Use parameter defaults and TypeScript.

#### `children: ReactNode`

`ReactNode` is "anything React can render": elements, strings, numbers, arrays of those, `null`, `undefined` and booleans (which render nothing).

```tsx
import type { ReactElement, ReactNode } from 'react';

type PanelProps = {
  heading: ReactNode;          // any renderable thing: text, an icon plus text, a component
  icon?: ReactElement;         // must be exactly one element (rarely needed)
  children: ReactNode;
};
```

Use `ReactNode` almost always; `ReactElement` only when you truly need exactly one element.

#### Extending native element props

A wrapper should accept everything the native element accepts (`type`, `disabled`, `aria-*`, `onClick`) without retyping it:

```tsx
import type { ComponentProps } from 'react';

type IconButtonProps = ComponentProps<'button'> & {
  label: string; // our own prop: required, used for aria-label
};

export function IconButton({ label, children, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} {...rest}>
      {children}
    </button>
  );
}
```

- **`ComponentProps<'button'>`** includes **`ref`**. In React 19, `ref` is a normal prop for function components, so spreading `{...rest}` passes it through with no `forwardRef` ([Chapter 4](#react-refs)).
- **`ComponentPropsWithoutRef<'button'>`** is the same minus `ref`, for when you put the ref elsewhere or don't accept one.
- **`Omit<ComponentProps<'article'>, 'title'>`** removes a native prop you redefine. HTML's `title` is a string tooltip; if `Card` uses `title` as a `ReactNode` slot, omit the native one or the types clash.

#### Discriminated unions for variants

A **discriminated union** is a union of object types that share one literal field (the *discriminant*), such as `variant`. TypeScript narrows the type when you check that field:

```tsx
type ProductCardProps =
  | { variant: 'standard'; product: Product; onAddToCart: (productId: string) => void }
  | { variant: 'drop'; product: Product; drop: DropSummary; onBuy: (dropId: string) => void };

function Example(props: ProductCardProps) {
  if (props.variant === 'drop') {
    props.drop;        // OK: TypeScript knows this is the 'drop' shape
  } else {
    props.onAddToCart; // OK: the 'standard' shape
  }
}
```

Now `<ProductCard variant="drop" product={p} />` is a **compile error**: a Drop card without a `drop` and `onBuy` can't exist. That's how you delete the sold-out Quick buy bug *before* it's written.

How TypeScript checks a call site against the union:

```mermaid
flowchart TB
  site["A ProductCard call site"] --> v{"Which variant?"}
  v -->|"standard"| s["Needs product<br/>and onAddToCart"]
  v -->|"drop"| d["Needs product,<br/>drop and onBuy"]
  s --> ok["Compiles<br/>props narrowed inside the component"]
  d --> ok
  v -->|"drop, missing drop or onBuy"| bad["Compile error<br/>this card cannot exist"]
```

#### Why not `React.FC`?

You'll see `const Card: React.FC<CardProps> = (props) => ...` in older code. PulseStream doesn't use it:

1. **It adds nothing.** Typing the props parameter gives the same checking, and the return type is inferred.
2. **It fights generics.** A generic `Select` of any item type is natural as a function declaration and awkward with `React.FC`.
3. **History.** Before the React 18 types, `React.FC` silently added `children` to every component. That's fixed, but plain functions stayed simpler.

It isn't *wrong*, just noise. Write `export function Card(props: CardProps)`.

### 3. Why 23 booleans break

The **boolean trap** has three costs.

**Impossible states become possible.** `isSoldOut` and `hasQuickBuy` together mean nothing, yet the types allow it, so someone eventually passes both. `isCompact` and `isFeatured` fight over the image size. `isLoading` and `isSoldOut`: which wins?

**The combinations explode.** Each boolean doubles the number of possible cards. Nobody can test 8 million cards, so nobody does.

**The component knows too much.** `ProductCard` knows about timers, wishlists, shipping, ratings, creators and stock bars. Every new surface adds another flag, and every flag adds an `if` somewhere in 640 lines.

The fix uses four moves:

| Boolean soup | Replace with | Example |
|---|---|---|
| Mutually exclusive flags (`isDrop`, `isPreorder`, `isCompact`) | **One variant union** | `variant: 'standard' or 'drop' or 'upsell'` |
| "Show this?" flags (`showBadge`, `showCreator`, `showRating`) | **Slots**: pass the element, or don't | `badge={<HotBadge />}` |
| Facts about the data (`isSoldOut`, `isOnSale`, `isLowStock`) | **Derive them** from the data | `product.stockLeft === 0` |
| Layout flags (`isHorizontal`, `isCompact`) | **One small enum** | `layout: 'grid' or 'list'` |

After the refactor, the props are `variant`, `product`, `layout`, `badge` and the variant's own callback and data. The impossible combinations no longer compile.

```mermaid
flowchart TB
  PC["ProductCard<br/>variant, product, layout, badge"] --> C["Card<br/>layout and slots"]
  C --> M["media slot<br/>image plus badge"]
  C --> T["title and eyebrow slots"]
  C --> B["children<br/>creator byline, stock"]
  C --> F["footer slot<br/>price and action"]
  subgraph DropParts["Only for the drop variant"]
    DR["Drop.Root<br/>shares drop, status, time left"]
    DT["Drop.Timer"]
    DS["Drop.Stock"]
    DB["Drop.BuyButton"]
  end
  DR -.->|"context"| DT
  DR -.->|"context"| DS
  DR -.->|"context"| DB
```

### 4. Composition with `children` and slots

**Composition** means building a component by plugging other components into it, instead of configuring it with flags. You've used it in HTML for years: a `select` contains `option` elements; it doesn't take a `showOption3` attribute.

**`children`** is the default slot:

```tsx
<Card title="Denim jacket, signed">
  <CreatorByline creator={anushka} />
  <StockBar left={37} total={500} />
</Card>
```

`Card` doesn't know what a creator or a stock bar is. It just puts `children` in its body. The caller decides.

**Named slots** are props that take elements, for when a component has *several* places to fill:

```tsx
<Card
  media={<ProductImage product={jacket} />}
  eyebrow={<HotBadge />}
  title={jacket.title}
  footer={<BuyRow price={jacket.price} />}
>
  <CreatorByline creator={anushka} />
</Card>
```

No badge? Don't pass `eyebrow`. No more `showBadge`. The card's API says *where* things go; the caller says *what* goes there.

> **Aha!** A slot moves a decision from inside the component (an `if` on a flag) to the call site (pass an element or don't). Each slot removes at least one boolean and its `if`, and the caller's code reads like the UI it produces.

> **Watch out!** Don't reach into `children` with `React.Children.map` and `cloneElement` to inject props. react.dev lists both as legacy APIs: the code is fragile (it breaks when someone wraps a child in a fragment or another component) and hard to type. Use named slots, or compound components with Context (next section).

### 5. Compound components with Context

Some components are a **family** of parts that share state, like a `select` and its `option`s. A Drop card is one: the timer, stock bar and Buy button all need the Drop, its status (scheduled, live, sold out, ended) and the time left. Passing those to each part is repetitive; one `DropCard` with flags is the 23-boolean trap again. **Compound components** split the difference:

```tsx
<Drop.Root drop={headphonesDrop}>
  <Drop.Timer />
  <Drop.Stock />
  <Drop.BuyButton onBuy={startCheckout} />
</Drop.Root>
```

`Drop.Root` computes the shared state once and puts it in a **Context**; each part reads what it needs; the caller decides which parts appear, in what order and layout.

1. `createContext` creates a channel whose default, `null`, means "not inside a Root".
2. `Drop.Root` renders `<DropContext value={...}>` around its children. Since React 19 the context itself is the provider (`DropContext.Provider` still works).
3. Each part calls `use(DropContext)` (React 19) or `useContext(DropContext)` to read the nearest provider.
4. A small `useDrop()` helper **throws a clear error** outside a Root, instead of a vague null crash later.

```mermaid
flowchart LR
  R["Drop.Root<br/>drop, status, time left"] -.->|"context"| T["Drop.Timer<br/>reads status and time"]
  R -.->|"context"| S["Drop.Stock<br/>reads stock"]
  R -.->|"context"| B["Drop.BuyButton<br/>reads status, calls onBuy"]
  P["Caller"] -->|"chooses parts, order, layout"| R
```

Trade-offs worth knowing:

- **Implicit coupling.** A part only works inside its Root. The error message in `useDrop()` makes that obvious at development time, but it's still a rule the types can't enforce.
- **Re-renders.** Every part that reads the context re-renders when its value changes. Here that's once a second for the timer, which is fine. For hot data in big trees, it isn't ([Chapter 7](#react-context-state)).
- **Server Components.** Context only works in Client Components. And if the parts are properties of one exported object (`Drop.Timer`), a Server Component can't "dot into" that client module's export; React reports an error. Export each part by name too (`DropTimer`) so server code can import it directly ([Chapter 12](#react-server-components)).

> **Legacy vs modern:** Older compound components used `React.Children.map` plus `cloneElement` to pass state to direct children, so a `div` wrapper around a part broke it. Context reaches any depth, so wrappers and layouts are fine.

### 6. Render props vs custom hooks

Both share **logic** between components. A **render prop** is a prop (often `children`) that's a *function returning JSX*. The component calls it with some data:

```tsx
// Render prop: the component owns the logic and asks you what to draw
<Countdown endsAt={drop.endsAt}>
  {({ label, urgent }) => <span className={urgent ? 'text-danger-500' : ''}>{label}</span>}
</Countdown>
```

A **custom hook** shares the same logic without the extra component:

```tsx
// Custom hook: you own the JSX; the hook owns the logic
const { label, urgent } = useCountdown(drop.endsAt);
return <span className={urgent ? 'text-danger-500' : ''}>{label}</span>;
```

Hooks won for most logic sharing: no extra nesting, easy to combine several, and easy to test ([Chapter 6](#react-custom-hooks)). Render props still earn their place when the component must **own something in the tree** and only delegates part of the rendering:

- **A list that controls which items exist.** A virtualised list renders only visible rows, so it must call you per row: `renderItem={(item) => <Row item={item} />}` ([Chapter 11](#react-performance)).
- **A component that must own a DOM element** you can't create from a hook, such as a measured wrapper or a portal target.
- **Headless widgets** that give each item the props it needs (`getItemProps`) inside a loop they control.

> **Legacy vs modern:** Before hooks, logic was shared with **higher-order components** (HOCs) like `withCountdown(DropCard)` and with render props. HOCs hid where props came from, collided on prop names and nested deeply in DevTools. Today: hooks for logic, render props only when the component must own the loop or the element, HOCs almost never.

### 7. Polymorphic `as` components

A **polymorphic** component can render as different elements. A design-system `Button` sometimes needs to be a `button` (an action) and sometimes an `a` (navigation), with the same look:

```tsx
<Button onClick={follow}>Follow</Button>
<Button as="a" href="/drops/headphones" intent="secondary">View Drop</Button>
```

The typing trick: make the component **generic** over the element type `E`, and take the props of whatever `E` is:

```tsx
import type { ComponentProps, ElementType } from 'react';

type BoxProps<E extends ElementType> = { as?: E } & Omit<ComponentProps<E>, 'as'>;

export function Box<E extends ElementType = 'div'>({ as, ...rest }: BoxProps<E>) {
  const Component: ElementType = as ?? 'div';
  return <Component {...rest} />;
}
```

With `as="a"`, TypeScript infers `E` as `'a'`, so `href` is allowed. Without `as`, `E` falls back to `'div'`, and `<Box href="/x" />` is a type error. The production `Button` below adds variants on top.

> **Try this yourself:** paste `Box` into a `.tsx` file, then hover over `<Box as="a" href="/x" />` and `<Box as="label" htmlFor="qty" />` in your editor. Now try `<Box as="a" htmlFor="qty" />` and read the error: the props follow the element.

> **Watch out!** Polymorphism can produce **inaccessible** markup. `<Button as="div" onClick={...}>` looks like a button but can't be reached with Tab or pressed with Enter or Space. Restrict `as` to elements that make sense (`button`, `a`, or a router `Link`), or accept only an `href` and choose the element yourself. [Chapter 13](#react-a11y-design-system) covers semantics.

An alternative is the **`asChild` pattern** from Radix UI: `<Button asChild><Link to="/drops" /></Button>` merges the button's props and classes into the single child element. It avoids heavy generics, at the cost of a small "Slot" helper. Both are fine; choose one per design system.

### 8. Controlled vs uncontrolled component APIs

You know this from native inputs:

- **Controlled**: the parent owns the value. `<input value={qty} onChange={...} />`. The input shows exactly what the parent says.
- **Uncontrolled**: the component owns the value. `<input defaultValue={1} />`. The parent sets a starting value and reads changes if it wants.

Your own components can offer the same choice. PulseStream's `QuantityStepper` is uncontrolled on the product page (it just needs a starting value) and controlled in the cart (the cart owns quantities). The props type forbids mixing the two:

```tsx
type StepperValueProps =
  | { value: number; onValueChange: (next: number) => void; defaultValue?: never }
  | { value?: never; defaultValue?: number; onValueChange?: (next: number) => void };

type QuantityStepperProps = StepperValueProps & { min?: number; max?: number; label: string };

export function QuantityStepper({ value, defaultValue = 1, onValueChange, min = 1, max = 10, label }: QuantityStepperProps) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal; // controlled if the parent passed a value

  function change(next: number) {
    const clamped = Math.min(max, Math.max(min, next));
    if (value === undefined) setInternal(clamped);
    onValueChange?.(clamped);
  }

  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-2">
      <button type="button" onClick={() => change(current - 1)} disabled={current <= min} aria-label="Decrease">−</button>
      <output aria-live="polite">{current}</output>
      <button type="button" onClick={() => change(current + 1)} disabled={current >= max} aria-label="Increase">+</button>
    </div>
  );
}
```

(`useState` is imported from `react`.) The `never` trick is a discriminated union on *presence*: pass `value` and you must pass `onValueChange`; pass `value` and `defaultValue` together and TypeScript refuses.

> **Watch out!** Never switch a component between controlled and uncontrolled during its life (for example, `value={maybeUndefined}`). React warns about this for native inputs, and your own components will behave strangely too. Decide at the call site and keep it.

### 9. Container and presentational, in a hooks world

In 2015, Dan Abramov popularised splitting components into **containers** (fetch data, hold state) and **presentational** components (receive props, render UI). In 2019 he added a note to that article saying he no longer suggests splitting components this way, because hooks let you share logic without the extra layer.

What survives is the useful core:

- **Design-system components are presentational.** `Card`, `Button` and `Avatar` take props and render. No fetching, no app state. That keeps them reusable and easy to test and document.
- **Logic lives in hooks**, not wrapper components. `useDrop(dropId)` instead of `DropContainer`.
- **Feature components compose both.** `DropCardForFeed` calls the hooks and renders design-system parts.
- **Server Components bring the split back, naturally.** In [Chapter 12](#react-server-components), a server component fetches (the old "container" role) and passes plain data to client components that handle interaction.

### 10. Styling: why the timer turned red

CSS was designed for documents, not components. Two of its defaults bite: **global names** (`.timer` applies to every element with that class, everywhere) and an **order-dependent cascade** (with equal specificity, the rule that appears **later** wins).

In a Vite SPA, each route's CSS is injected as a `<style>` or `<link>` tag when its chunk first loads, and it **stays** after you navigate away. So the page's styles depend on **which routes this user visited**, in what order.

```mermaid
sequenceDiagram
  participant K as Kunal
  participant A as PulseStream SPA
  participant H as Document head
  K->>A: opens the Drop page
  A->>H: inject drop styles - timer is grey
  K->>A: visits checkout to save an address
  A->>H: inject checkout styles - timer is red and bold
  K->>A: back to the Drop page
  Note over H: checkout styles never unload
  H-->>K: every element with class timer is now red
```

There are four families of fixes.

#### Option A: global CSS with discipline

Naming conventions such as BEM (`drop-card__timer--urgent`) and **cascade layers** (`@layer`, which order groups of rules explicitly) reduce collisions, but rely on everyone remembering every rule. Global CSS is still right for a **small** layer: resets, base typography and design tokens as CSS variables.

#### Option B: CSS Modules

A **CSS Module** is a normal CSS file named `*.module.css`. The build tool rewrites each class name into a unique one (like `_timer_1x8k2_1`) and gives you an object mapping your names to the real ones:

```tsx
import styles from './DropTimer.module.css';

<p className={styles.timer}>…</p>   // renders class="_timer_1x8k2_1"
```

`checkout.module.css` can have its own `.timer`, and the two never meet. Vite and Next.js support CSS Modules out of the box, and you still write real CSS (animations, complex selectors) with zero runtime cost.

#### Option C: Tailwind CSS v4

**Tailwind** gives you small, single-purpose **utility classes** (`text-sm`, `font-bold`, `text-danger-500`) composed in your JSX. There are no custom class names to collide, and the build generates CSS only for classes you use. Version 4 is **CSS-first**, with no `tailwind.config.js` by default:

- Your stylesheet starts with `@import "tailwindcss";`.
- Design tokens live in an `@theme` block as CSS variables. `--color-brand-500` creates `bg-brand-500`, `text-brand-500` and friends; `--font-display` creates `font-display`; `--radius-card` creates `rounded-card`.
- In Vite, the `@tailwindcss/vite` plugin does the work (Next.js uses the PostCSS plugin, `@tailwindcss/postcss`).
- It finds your class names automatically by scanning source files; `@source` adds paths it would miss.
- Variants such as dark mode can be customised with `@custom-variant`.

Helpers that make it pleasant at scale:

- **`clsx`** joins class names conditionally: `clsx('p-4', urgent && 'text-danger-500')`.
- **`tailwind-merge`** makes the *last* conflicting class win: `twMerge('px-4', 'px-2')` gives `px-2`. Without it both stay, and the stylesheet's order decides. Teams wrap both in a `cn()` helper.
- **A variant helper** such as `class-variance-authority` (`cva`) maps typed props like `intent` and `size` to class lists.
- **`prettier-plugin-tailwindcss`** sorts classes into a consistent order.

> **Watch out!** Tailwind finds classes by **reading your source as text**. It can't see `` `bg-${color}-500` `` built at runtime, so that class is never generated. Write full class names (`urgent ? 'bg-danger-500' : 'bg-brand-500'`), map values to full names in an object, or use an inline `style` for truly dynamic values such as a progress width.

#### Option D: CSS-in-JS

**Runtime CSS-in-JS** libraries (styled-components, Emotion) let you write CSS in JavaScript, often driven by props, and generate and inject it **while your components render**. React even added `useInsertionEffect` specifically for these library authors. They're awkward in a modern stack:

- **Server Components can't use them directly.** They rely on React Context and the browser, so styled components must be Client Components.
- **Streaming SSR needs plumbing.** The server must collect styles per streamed chunk; Next.js documents a "style registry" for this.
- **Runtime cost** on the main thread, which shows on slow phones.
- **Momentum.** styled-components' maintainers announced maintenance mode in 2025; check its README.

**Zero-runtime CSS-in-JS** keeps "styles in TypeScript" but extracts plain CSS at **build time**: vanilla-extract, Panda CSS, StyleX (from Meta) and Linaria. Static output works with Server Components and streaming; check each tool's bundler support.

> **Aha!** React 19 can manage stylesheets too: render `<link rel="stylesheet" href="..." precedence="default" />` in a component, and React deduplicates it, orders it by `precedence` and, with Suspense, waits for it before revealing content. Check react.dev's `link` reference.

> **Mini-challenge:** After the red-timer fix, a teammate proposes keeping `checkout.css` global but renaming its class to `.checkout-timer`. Does that fix the *class* of bug, or just this instance? What would you require instead?

<details><summary>Answer</summary>

Just this instance. The next generic name (`.badge`, `.price`, `.title`) in any lazily loaded route will leak the same way, and only for users who visited that route first, so QA rarely sees it. Require scoping by construction: CSS Modules or Tailwind utilities for component styles, with global CSS limited to resets and tokens, plus a lint or review rule that rejects new global class selectors.

</details>

## Trade-offs and anti-patterns

### Component API patterns

| Pattern | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Variant union | Removes impossible combinations | A few distinct designs of one component | Variants share almost nothing (split them) | Compile-time safety, exhaustive `switch` | One more union to maintain |
| `children` and slots | Caller decides content | Layout components: cards, dialogs, pages | You need strict control over what goes inside | Tiny APIs, no flags | Less consistency if misused |
| Compound + Context | Parts share state, caller controls layout | Families: Drop, tabs, menus, accordions | Two parts, little shared state | Flexible, readable markup | Implicit coupling; client-only |
| Custom hook | Share logic, not markup | Countdown, media queries, subscriptions | The logic needs to own DOM or a loop | Composable, testable | Each caller writes JSX |
| Render prop | Component owns the loop or element | Virtualised lists, headless widgets | Plain logic sharing (use a hook) | Precise control per item | Nesting, inline functions |
| Polymorphic `as` | One look, many elements | Design-system Button, Text, Box | Elements with different semantics | Reuse styles across tags | Hard generics; a11y risk |

### Styling options

| Option | Scoping | Runtime cost | Server Components and streaming | Theming | Best for |
|---|---|---|---|---|---|
| Global CSS | None (naming discipline) | None | Works | CSS variables | Resets, base styles, tokens |
| CSS Modules | Per file, at build time | None | Works | CSS variables | Component CSS with animations, complex selectors |
| Tailwind CSS v4 | No custom names to collide | None | Works | `@theme` tokens | App UI and design systems |
| Runtime CSS-in-JS | Per component, at runtime | Yes, in the browser | Client Components plus a style registry | JS theme objects | Existing apps already on it |
| Zero-runtime CSS-in-JS | Per file, at build time | None | Works (check each tool) | Typed tokens | Teams wanting type-checked styles |

### Common mistakes

| Mistake | Symptom | Fix |
|---|---|---|
| A boolean for every visual difference | Impossible states, untestable combinations | Variant union, slots, derived facts |
| Copying props into state | Card shows stale data after the parent changes | Read props directly; derive during render |
| `React.Children.map` plus `cloneElement` | Breaks when a child is wrapped | Slots or Context |
| Compound parts without a guard | "Cannot read properties of null" far from the cause | `useDrop()` that throws a clear message |
| `as="div"` on a clickable component | Keyboard and screen-reader users can't use it | Restrict `as`; use real buttons and links |
| Generic class names in global CSS | Styles leak across routes in an SPA | CSS Modules or Tailwind |
| Dynamic Tailwind class strings | Classes missing in production | Full class names or inline `style` |
| Concatenating Tailwind overrides without `tailwind-merge` | The override sometimes doesn't apply | `cn()` with `twMerge` |

### Legacy vs modern

| Legacy | Modern | Why |
|---|---|---|
| `defaultProps`, `propTypes` | Parameter defaults, TypeScript | Removed for function components in React 19 |
| `React.FC` | Plain function with typed props | Simpler; works with generics |
| `forwardRef` | `ref` as a prop, via `ComponentProps` | Not needed since React 19 |
| HOCs (`withTheme`, `withCountdown`) | Custom hooks | Clear data flow, no name collisions |
| `Children.map` plus `cloneElement` | Slots and Context | Robust to wrappers |
| `Context.Provider` | `<Context value>` | Shorter; both work in 19 |
| Runtime CSS-in-JS by default | Tailwind, CSS Modules, zero-runtime | Server Components, streaming, speed |

### How to choose

**Start with props and `children`. When a component grows a "show this?" flag, add a slot. When it grows exclusive modes, add a variant union. When several parts share state, make them compound components. Share logic with hooks. Style with tokens: Tailwind for most UI, CSS Modules for the tricky bits, and global CSS only for resets and variables.**

The component-API half of that rule as a decision flow:

```mermaid
flowchart TB
  s0["Start with props and children"] --> q1{"Growing a show-this flag?"}
  q1 -->|"yes"| slot["Add a slot"]
  q1 -->|"no"| q2{"Growing exclusive modes?"}
  q2 -->|"yes"| union["Add a variant union"]
  q2 -->|"no"| q3{"Several parts share state?"}
  q3 -->|"yes"| compound["Compound components<br/>with Context"]
  q3 -->|"no"| q4{"Sharing logic, not markup?"}
  q4 -->|"yes"| hook["A custom hook"]
  q4 -->|"no"| plain["Plain props are enough"]
```

## The production code

PulseStream Web, month 2: Vite + React 19.3, strict TypeScript, Tailwind CSS v4, with CSS Modules where real CSS is clearer.

**`vite.config.ts`**

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Config files use a default export; app code uses named exports.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

**`src/styles/app.css`** (the Tailwind v4 theme: one set of tokens for six cards)

```css
@import "tailwindcss";

/* Dark mode follows a data attribute on <html>, not only the OS setting. */
@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));

/* 1. Raw tokens as plain CSS variables: always present, readable from CSS Modules too. */
@layer base {
  :root {
    --pulse-brand-500: oklch(0.58 0.22 300);
    --pulse-brand-600: oklch(0.5 0.22 300);
    --pulse-danger-500: oklch(0.6 0.22 25);
    --pulse-ink: oklch(0.21 0.02 280);
    --pulse-ink-muted: oklch(0.46 0.02 280);
    --pulse-surface-1: oklch(1 0 0);
    --pulse-surface-2: oklch(0.96 0.005 280);
    --pulse-surface-3: oklch(0.92 0.01 280);
  }

  [data-theme="dark"] {
    --pulse-ink: oklch(0.95 0.01 280);
    --pulse-ink-muted: oklch(0.75 0.02 280);
    --pulse-surface-1: oklch(0.2 0.02 280);
    --pulse-surface-2: oklch(0.25 0.02 280);
    --pulse-surface-3: oklch(0.31 0.02 280);
  }
}

/* 2. Map tokens into Tailwind's theme, so utilities like bg-brand-500 exist.
      "inline" makes utilities use var(--pulse-*) directly, so dark mode just works. */
@theme inline {
  --color-brand-500: var(--pulse-brand-500);
  --color-brand-600: var(--pulse-brand-600);
  --color-danger-500: var(--pulse-danger-500);
  --color-ink: var(--pulse-ink);
  --color-ink-muted: var(--pulse-ink-muted);
  --color-surface-1: var(--pulse-surface-1);
  --color-surface-2: var(--pulse-surface-2);
  --color-surface-3: var(--pulse-surface-3);

  --font-display: "Space Grotesk", ui-sans-serif, system-ui, sans-serif;
  --radius-card: 1rem;
  --shadow-card: 0 1px 2px oklch(0 0 0 / 0.06), 0 4px 16px oklch(0 0 0 / 0.08);
}
```

Nine radii, six shadows and four purples are now **one** of each. [Chapter 13](#react-a11y-design-system) grows this into a full token system.

**`src/lib/cn.ts`**

```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Join conditionally (clsx), then let later Tailwind classes override earlier ones (twMerge).
// If you add custom theme scales, check tailwind-merge's configuration docs.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
```

**`.prettierrc.json`** (class sorting; check the plugin README for the current Tailwind v4 options)

```json
{
  "plugins": ["prettier-plugin-tailwindcss"],
  "tailwindStylesheet": "./src/styles/app.css",
  "tailwindFunctions": ["cn", "cva"]
}
```

**`src/components/ui/Button.tsx`** (polymorphic, with typed variants)

```tsx
import type { ComponentProps, ElementType } from 'react';
import type { Link } from 'react-router';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors ' +
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ' +
    'disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      intent: {
        primary: 'bg-brand-500 text-white hover:bg-brand-600',
        secondary: 'bg-surface-2 text-ink hover:bg-surface-3',
        ghost: 'bg-transparent text-ink hover:bg-surface-2',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
      },
    },
    defaultVariants: { intent: 'primary', size: 'md' },
  },
);

// Only elements that are genuinely interactive. No "div" buttons.
type ButtonElement = 'button' | 'a' | typeof Link;

type ButtonOwnProps<E extends ButtonElement> = {
  as?: E;
  className?: string;
} & VariantProps<typeof buttonVariants>;

export type ButtonProps<E extends ButtonElement = 'button'> = ButtonOwnProps<E> &
  Omit<ComponentProps<E>, keyof ButtonOwnProps<E>>;

export function Button<E extends ButtonElement = 'button'>({
  as,
  intent,
  size,
  className,
  ...rest
}: ButtonProps<E>) {
  const Component: ElementType = as ?? 'button';
  // A <button> inside a form defaults to type="submit". Default to "button"; callers can override.
  const defaults = Component === 'button' ? { type: 'button' as const } : {};

  return (
    <Component
      {...defaults}
      {...rest} // includes ref: in React 19, ref is a regular prop
      className={cn(buttonVariants({ intent, size }), className)}
    />
  );
}

// Usage:
// <Button onClick={follow}>Follow</Button>
// <Button as="a" href="/drops/headphones" intent="secondary">View Drop</Button>
// <Button href="/x" />  → type error: a <button> has no href
```

The `Link` type assumes React Router (shape only; check the React Router v8 docs).

**`src/components/ui/Card.tsx`** (layout plus slots, no flags)

```tsx
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn';

type CardProps = Omit<ComponentProps<'article'>, 'title'> & {
  title: ReactNode;          // slot (the native string "title" attribute is omitted above)
  media?: ReactNode;         // slot: image, video poster, skeleton
  eyebrow?: ReactNode;       // slot: badge or timer above the title
  footer?: ReactNode;        // slot: price, actions
  children?: ReactNode;      // body
  layout?: 'grid' | 'list';  // one enum instead of isHorizontal + isCompact
};

export function Card({
  title,
  media,
  eyebrow,
  footer,
  children,
  layout = 'grid',
  className,
  ...rest
}: CardProps) {
  const isList = layout === 'list';

  return (
    <article
      {...rest}
      className={cn(
        'flex overflow-hidden rounded-card bg-surface-1 text-ink shadow-card',
        isList ? 'flex-row' : 'flex-col',
        className,
      )}
    >
      {media && <div className={cn('relative shrink-0', isList ? 'w-28' : 'aspect-square w-full')}>{media}</div>}
      <div className={cn('flex flex-1 flex-col gap-2', isList ? 'p-3' : 'p-4')}>
        {eyebrow && <div className="text-xs font-medium text-ink-muted">{eyebrow}</div>}
        <h3 className="font-display text-base leading-tight font-semibold">{title}</h3>
        {children}
        {footer && <div className="mt-auto flex items-center justify-between gap-3 pt-2">{footer}</div>}
      </div>
    </article>
  );
}
```

**`src/lib/money.ts`**

```ts
export type Money = { amountMinor: number; currency: string };

// Assumes two minor digits (paise, cents). Currencies like JPY differ: Chapter 13.
export function formatMoney({ amountMinor, currency }: Money): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amountMinor / 100);
}
```

**`src/features/drops/DropTimer.module.css`** (CSS Modules: this `.timer` can't collide with checkout's)

```css
.timer {
  display: inline-flex;
  gap: 0.25rem;
  font-variant-numeric: tabular-nums;
  color: var(--pulse-ink-muted);
}

.urgent {
  color: var(--pulse-danger-500);
  font-weight: 700;
  animation: pulse 1s ease-in-out infinite; /* keyframe names are scoped too */
}

@keyframes pulse {
  50% {
    opacity: 0.6;
  }
}

@media (prefers-reduced-motion: reduce) {
  .urgent {
    animation: none;
  }
}
```

**`src/features/drops/drop.tsx`** (compound components with Context)

```tsx
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { formatMoney, type Money } from '../../lib/money';
import styles from './DropTimer.module.css';

export type DropSummary = {
  id: string;
  title: string;
  startsAt: string; // ISO 8601
  endsAt: string;
  stockLeft: number;
  stockTotal: number;
  price: Money;
};

type DropStatus = 'scheduled' | 'live' | 'sold-out' | 'ended';

type DropContextValue = {
  drop: DropSummary;
  status: DropStatus;
  msLeft: number; // until start when scheduled, until end when live
};

const DropContext = createContext<DropContextValue | null>(null);

function useDrop(part: string): DropContextValue {
  const value = use(DropContext);
  if (!value) {
    throw new Error(`Drop.${part} must be rendered inside Drop.Root`);
  }
  return value;
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function getStatus(drop: DropSummary, now: number): DropStatus {
  if (drop.stockLeft <= 0) return 'sold-out';
  if (now < Date.parse(drop.startsAt)) return 'scheduled';
  if (now >= Date.parse(drop.endsAt)) return 'ended';
  return 'live';
}

function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0
    ? `${days}d ${pad(hours)}h ${pad(minutes)}m`
    : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

type DropRootProps = { drop: DropSummary; children: ReactNode; className?: string };

export function DropRoot({ drop, children, className }: DropRootProps) {
  const now = useNow(1000);
  const status = getStatus(drop, now);
  const target = Date.parse(status === 'scheduled' ? drop.startsAt : drop.endsAt);
  const value: DropContextValue = { drop, status, msLeft: Math.max(0, target - now) };

  return (
    <DropContext value={value}>
      <div className={className} data-drop-status={status}>
        {children}
      </div>
    </DropContext>
  );
}

export function DropTimer() {
  const { status, msLeft } = useDrop('Timer');
  if (status === 'sold-out' || status === 'ended') return null;

  const urgent = status === 'live' && msLeft <= 60_000; // red only in the final minute
  return (
    <p role="timer" className={urgent ? `${styles.timer} ${styles.urgent}` : styles.timer}>
      <span>{status === 'scheduled' ? 'Starts in' : 'Ends in'}</span>
      <span>{formatCountdown(msLeft)}</span>
    </p>
  );
}

export function DropStock() {
  const { drop } = useDrop('Stock');
  const percent = drop.stockTotal > 0 ? Math.round((drop.stockLeft / drop.stockTotal) * 100) : 0;

  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm text-ink-muted">
        {drop.stockLeft} of {drop.stockTotal} left
      </span>
      <div className="h-1.5 rounded-full bg-surface-3" aria-hidden="true">
        {/* A truly dynamic value: inline style, not a generated class name */}
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function DropPrice() {
  const { drop } = useDrop('Price');
  return <span className="font-display text-lg font-bold">{formatMoney(drop.price)}</span>;
}

type DropBuyButtonProps = {
  onBuy: (dropId: string) => void;
  onNotify?: (dropId: string) => void;
};

const buyLabels: Record<DropStatus, string> = {
  scheduled: 'Notify me',
  live: 'Buy now',
  'sold-out': 'Sold out',
  ended: 'Drop ended',
};

export function DropBuyButton({ onBuy, onNotify }: DropBuyButtonProps) {
  const { drop, status } = useDrop('BuyButton');
  const action = status === 'live' ? onBuy : status === 'scheduled' ? onNotify : undefined;

  return (
    <Button
      intent={status === 'live' ? 'primary' : 'secondary'}
      disabled={!action}
      onClick={() => action?.(drop.id)}
    >
      {buyLabels[status]}
    </Button>
  );
}

// The friendly namespace for client code: <Drop.Root>, <Drop.Timer> …
// Server Components should import the named parts (DropTimer) instead.
export const Drop = {
  Root: DropRoot,
  Timer: DropTimer,
  Stock: DropStock,
  Price: DropPrice,
  BuyButton: DropBuyButton,
};
```

A sold-out Drop can't show an active Buy button any more: the button reads `status` from the same place as everything else, and `disabled` follows from it.

The four statuses `getStatus` can return, with the Buy button's label in each:

```mermaid
stateDiagram-v2
  state "scheduled · Notify me" as Scheduled
  state "live · Buy now" as Live
  state "sold-out · Sold out" as SoldOut
  state "ended · Drop ended" as Ended
  [*] --> Scheduled
  Scheduled --> Live: startsAt reached
  Live --> Ended: endsAt reached
  Scheduled --> SoldOut: stockLeft reaches 0
  Live --> SoldOut: stockLeft reaches 0
  SoldOut --> [*]
  Ended --> [*]
```

**`src/features/products/ProductCard.tsx`** (23 booleans become one variant, one enum and one slot)

```tsx
import type { ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { formatMoney, type Money } from '../../lib/money';
import { Drop, type DropSummary } from '../drops/drop';

export type Product = {
  id: string;
  title: string;
  imageUrl: string;
  price: Money;
  compareAtPrice?: Money;
  stockLeft: number;
  creator: { name: string; avatarUrl: string };
};

type ProductCardBase = {
  product: Product;
  layout?: 'grid' | 'list';
  badge?: ReactNode; // slot: <HotBadge />, <NewBadge />, or nothing
};

export type ProductCardProps = ProductCardBase &
  (
    | { variant: 'standard'; onAddToCart: (productId: string) => void }
    | { variant: 'drop'; drop: DropSummary; onBuy: (dropId: string) => void; onNotify?: (dropId: string) => void }
    | { variant: 'upsell'; onAdd: (productId: string) => void }
  );

function ProductMedia({ product, badge }: { product: Product; badge?: ReactNode }) {
  return (
    <>
      <img src={product.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
      {badge && <div className="absolute top-2 left-2">{badge}</div>}
    </>
  );
}

function CreatorByline({ creator }: { creator: Product['creator'] }) {
  return (
    <p className="flex items-center gap-2 text-sm text-ink-muted">
      <img src={creator.avatarUrl} alt="" className="size-5 rounded-full" />
      {creator.name}
    </p>
  );
}

function PriceLine({ price, compareAt }: { price: Money; compareAt?: Money }) {
  // "On sale" is derived from the data, not passed as a flag.
  const wasPrice = compareAt && compareAt.amountMinor > price.amountMinor ? compareAt : undefined;
  return (
    <p className="flex items-baseline gap-2">
      <span className="font-display text-lg font-bold">{formatMoney(price)}</span>
      {wasPrice && <s className="text-sm text-ink-muted">{formatMoney(wasPrice)}</s>}
    </p>
  );
}

export function ProductCard(props: ProductCardProps) {
  const { product, layout = 'grid', badge } = props;
  const media = <ProductMedia product={product} badge={badge} />;

  switch (props.variant) {
    case 'drop':
      return (
        <Drop.Root drop={props.drop}>
          <Card
            layout={layout}
            media={media}
            eyebrow={<Drop.Timer />}
            title={product.title}
            footer={
              <>
                <Drop.Price />
                <Drop.BuyButton onBuy={props.onBuy} onNotify={props.onNotify} />
              </>
            }
          >
            <CreatorByline creator={product.creator} />
            <Drop.Stock />
          </Card>
        </Drop.Root>
      );

    case 'upsell':
      return (
        <Card
          layout="list"
          media={media}
          title={product.title}
          footer={
            <>
              <PriceLine price={product.price} />
              <Button size="sm" intent="secondary" onClick={() => props.onAdd(product.id)}>
                Add
              </Button>
            </>
          }
        />
      );

    case 'standard': {
      const soldOut = product.stockLeft === 0; // derived, not a flag
      return (
        <Card
          layout={layout}
          media={media}
          title={product.title}
          footer={
            <>
              <PriceLine price={product.price} compareAt={product.compareAtPrice} />
              <Button size="sm" disabled={soldOut} onClick={() => props.onAddToCart(product.id)}>
                {soldOut ? 'Sold out' : 'Add to cart'}
              </Button>
            </>
          }
        >
          <CreatorByline creator={product.creator} />
        </Card>
      );
    }
  }
}
```

And Ishaan's Mega Drop card, on Friday, is a call site, not a new component:

```tsx
<ProductCard
  variant="drop"
  product={headphones}
  drop={headphonesDrop}
  badge={<HotBadge />}
  onBuy={startCheckout}
  onNotify={subscribeToDrop}
/>
```

### Production guardrails

- [ ] Props are typed with `type`; no `React.FC`, no `defaultProps`, no `propTypes`.
- [ ] Code review flags any new **boolean** prop on a shared component and asks: variant, slot, or derived from data?
- [ ] Mutually exclusive modes are discriminated unions, rendered with an exhaustive `switch`.
- [ ] Wrappers of native elements extend `ComponentProps` of that element and spread the rest, so `ref`, `aria-*` and events pass through.
- [ ] Compound parts throw a clear error outside their Root, and parts are also exported by name for Server Component imports.
- [ ] Polymorphic components restrict `as` to interactive elements; the Button defaults to `type="button"`.
- [ ] Components that accept `value` also accept `onValueChange`, and the types forbid `value` plus `defaultValue`.
- [ ] No global class names except in the base layer; component styles are Tailwind utilities or CSS Modules.
- [ ] All colours, radii and shadows come from tokens; a lint or review rule rejects raw hex values in components.
- [ ] Tailwind class names are always complete strings; dynamic values use inline `style`.
- [ ] Class overrides go through `cn()`; classes are sorted by the Prettier plugin in CI.
- [ ] Before adding a runtime CSS-in-JS library, the team checks Server Component and streaming support ([Chapter 12](#react-server-components)).

## War stories

> **Production war story: the clickable card nobody could tab to.** A common public pattern: a whole product card made clickable with `<div onClick>`, or a polymorphic component rendered `as="div"`. It works with a mouse, but keyboard users can't reach it and screen readers announce plain text, so an accessibility audit fails the flow. The reliable fix: a real link around the title (stretched over the card with CSS if needed) and real buttons for actions. PulseStream's `ButtonElement` type exists so the bad version can't compile.

> **Production war story: the classes that vanished in production.** A PulseStream engineer built badge colours as `` `bg-${tone}-500` ``. Development looked fine because other files happened to use the same classes. In production, `bg-warning-500` was never generated (no file contained that full string), and the "Low stock" badge had no background. The fix: an object mapping each tone to a complete class name.

> **Production war story: the override that only worked sometimes.** A team passed `className="px-2"` to the shared `Button`, whose base classes included `px-4`. Both landed on the element, and the stylesheet's order, not the attribute's, decided the winner. Routing class joins through `cn()` made the caller's class win every time.

## Interview corner

**Q: Why avoid many boolean props on a component? What do you use instead?**
Each boolean doubles the possible states, and many combinations are impossible or untested. Replace exclusive modes with a discriminated-union `variant`, "show this?" flags with slots or `children`, and data facts (sold out, on sale) with values derived from the data. More in [Tier 1](#react-interview-tier1).

**Q: How do compound components share state, and what are the trade-offs?**
A Root component provides a Context value; parts read it with `use` or `useContext` at any depth. Trade-offs: implicit coupling (guard with a hook that throws), re-renders of all consumers on change, and they're Client Components only. Follow-ups in [Tier 2](#react-interview-tier2).

**Q: When would you still use a render prop instead of a hook?**
When the component must own part of the tree: a virtualised list rendering only visible rows, a component that owns a DOM element or portal, or a headless widget handing out per-item props inside its own loop.

**Q: Your design system must work in Next.js Server Components with streaming. How do you style it?**
Avoid runtime CSS-in-JS. Use static CSS: Tailwind with tokens in `@theme`, CSS Modules, or a zero-runtime library. Keep interactive pieces as small Client Components. Architect follow-ups in [Tier 3](#react-interview-tier3).

**Q: Live coding: type a polymorphic `Button` that accepts `href` only when it renders an `a`.**
Make it generic over `E extends ElementType`, take `as?: E`, intersect with `Omit<ComponentProps<E>, keyof OwnProps>`, and default `E` to `'button'`. Restrict `E` to interactive elements. See [practical](#react-interview-practical).

## Key takeaways

1. **A component is a function of props**: read-only inputs, one-way data flow, and `children` is just a prop.
2. **Type props as contracts**: required by default, parameter defaults, `ReactNode` slots, `ComponentProps` for native elements, no `React.FC`.
3. **Booleans multiply states.** Variant unions for modes, slots for optional parts, facts derived from data.
4. **Composition beats configuration**: slots move decisions to the call site.
5. **Compound components** share state through Context and let callers own layout; guard them.
6. **Hooks for logic; render props only when the component must own the loop or element.**
7. **Polymorphic components need tight types and real semantics.**
8. **Offer controlled and uncontrolled APIs deliberately**, with types that forbid mixing.
9. **Global CSS leaks in SPAs.** Scope with CSS Modules or Tailwind; keep globals to resets and tokens.
10. **Tailwind v4 is CSS-first** (`@import "tailwindcss"`, `@theme`, `@tailwindcss/vite`). Prefer static CSS over runtime CSS-in-JS with Server Components.

## Sources

- react.dev: "Your First Component" — https://react.dev/learn/your-first-component
- react.dev: "Passing Props to a Component" — https://react.dev/learn/passing-props-to-a-component
- react.dev: "Passing Data Deeply with Context" — https://react.dev/learn/passing-data-deeply-with-context
- react.dev: `createContext` and `use` — https://react.dev/reference/react/createContext and https://react.dev/reference/react/use
- react.dev: "Using TypeScript" — https://react.dev/learn/typescript
- react.dev: "Reusing Logic with Custom Hooks" — https://react.dev/learn/reusing-logic-with-custom-hooks
- react.dev: legacy APIs `Children` and `cloneElement` (with alternatives) — https://react.dev/reference/react/Children
- react.dev: `useInsertionEffect` — https://react.dev/reference/react/useInsertionEffect
- react.dev: `link` component and stylesheet precedence — https://react.dev/reference/react-dom/components/link
- React blog: "React v19" — https://react.dev/blog/2024/12/05/react-19
- TypeScript handbook: Narrowing and discriminated unions — https://www.typescriptlang.org/docs/handbook/2/narrowing.html
- React TypeScript Cheatsheets — https://react-typescript-cheatsheet.netlify.app/
- Tailwind CSS: installing with Vite — https://tailwindcss.com/docs/installation/using-vite
- Tailwind CSS: theme variables (`@theme`) — https://tailwindcss.com/docs/theme
- Tailwind CSS: dark mode and `@custom-variant` — https://tailwindcss.com/docs/dark-mode
- Tailwind CSS: detecting classes in source files — https://tailwindcss.com/docs/detecting-classes-in-source-files
- Tailwind CSS v4.0 announcement — https://tailwindcss.com/blog/tailwindcss-v4
- prettier-plugin-tailwindcss — https://github.com/tailwindlabs/prettier-plugin-tailwindcss
- clsx — https://github.com/lukeed/clsx ; tailwind-merge — https://github.com/dcastil/tailwind-merge ; class-variance-authority — https://cva.style/docs
- Vite: CSS Modules — https://vite.dev/guide/features
- CSS Modules — https://github.com/css-modules/css-modules
- Next.js docs: CSS-in-JS and styling — https://nextjs.org/docs
- vanilla-extract — https://vanilla-extract.style/ ; Panda CSS — https://panda-css.com/ ; StyleX — https://stylexjs.com/
- Radix UI: composition and `asChild` — https://www.radix-ui.com/primitives/docs/guides/composition
- Dan Abramov: "Presentational and Container Components" (with his 2019 update) — https://medium.com/@dan_abramov/smart-and-dumb-components-7ca2f9a7c7d0
- MDN: Cascade layers (`@layer`) — https://developer.mozilla.org/en-US/docs/Web/CSS/@layer
- WAI-ARIA APG: Button pattern — https://www.w3.org/WAI/ARIA/apg/patterns/button/
