---
title: Chapter 2 · Components, props, composition and styling
track: React
date: 2026-12-01
summary: How PulseStream went from 14 copies of Card, a 23-boolean ProductCard and a Drop timer that turned red on every page to typed, composable components — props, slots, compound components, render props vs hooks, polymorphic components, controlled APIs, and Tailwind CSS v4 vs CSS Modules vs CSS-in-JS.
---

8,388,608, says Karan. Six, says Simran. They're talking about the same small card in the same shop, and both of them are right. After this chapter, you can build a card that knows only the six. And you can give it a style that doesn't leak into other pages.

## Learning objectives

After reading this page, you'll be able to:

- Explain how props carry data into a component.
- Type props so that mistakes show up while you write code.
- Replace many true/false flags with variants, slots and compound components.
- Choose between controlled and uncontrolled component APIs.
- Choose a styling method that does not leak into other parts of the app.

## In short

A component is a function that turns props (inputs) into UI. Writing one is easy. The hard part is designing its **API** (the props it accepts) so it stays small while the product grows. This chapter replaces:

- true/false flags with **typed variants** (a named list of versions),
- "show this?" flags with **slots** (props that take elements) and `children`,
- one giant component with **compound components** (a family of parts) that share state through Context.

Then it fixes the other leak: **CSS** that spreads outside its component. You compare global CSS, CSS Modules, Tailwind CSS v4 and CSS-in-JS, and you get a decision table.

## Words you need

| Word | Simple meaning |
|---|---|
| Component | A function that returns a piece of UI |
| Props | The inputs a parent gives to a component |
| Children | Whatever you put between the tags of a component |
| Slot | A prop that takes an element to show in a set place |
| Variant | One named version of a component |
| Discriminated union | A type where one field says which shape it is |
| Composition | Building a component from other components |
| Context | A way to share a value deep in the tree without props |
| Render prop | A prop that is a function returning UI |
| Hook | A function that shares logic between components |
| Controlled | The parent owns the value |
| Uncontrolled | The component owns the value |
| Cascade | The rules that decide which CSS wins |
| Token | A named design value, such as a colour |

## The crisis

Two things go wrong this week. One hangs on a wall, and everybody can see it. The other one is red, and only some people can see it.

**Month 2. Monday, 10:00.**

Simran joined two weeks ago as product designer. She will later lead the design system. In her first two weeks, she listed all the UI.

Now she pins the list to the wall: **14 card components** (`Card`, `CardV2`, `ProductTile`, `DropCard`, `MiniCard`, `CreatorCard` and eight more). They use **9 border radii (corner sizes), 6 shadows and 4 slightly different purples**.

She has printed every card at real size and taped them along the meeting room wall. From the door, they look like one design. From a metre away, you see fourteen similar but different cards.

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

> **Simran:** "How many different cards can this draw?"
>
> **Karan (senior React developer):** "Twenty-three booleans. Two to the 23rd: **8,388,608**."
>
> **Simran:** "And how many did I design?"
>
> **Karan:** "Six."

**11:30.** Rajesh (CEO) wants a "Mega Drop card" for Priya's headphones Drop. It needs a countdown, a "Hot" badge, the creator's picture and a stock bar. It must appear on the home feed, her profile, search and the checkout upsell (extra offer). By Friday.

Karan types `isMegaDrop?: boolean;`, then `showStockBar?: boolean;`. Now there are twenty-five. Simran says nothing, but her face says a lot.

**Tuesday, 16:20.** On the search page, a sold-out jacket shows a **Quick buy** button. The page passes `isSoldOut` *and* `hasQuickBuy`, and nobody ever decided what that pair means. In one hour, 41 viewers tap it. Amit's checkout API rejects every one with `409 Conflict`.

**Wednesday, 21:00.** Pre-registration (signing up early) opens on Priya's headphones Drop page. The countdown says **2d 04h 13m**. On some phones it is **bright red and bold**. That style is meant only for the last 60 seconds.

**21:20.** Raju, in Pune, sees red and thinks the Drop is closing. Hundreds of others think the same: **168 support tickets** in two hours. QA cannot repeat the problem, because every freshly loaded page shows a calm grey timer.

**23:40.** Karan compares the `<head>` (the top part of the page) on a "red" phone and a "grey" phone. The red phones have one extra `<style>` tag. It comes from the **checkout** route (page), where someone styled the payment countdown weeks ago:

```css
/* checkout.css: imported by the lazy-loaded checkout route */
.timer {
  color: #d92d20;
  font-weight: 700;
}
```

The Drop page also uses the name `.timer`. In a single-page app, a page's CSS is added on the first visit and **never removed**. So anyone who had visited checkout once got a red Drop timer. QA always started with a new tab.

**Thursday, 10:00. The post-mortem.**

> **Meera (CTO):** "A sold-out Quick buy button and a red timer. Different bugs?"
>
> **You:** "They have the same root cause. Our components have no clear edges. Their *props* become a mix of flags that nobody can understand. Their *styles* spread across the whole app. We fix the API with composition and typed variants. We fix the CSS with scoping (keeping styles local) and tokens."
>
> **Simran:** "I want six cards built from one set of parts, styled from one set of tokens."
>
> **Rajesh:** "And the Mega Drop card by Friday?"
>
> **Karan:** "Friday. Built from parts, not from a twenty-sixth boolean."

> **Aha!** A true/false prop splits your component's code into two paths. Twenty-three of them give 8 million paths through one file, and you have tested maybe twenty. Every change in this chapter **removes paths that should never exist**.

## How it works in plain English

Everything here grows from one small idea: a component is a function of its props. Then you join such parts together. And at the end, you find out who made the timer red.

**Think of it like this:** toy building blocks. Small blocks that fit together make many shapes. One large block with many switches is hard to change.

> [!IMPORTANT]
> Props are read-only. A component shows what it receives. It does not change it.

### 1. Components are functions of props

**In plain English:** a **component** is a JavaScript function that returns JSX (HTML-like code). **Props** (short for properties) are one object that React passes as its first argument. That is all:

```tsx
export function PriceTag({ amount, currency }: { amount: number; currency: string }) {
  return <span>{new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount)}</span>;
}

// <PriceTag amount={2499} currency="INR" /> calls PriceTag({ amount: 2499, currency: 'INR' })
```

Three rules decide everything else:

