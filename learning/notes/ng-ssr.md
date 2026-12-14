---
title: Chapter 12 · SSR, hydration and Core Web Vitals
track: Angular
date: 2026-12-01
summary: How QuickCart fixed an empty shell for crawlers and link previews, a 5.8-second LCP on a budget phone, layout shift and hydration mismatches with per-route render modes, incremental hydration, NgOptimizedImage, budgets and real-user Core Web Vitals.
---

## In short

A single-page app sends the browser an empty page plus a lot of JavaScript, and asks the browser to build everything. That's fine on a fast laptop. On a budget phone over patchy mobile data it's slow, and to a crawler or a link-preview bot it's a blank page.

**Server-side rendering (SSR)** and **prerendering** send real HTML first. **Hydration** then wakes that HTML up without throwing it away. **Incremental hydration**, the default in v22, wakes up only the parts a shopper actually reaches for.

This chapter covers:
- choosing a render mode per route;
- the causes of hydration mismatches and how to avoid them;
- what crawlers need;
- the three **Core Web Vitals** (LCP, INP and CLS), and which Angular features move each one;
- how to measure them where it counts: on real phones like Asha's.

## The crisis

### Year 3, six weeks before the EU and US launch

**Monday 09:10.** A marketing lead pastes a product link into the launch channel to test the campaign. The link-preview card says "QuickCart". There's no image, no price and no description. She tries ten more products and gets ten identical cards.

**Monday 10:30.** An SEO consultant hired for the launch sends a crawl report:

| Product URLs crawled | With a unique `<title>` | With a meta description | Average HTML size |
|---|---|---|---|
| 11,400 | 0 | 0 | 2.1 kB |

Every page's body is the same: an empty `<qc-root></qc-root>` plus script tags. "Google can run your JavaScript," the consultant writes, "but it renders in a second, later pass, and on its own schedule. Most link-preview bots and many other crawlers never run JavaScript at all. To them, your store is empty."

**Monday 14:00.** Chetan Mehta's real-user dashboard has a new filter for budget Android phones on mobile networks. For product pages, **LCP** at the 75th percentile is **5.8 seconds**. LCP (Largest Contentful Paint) is when the biggest thing on screen, usually the product photo, finishes painting. Google's "good" threshold is 2.5 seconds.

You borrow a phone like Asha's, Chetan's reference shopper on a budget Android phone with patchy data, and record one product page load:

```text
0.0-0.9 s  HTML arrives: an empty shell
           (the origin is far away, so TTFB is 0.9 s)
0.9-2.6 s  main.js downloads: 480 kB compressed
           over a shaky 4G connection
2.6-3.4 s  JavaScript parses, compiles and bootstraps
           on a slow CPU (screen: a spinner)
3.4-4.3 s  the app asks the API for the product:
           another long round trip
4.3-5.8 s  the product photo downloads: a 2.4 MB,
           4,000-pixel JPEG from the seller
5.8 s      LCP. The photo is finally on screen.
```

Then the page **moves**. The photo had no reserved space, so it pushes the price and the buttons down 380 pixels as it appears. A cookie banner slides in at the top and pushes everything down again. The reviews widget loads and pushes things a third time. **CLS** (Cumulative Layout Shift, which scores how much the page jumps around) is **0.27**. "Good" is 0.1 or less. In a support ticket, Asha says she tapped **Add to wishlist** three times by accident, because **Add to cart** kept moving out from under her thumb.

Here's that visit from Asha's side of the screen:

```mermaid
journey
  title Asha opens a product page, before the fix
  section Loading
    Taps a product link: 3: Asha
    Watches a spinner while the JavaScript boots: 1: Asha
    Sees the photo at last, 5.8 seconds in: 2: Asha
  section Shopping
    Price and buttons drop 380 pixels: 1: Asha
    Cookie banner pushes everything down again: 1: Asha
    Taps Add to wishlist instead of Add to cart: 1: Asha
```

**Tuesday 16:00.** Yash Saxena runs `ng add @angular/ssr` on a branch. Product titles appear in the HTML at last. Then:
- **The server crashes:** `ReferenceError: localStorage is not defined`. The "recently viewed" service reads `localStorage` in its constructor, and Node has no `localStorage`.
- **After he fixes that, the browser console fills with NG0500 errors** (hydration mismatches) on product pages.
- One seller's description HTML puts a `<div>` inside the `<p>` it's bound to.
- The "order in the next 2 hours for same-day dispatch" banner chooses its `@if` branch from `new Date().getHours()`. The server runs in UTC, and Asha's phone doesn't.
- A vendor's review widget rewrites its own DOM as soon as it loads.

**Wednesday 11:00.** Naina Oberoi, the CTO, asks her usual question: "What does it cost? We're adding servers to what used to be static files." Hema Wadhwa, the CFO, adds hers: "And the EU launch campaign is paying for links that preview as a blank card."

Riya Malhotra draws three boxes on the whiteboard:
1. **What HTML do we send for each route?**
2. **How does the browser take over that HTML without throwing it away?**
3. **How do we know it's fast for Asha, not just for us on office Wi-Fi?**

"Six weeks," says Naina.

"Enough," says Riya, "if we don't try to server-render the cart."

## How it works in plain English

### Four ways to serve a page: the restaurant

**In plain English:** a page's HTML can be built in the shopper's browser, on your server for each visit, or once at build time. Each choice moves work, cost and freshness to a different place.

Think of the four rendering strategies as four ways a restaurant can feed you:

- **Client-side rendering (CSR) is a meal kit.** The restaurant hands you a box of ingredients (JavaScript) and a recipe, and you cook at home. Delivery is instant, because the box is small and the same for everyone, but you eat late, especially on a weak stove like Asha's phone. A food critic peering in the window sees an unopened box.
- **Server-side rendering (SSR) is cooked to order.** The kitchen cooks your dish when you arrive and brings it out plated. You eat sooner, and the critic sees real food. But the kitchen works for every single guest, which costs servers, and a slow kitchen means a slow first plate (TTFB, time to first byte).
- **Static site generation (SSG, which Angular calls prerendering) is the pre-made sandwich in the chiller.** It was made this morning, at build time, so it's handed over instantly and costs almost nothing per guest. It's only as fresh as the moment it was made.
- **Hybrid is a real restaurant, which does all three.** The bread basket is pre-made (prerender). The mains are cooked to order (SSR). The flambé is finished at your table (CSR), because it's personal and has to happen in front of you.

**Hydration** is what happens after the plate arrives. The food looks perfect, but you can't eat until the waiter brings cutlery: the JavaScript that attaches event listeners and state. **Non-destructive hydration** uses the plate that's already on the table. The old, destructive approach took the plate away and re-plated everything in front of you, which made the page flicker. **Incremental hydration** brings cutlery only for the dishes you actually reach for. **Event replay** is the waiter remembering that you asked for salt while he was still fetching the forks.

Where the analogy breaks: a restaurant can't serve the same plated dish to a thousand guests at once, but a CDN can hand the same prerendered or cached HTML to thousands of shoppers for almost nothing. That's why "cooked to order" plus a short edge cache is so cheap for product pages.

> **Boundary check:** rendering strategy changes **when the first pixels appear**, not how much JavaScript the page needs to become interactive. An SSR page with a 2 MB bundle still makes Asha wait to tap anything; that's what incremental hydration and budgets are for.

### CSR, SSR, prerender and hybrid compared

**In plain English:** the same four strategies, side by side, judged on speed, freshness, bots and running cost.

| | CSR | SSR | Prerender (SSG) | Hybrid |
|---|---|---|---|---|
| **Who builds the HTML** | The browser, after JavaScript runs | The server, on every request | The build, once | Chosen per route |
| **First meaningful paint** | Late: after JS download, boot and API calls | Early | Earliest, especially from a CDN | Best for each route |
| **Time to first byte** | Fast: a tiny static shell | Slower: includes render time | Fastest | Varies by route |
| **Crawlers and link previews** | Weak | Strong | Strong | Strong where it matters |
| **Freshness** | Live | Live | As of the last build | Per route |
| **Personal content** | Easy | Careful: never cache it in shared caches | None in the HTML | Personal parts are client-only islands |
| **Running cost** | Static hosting | Node servers that scale with traffic | Build time plus static hosting | Some Node servers |
| **Typical Azure host** | Static Web Apps | App Service or Container Apps | Static Web Apps or any static host | App Service or Container Apps, behind Front Door |
| **Angular switch** | Default without SSR | `RenderMode.Server` | `RenderMode.Prerender` | `app.routes.server.ts` |

> **Watch out!** Azure Static Web Apps is great for SPAs and prerendered sites, but Angular SSR isn't a supported Static Web Apps scenario. Server-rendered Angular runs on **App Service (Linux, Node)** or **Azure Container Apps**. [Chapter 16](#ng-azure-deploy) covers hosting.

```mermaid
flowchart LR
  subgraph CSR["CSR: Asha's phone does everything"]
    C1["Empty HTML"] --> C2["Download JS"]
    C2 --> C3["Boot app"]
    C3 --> C4["Fetch product"]
    C4 --> C5["Fetch image"]
    C5 --> C6["LCP at 5.8 s"]
  end
  subgraph SSR["SSR: the server does the first render"]
    S1["Full HTML with<br/>title, price, image tag"] --> S2["Image starts early<br/>thanks to preload"]
    S2 --> S3["LCP at about 2.2 s"]
    S1 --> S4["JS downloads in parallel"]
    S4 --> S5["Hydration makes<br/>it interactive"]
  end
```

> **Mini-challenge:** QuickCart Admin is behind a login, used on warehouse PCs, and never shared as a link. Which column of the table fits it, and what would SSR cost it?

<details><summary>Answer</summary>

CSR. Nothing in Admin needs a crawler or a link preview, the PCs are fast and on good networks, and every page is personal, so SSR would add Node servers, a TTFB cost and browser-only API pitfalls for no benefit. That's why Admin stays on Static Web Apps.

</details>

### What happens on an SSR request

**In plain English:** the server runs your Angular app once for this visitor, waits for its data, turns the result into HTML, and sends it with the data tucked inside so the browser doesn't ask again.

**The everyday analogy:** a kitchen ticket. The order comes in, the chef cooks only that table's dish, waits until every part of the plate is ready, and sends it out with the ticket stapled to it, so the waiter doesn't go back to ask what was ordered.

Here's the life of one product page request with Angular SSR, step by step:

```mermaid
sequenceDiagram
  participant B as Asha's browser
  participant F as Azure Front Door
  participant N as Node server with Angular
  participant A as Product API via BFF
  B->>F: GET /p/noise-cancelling-headphones
  F->>N: cache miss, forward to origin
  N->>N: create the app for this request
  N->>A: GET /api/products/noise-cancelling-headphones
  A-->>N: product JSON
  N->>N: render to HTML, embed the JSON as transfer state
  N-->>F: HTML with title, meta, JSON-LD and image preload
  F-->>B: HTML, and cache it for 60 seconds
  B->>B: paint the HTML, start the image early
  B->>B: download JS, hydrate, reuse the embedded JSON
```

Notice three details:
1. The server **creates a fresh app instance per request**. Root services are per request on the server, so nothing leaks between shoppers through them. Module-level variables are another story (see the guardrails).
2. The server **waits until the app is stable**: every pending HTTP request and every registered pending task is done. Only then does it serialise the HTML.
3. The API response is **embedded in the HTML** as transfer state, so the browser doesn't fetch it a second time.

**A worked example**, with illustrative timings from the after-launch numbers below. On a Front Door cache **hit**, Asha's request never reaches the Node server, and TTFB is about 0.2 s. On a **miss**, Front Door forwards to the origin, the server calls the product API and renders, and TTFB is about 0.5 s. Either way the HTML already contains the image tag, so the photo starts downloading long before the JavaScript has booted.

> **Boundary check:** the server render is on the shopper's critical path. Every slow API call it waits for is added to TTFB, for every uncached visitor. Keep server renders to a few parallel calls, and leave anything slow or personal to the browser.

**Edge cases and exceptions:**

- **A hanging API hangs the page.** The server waits for stability, so one call with no timeout can hold a response until something upstream gives up. Give server-side API calls their own short timeouts.
- **Root services are per request; module variables are not.** A `let cache = new Map()` at the top of a file is shared by every shopper the process serves.

### Adding SSR to an app

**In plain English:** one CLI command adds a server, a server entry point and a list of routes with how each should be rendered.

For a new project, use the `--ssr` flag. For an existing one, add the package:

```bash
ng new storefront --ssr
# or, for an existing app:
ng add @angular/ssr
```

The CLI adds a handful of files. The names below are what recent versions generate; check yours.

| File | Job |
|---|---|
| `src/server.ts` | The Node server entry: an Express app that hands requests to Angular |
| `src/main.server.ts` | Bootstraps the app on the server |
| `src/app/app.config.server.ts` | Server-only providers, merged into your normal `app.config.ts` |
| `src/app/app.routes.server.ts` | **Render mode per route**: prerender, server or client |

`ng build` then produces two outputs: a `browser` folder (static files, including prerendered HTML) and a `server` folder (the Node app). `ng serve` runs SSR in development too, so you see hydration errors on your laptop, not in production.

**Edge cases and exceptions:**

- **Libraries that touch `window` on import** crash the server just like Yash's `localStorage` read. Load them lazily inside `afterNextRender`, or behind `@defer`.
- **`ng serve` isn't production.** It renders on the server, but build and run the real `server` output at least once in CI, with production settings, before trusting it.

### The server entry: Angular inside Express

**In plain English:** a small web server that hands out files it already has and asks Angular to build everything else.

**The everyday analogy:** a restaurant's front desk. Takeaway orders already bagged on the shelf (static files) are handed over straight away; anyone wanting a table (a page) is passed to the kitchen; and someone asking for the toilets (a health probe) gets a quick answer without bothering the chef.

`server.ts` is ordinary Node code. Express serves static files first. Anything else goes to `AngularNodeAppEngine`, which:
- matches the URL against your server routes;
- returns prerendered HTML, server-rendered HTML or the client shell;
- or returns nothing, letting Express move on to the next handler (a 404, for example).

You can add your own Express routes alongside, such as `/sitemap.xml` or health checks. The production code shows the full file.

> **Boundary check:** order matters. Express runs handlers top to bottom, so static files and custom routes such as `/sitemap.xml` must be registered **before** the Angular catch-all, or Angular renders a page for them.

### Render modes per route

**In plain English:** each route gets its own answer to "when is this page's HTML built?": at build time, on each visit, or in the browser.

**A worked example.** Marketing creates a "Back to school" category at 15:00. The nightly build ran at 02:00, so there's no prerendered file for it. Because the route has `fallback: PrerenderFallback.Server`, the first visitor gets a server-rendered page instead of a 404, and tonight's build prerenders it like the rest.

`app.routes.server.ts` lists your routes again, this time with a **render mode** for each:

| Render mode | What happens | QuickCart uses it for |
|---|---|---|
| `RenderMode.Prerender` | HTML generated at build time; `getPrerenderParams` lists the parameter values to build | The home page and the \~140 category landing pages |
| `RenderMode.Server` | HTML rendered on each request | Product pages: SEO-critical, with live price and stock |
| `RenderMode.Client` | The server sends the app shell; the browser renders, as in CSR | Cart, checkout and account: personal, and nothing to index |

```mermaid
flowchart TB
  U["Shoppers, crawlers,<br/>link-preview bots"] --> FD["Azure Front Door"]
  FD --> AS["App Service<br/>Node SSR server"]
  subgraph MODES["Render mode per route"]
    P["Prerender<br/>home and categories"]
    S["Server<br/>product pages"]
    C["Client<br/>cart, checkout, account"]
  end
  AS --> MODES
  S --> BFF["Product API<br/>Vivek's BFF"]
```

> **Aha!** Prerendering trades freshness for speed. QuickCart's category pages are rebuilt nightly and show "from" prices, while live prices and stock load in the browser. Product pages, where a stale price would be a real problem, are server-rendered and cached at Front Door for just 60 seconds. Pick the mode that matches how often each page's content changes, and how wrong it can afford to be.

> **Watch out!** Never let a shared cache store HTML that contains personal data. A server-rendered page that says "Hi Manoj, 3 items in your cart" and gets cached at the CDN will greet the next visitor as Manoj. Keep personal content in `RenderMode.Client` routes, or in client-only islands (see below), and send `Cache-Control: private` for anything rendered with the shopper's cookies.

> **Boundary check:** prerendering scales with **pages × build time**. About 140 categories take moments; 11,400 product pages, each calling the API at build time, would make every deploy wait for the catalogue. That's one reason products are `RenderMode.Server`.

**Edge cases and exceptions:**

- **A prerendered page is one file per path.** It can't vary by query string or cookie, so `?sort=price-asc` on a category page must be applied in the browser after hydration.
- **The build machine needs the API.** `getPrerenderParams` runs at build time, so a catalogue outage during the nightly build fails the build, not the site. Decide whether that's what you want.

### Hydration: waking up server HTML without throwing it away

**In plain English:** hydration is Angular adopting the page the server already drew, rather than drawing it again, and then wiring up the buttons.

When the JavaScript arrives, Angular needs the HTML the server sent to become a live app. **Non-destructive hydration**, available since v16, does this by **reusing** the existing DOM nodes:
1. The server adds small annotations to the HTML: an `ngh` attribute on component hosts, plus a compact description of each view's structure.
2. In the browser, Angular runs your components as usual. Wherever it would *create* a DOM node, it instead *claims* the node already on the page.
3. It attaches event listeners, and the app is live. Nothing is redrawn and nothing flickers.

You switch it on with `provideClientHydration()` in your app config. New SSR projects include it.

> **Boundary check:** hydration reuses the DOM, not the work. Every hydrated component's JavaScript still has to download and run, so a fully hydrated page costs the same main-thread time as before; it just doesn't flicker.

**Edge case:** **forgetting `provideClientHydration()`** gives you SSR without hydration: the browser throws away the server DOM and renders again, with all the flicker of the old approach.

### Why hydration mismatches happen

**In plain English:** the server and the browser must draw exactly the same shape of page. If they disagree, Angular can't match its nodes to the ones on screen.

**The everyday analogy:** flat-pack instructions that say "panel C goes on the left". If someone has already moved panel C to the right, the instructions stop making sense at that step, and you have to take the piece apart and rebuild it.

Hydration has one rule: **the DOM in the browser must have exactly the structure the server rendered**. If Angular expects an element and finds something else, it throws a hydration error. **NG0500** is the one you'll see most often; the rest of the NG05xx family is in the error reference on angular.dev.

Yash's branch hit every classic cause:

| Cause | QuickCart example | Fix |
|---|---|---|
| **Direct DOM manipulation** | A vendor review widget moves and rewrites its own nodes | Do DOM work in `afterNextRender`, inside a container Angular doesn't manage, or replace the widget ([Chapter 3](#ng-directives-pipes)) |
| **Invalid HTML nesting** | Seller HTML with a `<div>` bound into a `<p>`. The browser's parser "repairs" it, so the DOM no longer matches what Angular rendered | Bind rich content into a `<div>`; also watch for `<a>` inside `<a>`, and tables without `<tbody>` |
| **Browser-only APIs** | `localStorage` read during rendering: a crash on the server, or a different branch in the browser | Read it in `afterNextRender` and render a placeholder until then |
| **Time, random and locale differences** | `getHours()` picks a different `@if` branch in UTC than on Asha's phone | Render the same structure on both sides; compute from a stable input (see below) |
| **Something between server and browser changes the HTML** | A CDN feature that minifies HTML and strips comments | Turn that feature off. Angular's annotations live in the HTML |

> **Aha!** The same-day banner wasn't really a hydration bug. It was a business bug that hydration happened to catch. The dispatch cut-off is 14:00 **in the warehouse's time zone**, not on the shopper's phone. Computing it with `Intl.DateTimeFormat` in the warehouse's zone gives the same answer on the server and in the browser, and it's also *correct*. Hydration errors are often your app telling you that two machines disagree about the truth.

> **Boundary check:** only **structure** has to match. Different text or attribute values are simply patched by the first change-detection pass, which is why the fix for most mismatches is "keep one structure, vary the text".

> **Mini-challenge:** This template hydrates with an NG0500 error now and then. Why, and what's the smallest fix?
> ```html
> @if (isLowStock()) { <span class="warn">Almost gone</span> } @else { <span>In stock</span> }
> ```
> `isLowStock()` reads a stock signal that the browser refreshes over server-sent events as soon as the app starts.

<details><summary>Answer</summary>

The server rendered one branch using its own stock value. In the browser, an update can arrive before hydration finishes, so the `@if` picks the *other* branch, and Angular tries to claim DOM nodes that belong to a different template. The smallest fix keeps **one structure** and varies only text and classes: `<span [class.warn]="isLowStock()">{{ isLowStock() ? 'Almost gone' : 'In stock' }}</span>`. Text and attribute differences are simply patched by the first change-detection pass. Only *structural* differences break hydration. Alternatively, start the live feed in `afterNextRender`, so nothing changes until hydration is done.

</details>

### ngSkipHydration: the last resort

**In plain English:** a way to say "don't try to adopt this part of the page; throw it away and draw it fresh in the browser".