1. **Props are read-only.** A component never changes its own props. To change something, the parent passes new props, or the component keeps its own state ([Chapter 3](#react-state)).
2. **Data flows one way: down.** Parents pass data to children. Children talk back by calling functions that they were given, such as `onBuy(dropId)`.
3. **`children` is just a prop.** Whatever you put between the tags arrives as `props.children`. Most of composition depends on this one fact.

**An everyday example:** think of a component as a **vending machine** (a snack machine). Props are the buttons you press. The same buttons always give the same snack. The machine never changes its own buttons. A good machine has a few clearly named buttons, not 23 unnamed switches on the back.

But a vending machine cannot call you back, and a component can. A prop can be a function, such as `onBuy`. A child calls it to "talk up" without breaking the one-way flow.

**A worked example: Raju taps Buy.**

1. `DropPage` renders `<DropBuyButton onBuy={startCheckout} />`.
2. Raju taps. The button calls `onBuy("drop_hp_01")` and changes nothing itself.
3. `startCheckout` sets state in `DropPage`, the only owner of that state.
4. React renders `DropPage` again, and it passes new props down.

Data went down, one call went up, and nobody changed their own props.

> **Limits:** "a function of props" describes only the **render**. A component also reads state and context, so the same props can correctly draw different UI. If you read `Date.now()` or `Math.random()` during render, "same inputs, same output" is broken.

**Special cases:**

- **Changing props.** In development, React freezes the props object, so `props.price = 0` throws an error. In production it fails with no message, which is worse. Copy the value into a local variable.
- **`key` is not a prop.** `props.key` is `undefined` inside the component, because React keeps it for itself. If the component needs the ID, pass it again as `id`.

### 2. Typing props strictly with TypeScript

**In plain English:** TypeScript turns your props into a **contract** (agreed rules). The editor checks it on every use. So you catch a wrong or missing input while you type, not a viewer at 21:00.

**An everyday example:** a railway booking form. Fields with a star are required. Some boxes accept only certain values ("lower, middle, upper berth").

The clerk refuses a wrong mix before printing a ticket. But the clerk sees every passenger, and TypeScript checks only code that it can see at build time.

It never checks data that comes from an API while the app runs.

#### `type` or `interface`?

| | `type` | `interface` |
|---|---|---|
| Unions (variants) | Yes | No |
| Extending | With `&` | With `extends` |
| Declaration merging | No | Yes (rarely wanted for props) |

Both work. PulseStream uses **`type`** for props, because the best props types are unions (this shape or that shape), and an `interface` cannot be a union. Choose one rule and keep it.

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

Make a prop **required** unless there is a sensible default. A caller can forget every optional prop. For example, forget an optional `onBuy`, and you get a Buy button that does nothing.

> **Legacy vs modern:** The old way was `Avatar.defaultProps = { size: 'md' }` and `Avatar.propTypes = {...}`. React 19 **removed** both for function components. Use parameter defaults and TypeScript.

#### `children: ReactNode`

`ReactNode` means "anything React can show": elements, strings, numbers, lists of those, `null`, `undefined` and booleans (which show nothing).

```tsx
import type { ReactElement, ReactNode } from 'react';

type PanelProps = {
  heading: ReactNode;          // any renderable thing: text, an icon plus text, a component
  icon?: ReactElement;         // must be exactly one element (rarely needed)
  children: ReactNode;
};
```

Use `ReactNode` almost always. Use `ReactElement` only when you really need exactly one element.

#### Extending native element props

A wrapper (a component around a native element) should accept everything the native element accepts (`type`, `disabled`, `aria-*`, `onClick`). You should not have to type them all again:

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

- **`ComponentProps<'button'>`** includes **`ref`**. In React 19, `ref` is a normal prop for function components. So spreading `{...rest}` passes it through without `forwardRef` ([Chapter 4](#react-refs)).
- **`ComponentPropsWithoutRef<'button'>`** is the same without `ref`. Use it when you put the ref somewhere else or do not accept one.
- **`Omit<ComponentProps<'article'>, 'title'>`** removes a native prop that you define again. HTML's `title` is a text tooltip (hover hint). If `Card` uses `title` as a `ReactNode` slot, remove the native one, or the two types clash.

#### Discriminated unions for variants

A **discriminated union** is a choice of object types that share one fixed text field, such as `variant`. When you check that field, TypeScript knows which shape you have:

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

Now `<ProductCard variant="drop" product={p} />` is a **compile error** (the build fails). A Drop card without a `drop` and `onBuy` cannot exist. That is how you remove the sold-out Quick buy bug *before* anyone writes it.

**A worked example: the compiler checks your code.**

- On Thursday, Karan types `<ProductCard variant="drop" product={headphones} onBuy={startCheckout} />`. The editor underlines it at once: `drop` is missing.
- Meera copies code from search and writes a `variant="standard"` card with `onBuy`. She gets the opposite error.

The bug that caused 41 failed checkouts on Tuesday now only causes two red underlines.

This is how TypeScript checks a use of the component against the union:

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

You will see `const Card: React.FC<CardProps> = (props) => ...` in older code. PulseStream does not use it:

1. **It adds nothing.** Typing the props parameter gives the same checks, and TypeScript works out the return type.
2. **It works badly with generics** (types with a type parameter). A generic `Select` for any item type is easy as a normal function and hard with `React.FC`.
3. **History.** Before the React 18 types, `React.FC` added `children` to every component without saying so. That is fixed, but normal functions were still simpler.

It is not *wrong*, only extra. Write `export function Card(props: CardProps)`.

> **Limits:** types are removed at build time. If the feed API starts sending `variant: "flash"`, the `switch` matches nothing and shows nothing. Check data where it enters the app ([Chapter 8](#react-server-state)). Then let props types protect everything inside.

**Special cases:**

- **`Omit` on a union does not work on each member separately.** `Omit<ProductCardProps, 'layout'>` turns the union into one object with only the shared keys. Then checking `variant` no longer narrows the type. Use a helper that works on each member (`T extends unknown ? Omit<T, K> : never`), or omit from the base type.
- **`ReactNode` lets `0` through.** `{count && <Badge />}` shows a "0" on screen when the count is zero. Write `{count > 0 && <Badge />}`.

### 3. Why 23 booleans break

**In plain English:** every yes/no prop doubles the number of versions that a component can draw. Most of those versions were never designed or tested.

**An everyday example:** a hotel room with 23 unnamed light switches. Nobody knows what all 23 do together. Simran's six designs are like six named settings on one panel, such as "Reading", "Night" and "Wake up".

But a wrong light does no harm. A wrong card can sell a jacket that does not exist.

The **boolean trap** (too many true/false props) has three costs.

**Impossible states become possible.** `isSoldOut` and `hasQuickBuy` together mean nothing, but the types allow it, so someone will pass both one day. `isCompact` and `isFeatured` disagree about the image size. With `isLoading` and `isSoldOut`, which one wins?

**The number of mixes grows very fast.** Each boolean doubles the number of possible cards. Nobody can test 8 million cards, so nobody does.

**The component knows too much.** `ProductCard` knows about timers, wishlists, shipping, ratings, creators and stock bars. Every new screen adds another flag. Every flag adds an `if` somewhere in 640 lines.

The fix uses four steps:

| Many booleans | Replace with | Example |
|---|---|---|
| Flags that cannot be true together (`isDrop`, `isPreorder`, `isCompact`) | **One variant union** | `variant: 'standard' or 'drop' or 'upsell'` |
| "Show this?" flags (`showBadge`, `showCreator`, `showRating`) | **Slots**: pass the element, or do not | `badge={<HotBadge />}` |
| Facts about the data (`isSoldOut`, `isOnSale`, `isLowStock`) | **Calculate them** from the data | `product.stockLeft === 0` |
| Layout flags (`isHorizontal`, `isCompact`) | **One small list of choices (enum)** | `layout: 'grid' or 'list'` |

After the change, the props are `variant`, `product`, `layout`, `badge` and the variant's own callback and data. The impossible mixes no longer compile.

**A worked example: counting the cards.**

- Before: 2 to the 23rd = 8,388,608 possible cards.
- After: 3 variants × 2 layouts × badge or none = **12 at most**.
- In practice there are fewer, because the upsell card always uses the list layout.

QA can check twelve shapes, with one Storybook (component preview tool) story each.

"I drew six, and now you say twelve," says Simran. "Who draws the others?"

"Twelve is only the upper limit," says Karan. "And we can look at every one of them before lunch. Try that with eight million."

> **Limits:** not every boolean is a trap. `disabled`, `required` and `open` are separate on/off switches that copy HTML, and they are fine. The trap is booleans that **affect each other**. A union also removes only the impossible states that you described. It cannot stop a legal but wrong `variant="standard"` on a Drop product.

**Special cases:**

- **A boolean that later needs a third state.** `isOpen` often becomes "opening", "open" and "closing" when animations arrive. If a flag might grow, start with a list of text values.
- **Calculated facts can be old.** `stockLeft === 0` is only as fresh as the data. A saved feed can say "37 left" after the last pair sold. So the server must still reject the order.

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

**In plain English:** **composition** means building a component by putting other components into it, not by setting flags. You have used it in HTML for years. A `select` contains `option` elements. It does not take a `showOption3` attribute.

**An everyday example:** a tiffin (lunch box) carried by a Mumbai dabbawala (lunch delivery worker). It has fixed levels. The carrier delivers it on time without knowing if it holds dal or rotis.

The family fills each level. But a level has a fixed size, and a slot accepts anything React can show.

So a caller can put a video in the `eyebrow` slot (the small area above the title). Slots give up control to gain freedom.

**`children`** is the default slot:

```tsx
<Card title="Denim jacket, signed">
  <CreatorByline creator={priya} />
  <StockBar left={37} total={500} />
</Card>
```

`Card` does not know what a creator or a stock bar is. It only puts `children` in its body. The caller decides. For example, somebody puts a small video in it tomorrow, and not one line of `Card` changes.

**Named slots** are props that take elements. Use them when a component has *several* places to fill:

```tsx
<Card
  media={<ProductImage product={jacket} />}
  eyebrow={<HotBadge />}
  title={jacket.title}
  footer={<BuyRow price={jacket.price} />}
>
  <CreatorByline creator={priya} />
</Card>
```

No badge? Do not pass `eyebrow`. There is no more `showBadge`. The card's API says *where* things go. The caller says *what* goes there.

**A worked example: one Card, three places.**

| Surface | `media` | `eyebrow` | `footer` |
|---|---|---|---|
| Home feed, Mega Drop | Image with Hot badge | `Drop.Timer` | Price and Buy |
| Search result | Image | (empty) | Price and Add to cart |
| Checkout upsell | Small image | (empty) | Price and Add |

`Card` got no new prop for any row.

"And if I want a small Live now label on the search cards next week?" asks Rajesh.

"Then the search page puts it into `eyebrow`," says Karan. "One element, in one place. The card doesn't even notice."

> **Aha!** A slot moves a decision from inside the component (an `if` on a flag) to the place where you use it. There you pass an element or you do not. Each slot removes at least one boolean and its `if`. The caller's code then looks like the UI it creates.

> **Watch out!** Do not use `React.Children.map` and `cloneElement` to push props into `children`. react.dev lists both as legacy (old) APIs. The code breaks easily (when someone wraps a child in a fragment or another component) and is hard to type. Use named slots, or compound components with Context (next section).

> **Limits:** TypeScript cannot limit a slot to one component. Every JSX expression has the same type. So `eyebrow?: ReactElement` accepts a `<Spinner />` just as easily as a `<HotBadge />`. If you must keep them consistent, accept **data** (`badge?: 'hot' | 'new'`) and draw the element yourself.

**Special cases:**

- **Context depends on where an element is shown, not where you wrote it.** `<Drop.Timer />` is created in `ProductCard` but shown inside `Card`, under `Drop.Root`. So it finds the Drop context. If you move the Root inside `Card`, the same element breaks.

### 5. Compound components with Context

**In plain English:** some components are a **family** of parts that share state, like a `select` and its `option`s. A Drop card is one. The timer, stock bar and Buy button all need the Drop, its status (scheduled, live, sold out, ended) and the time left. Passing these to each part is repeated work. One `DropCard` with flags is the 23-boolean trap again. **Compound components** are the middle way:

```tsx
<Drop.Root drop={headphonesDrop}>
  <Drop.Timer />
  <Drop.Stock />
  <Drop.BuyButton onBuy={startCheckout} />
</Drop.Root>
```

`Drop.Root` calculates the shared state once and puts it in a **Context**. Each part reads what it needs. The caller decides which parts appear, in what order and layout.

**An everyday example:** a wedding. The planner (the Root) holds the one schedule. The cook, the DJ and the photographer (the parts) all read it.

The family decides which workers to hire and where they stand. But a worker in the wrong hall can still ask somebody.

A part outside its Root has no schedule at all, so `useDrop()` throws an error.

1. `createContext` creates a channel. Its default value, `null`, means "not inside a Root".
2. `Drop.Root` puts `<DropContext value={...}>` around its children. Since React 19, the context itself is the provider (`DropContext.Provider` still works).
3. Each part calls `use(DropContext)` (React 19) or `useContext(DropContext)` to read the nearest provider.
4. A small `useDrop()` helper **throws a clear error** outside a Root. This is better than an unclear null crash later.

```mermaid
flowchart LR
  R["Drop.Root<br/>drop, status, time left"] -.->|"context"| T["Drop.Timer<br/>reads status and time"]
  R -.->|"context"| S["Drop.Stock<br/>reads stock"]
  R -.->|"context"| B["Drop.BuyButton<br/>reads status, calls onBuy"]
  P["Caller"] -->|"chooses parts, order, layout"| R
```

Trade-offs to know:

- **Hidden link.** A part only works inside its Root. The error message in `useDrop()` shows this clearly during development. But the types cannot force the rule.
- **Extra renders.** Every part that reads the context renders again when the value changes. Here that is once a second for the timer, which is fine. For fast-changing data in big trees, it is not ([Chapter 7](#react-context-state)).
- **Server Components.** Context works only in Client Components. Also, the parts may be properties of one exported object (`Drop.Timer`). Then a Server Component cannot read a property from that client module's export, and React reports an error. Export each part by name too (`DropTimer`), so server code can import it directly ([Chapter 12](#react-server-components)).

**A worked example: the last pair sells.** On Drop night (the time is illustrative), stock reaches zero. `Drop.Root` renders again and calculates `status: 'sold-out'` once. In the **same** commit:

- `Drop.Timer` returns `null`,
- `Drop.Stock` shows "0 of 500 left",
- `Drop.BuyButton` shows "Sold out" and turns itself off.

The screen never shows the timer as "live" and the button as "sold out", because all three read one value.

> **Limits:** parts agree only under the **same** Root. Two Roots for one Drop (in the feed and in a pop-up) calculate status separately. They can disagree for up to one tick (second). For example, the pop-up already says that the Drop is open, and the feed still counts down. If widgets across the page must agree, move the value higher or into a store ([Chapter 7](#react-context-state)).

**Special cases:**

- **Roots inside Roots: the nearest wins.** A Drop card on a Drop page may forget its own `Drop.Root`. No error appears. Its parts read the **page's** Drop without any sign. Wrap every card in its own Root.

> **Legacy vs modern:** Older compound components used `React.Children.map` with `cloneElement` to pass state to direct children. A `div` around a part broke it. Context reaches any depth, so wrappers and layouts are fine.

### 6. Render props vs custom hooks

**In plain English:** both share **logic** between components. A **render prop** is a prop (often `children`) that is a *function returning JSX*. The component calls it with some data:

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

**An everyday example:** a hook is a recipe card that you take home and cook yourself. A render prop is a restaurant kitchen that cooks the meal but sends the waiter to ask, "How would you like your eggs?"

The kitchen may ask 30 times in one meal, once per row, so your answer must be quick.

Hooks are now the usual way to share logic. They add no extra layers, you can combine several, and they are easy to test ([Chapter 6](#react-custom-hooks)). Render props are still useful when the component must **own something in the tree** and only hands over part of the drawing:

- **A list that decides which items exist.** A virtualised list draws only the visible rows. So it must call you once per row: `renderItem={(item) => <Row item={item} />}` ([Chapter 11](#react-performance)).
- **A component that must own a DOM element** that a hook cannot create. Examples are a measured wrapper or a portal target (a place elsewhere in the page).
- **Headless (unstyled) widgets** that give each item the props it needs (`getItemProps`) inside a loop that they control.

> **Legacy vs modern:** Before hooks, teams shared logic with render props and **higher-order components** (HOCs: a function that wraps a component), like `withCountdown(DropCard)`. HOCs hid where props came from, had clashing prop names and made very deep trees in DevTools. Today: hooks for logic, render props only when the component must own the loop or the element, and HOCs almost never.

**A worked example: 5,000 chat messages.** During a Mega Drop, the chat holds 5,000 messages, but only about 30 fit on Raju's screen (illustrative). A virtualised list calls your `renderItem` about 30 times for each scroll position, not 5,000 times.

A hook could calculate which rows are visible. But only the list can own the scroll box and the empty spacers that it measures.

> **Limits:** a render prop is a new inline function on every render of the parent. So a list wrapped in `memo` cannot skip work unless you keep the function the same (or the React Compiler does). Three render props also nest three levels deep. Hooks were created to remove that shape.

**Special cases:**

- **No hooks inside the render function.** `renderItem` runs inside the list's render, in a loop. So `useState` there breaks the rules of hooks ([Chapter 6](#react-custom-hooks)). Return `<Row item={item} />` and put the hook in `Row`.
- **Keys belong to what you return.** The list cannot guess identity. So the element you return needs a fixed `key`, or rows swap state when Raju scrolls.

### 7. Polymorphic `as` components

**In plain English:** a **polymorphic** (many-shaped) component can render as different elements. A design system `Button` is sometimes a `button` (an action) and sometimes an `a` (a link to another page), with the same look:

```tsx
<Button onClick={follow}>Follow</Button>
<Button as="a" href="/drops/headphones" intent="secondary">View Drop</Button>
```

The typing method: make the component **generic** over the element type `E`, and take the props of whatever `E` is:

**An everyday example:** an actor wears one costume and plays a doctor in Act 1 and a postman in Act 2. The costume (the classes) stays. The lines (the allowed props) change with the role.

But an audience forgives a postman who talks like a doctor. Keyboards and screen readers do not forgive an `a` that behaves like a `button`.

```tsx
import type { ComponentProps, ElementType } from 'react';

type BoxProps<E extends ElementType> = { as?: E } & Omit<ComponentProps<E>, 'as'>;

export function Box<E extends ElementType = 'div'>({ as, ...rest }: BoxProps<E>) {
  const Component: ElementType = as ?? 'div';
  return <Component {...rest} />;
}
```

With `as="a"`, TypeScript works out that `E` is `'a'`, so `href` is allowed. Without `as`, `E` is `'div'`, and `<Box href="/x" />` is a type error. The production `Button` below adds variants on top.

> **Try this yourself:** paste `Box` into a `.tsx` file. In your editor, hover over `<Box as="a" href="/x" />` and `<Box as="label" htmlFor="qty" />`. Now try `<Box as="a" htmlFor="qty" />` and read the error. The props follow the element.

> **Watch out!** Polymorphism can produce markup that is **not accessible** (some people cannot use it). `<Button as="div" onClick={...}>` looks like a button, but users cannot reach it with Tab or press it with Enter or Space. Limit `as` to elements that make sense (`button`, `a` or a router `Link`). Or accept only an `href` and choose the element yourself. [Chapter 13](#react-a11y-design-system) explains element meaning.

Another way is the **`asChild` pattern** from Radix UI. `<Button asChild><Link to="/drops" /></Button>` moves the button's props and classes onto the single child element. It avoids heavy generics, but you need a small "Slot" helper. Both ways are fine. Choose one for each design system.

**A worked example: what reaches the DOM.**

- `<Button onClick={follow}>` renders a `button` with `type="button"`, so it never submits a form by accident.
- `<Button as="a" href="/drops/headphones">` renders an `a` with no `type`. `href` is allowed only because `E` is `'a'`.
- `<Button as={Link} to="/drops">` takes its props from the type of `Link`.

> **Limits:** polymorphism shares **looks**, not **behaviour**. Links and buttons differ in keys (Enter only, or Enter and Space), in what screen readers say and in what "disabled" means. Deep generics also slow the type checker and give error messages that are hard to read. So allow only a few elements.

**Special cases:**

- **You cannot disable a link.** `<Button as="a" disabled>` still opens the page. Tailwind's `disabled:` style never applies, because `a` has no `:disabled` state. Remove the `href`, add `aria-disabled="true"` and style that.

### 8. Controlled vs uncontrolled component APIs

**In plain English:** there are two choices. In **controlled**, the parent owns the value and the component only shows it. In **uncontrolled**, the component keeps its own value, and the parent only sets the starting value.

**An everyday example:** a hotel thermostat (temperature dial). In a cheap hotel, you turn the dial and the room keeps your setting (uncontrolled). In a smart building, the dial shows what the building says.

Turning it sends a request that the system may refuse (controlled). But a smart building tells you that it refused.

A controlled component whose parent ignores `onValueChange` only looks frozen.

You know this from normal HTML inputs:

- **Controlled**: the parent owns the value. `<input value={qty} onChange={...} />`. The input shows exactly what the parent says.
- **Uncontrolled**: the component owns the value. `<input defaultValue={1} />`. The parent sets a starting value and reads changes if it wants.

Your own components can offer the same choice. PulseStream's `QuantityStepper` is uncontrolled on the product page (it only needs a starting value). It is controlled in the cart (the cart owns quantities). The props type does not allow mixing the two:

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

(`useState` is imported from `react`.) The `never` method is a discriminated union on whether a prop is *present*. If you pass `value`, you must pass `onValueChange`. If you pass `value` and `defaultValue` together, TypeScript refuses.

> **Watch out!** Never change a component between controlled and uncontrolled while it is on screen (for example, `value={maybeUndefined}`). React warns about this for HTML inputs, and your own components will behave strangely too. Decide where you use it and keep that choice.

**A worked example: the cart limits quantity to stock.** Three jackets are left.

1. Raju taps + at 2. The stepper asks for 3, the parent accepts, and the screen shows 3.
2. He taps + again. The stepper asks for 4. The parent limits it to the stock and passes `value={3}` back with an "Only 3 left" hint.

"And if the stepper keeps its own number?" asks Simran.

"Then it shows 4," says Karan. "There are three jackets, and our screen promises four."

**If the parent must be able to say no, make it controlled.**

> **Limits:** an uncontrolled component reads `defaultValue` once, when it first appears. So the parent cannot reset it by changing that prop. Change its `key` instead ([Chapter 3](#react-state/h-11-resetting-state-with-key)). A controlled component makes the parent answer every change, so a slow parent makes typing feel slow.

**Special cases:**

- **`value` with no handler.** `value={qty}` with no `onValueChange` gives a stepper that never moves. The union type above makes it a compile error.
- **`undefined` first, a number later.** `value={cart?.qty}` starts uncontrolled while the cart loads, then changes. Pass a real value, or render after the data arrives.

### 9. Container and presentational, in a hooks world

**In plain English:** some components only draw. Others fetch data and decide. If the drawing components have no app logic, you can reuse them. For example, the same `Avatar` works in the feed, in the chat and at checkout, because it never asks where it is. Hooks made the old data-fetching wrapper mostly unnecessary.

**An everyday example:** a restaurant. Waiters serve what the kitchen sends and never go to the market. The kitchen buys, cooks and decides. But in React, one component can do both, and for small features that is often right.

In 2015, Dan Abramov made a split popular. **Container** components fetch data and hold state. **Presentational** components receive props and draw UI. In 2019 he added a note to that article. He said he no longer suggests this split, because hooks let you share logic without the extra layer.

The useful core remains:

- **Design system components are presentational.** `Card`, `Button` and `Avatar` take props and draw. They do no fetching and hold no app state. So you can reuse, test and document them easily.
- **Logic lives in hooks**, not in wrapper components. Use `useDrop(dropId)` instead of `DropContainer`.
- **Feature components combine both.** `DropCardForFeed` calls the hooks and draws design system parts.
- **Server Components bring the split back in a natural way.** In [Chapter 12](#react-server-components), a server component fetches (the old "container" job). It passes plain data to client components that handle user actions.

**A worked example:** `DropCardForFeed` calls `useDrop(dropId)` for data. Then it renders `ProductCard` and `Drop` parts. `ProductCard` never sees a query key. So Storybook shows all twelve shapes without fake network calls.

> **Limits:** "presentational" does not mean "no state". A `Card` that remembers if its menu is open is still presentational. The rule is about **app** state and fetching, not about `useState`. If you move UI-only state out, the component grows 20 props again.

### 10. Styling: why the timer turned red

**In plain English:** the whole page can see a normal CSS class. When two rules are equally strong, the one loaded last wins. In a single-page app, the load order depends on where each user has been.

**An everyday example:** a notice board in a student hostel. If two notices have the same title, the newer one on top wins. The Drop team pinned "TIMER: grey".

Weeks later, checkout pinned "TIMER: red" for its own timer. But on a real board you can see both notices.

In the browser, you cannot see the losing rule unless you open DevTools.

CSS was made for documents, not components. Two of its default behaviours cause trouble:

- **Global names.** `.timer` applies to every element with that class, everywhere.
- **Order matters.** With equal specificity (strength of a rule), the rule that appears **later** wins.

In a Vite SPA, each page's CSS is added as a `<style>` or `<link>` tag when its code first loads. It **stays** after you leave the page. So the styles depend on **which pages this user visited**, and in what order.

```mermaid
sequenceDiagram
  participant K as Raju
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

There are four types of fix.

**A worked example: why QA never saw it.** Both `.timer` rules are equally strong, so the order decides.

- QA, new tab, Drop page only: only `drop.css` loads, so grey.
- Raju, Drop page, then checkout, then back: `checkout.css` loads after `drop.css`, so red and bold.
- A viewer who opened checkout first: `drop.css` loads last, so grey again.

The same code gives three results, decided by browsing history.

> **Limits:** CSS Modules keep **class names, ids and keyframes** (animation names) local, not every selector. A `button { }` or `:root { }` rule in a `.module.css` file is still global. Local names also do not solve two clashing classes on the **same** element. `tailwind-merge` and cascade layers solve that.

**Special cases:**

- **CSS outside a layer beats CSS inside a layer.** Tailwind v4 puts its utilities in `@layer utilities`. So any stylesheet with no layer, such as one from a third-party widget, beats every utility, however strong. Import it into a layer: `@import "vendor.css" layer(vendor);`.
- **Pages loaded later can appear without styles for a moment.** A page's CSS can arrive after its HTML. React 19's `link` with `precedence` waits for the stylesheet before it shows the Suspense boundary.

#### Option A: global CSS with discipline

Naming rules such as BEM (`drop-card__timer--urgent`) and **cascade layers** (`@layer`, which set the order of groups of rules) reduce clashes. But they depend on everyone remembering every rule. For example, one tired person writes a plain `.badge` on a Friday evening, and the rule is broken for the whole app. Global CSS is still right for a **small** layer: resets, basic text styles and design tokens as CSS variables.

#### Option B: CSS Modules

A **CSS Module** is a normal CSS file named `*.module.css`. The build tool changes each class name into a unique one (like `_timer_1x8k2_1`). It gives you an object that maps your names to the real ones:

```tsx
import styles from './DropTimer.module.css';

<p className={styles.timer}>…</p>   // renders class="_timer_1x8k2_1"
```

`checkout.module.css` can have its own `.timer`, and the two never meet. Vite and Next.js support CSS Modules with no setup. You still write real CSS (animations, complex selectors), with no extra cost while the app runs.

#### Option C: Tailwind CSS v4

**Tailwind** gives you small **utility classes** that each do one thing (`text-sm`, `font-bold`, `text-danger-500`). You combine them in your JSX. There are no custom class names to clash. The build creates CSS only for classes that you use. Version 4 is **CSS-first**: by default there is no `tailwind.config.js`.

- Your stylesheet starts with `@import "tailwindcss";`.
- Design tokens live in an `@theme` block as CSS variables. `--color-brand-500` creates `bg-brand-500`, `text-brand-500` and similar. `--font-display` creates `font-display`. `--radius-card` creates `rounded-card`.
- In Vite, the `@tailwindcss/vite` plugin does the work (Next.js uses the PostCSS plugin, `@tailwindcss/postcss`).
- It finds your class names by reading your source files. `@source` adds folders that it would miss.
- You can change variants such as dark mode with `@custom-variant`.

Helpers that make it easier in big projects:

- **`clsx`** joins class names with conditions: `clsx('p-4', urgent && 'text-danger-500')`.
- **`tailwind-merge`** makes the *last* clashing class win: `twMerge('px-4', 'px-2')` gives `px-2`. Without it, both stay, and the order in the stylesheet decides. Teams put both in a `cn()` helper.
- **A variant helper** such as `class-variance-authority` (`cva`) turns typed props like `intent` and `size` into lists of classes.
- **`prettier-plugin-tailwindcss`** sorts classes into the same order every time.

> **Watch out!** Tailwind finds classes by **reading your source code as text**. It cannot see `` `bg-${color}-500` `` built while the app runs, so it never creates that class. Write full class names (`urgent ? 'bg-danger-500' : 'bg-brand-500'`), or map values to full names in an object. For values that really change, such as a progress width, use an inline `style`.

#### Option D: CSS-in-JS

**Runtime CSS-in-JS** libraries (styled-components, Emotion) let you write CSS in JavaScript, often using props. They create and add the CSS **while your components render**. React even added `useInsertionEffect` for the authors of these libraries. They fit badly in a modern setup:

- **Server Components cannot use them directly.** They need React Context and the browser, so styled components must be Client Components.
- **Streaming SSR (sending HTML in pieces) needs extra setup.** The server must collect styles for each piece. Next.js documents a "style registry" for this.
- **Cost while the app runs**, on the main thread. You notice it on slow phones.
- **Less progress.** The people who maintain styled-components announced maintenance mode (fixes only) in 2025. Check its README.

**Zero-runtime CSS-in-JS** also keeps styles in TypeScript, but creates plain CSS at **build time**: vanilla-extract, Panda CSS, StyleX (from Meta) and Linaria. Plain CSS files work with Server Components and streaming. Check each tool's support for your build tool.

> **Aha!** React 19 can manage stylesheets too. Put `<link rel="stylesheet" href="..." precedence="default" />` in a component. React removes duplicates, orders it by `precedence` and, with Suspense, waits for it before it shows the content. Check the `link` page on react.dev.

> **Mini-challenge:** After the red timer fix, a teammate suggests keeping `checkout.css` global but renaming its class to `.checkout-timer`. Does that fix this *type* of bug, or only this one case? What would you require instead?

<details><summary>Answer</summary>

Only this one case. The next common name (`.badge`, `.price`, `.title`) in any page loaded later will leak the same way. It affects only users who visited that page first, so QA rarely sees it.

Require local styles by design: CSS Modules or Tailwind utilities for component styles, and global CSS only for resets and tokens. Also add a lint or review rule that rejects new global class selectors.

</details>

## Trade-offs and anti-patterns

There is more than one good way to build a card. Two questions help you choose: who must be able to decide, and what must never happen?

### Component API patterns

"Which of the six is the best?" asks Rajesh.

"None of them," says Karan. "Read the column **When NOT to use** first. After that, only one or two are left."

| Pattern | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Variant union | Removes impossible mixes | A few different designs of one component | Variants share almost nothing (split them) | Errors at build time, a `switch` that must cover all cases | One more union to maintain |
| `children` and slots | The caller decides the content | Layout components: cards, dialogs, pages | You need strict control over what goes inside | Very small APIs, no flags | Less consistent if used badly |
| Compound + Context | Parts share state, the caller controls layout | Families: Drop, tabs, menus, accordions | Two parts with little shared state | Flexible, easy to read markup | Hidden link between parts; client only |
| Custom hook | Share logic, not markup | Countdown, media queries, subscriptions | The logic needs to own DOM or a loop | Easy to combine and test | Each caller writes JSX |
| Render prop | The component owns the loop or element | Virtualised lists, headless widgets | Sharing plain logic (use a hook) | Exact control for each item | Nesting, inline functions |
| Polymorphic `as` | One look, many elements | Design system Button, Text, Box | Elements with different meanings | Reuse styles across tags | Hard generics; accessibility risk |

### Styling options

"Global CSS made our timer red," says Meera. "So we forbid it?"

"Not all of it," says Simran. "Somebody has to say once what our purple is." In the last column, every option has a job, even that one.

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
| A boolean for every visual difference | Impossible states, mixes you cannot test | Variant union, slots, calculated facts |
| Copying props into state | The card shows old data after the parent changes | Read props directly; calculate during render |
| `React.Children.map` plus `cloneElement` | Breaks when a child is wrapped | Slots or Context |
| Compound parts without a guard (safety check) | "Cannot read properties of null", far from the real cause | A `useDrop()` that throws a clear message |
| `as="div"` on a clickable component | Keyboard and screen-reader users can't use it | Restrict `as`; use real buttons and links |
| Common class names in global CSS | Styles leak between pages in an SPA | CSS Modules or Tailwind |
| Tailwind class strings built while running | Classes are missing in production | Full class names or inline `style` |
| Joining Tailwind overrides without `tailwind-merge` | The override sometimes does not apply | `cn()` with `twMerge` |

### Legacy vs modern

| Legacy | Modern | Why |
|---|---|---|
| `defaultProps`, `propTypes` | Parameter defaults, TypeScript | Removed for function components in React 19 |
| `React.FC` | Plain function with typed props | Simpler; works with generics |
| `forwardRef` | `ref` as a prop, via `ComponentProps` | Not needed since React 19 |
| HOCs (`withTheme`, `withCountdown`) | Custom hooks | Clear data flow, no name clashes |
| `Children.map` plus `cloneElement` | Slots and Context | Still works with wrappers |
| `Context.Provider` | `<Context value>` | Shorter; both work in 19 |
| Runtime CSS-in-JS by default | Tailwind, CSS Modules, zero-runtime | Server Components, streaming, speed |

### How to choose

**Start with props and `children`. When a component gets a "show this?" flag, add a slot. When it gets modes that cannot happen together, add a variant union. When several parts share state, make them compound components. Share logic with hooks. Style with tokens: Tailwind for most UI, CSS Modules for the hard parts, and global CSS only for resets and variables.**

Here is the component API part of that rule as a decision flow:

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

> **Mini-challenge:** Simran wants a `Dialog` (pop-up box) with a title, a body and optional footer buttons. It has one "is it open?" state, which the close button, the background and the Escape key all change. A menu three components away must be able to open it too. Which patterns do you combine?

<details><summary>Answer</summary>

- Slots (`title`, `footer`, `children`) for the content.
- Compound components (`Dialog.Root`, `Dialog.Close`, `Dialog.Content`), because several parts share the open state.
- A controlled API (`open` plus `onOpenChange`), so the far-away menu can own `open`. Simple uses stay uncontrolled.

The one thing you do not add is `showFooter`.

</details>

## The production code

Rajesh's Mega Drop card is due on Friday, so the order matters. First the design values, then a typed button, then a card with slots. The Drop card comes last, built from those parts.

> [!CAUTION]
> With Tailwind, write complete class names. A class name that you join together at run time may be missing in production.

PulseStream Web, month 2: Vite + React 19.3, strict TypeScript and Tailwind CSS v4. It uses CSS Modules where real CSS is clearer.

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

**`src/features/drops/DropTimer.module.css`** (CSS Modules: this `.timer` cannot clash with the one in checkout)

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

A sold-out Drop can no longer show a working Buy button. The button reads `status` from the same place as everything else, and `disabled` follows from it.

> **Mini-challenge:** Rohan notices that `DropStock` renders again every second and wraps it in `memo`. Does it stop? What would stop it?

<details><summary>Answer</summary>

No. `DropStock` reads `DropContext`, and `DropRoot` builds a new value every second (`msLeft` changes). So every reader renders again, with or without `memo`.

Splitting the context would stop it: one that rarely changes for `drop` and `status`, and one that ticks, which only `DropTimer` reads. For a small bar it is not worth it. For a heavy chart it is ([Chapter 7](#react-context-state)).

</details>

Here are the four statuses that `getStatus` can return, with the Buy button's label in each:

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

And Rajesh's Mega Drop card, on Friday, is one use of the component, not a new component:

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

"So a new yes-or-no prop is forbidden?" asks Rajesh.

"No," says Simran. "But whoever adds one has to answer a question first." It's the second box:

- [ ] Props are typed with `type`. No `React.FC`, no `defaultProps`, no `propTypes`.
- [ ] Code review marks any new **boolean** prop on a shared component and asks: variant, slot, or calculated from data?
- [ ] Modes that cannot happen together are discriminated unions, drawn with a `switch` that covers every case.
- [ ] Wrappers of native elements extend `ComponentProps` of that element and spread the rest, so `ref`, `aria-*` and events pass through.
- [ ] Compound parts throw a clear error outside their Root. Parts are also exported by name for Server Component imports.
- [ ] Polymorphic components limit `as` to interactive elements. The Button defaults to `type="button"`.
- [ ] Components that accept `value` also accept `onValueChange`, and the types do not allow `value` together with `defaultValue`.
- [ ] No global class names except in the base layer. Component styles are Tailwind utilities or CSS Modules.
- [ ] All colours, radii and shadows come from tokens. A lint or review rule rejects raw hex colour values in components.
- [ ] Tailwind class names are always complete strings. Changing values use inline `style`.
- [ ] Class overrides go through `cn()`. The Prettier plugin sorts classes in CI.
- [ ] Before adding a runtime CSS-in-JS library, the team checks Server Component and streaming support ([Chapter 12](#react-server-components)).

## War stories

All three looked fine to the people who built them. Before you read a fix, ask yourself which test would have found it.

> **Production war story: the clickable card that nobody could reach with Tab.** This is a common public pattern. A whole product card is made clickable with `<div onClick>`, or a polymorphic component is rendered `as="div"`. It works with a mouse. But keyboard users cannot reach it, and screen readers read it as plain text. So an accessibility audit (check) fails.
>
> The reliable fix is a real link around the title and real buttons for actions. If needed, stretch the link over the card with CSS. PulseStream's `ButtonElement` type exists so that the bad version cannot compile.

> **Production war story: the classes that disappeared in production.** A PulseStream engineer built badge colours as `` `bg-${tone}-500` ``. Development looked fine, because other files happened to use the same classes. In production, `bg-warning-500` was never created (no file had that full string). The "Low stock" badge had no background colour. The fix: an object that maps each tone to a complete class name.

> **Production war story: the override that only worked sometimes.** A team passed `className="px-2"` to the shared `Button`, whose base classes included `px-4`. Both were put on the element. The order in the stylesheet, not the order in the attribute, decided the winner. When class joins went through `cn()`, the caller's class won every time.

## Interview corner

"I never use booleans," says a candidate.

"Not even `disabled`?" asks Karan.

A rule without its limit is only half an answer. So say both aloud, the rule and the limit, before you read ours.

**Q: Why avoid many boolean props on a component? What do you use instead?**
Each boolean doubles the possible states, and many mixes are impossible or untested. Replace modes that cannot happen together with a discriminated union `variant`. Replace "show this?" flags with slots or `children`. Calculate data facts (sold out, on sale) from the data. More in [Tier 1](#react-interview-tier1).

**Q: How do compound components share state, and what are the trade-offs?**
A Root component provides a Context value. Parts read it with `use` or `useContext` at any depth. Trade-offs: a hidden link between parts (guard it with a hook that throws), all readers render again when it changes, and they work only as Client Components. Follow-up questions are in [Tier 2](#react-interview-tier2).

**Q: When would you still use a render prop instead of a hook?**
When the component must own part of the tree. One example is a virtualised list that draws only visible rows. Others are a component that owns a DOM element or portal. Another is a headless widget that gives props to each item inside its own loop.

**Q: Your design system must work in Next.js Server Components with streaming. How do you style it?**
Avoid runtime CSS-in-JS. Use plain CSS files made at build time: Tailwind with tokens in `@theme`, CSS Modules or a zero-runtime library. Keep interactive pieces as small Client Components. Architect follow-up questions are in [Tier 3](#react-interview-tier3).

**Q: Live coding: type a polymorphic `Button` that accepts `href` only when it renders an `a`.**
Make it generic over `E extends ElementType` and take `as?: E`. Intersect with `Omit<ComponentProps<E>, keyof OwnProps>`, and default `E` to `'button'`. Restrict `E` to interactive elements. See [practical](#react-interview-practical).

## Check your understanding

1. Every call site today passes a sensible combination of the 23 booleans. Why is a variant union still better?

<details><summary>Answer</summary>

The types still allow 8,388,608 mixes, and nothing stops a future use from passing a meaningless one, as the sold-out Quick buy did. A union makes those fail to compile.

</details>

2. You render `<Drop.Timer />` outside any `Drop.Root`. What happens? What if the context had a default value instead of `null`?

<details><summary>Answer</summary>

`useDrop` throws a message that names the fix. A default value would show something that looks right but is wrong, and you would find it much later.

</details>

3. A virtualised list of 5,000 comments: custom hook or render prop?

<details><summary>Answer</summary>

A render prop, because the list must own the scroll box and decide which rows exist. A hook cannot own the elements that the list measures.

</details>

4. `` className={`bg-${tone}-500`} `` works on a teammate's machine. What happens in production?

<details><summary>Answer</summary>

Tailwind reads the source text and never sees `bg-warning-500` written in full, so the class can be missing. Map each tone to a complete class name.

</details>

5. Why did the red timer appear only for some viewers?

<details><summary>Answer</summary>

The CSS of a page is added on the first visit and never removed. Viewers who had visited checkout had its equally strong `.timer` rule loaded later, so it won. New tabs never loaded it.

</details>

## Key takeaways

1. **A component is a function of props**: read-only inputs, data flows one way, and `children` is just a prop.
2. **Type props as contracts**: required by default, parameter defaults, `ReactNode` slots, `ComponentProps` for native elements, no `React.FC`.
3. **Booleans multiply states.** Use variant unions for modes, slots for optional parts, and calculate facts from data.
4. **Composition is better than settings**: slots move decisions to the place where you use the component.
5. **Compound components** share state through Context and let callers control layout. Guard them.
6. **Use hooks for logic. Use render props only when the component must own the loop or element.**
7. **Polymorphic components need strict types and correct element meaning.**
8. **Offer controlled and uncontrolled APIs on purpose**, with types that do not allow mixing.
9. **Global CSS leaks in SPAs.** Keep styles local with CSS Modules or Tailwind. Keep global CSS for resets and tokens.
10. **Tailwind v4 is CSS-first** (`@import "tailwindcss"`, `@theme`, `@tailwindcss/vite`). With Server Components, choose plain CSS over runtime CSS-in-JS.

## Next steps

- [Chapter 3 · State as a snapshot: useState and useReducer](#react-state)
- [Chapter 13 · Accessibility, design systems and i18n](#react-a11y-design-system)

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