**The everyday analogy:** a builder who can't match an old extension's wiring to the plans, so rips it out and rewires it. It works, but the room is unusable while it happens.

When a component truly can't be made hydration-safe (usually a third-party component that manipulates its own DOM), add the `ngSkipHydration` attribute to its host element: `<qc-vendor-reviews ngSkipHydration />`. Angular then **destroys that component's server HTML and re-renders it in the browser**: destructive hydration, for that subtree only.

The costs:
- a flash of re-rendered content;
- possible layout shift;
- duplicated work.

It also only works on component host elements. Treat every `ngSkipHydration` as a ticket with an owner, not a fix.

> **Boundary check:** skipping applies to the whole subtree under that host. Put it on a large container and you've quietly gone back to destructive rendering for most of the page.

### Incremental hydration and hydrate triggers

**In plain English:** show everything straight away, but only wake up each part of the page when a shopper actually reaches for it.

Normal hydration wakes up the **whole page** as soon as the JavaScript arrives. That means downloading and running the code for every component on the page, including the reviews at the bottom that most shoppers never scroll to. On Asha's phone that's hundreds of milliseconds of main-thread work, and taps made during it feel slow (INP).

**Incremental hydration** uses `@defer` blocks with **hydrate triggers**. The server renders the block's real content, so crawlers and shoppers see everything. But in the browser, the block stays **dehydrated**: visible but not yet interactive, and its JavaScript isn't even downloaded until the trigger fires.

In **v22, incremental hydration is on by default** with `provideClientHydration()`. You opt out with `withNoIncrementalHydration()`. (In v19 to v21 you opted in with `withIncrementalHydration()`.)

| Hydrate trigger | Hydrates when | Good for |
|---|---|---|
| `hydrate on viewport` | The block scrolls into view | Recommendation rails, below-the-fold sections |
| `hydrate on interaction` | The shopper clicks, taps or types inside it | Reviews, Q&A, size pickers |
| `hydrate on hover` | Pointer hover, or focus | Mega-menus |
| `hydrate on idle` | The browser is idle | Things that will be needed soon but not instantly |
| `hydrate on immediate` | Straight after the rest of the page hydrates | Interactive content just below the fold |
| `hydrate on timer(500ms)` | After a delay | Rarely the right choice |
| `hydrate when cond` | An expression becomes true | Feature-flagged or state-driven parts |
| `hydrate never` | Never: it stays static HTML | Spec tables, legal text, footers |

You can combine hydrate triggers with ordinary triggers in one block: `@defer (on viewport; hydrate on interaction)`. The two cover different situations:
- **Hydrate triggers apply to the first, server-rendered page load.**
- **Ordinary triggers apply when the block is rendered in the browser**, for example after a client-side navigation from a category page. Then there's no server HTML to hydrate, so the block loads the normal `@defer` way, and its `@placeholder` matters again.

Check the incremental hydration guide for the exact rules in your version, including how `hydrate never` blocks behave on client navigations.

```mermaid
flowchart TB
  H["Server HTML painted<br/>everything visible"] --> M["Main JS hydrates the page shell<br/>header, gallery, buy box"]
  M --> R1["Reviews block<br/>dehydrated, no JS yet"]
  M --> R2["Recommendations<br/>dehydrated, no JS yet"]
  M --> R3["Spec table<br/>hydrate never"]
  R1 -.->|"shopper taps a review filter"| L1["Fetch reviews chunk,<br/>hydrate, replay the tap"]
  R2 -.->|"scrolls into view"| L2["Fetch rail chunk,<br/>hydrate"]
  R3 -.->|"never"| L3["Stays static HTML"]
```

**A worked example** (chunk sizes are illustrative). On a product page the main bundle hydrates the gallery and the buy box. The reviews chunk, say 40 kB, and the recommendations chunk, say 30 kB, are not even requested on load. Most of Asha's visits never scroll to the reviews, so most visits never pay for them. The ones that do pay at the moment of the tap.

> **Boundary check:** incremental hydration only applies to content that was **server-rendered inside a `@defer` block** with a hydrate trigger. It doesn't shrink code outside `@defer`, and it doesn't help client-rendered routes such as the cart.

**Edge cases and exceptions:**

- **Nested blocks hydrate from the outside in.** When a trigger fires inside a nested block, its parent blocks hydrate first. Deep nesting turns one tap into several chunk downloads.
- **`hydrate never` means never interactive.** A spec table is fine; a "show more" button inside one will never work.

> **Mini-challenge:** Yash suggests putting the buy box behind `@defer (hydrate on interaction)` to cut the main bundle further. Good idea?

<details><summary>Answer</summary>

No. Add to cart is the tap that matters most, and it would now pay a chunk download plus hydration inside its INP on every visit. Event replay keeps the tap from being lost, but not from being slow. Keep what shoppers touch first in the main, eagerly hydrated part of the page.

</details>

### Event replay: clicks before the JavaScript arrives

**In plain English:** taps made before the page is ready are written down and played back once it is, so none are lost.

There's a dangerous moment on any SSR page: the HTML is visible, but the JavaScript isn't ready. Asha taps **Add to cart**. Without help, that tap lands on dead HTML and does nothing, so she taps again, harder.

**Event replay** fixes this. A tiny inline script, delivered with the HTML, records events such as clicks on server-rendered elements. Once the relevant part of the page hydrates, Angular **replays** them in order. With incremental hydration, a tap inside a dehydrated block also *triggers* that block's hydration, and is then replayed against the live component.

Event replay is automatic with incremental hydration. In older versions you turned it on with `withEventReplay()`.

Here are both cases, an early tap on the buy box and a tap inside a dehydrated block:

```mermaid
sequenceDiagram
  participant A as Asha
  participant H as Server HTML
  participant R as Event replay script
  participant NG as Angular
  A->>H: taps Add to cart before the JavaScript is ready
  H->>R: the inline script records the click
  NG->>NG: main JS arrives and hydrates the buy box
  R->>NG: replay the recorded click
  NG-->>A: item added, one tap was enough
  A->>H: taps a review filter in the dehydrated reviews block
  H->>R: recorded, and the hydrate on interaction trigger fires
  NG->>NG: download the reviews chunk and hydrate the block
  R->>NG: replay the tap against the live component
```

> **Watch out!** Event replay makes taps *work*, but it doesn't make them *fast*. If a tap triggers a download plus hydration, that interaction's INP includes all of it. Keep the buy box (gallery, price, Add to cart) in the main, eagerly hydrated part of the page. Defer only what can afford a small delay.

> **Boundary check:** replay delivers the **recorded** events in order; it doesn't make the app ready sooner, and it isn't a substitute for idempotent actions. Check the hydration guide for which event types your version records.

**Edge cases and exceptions:**

- **Impatient double taps.** Asha taps twice before hydration; both taps are replayed, and two items go in the cart. The cart's `add` must treat that as intended or guard it, just as it would two fast taps after hydration ([Chapter 10](#ng-state)).

### The HTTP transfer cache: don't fetch twice

**In plain English:** the server packs the API answers it used into the page, so the browser can unpack them instead of asking the API again.

**The everyday analogy:** a delivery with the receipt in the bag. You don't phone the shop to ask what you bought; you read the receipt.

Without help, an SSR page fetches its data twice: once on the server to render the HTML, and again in the browser when the app boots. The **HTTP transfer cache** stops that:
1. On the server, `HttpClient` responses are captured and embedded in the HTML as JSON.
2. In the browser, matching requests made during startup are answered from that embedded copy.
3. Once the app is stable, the cache steps aside and requests go to the network as normal.

It's on by default with `provideClientHydration()`. By default it caches `GET` and `HEAD` requests, and skips requests that carry authorisation headers. You tune it with `withHttpTransferCacheOptions()`:
- `filter`: decide per request whether to cache;
- `includeHeaders`: choose which response headers to keep;
- `includePostRequests` and `includeRequestsWithAuthHeaders`: opt in to more.

A single request can opt out with `{ transferCache: false }`. You can also switch the cache off entirely with `withNoHttpTransferCache()`.

Two traps:
- **Prerendered pages embed build-time responses.** QuickCart excludes `/api/prices` from the transfer cache, so prices on prerendered category pages are always fetched fresh.
- **Different URLs on server and browser.** If the server calls the API on an internal address while the browser uses the public one, the cache keys don't match and you fetch twice. Angular provides an origin-mapping option for exactly this case; check the SSR guide for its current name and shape.

> **Boundary check:** the cache only serves requests made **during startup**, with matching keys. A request made after the app is stable, or with a different URL, goes to the network, which is usually exactly what you want for live data.

### PendingTasks: telling the server "not finished yet"

**In plain English:** a way to tell the server "don't send the page yet, I'm still working on something".

**The everyday analogy:** a waiter who won't carry a table's plates out until every dish is ready, so nobody sits watching the others eat. `PendingTasks` is the chef shouting "one more minute on the fish".

The server sends the HTML when the app is **stable**: no pending HTTP requests, no pending router navigation, and no registered pending tasks. `HttpClient`, `httpResource` and the router register their work automatically.

Anything else asynchronous that the page needs must register itself, or the server will send the HTML before the data arrives, with empty sections and no error. Examples are a vendor SDK with its own networking, or a `setTimeout`-based wait. You register the work with `inject(PendingTasks).add()` and call the returned function when it's done. For Observables, `pendingUntilEvent()` from `@angular/core/rxjs-interop` does the same. [Chapter 11](#ng-change-detection) shows the full pattern.

> **Boundary check:** never register work that doesn't end, such as a live feed or a polling loop. The server waits for stability, so a task that never completes holds the response until something upstream times out. Start those in the browser only.

### What crawlers and link previews need

**In plain English:** bots read your HTML, not your app. Everything you want them to see must be in the HTML the server sends.

**The everyday analogy:** a shop window. Passers-by judge the shop by what's on display; a mannequin still in its box in the stockroom sells nothing. Link-preview cards are the window display for every shared link.

Once the HTML is server-rendered, give each page what bots read:

| Need | Angular tool | Notes |
|---|---|---|
| A unique `<title>` | The `Title` service, or the route's `title` property | "Noise-cancelling headphones · QuickCart" |
| A description | `Meta.updateTag({ name: 'description', ... })` | Shown in search results |
| Link-preview cards | Open Graph `og:*` tags and Twitter card tags, via `Meta` | Absolute image URLs. The marketing lead's blank card came from these being missing |
| One canonical URL | A `<link rel="canonical">` in the head | Stops `?utm_source=...` copies from competing with each other |
| Language versions | `<link rel="alternate" hreflang="...">` tags | EU and US launches: `en-GB`, `de-DE`, `fr-FR`, `en-US` ([Chapter 13](#ng-a11y-i18n)) |
| Structured data | A JSON-LD `<script type="application/ld+json">` in the head | Product, price and availability; it can earn rich results in search |
| Real status codes | Set the response status during SSR | A missing product must return 404, not a 200 page that says "not found" (search engines call that a "soft 404") |
| A sitemap | `/sitemap.xml`, generated by whoever knows every URL | The catalog backend, served through `server.ts` |
| Crawl rules | A `robots.txt` in `public/` | Keep crawlers out of `/cart`, `/checkout` and `/account` |

> **Watch out!** Angular strips `<script>` tags from component templates, so JSON-LD has to be added to the document head from code. **Escape `<` in the JSON.** A seller who writes `</script>` in a product name could otherwise break out of the tag. That's an XSS hole in your SEO code ([Chapter 9](#ng-http)).

**A worked example.** After the fix, the marketing lead pastes the headphones link again. The preview bot fetches the HTML, finds `og:title`, `og:description` and an absolute `og:image`, and draws a card with the photo, the product name and the summary. The canonical URL means the copy with `?utm_source=launch` counts as the same page in search.

> **Boundary check:** good HTML makes your pages **readable**; it doesn't guarantee ranking or rich results. Search engines decide those, and link-preview services cache cards, sometimes for days, so a fixed card may not appear until their cache expires.

**Edge cases and exceptions:**

- **Out of stock is not "not found".** A product that exists but has no stock returns 200 with `OutOfStock` in the JSON-LD. Only a product that doesn't exist returns 404.
- **Absolute URLs only.** A relative `og:image` works in the browser and silently fails in most preview bots.

### Core Web Vitals on one page

**In plain English:** three numbers measured on real visits: how fast the main content appears, how fast the page responds to taps, and how much it jumps around.

**The everyday analogy:** a restaurant review. How long before your food arrived (LCP), how quickly the waiter came when you waved (INP), and whether the table wobbled every time you leaned on it (CLS).

**A worked example of the 75th percentile.** Take 1,000 product-page visits from budget Android phones in a day. Sort their LCPs from fastest to slowest; the 750th value is the p75. If it's 2.2 s, at least three visits in four were 2.2 s or faster, and the page passes. The slowest 250 still matter, but they no longer decide the score.

Google's **Core Web Vitals** are three field metrics. Each is judged at the **75th percentile** of real page visits, separately for mobile and desktop. "Good" means at least 75% of visits meet the threshold.

| Metric | Measures | Good | Poor |
|---|---|---|---|
| **LCP**, Largest Contentful Paint | Loading: when the main content appears | ≤ 2.5 s | > 4.0 s |
| **INP**, Interaction to Next Paint | Responsiveness: from a tap to the next visible update, roughly the worst one per visit | ≤ 200 ms | > 500 ms |
| **CLS**, Cumulative Layout Shift | Visual stability: how much content jumps unexpectedly | ≤ 0.1 | > 0.25 |

INP replaced First Input Delay (FID) as a Core Web Vital in March 2024. CLS sums layout shifts within "session windows" (bursts of shifts) and reports the worst window, so a long-lived page isn't punished for every small shift over an hour.

> **Boundary check:** Core Web Vitals are measured on **full page loads**. Route changes inside a single-page app don't produce a new LCP, so a fast category-to-product navigation is invisible to them. Chrome has been experimenting with measuring these "soft navigations"; check its status before relying on it.

### LCP: four parts, and what moves each

**In plain English:** a slow main image is slow for one of four reasons, and each has a different fix. Measure which one before changing anything.

**The everyday analogy:** a pizza delivery. The phone call (TTFB), the wait before the courier leaves (load delay), the ride (load duration) and the walk up the stairs (render delay). A faster scooter doesn't help if the pizza sat on the counter for twenty minutes, and Asha's photo sat "on the counter" for 3.4 s.

web.dev splits LCP into four parts. Fix the biggest one first:

```mermaid
flowchart LR
  T["Time to first byte<br/>server and network"] --> D["Resource load delay<br/>until the image request starts"]
  D --> L["Resource load duration<br/>downloading the image"]
  L --> R["Element render delay<br/>until it is painted"]
```

Here's what each part was on Asha's phone before the fix, and what moved it:

| LCP part | Asha before | What moves it in Angular |
|---|---|---|
| **TTFB** | 0.9 s | Prerender where you can; cache SSR HTML at Front Door; keep server rendering fast (fewer, parallel API calls) |
| **Load delay** | 3.4 s: the image tag didn't exist until JS booted and the API answered | **SSR or prerender** puts the image tag in the HTML; `NgOptimizedImage` `priority` adds a preload hint and high fetch priority |
| **Load duration** | 1.5 s: a 2.4 MB JPEG | An image CDN loader serves AVIF or WebP at the right width; `sizes` produces a responsive `srcset` |
| **Render delay** | Hidden behind JS | Inline critical CSS and fonts; avoid render-blocking scripts |

**Edge cases and exceptions:**

- **The LCP element can change.** If the hero is a carousel, a video poster or a big heading, that's the element to optimise. Check which element the attribution build reports.
- **LCP stops at the first input.** Once the shopper taps or scrolls, later, larger elements don't count. Measuring on a page nobody touches can look worse than real visits.

### CLS: reserve the space

**In plain English:** never let something arrive and shove what's already on screen out of the way.

**The everyday analogy:** a bus where the seats slide forward every time someone boards. You aim for a seat and sit on a stranger. Asha aimed for Add to cart and hit Add to wishlist.

Layout shift happens when something appears or grows and pushes other content around. The fixes are all forms of "reserve the space first":
- **Images always have dimensions**: `width` and `height`, or `fill` inside a box with a CSS `aspect-ratio`. `NgOptimizedImage` refuses to render without them.
- **`@defer` placeholders have a reserved height.** A `@placeholder` with `min-height` matching the real block's height.
- **Banners overlay rather than insert.** The cookie banner became a fixed panel at the bottom of the screen, so it covers content instead of pushing it.
- **Font swaps don't reflow.** Use `font-display: swap` with a fallback font tuned with `size-adjust`, so the swap barely moves anything.
- **Non-destructive hydration doesn't redraw.** That's another reason `ngSkipHydration` should stay rare.

> **Boundary check:** CLS ignores shifts that happen within half a second of the shopper's own input, such as a panel opening because she tapped it. It punishes **unexpected** movement, not movement she asked for.

**Edge cases and exceptions:**

- **Animations with `transform` don't count as layout shifts**; animating `top` or `height` does. Animate with transforms.
- **Content inserted above the viewport** (a late banner at the top) shifts everything the shopper is looking at. Insert below, or overlay.

### INP: the SSR trap

**In plain English:** a page that looks ready but isn't is worse than one that looks loading.

**The everyday analogy:** a shop with the door open and the lights on, but the staff are still stacking shelves. You walk in, ask a question, and wait.

SSR makes a page *look* ready sooner. If the whole page then hydrates in one long task, the first taps feel *worse*, because the page looks tappable but the main thread is busy. That's the trap. The defences:
- **Incremental hydration**: hydrate the buy box first, and the rest on viewport or interaction.
- **Ship less JavaScript**, using budgets, `@defer` and bundle analysis (below).
- **Make change detection cheap**: OnPush, signals and zoneless, from [Chapter 11](#ng-change-detection).
- **Break up long tasks** in your own handlers.

> **Boundary check:** INP counts the **slowest** interactions of a visit, roughly. One heavy filter tap on a category page can decide the score even if every other tap is instant, so measure by interaction, not by page.

### NgOptimizedImage

**In plain English:** an image tag with good habits built in: it reserves space, picks the right size per device, and fetches the important image first.

`NgOptimizedImage` is a directive from `@angular/common`. You use `ngSrc` instead of `src`, and it enforces good image habits:

| Feature | What it does |
|---|---|
| `ngSrc` | The image path. Your loader turns it into a CDN URL |
| `width` and `height` (required unless `fill`) | Reserve the space and set the aspect ratio, which prevents CLS. In development, it warns if the real image's aspect ratio doesn't match |
| `priority` | For the LCP image: high fetch priority, eager loading, and a preload hint during SSR. In development, it warns if your LCP image lacks `priority` |
| Lazy by default | Every image without `priority` gets `loading="lazy"` |
| `fill` | The image fills its parent, which must be positioned (`relative`, `absolute` or `fixed`) and sized, for example with `aspect-ratio`. Style the crop with `object-fit` |
| `sizes`, or an explicit `ngSrcset` | With a loader, `sizes` generates a responsive `srcset` from configured breakpoints, so phones download small images |
| Loaders | Built-in loaders for several popular image CDNs, or your own through the `IMAGE_LOADER` token |
| `placeholder` | Shows a tiny blurred version until the real image loads, from your loader or a data URL. Check the image guide for the options |

In development it also warns about images much larger than their rendered size, and about a missing `preconnect` to the image origin for priority images.

> **Boundary check:** `NgOptimizedImage` can only resize what your loader can resize. Without an image CDN behind the loader, `srcset` points at one large file in several disguises.

**Edge cases and exceptions:**

- **`priority` on everything is `priority` on nothing.** Mark only the LCP image; several "high priority" images compete for the same early bandwidth.
- **`fill` needs a positioned, sized parent.** Without one, the image collapses to nothing or fills the wrong box; the gallery's `.hero-frame` is the pattern.

### Fonts and critical CSS

**In plain English:** put the few styles and font details needed for the first screen straight into the HTML, so the browser doesn't have to fetch them before it can paint.

Two build optimisations target render delay. Both are on by default in production builds in recent versions:
- **Critical CSS inlining.** The build finds the CSS needed for above-the-fold content, inlines it in the HTML and loads the rest without blocking rendering.
- **Font inlining.** The build downloads the CSS for fonts from supported providers, such as Google Fonts, and inlines it, which saves a round trip.

In `angular.json`, they sit under the `optimization` option as `styles.inlineCritical` and `fonts.inline`. Check the workspace configuration guide for the exact names in your version.

> **Boundary check:** critical CSS is found by analysing the rendered page, so styles that only apply after JavaScript runs (an open menu, a toggled theme) aren't inlined. That's fine, as long as nothing above the fold depends on them.

### Budgets and bundle analysis

**In plain English:** size limits that fail the build when the app grows, plus a report that shows what made it grow.

**The everyday analogy:** an airline's baggage allowance. Nobody argues at the check-in desk about whether 23 kg is "too heavy"; the scale decides. Budgets are the scale for your bundles.

**Budgets** in `angular.json` turn "the bundle got bigger" from an opinion into a failed build. Budget types include:
- `initial`: everything needed to start the app;
- `anyScript`: any single script, including lazy chunks;
- `anyComponentStyle`: any one component's styles;
- `bundle`, `allScript`, `all` and `any`.

Each budget has warning and error limits. Budgets check emitted file sizes, before compression.

When a budget fails, find out *what* grew:

```bash
ng build --stats-json
# then load the generated stats.json into an esbuild-compatible analyser, such as
# esbuild's online Bundle Size Analyzer (it runs in your browser and uploads nothing)
```

The CLI builder uses esbuild, so the stats file is an esbuild metafile; check the build docs for where it's written. Typical finds:
- a whole date library pulled in for one function;
- a chart library in the main bundle that belongs behind `@defer`;
- a "shared" barrel file (an `index.ts` that re-exports a folder) that drags half the app into every route.

> **Boundary check:** budgets measure **size**, not cost. A small script that runs a heavy loop on startup passes every budget and still hurts INP. Pair budgets with field INP.

**Edge cases and exceptions:**

- **Raising a budget is a decision**, not a fix. QuickCart's rule: the pull request that raises one attaches the bundle analysis that justifies it.

### `@defer` below the fold

**In plain English:** content far down the page can arrive later, and personal content should only ever arrive in the browser.

Not everything needs server rendering *and* hydration. For content below the fold:
- Use `@defer (on viewport)` when the content should load only if the shopper scrolls to it. On the server, a plain `@defer` renders its `@placeholder`, not its content.
- Use `@defer (hydrate on ...)` when crawlers should see the content (reviews, specifications) but its JavaScript can wait.
- Use a plain `@defer (on idle)` for **personal islands** such as "recently viewed". On the server it renders only a placeholder, so personal data never enters cacheable HTML.

[Chapter 7](#ng-routing) covers `@defer`'s triggers, `prefetch` and sub-blocks in depth.

> **Boundary check:** every `@defer` adds a request and a moment of waiting. Deferring something the shopper almost always sees just moves the delay later and adds a placeholder to maintain.

### Lab data vs field data

**In plain English:** a test on your own machine tells you what changed; measurements from real shoppers tell you whether it matters.

**The everyday analogy:** a car's official fuel economy versus your daily commute. The test track is repeatable and great for comparing models; your hill, your traffic and your heavy right foot are the truth.

| | Lab data | Field data |
|---|---|---|
| **What** | One synthetic load on a set device and network profile | Real visits from real devices and networks |
| **Tools** | Lighthouse, the DevTools Performance panel, WebPageTest | CrUX (the Chrome UX Report: real Chrome users, 28-day rolling, p75), your own RUM using the `web-vitals` library |
| **Good for** | Debugging, before/after comparisons, CI gates | The truth. It's what Google uses for Core Web Vitals |
| **Blind spots** | Your laptop isn't Asha's phone; INP needs real interactions (Lighthouse reports Total Blocking Time as a lab proxy) | Slow to react (CrUX is a 28-day window); needs enough traffic; hard to attribute without extra data |

PageSpeed Insights shows both: CrUX field data at the top, and a Lighthouse lab run below.

The **`web-vitals`** library from the Chrome team is the standard way to collect field data yourself. It provides `onLCP`, `onINP`, `onCLS`, `onFCP` and `onTTFB`. Each reports a metric with a `value`, a `rating` (`good`, `needs-improvement` or `poor`) and an `id`. Its attribution build adds diagnostics, such as which element was the LCP and which interaction was slowest. QuickCart sends these to its own endpoint, which forwards them to Application Insights ([Chapter 16](#ng-azure-deploy), [Services: observability](#services-observability)).

Here's where each kind of data comes from and what it's for:

```mermaid
flowchart LR
  subgraph FIELD["Field data: real visits"]
    wv["web-vitals in the browser<br/>LCP, INP, CLS, FCP, TTFB"] -->|"sendBeacon when the page is hidden"| ep["QuickCart RUM endpoint"]
    ep --> ai["Application Insights"]
    ai --> dash["p75 by route and device<br/>alerts at the good thresholds"]
  end
  subgraph LAB["Lab data: one synthetic load"]
    lh["Lighthouse in CI"] --> gate["Regression guard<br/>on pull requests"]
  end
```

> **Try this yourself:** Run Lighthouse on your product page on your laptop, then look up the same URL in PageSpeed Insights. If the lab score is green and the field data is red, your users have slower phones and networks than you do. Believe the field data.

> **Mini-challenge:** Lighthouse in CI says LCP got 300 ms better after a change. CrUX hasn't moved after a week. Is the change worthless?

<details><summary>Answer</summary>

Not necessarily. CrUX is a 28-day rolling window, so a week in, most of its data still predates the change. Your own RUM, sliced from the deploy date, answers sooner. If RUM also shows nothing after enough traffic, the lab gain was probably on a path real visitors don't take.

</details>

### Asha's before and after

Six weeks later, Asha's phone shows a different store. The numbers are illustrative but typical, and taken from p75 field data for budget Android phones on mobile networks:

| Product page | Before | After | What did it |
|---|---|---|---|
| TTFB | 0.9 s | 0.5 s (0.2 s on a Front Door cache hit) | SSR plus a 60-second edge cache |
| LCP | 5.8 s | 2.2 s | Image in the HTML, `priority` preload, an 85 kB AVIF instead of a 2.4 MB JPEG |
| CLS | 0.27 | 0.03 | Image dimensions, reserved placeholders, a fixed cookie panel |
| INP | 340 ms | 150 ms | Incremental hydration, OnPush, zoneless, less JavaScript |
| Initial JS, compressed | 480 kB | 210 kB | Budgets, `@defer`, the admin code split out ([Chapter 7](#ng-routing)) |
| Link previews with title and image | 0% | 100% | SSR plus `Meta`, Open Graph and JSON-LD |

> **Boundary check:** these are p75 numbers for one device class. Desktop visitors were already fine, and the median was better than p75 all along. Quote the slice you measured, not "the site is now 2.2 seconds".

## Modern vs legacy, and the trade-offs

### Render modes

| | CSR only | SSR everywhere | Prerender | Hybrid per route |
|---|---|---|---|---|
| **Why** | Simplest to build and host | Fresh HTML for every page | Fastest and cheapest per request | The right tool for each page |
| **When to use** | Internal tools behind a login, like QuickCart Admin | Small sites where every page is dynamic and public | Marketing pages, docs, categories that change daily or less | Public storefronts with mixed content |
| **When NOT to use** | Public, SEO-critical or link-shared pages | Personal pages; very high traffic without caching | Prices and stock that change by the minute; huge catalogs that take hours to build | Tiny sites, where the extra configuration isn't worth it |
| **Pros** | Static hosting, no server code | Fresh, crawlable, fast first paint | Instant, cacheable anywhere | Best per route |
| **Cons** | Slow first paint on weak devices; invisible to many bots | Server cost, TTFB, browser-only API pitfalls | Stale between builds; build time grows with page count | More concepts, two runtimes to test |

> **Mini-challenge:** the EU launch adds a store-finder page: public, one page per city (about 300), and opening hours that change a few times a year. Which mode?

<details><summary>Answer</summary>

Prerender. It's public, crawlable and slow-changing, and 300 pages build quickly. Add `PrerenderFallback.Server` so a newly added city works before the next build.

</details>

### Hydration over the years

| Approach | How | Downside |
|---|---|---|
| **Destructive** (Angular Universal, before v16) | Throw away the server DOM and re-render in the browser | Flicker, layout shift, double work |
| **Non-destructive** (v16+) | Reuse the server DOM and attach listeners | The whole page hydrates at once |
| **Incremental** (default in v22) | Hydrate `@defer` blocks on triggers; replay events | Interactions inside dehydrated blocks pay the hydration cost |
| `ngSkipHydration` | Destructive for one subtree | All the old downsides, for that part of the page |

The same history as a timeline, with the SSR packaging changes alongside:

```mermaid
timeline
  title Angular SSR and hydration over the years
  Before v16 : Angular Universal with a separate server module : destructive hydration re-renders the page
  v16 : non-destructive hydration reuses the server DOM
  v17 : SSR moves into the Angular SSR package
  About v19 : server routes with render modes : incremental hydration as an opt-in
  v22 : incremental hydration and event replay on by default
```

> **Legacy vs modern:** Angular Universal used the `@nguniversal/express-engine` package and a separate server module. Since v17, SSR lives in `@angular/ssr`, and since v19 or so, server routes with render modes replaced most hand-written Express logic. If you find `@nguniversal` in a project, plan the migration ([Chapter 17](#ng-migration)).

> **Boundary check:** upgrading the Angular version doesn't change your hydration model by itself. An app that still has `@nguniversal` code, or `ngSkipHydration` everywhere, keeps paying the old costs until those are removed.

### Other frameworks

| Framework | SSR story | Partial hydration |
|---|---|---|
| **Angular 22** | `@angular/ssr`, per-route render modes | Incremental hydration with `@defer` hydrate triggers, plus event replay |
| **React with Next.js** | Server Components, streaming SSR, static generation | Selective hydration around Suspense boundaries; server components ship no client JS |
| **Vue with Nuxt** | Universal rendering, route rules for prerender, SSR or SPA | Lazy hydration strategies for async components in recent Vue versions |
| **SvelteKit** | SSR by default; per-route `prerender` and `ssr` options | Hydrates the whole page; compiled output is small |
| **Astro** | Static-first "islands" | Islands hydrate on directives such as on-visible |
| **Qwik** | Resumability: no hydration step, it serialises listener state | The extreme end: code loads per interaction |

Angular's incremental hydration sits in the "islands" family, but with one big advantage for an existing Angular app: it's the same components and the same `@defer` syntax, not a new framework.

> **Boundary check:** these frameworks differ in where they draw the line, not in physics. Every approach still pays for the JavaScript it ships; the question is only when.

### Images, SEO and measurement

| Legacy | Modern | Why |
|---|---|---|
| `<img src>` with no size | `NgOptimizedImage` with `ngSrc`, dimensions or `fill`, `priority` and a loader | No CLS, the right size per device, preloaded LCP |
| `document.title = ...` in the browser only | `Title` and `Meta` during SSR | Bots read the HTML; they don't wait for your JavaScript |
| A Lighthouse score in a slide deck | RUM with `web-vitals`, sliced by route and device | What Google ranks on, and what Asha feels |
| "It feels fast on my machine" | Budgets in CI, field p75 alerts | Regressions fail the build or page the team |

> **How to choose:** Start from each route's audience and how fresh it must be.
> 1. **Public and slow-changing?** Prerender.
> 2. **Public and changing by the minute?** SSR with a short edge cache.
> 3. **Personal or behind a login?** Client rendering, or a client-only `@defer` island inside an SSR page.
>
> Then hydrate eagerly only what a shopper touches first, defer the rest with hydrate triggers, and let field p75 data, not your laptop, tell you when you're done.

## The production code

This is QuickCart's storefront SSR setup, written for Angular 22. The SSR APIs (`server.ts`, `app.config.server.ts` and `app.routes.server.ts`) are **shape only**: they changed several times between v17 and v20, so check the SSR guide for your exact version. File names follow the v20+ CLI style, such as `product-page.ts`; older projects use `product-page.component.ts`.

**In plain English:** the server entry hands requests to Angular, the server routes choose a render mode per page, the product page sets its SEO and status code from data, and a small reporter sends real-user metrics home.

### The server entry

**`src/server.ts`** (shape only)

```ts
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');
const bffUrl = process.env['BFF_INTERNAL_URL'] ?? 'http://localhost:5080';

const app = express();
const angularApp = new AngularNodeAppEngine();

// Health probe for App Service or Container Apps (Chapter 16).
app.get('/healthz', (_req, res) => {
  res.status(200).send('ok');
});

// The catalog backend knows every product URL, so it generates the sitemap; we just relay it.
app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const upstream = await fetch(`${bffUrl}/api/seo/sitemap.xml`);
    res.status(upstream.status).type('application/xml').set('Cache-Control', 'public, max-age=3600');
    res.send(await upstream.text());
  } catch (error) {
    next(error);
  }
});

// Hashed JS and CSS can be cached for a year; HTML is handled below.
app.use(express.static(browserDistFolder, { maxAge: '1y', index: false, redirect: false }));

// Everything else: prerendered HTML, server-rendered HTML or the client shell, per app.routes.server.ts.
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, () => console.log(`Storefront SSR listening on http://localhost:${port}`));
}

// Used by the CLI dev server and by serverless-style hosts.
export const reqHandler = createNodeRequestHandler(app);
```

### Client routes and server routes

**`src/app/app.routes.ts`**

```ts
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./home/home-page').then((m) => m.HomePage) },
  { path: 'c/:category', loadComponent: () => import('./catalog/category-page').then((m) => m.CategoryPage) },
  { path: 'p/:slug', loadComponent: () => import('./product/product-page').then((m) => m.ProductPage) },
  { path: 'cart', loadComponent: () => import('./cart/cart-page').then((m) => m.CartPage) },
  { path: 'checkout', loadChildren: () => import('./checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES) },
  { path: 'account', loadChildren: () => import('./account/account.routes').then((m) => m.ACCOUNT_ROUTES) },
  { path: '**', loadComponent: () => import('./not-found/not-found-page').then((m) => m.NotFoundPage) },
];
```

**`src/app/app.routes.server.ts`** (shape only)

```ts
import { inject } from '@angular/core';
import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';
import { CatalogApi } from './catalog/catalog-api';

export const serverRoutes: ServerRoute[] = [
  // Built once per (nightly) build: instant and cheap.
  { path: '', renderMode: RenderMode.Prerender },
  {
    path: 'c/:category',
    renderMode: RenderMode.Prerender,
    // Runs at build time, in an injection context. The build machine needs access to the catalog API.
    async getPrerenderParams() {
      const slugs = await inject(CatalogApi).categorySlugs();
      return slugs.map((category) => ({ category }));
    },
    // A category created after the build is server-rendered instead of returning a 404.
    fallback: PrerenderFallback.Server,
  },

  // SEO-critical, with live price and stock: rendered per request, cached briefly at the edge.
  {
    path: 'p/:slug',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'public, max-age=60' },
  },

  // Personal pages: never rendered on the server, never cached anywhere shared.
  { path: 'cart', renderMode: RenderMode.Client },
  { path: 'checkout/**', renderMode: RenderMode.Client },
  { path: 'account/**', renderMode: RenderMode.Client },

  { path: '**', renderMode: RenderMode.Server },
];
```

> **Watch out!** Check which `Cache-Control` directives Azure Front Door honours under your caching rules before relying on them. [SD: caching](#sd-caching) and [Chapter 16](#ng-azure-deploy) cover edge caching and purging.

### App configuration, browser and server

**`src/app/app.config.ts`**

```ts
import {
  ApplicationConfig,
  PLATFORM_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { provideQuickCartImages } from './core/images/image-loader';
import { WebVitalsReporter } from './core/rum/web-vitals-reporter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    // v22: incremental hydration and event replay are on by default.
    provideClientHydration(
      withHttpTransferCacheOptions({
        // Prices are always fetched fresh, even on prerendered pages built hours ago.
        filter: (req) => !req.url.startsWith('/api/prices'),
      }),
    ),
    provideQuickCartImages(),
    provideAppInitializer(() => {
      if (isPlatformBrowser(inject(PLATFORM_ID))) {
        void inject(WebVitalsReporter).start();
      }
    }),
  ],
};
```

**`src/app/app.config.server.ts`** (shape only)

```ts
import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(withRoutes(serverRoutes))],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

### The SEO service

**`src/app/core/seo/seo.ts`**

```ts
import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

const ORIGIN = 'https://www.quickcart.example';
const JSON_LD_ID = 'qc-product-jsonld';

export interface ProductSeo {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly brand: string;
  readonly sku: string;
  readonly price: number;
  readonly currency: string;
  readonly inStock: boolean;
  readonly shareImageUrl: string; // absolute URL, at least 1200 px wide, for link previews
}

/** Title, meta, canonical and JSON-LD for product pages. Works on the server and in the browser. */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  forProduct(p: ProductSeo): void {
    const url = `${ORIGIN}/p/${encodeURIComponent(p.slug)}`;
    const pageTitle = `${p.title} · QuickCart`;

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: p.summary });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });
    this.meta.updateTag({ property: 'og:type', content: 'product' });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: p.summary });
    this.meta.updateTag({ property: 'og:image', content: p.shareImageUrl });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.setCanonical(url);
    this.setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.title,
      description: p.summary,
      sku: p.sku,
      image: [p.shareImageUrl],
      brand: { '@type': 'Brand', name: p.brand },
      offers: {
        '@type': 'Offer',
        url,
        price: p.price.toFixed(2),
        priceCurrency: p.currency,
        availability: p.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    });
  }

  /** For missing or failing products: never let an error page be indexed. */
  unavailable(notFound: boolean): void {
    this.title.setTitle(notFound ? 'Product not found · QuickCart' : 'Something went wrong · QuickCart');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    this.document.getElementById(JSON_LD_ID)?.remove();
  }

  private setCanonical(href: string): void {
    let link = this.document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private setJsonLd(data: Record<string, unknown>): void {
    // Reuse the server-rendered tag after hydration instead of adding a duplicate.
    let script = this.document.getElementById(JSON_LD_ID);
    if (!script) {
      script = this.document.createElement('script');
      script.setAttribute('id', JSON_LD_ID);
      script.setAttribute('type', 'application/ld+json');
      this.document.head.appendChild(script);
    }
    // Escape "<" so seller text like "</script>" can never close the tag early.
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  }
}
```

### The product page: SEO, status codes and hydrate triggers

**`src/app/product/product.ts`**

```ts
import { ProductSeo } from '../core/seo/seo';

export interface ProductImage {
  readonly path: string; // e.g. "products/wh-900/front.jpg", resolved by the image loader
  readonly alt: string;
}

export interface Product extends ProductSeo {
  readonly descriptionHtml: string; // seller HTML; Angular sanitises it on binding
  readonly images: readonly ProductImage[];
  readonly specs: readonly { readonly label: string; readonly value: string }[];
  readonly warehouseTimeZone: string; // e.g. "Europe/Berlin"
}
```

**`src/app/product/product-page.ts`**

```ts
import { Component, RESPONSE_INIT, effect, inject, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Seo } from '../core/seo/seo';
import { AddToCart } from '../cart/add-to-cart';
import { DeliveryCutoff } from './delivery-cutoff';
import { ProductGallery } from './product-gallery';
import { ProductReviews } from './product-reviews';
import { RecentlyViewed } from './recently-viewed';
import { Recommendations } from './recommendations';
import { SpecTable } from './spec-table';
import { Product } from './product';

@Component({
  selector: 'qc-product-page',
  // Components used only inside @defer blocks are split into lazy chunks by the compiler.
  imports: [CurrencyPipe, AddToCart, DeliveryCutoff, ProductGallery, ProductReviews, RecentlyViewed, Recommendations, SpecTable],
  templateUrl: './product-page.html',
})
export class ProductPage {
  private readonly seo = inject(Seo);
  // Present only while rendering on the server (shape only: check the SSR guide for your version).
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  /** Bound from the :slug route parameter by withComponentInputBinding(). */
  readonly slug = input.required<string>();

  // httpResource uses HttpClient, so the server waits for it and the transfer cache reuses it.
  protected readonly product = httpResource<Product>(() => `/api/products/${encodeURIComponent(this.slug())}`);

  constructor() {
    // Syncing to non-signal APIs (Title, Meta, the HTTP status) is exactly what effects are for.
    effect(() => {
      if (this.product.hasValue()) {
        this.seo.forProduct(this.product.value());
        return;
      }
      const error = this.product.error();
      if (error) {
        const notFound = error instanceof HttpErrorResponse && error.status === 404;
        this.seo.unavailable(notFound);
        if (this.responseInit) {
          this.responseInit.status = notFound ? 404 : 503; // no soft 404s
        }
      }
    });
  }
}
```

**`src/app/product/product-page.html`**

```html
@if (product.hasValue()) {
  @let p = product.value();
  <article class="product">
    <!-- Above the fold: hydrated straight away, because shoppers touch it first -->
    <qc-product-gallery [images]="p.images" />
    <section class="buy-box">
      <h1>{{ p.title }}</h1>
      <p class="price">{{ p.price | currency: p.currency }}</p>
      <qc-delivery-cutoff [warehouseTimeZone]="p.warehouseTimeZone" />
      <qc-add-to-cart [sku]="p.sku" />
    </section>

    <!-- Seller HTML goes in a div, never a p: it often contains block elements -->
    <div class="description" [innerHTML]="p.descriptionHtml"></div>

    <!-- Server-rendered for crawlers; JavaScript arrives only when a shopper uses it -->
    @defer (on viewport; hydrate on interaction) {
      <qc-product-reviews [sku]="p.sku" />
    } @placeholder {
      <div class="reviews-placeholder"></div>
    }

    @defer (on viewport; hydrate on viewport) {
      <qc-recommendations [sku]="p.sku" />
    } @placeholder {
      <div class="rail-placeholder"></div>
    }

    <!-- Pure content: static HTML, no JavaScript on first load -->
    @defer (hydrate never) {
      <qc-spec-table [specs]="p.specs" />
    }

    <!-- Personal: a plain @defer renders only its placeholder on the server -->
    @defer (on idle) {
      <qc-recently-viewed [current]="{ slug: p.slug, title: p.title }" />
    } @placeholder {
      <div class="rail-placeholder"></div>
    }
  </article>
} @else if (product.error()) {
  <section class="unavailable">
    <h1>Sorry, this product isn't available.</h1>
    <a href="/">Back to the home page</a>
  </section>
} @else {
  <div class="product-skeleton" aria-busy="true"></div>
}
```

**`src/app/product/product-page.scss`** (excerpt: reserve every deferred block's space)

```scss
.reviews-placeholder { min-height: 30rem; }
.rail-placeholder { min-height: 18rem; }
.product-skeleton { min-height: 100vh; }
```

### Hydration-safe components

**`src/app/product/delivery-cutoff.ts`**: one structure, and the warehouse's clock rather than the device's.

```ts
import { Component, computed, inject, input } from '@angular/core';
import { Clock } from '../shared/time/clock'; // Chapter 11's shared clock: fixed during a server render

/** Hour of the day (0 to 23) in a given IANA time zone. The same answer on the server and in the browser. */
export function hourIn(timeZone: string, epochMs: number): number {
  const hour = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(epochMs);
  return Number(hour);
}

@Component({
  selector: 'qc-delivery-cutoff',
  // One element in both cases: only the text differs, which hydration tolerates.
  template: `<p class="cutoff">{{ message() }}</p>`,
})
export class DeliveryCutoff {
  private readonly clock = inject(Clock);

  readonly warehouseTimeZone = input.required<string>();

  protected readonly message = computed(() =>
    hourIn(this.warehouseTimeZone(), this.clock.now()) < 14
      ? 'Order before 14:00 for same-day dispatch'
      : 'Order now for next-day dispatch',
  );
}
```

**`src/app/product/recently-viewed.ts`**: browser storage, read only in the browser.

```ts
import { Component, afterNextRender, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

interface RecentItem {
  readonly slug: string;
  readonly title: string;
}

const STORAGE_KEY = 'qc.recentlyViewed';

@Component({
  selector: 'qc-recently-viewed',
  imports: [RouterLink],
  template: `
    @if (items().length > 0) {
      <h2>Recently viewed</h2>
      <ul class="rail">
        @for (item of items(); track item.slug) {
          <li><a [routerLink]="['/p', item.slug]">{{ item.title }}</a></li>
        }
      </ul>
    }
  `,
})
export class RecentlyViewed {
  readonly current = input.required<RecentItem>();
  protected readonly items = signal<readonly RecentItem[]>([]);

  constructor() {
    // Never runs on the server, so localStorage is always defined here.
    afterNextRender(() => {
      const current = this.current();
      const stored = readStored().filter((item) => item.slug !== current.slug);
      this.items.set(stored.slice(0, 8));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([current, ...stored].slice(0, 20)));
      } catch {
        // quota full, or storage blocked: the rail still works for this page view
      }
    });
  }
}

function readStored(): RecentItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as RecentItem[]) : [];
  } catch {
    return []; // corrupt storage, or storage blocked by privacy settings
  }
}
```

### Images

**`src/app/core/images/image-loader.ts`**

```ts
import { IMAGE_CONFIG, IMAGE_LOADER, ImageLoaderConfig } from '@angular/common';
import { Provider } from '@angular/core';

// QuickCart's image service (made up for this story): resizes and converts on the fly, behind Front Door.
const IMAGE_ORIGIN = 'https://img.quickcart.example';

export function quickCartImageLoader({ src, width }: ImageLoaderConfig): string {
  const params = new URLSearchParams({ w: String(width ?? 800), q: '75', format: 'auto' });
  return `${IMAGE_ORIGIN}/${src.replace(/^\//, '')}?${params.toString()}`;
}

export function provideQuickCartImages(): Provider[] {
  return [
    { provide: IMAGE_LOADER, useValue: quickCartImageLoader },
    // Widths used to build srcset when an image has a sizes attribute.
    { provide: IMAGE_CONFIG, useValue: { breakpoints: [320, 480, 640, 828, 1080, 1440] } },
  ];
}
```

**`src/app/product/product-gallery.ts`**

```ts
import { Component, computed, input } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { ProductImage } from './product';

@Component({
  selector: 'qc-product-gallery',
  imports: [NgOptimizedImage],
  template: `
    @if (hero(); as image) {
      <div class="hero-frame">
        <!-- The LCP element: priority = high fetch priority, eager loading and a preload during SSR -->
        <img [ngSrc]="image.path" [alt]="image.alt" fill priority sizes="(min-width: 1024px) 50vw, 100vw" />
      </div>
    }
    <ul class="thumbs">
      @for (image of thumbs(); track image.path) {
        <!-- Lazy by default; fixed dimensions reserve the space -->
        <li><img [ngSrc]="image.path" [alt]="image.alt" width="96" height="96" /></li>
      }
    </ul>
  `,
  styles: `
    .hero-frame { position: relative; aspect-ratio: 1 / 1; } /* fill needs a positioned, sized parent */
    .hero-frame img { object-fit: contain; }
  `,
})
export class ProductGallery {
  readonly images = input.required<readonly ProductImage[]>();
  protected readonly hero = computed(() => this.images()[0]);
  protected readonly thumbs = computed(() => this.images().slice(1));
}
```

**`src/index.html`** (excerpt)

```html
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <!-- Open the connection to the image origin early: the LCP image comes from there -->
  <link rel="preconnect" href="https://img.quickcart.example" />
</head>
```

### Budgets and build optimisation

**`angular.json`** (excerpt from the production configuration; check the workspace configuration guide for your version's option names)

```json
{
  "configurations": {
    "production": {
      "budgets": [
        { "type": "initial", "maximumWarning": "550kB", "maximumError": "650kB" },
        { "type": "anyScript", "maximumWarning": "120kB", "maximumError": "160kB" },
        { "type": "anyComponentStyle", "maximumWarning": "4kB", "maximumError": "8kB" }
      ],
      "optimization": {
        "scripts": true,
        "styles": { "minify": true, "inlineCritical": true },
        "fonts": { "inline": true }
      },
      "outputHashing": "all",
      "sourceMap": { "scripts": true, "hidden": true }
    }
  }
}
```

Budgets measure uncompressed output, which is why the 650 kB `initial` limit lines up with about 210 kB over the wire. Hidden source maps let the bundle analyser and your error tracker map code back to source, without advertising the maps to every visitor. Manav's pipeline ([Chapter 16](#ng-azure-deploy)) uploads them privately and doesn't deploy them.

### Real-user Core Web Vitals

**`src/app/core/rum/web-vitals-reporter.ts`**

```ts
import { DestroyRef, Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter, take } from 'rxjs';
import type { Metric } from 'web-vitals';

interface VitalSample {
  readonly name: Metric['name'];
  readonly value: number;
  readonly rating: Metric['rating'];
  readonly id: string;
  readonly navigationType: Metric['navigationType'];
  readonly route: string; // a pattern like "/p/:slug": never a raw URL with personal data in it
  readonly connection?: string;
}

/** Collects LCP, INP, CLS, FCP and TTFB from real visits and beacons them to our RUM endpoint. */
@Injectable({ providedIn: 'root' })
export class WebVitalsReporter {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queue: VitalSample[] = [];
  private landingRoute = 'unknown';
  private started = false;

  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;

    // These metrics describe the page load, so label them with the landing route.
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), take(1))
      .subscribe(() => (this.landingRoute = this.routePattern()));

    // Loaded lazily to keep it out of the main bundle; its observers still see buffered entries.
    const { onCLS, onFCP, onINP, onLCP, onTTFB } = await import('web-vitals');
    const record = (metric: Metric): void => {
      this.queue.push(this.toSample(metric));
    };
    onLCP(record);
    onINP(record);
    onCLS(record);
    onFCP(record);
    onTTFB(record);

    // Most metrics are final only when the page is hidden: flush then, which also covers mobile tab switches.
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        this.flush();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
  }

  private toSample(metric: Metric): VitalSample {
    const connection = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
    return {
      name: metric.name,
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value), // CLS in thousandths
      rating: metric.rating,
      id: metric.id,
      navigationType: metric.navigationType,
      route: this.landingRoute,
      connection: connection?.effectiveType,
    };
  }

  private routePattern(): string {
    const parts: string[] = [];
    let snapshot: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (snapshot) {
      const path = snapshot.routeConfig?.path;
      if (path) {
        parts.push(path);
      }
      snapshot = snapshot.firstChild;
    }
    return `/${parts.join('/')}`;
  }

  private flush(): void {
    if (this.queue.length === 0) {
      return;
    }
    const body = JSON.stringify(this.queue.splice(0));
    // sendBeacon survives page unload; the endpoint forwards to Application Insights (Chapter 16).
    navigator.sendBeacon('/rum/vitals', new Blob([body], { type: 'application/json' }));
  }
}
```

> **Try this yourself:** Swap `'web-vitals'` for `'web-vitals/attribution'` in a canary build. The attribution build tells you *which* element was the LCP and *which* interaction was slow. Check the library's README for the attribution fields in your version, and send only element selectors, never page text.

> **Mini-challenge:** tidying `server.ts`, Yash moves the `express.static` line below the Angular handler "so pages are served first". What happens on the next deploy?

<details><summary>Answer</summary>

Every request for `main-*.js` or a stylesheet now reaches Angular first. The `**` server route matches it, so Angular renders the not-found page and sends HTML where the browser expected JavaScript. The page loads as server HTML that never hydrates. Static files and custom routes must stay above the catch-all.

</details>

### Production guardrails

- [ ] **Every route has a deliberate render mode** in `app.routes.server.ts`, reviewed like any other code. Personal routes are `RenderMode.Client`.
- [ ] **No personal data in cacheable HTML.** Personal content lives in client routes or in plain `@defer` islands; anything rendered with cookies sends `Cache-Control: private`.
- [ ] **No browser-only APIs during rendering.** `window`, `document` measurement, `localStorage` and `matchMedia` only inside `afterNextRender` or `afterEveryRender`. A lint rule or review checklist enforces it.
- [ ] **No module-level mutable state in server code.** A variable outside a class is shared by every request in that Node process.
- [ ] **Zero hydration errors in development and CI.** The end-to-end suite fails on any NG05xx console message ([Chapter 14](#ng-testing)). Every `ngSkipHydration` has a ticket and an owner.
- [ ] **No HTML minification that strips comments** anywhere between the server and the browser.
- [ ] **Custom async work registers with `PendingTasks`**, so the server never sends half-rendered pages.
- [ ] **Missing products return 404** with `noindex`. Server failures return 5xx, not a 200 error page.
- [ ] **JSON-LD is escaped**, `og:image` URLs are absolute, every indexable page has a canonical URL, and `robots.txt` excludes cart, checkout and account.
- [ ] **The LCP image uses `NgOptimizedImage` with `priority`**; every image has dimensions or `fill` in a sized box; every `@placeholder` reserves its height.
- [ ] **Budgets fail the build**, and the bundle analysis report is attached to any pull request that raises a budget.
- [ ] **Field data drives the work**: RUM p75 for LCP, INP and CLS, by route and device class, with alerts at the "good" thresholds. Lighthouse runs in CI as a regression guard, not as the goal.
- [ ] **The SSR server is load-tested** before launch, with Front Door caching on and off, and has a health probe and autoscaling ([Chapter 16](#ng-azure-deploy)).

## War stories

> **Production war story: the CDN that ate the comments.** This is a well-known public pattern. A team turns on their CDN's "auto-minify HTML" feature to save a few kilobytes. Overnight, hydration fails on every page, with errors that don't reproduce locally. The minifier stripped HTML comments, and Angular uses comment nodes as markers for views and containers in server-rendered HTML. The Angular hydration guide warns about exactly this. QuickCart's guardrail came from reading that page: anything that rewrites HTML between `server.ts` and the browser must leave comments alone.

> **Production war story: "Hi Manoj" for everyone.** In the second week of the SSR rollout, the header's mini-cart was briefly server-rendered on product pages, using the shopper's session cookie. Front Door cached product pages for 60 seconds. For about four minutes, until the change was rolled back, every cache fill greeted later visitors as whoever had caused the miss. Harish was one of a few hundred shoppers who saw "Hi Manoj · 3 items" in the header of a cached headphones page. No order data leaked, because the cart API itself checked the session, but Pallavi Shah and the security team still wrote a full incident report. The fix had three parts: the mini-cart moved into a plain `@defer (on immediate)` island (only a placeholder on the server); the server stopped forwarding cookies on cacheable routes; and a test now fails if any `RenderMode.Server` page's HTML contains text that varies by user.

Here's how one cookie became everyone's header:

```mermaid
sequenceDiagram
  participant M as Manoj
  participant FD as Azure Front Door
  participant N as SSR server
  participant H as Harish
  M->>FD: GET the headphones page with his session cookie
  FD->>N: cache miss, cookie forwarded
  N-->>FD: HTML with Hi Manoj and 3 items in the header
  FD->>FD: cache it for 60 seconds
  FD-->>M: his own page
  H->>FD: GET the same headphones page
  FD-->>H: cached HTML that greets him as Manoj
  Note over FD,H: repeated for about four minutes, for a few hundred shoppers
```

> **Production war story: green in the lab, red in the field.** Before the launch, a Lighthouse run on a developer laptop scored 98, and the team celebrated. Two weeks later, CrUX still showed LCP p75 at 3.9 seconds on mobile. The real-user data, with attribution, found the cause in a day: an A/B test had swapped the product hero for a carousel, and the carousel's first image was **lazy-loaded**, so the browser didn't even request the LCP image until layout finished. Lazy-loading the LCP image is one of the most common LCP mistakes on the web. `NgOptimizedImage` warns about it in development, but the experiment used a plain `<img>`. QuickCart now gives every experiment the same image rules, and the RUM dashboard compares LCP per variant.

## Interview corner

**Q: CSR, SSR, prerendering: when would you use each on an e-commerce site?**
- **Prerender** pages that change slowly and are the same for everyone: home, categories, content.
- **SSR** product pages, which are SEO-critical, have live price and stock, and can be cached at the edge for a short time.
- **Client-render** cart, checkout and account, which are personal and have nothing to index.

In Angular you configure this per route with `RenderMode` in `app.routes.server.ts`. More in [Tier 2](#ng-interview-tier2).

**Q: What is hydration, and what causes hydration mismatches?**
Hydration makes server-rendered HTML interactive by reusing the existing DOM and attaching listeners, instead of re-rendering it. Mismatches happen when the browser's DOM structure differs from the server's. The usual causes are:
- direct DOM manipulation;
- invalid HTML nesting that the browser's parser repairs;
- browser-only APIs during rendering;
- time, random or locale values that pick different branches;
- a proxy or CDN rewriting the HTML.

Fix the cause; use `ngSkipHydration` only as a last resort.

**Q: Explain incremental hydration and event replay.**
`@defer` blocks with hydrate triggers (on viewport, interaction, hover, idle, immediate, timer, when, or never) are server-rendered in full but stay dehydrated, with no JavaScript, until their trigger fires. Event replay captures early clicks and replays them after hydration. In v22 both are on by default with `provideClientHydration()`. The trade-off: an interaction that triggers hydration pays the download and hydration cost in its INP. The architect-level discussion is in [Tier 3](#ng-interview-tier3).

**Q: Name the Core Web Vitals, their "good" thresholds, and one Angular lever for each.**
- **LCP ≤ 2.5 s**: SSR or prerender, plus `NgOptimizedImage` with `priority`.
- **INP ≤ 200 ms**: incremental hydration, OnPush and zoneless, less JavaScript.
- **CLS ≤ 0.1**: image dimensions and reserved `@defer` placeholders.

All three are judged at the 75th percentile of real visits.

**Q: The Lighthouse score is 95, but Search Console says your pages fail Core Web Vitals. Explain.**
Lighthouse is one synthetic lab run on one device profile. Core Web Vitals come from field data: CrUX, the p75 of real Chrome users over 28 days. Real users have slower devices and networks, and INP needs real interactions. Add RUM with `web-vitals` and its attribution build to find the routes, devices and elements responsible. Try it as a debugging exercise in [the practical round](#ng-interview-practical).

## Check your understanding

1. Why does Riya refuse to server-render the cart?

<details><summary>Answer</summary>

It's personal and has nothing to index. Server-rendering it adds cost and the risk of personal data in cached HTML, which is exactly how "Hi Manoj" happened.

</details>

2. A banner shows "Order before 14:00" on the server and "next-day dispatch" in the browser, using an `@if`. What breaks, and what's the fix?

<details><summary>Answer</summary>

Hydration hits a structural mismatch (NG0500). Compute the cut-off in the warehouse's time zone so both sides agree, and keep one element whose text varies.

</details>

3. Which hydrate trigger for a recommendations rail far down the page?

<details><summary>Answer</summary>

`hydrate on viewport`: it's server-rendered for crawlers and wakes up only if the shopper scrolls to it.

</details>

4. A product exists but is out of stock. 200 or 404?

<details><summary>Answer</summary>

200, with `OutOfStock` in the JSON-LD. A 404 is only for products that don't exist.

</details>

5. Lighthouse says 98; CrUX says LCP fails. Which do you believe, and what do you do next?

<details><summary>Answer</summary>

CrUX: it's real visits. Use your own RUM with the attribution build to find which route, device and element is slow.

</details>

6. A vendor SDK fetches stock with its own networking, and server HTML arrives with an empty stock badge. Why?

<details><summary>Answer</summary>

The server only waits for work it knows about. Register the SDK's work with `PendingTasks` (or move the badge to the browser).

</details>

## Key takeaways

- **Choose a render mode per route**: prerender for slow-changing public pages, SSR for fresh public pages, and client rendering for personal ones. Never put personal data in cacheable HTML.
- **Hydration reuses server HTML.** Mismatches come from structural differences: DOM manipulation, invalid nesting, browser-only APIs, time or randomness, and HTML rewriters. Keep `ngSkipHydration` rare.
- **Incremental hydration is the default in v22.** Use `@defer` hydrate triggers to keep below-the-fold JavaScript off the critical path; event replay keeps early taps working.
- **The HTTP transfer cache and `PendingTasks`** make the server wait for the right data and stop the browser fetching it again.
- **SEO needs HTML.** Set `Title`, `Meta`, Open Graph tags, canonical URLs, escaped JSON-LD, real 404s and a sitemap during SSR.
- **Core Web Vitals**: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, all at the 75th percentile of real visits.
- **`NgOptimizedImage`, critical CSS, budgets, bundle analysis and `@defer`** are the main Angular levers for LCP and CLS.
- **Lab data finds bugs; field data is the truth.** Measure on phones like Asha's, with `web-vitals`, by route and device.

## Sources

- angular.dev, "Server and hybrid rendering" (SSR, render modes, prerendering): https://angular.dev/guide/ssr
- angular.dev, "Hydration": https://angular.dev/guide/hydration
- angular.dev, "Incremental hydration": https://angular.dev/guide/incremental-hydration
- angular.dev, "Deferrable views" (`@defer`): https://angular.dev/guide/templates/defer
- angular.dev, "Image optimization" (`NgOptimizedImage`): https://angular.dev/guide/image-optimization
- angular.dev, Workspace configuration (budgets and optimisation options): https://angular.dev/reference/configs/workspace-config
- angular.dev, error reference (NG0500 and related hydration errors): https://angular.dev/errors
- angular.dev, API reference (`Title`, `Meta`, `PendingTasks`, `IMAGE_LOADER`): https://angular.dev/api
- The Angular blog (release posts on hydration, incremental hydration and SSR): https://blog.angular.dev
- web.dev, "Web Vitals": https://web.dev/articles/vitals
- web.dev, "Largest Contentful Paint (LCP)": https://web.dev/articles/lcp
- web.dev, "Optimize LCP": https://web.dev/articles/optimize-lcp
- web.dev, "Interaction to Next Paint (INP)": https://web.dev/articles/inp
- web.dev, "Cumulative Layout Shift (CLS)": https://web.dev/articles/cls
- The `web-vitals` library (GoogleChrome): https://github.com/GoogleChrome/web-vitals
- Chrome UX Report (CrUX) documentation: https://developer.chrome.com/docs/crux
- Lighthouse documentation: https://developer.chrome.com/docs/lighthouse
- Google Search Central (JavaScript SEO, canonical URLs, sitemaps, structured data): https://developers.google.com/search/docs
- schema.org, Product: https://schema.org/Product
- The Open Graph protocol: https://ogp.me
- esbuild Bundle Size Analyzer: https://esbuild.github.io/analyze/
- MDN Web Docs (`link rel="preload"`, `fetchpriority`, `Intl.DateTimeFormat`, `navigator.sendBeacon`): https://developer.mozilla.org
- Microsoft Learn, Azure App Service: https://learn.microsoft.com/azure/app-service/
- Microsoft Learn, Azure Container Apps: https://learn.microsoft.com/azure/container-apps/
- Microsoft Learn, Azure Front Door: https://learn.microsoft.com/azure/frontdoor/
