---
title: Chapter 12 · SSR, hydration and Core Web Vitals
track: Angular
date: 2026-12-01
summary: QuickCart sent an empty page to crawlers and link previews, had a 5.8 second LCP on a cheap phone, and had layout shift and hydration mismatches. The fix used render modes for each route, incremental hydration, NgOptimizedImage, budgets and real user Core Web Vitals.
---

On the office Wi-Fi, the product page is simply there. On Radha's phone, the same page stays empty for seconds, then it jumps, and her thumb hits the wrong button. Both of them tell the truth. After this page, you can send real HTML first, wake it up safely, and prove with numbers from real phones that it helped.

## Learning objectives

After reading this page, you'll be able to:

- Compare browser rendering, server rendering and prerendering
- Choose a render mode for each route
- Explain hydration and fix mismatch errors
- Measure and improve the three Core Web Vitals
- Keep personal data out of HTML that can be cached

## In short

A single-page app (one page that JavaScript fills in) sends the browser an empty page and a lot of JavaScript. It then asks the browser to build everything. On a fast laptop that is fine.

On a cheap phone with weak mobile data it is slow. To a crawler (search robot) or a link-preview bot, it is a blank page.

**Server-side rendering (SSR)** and **prerendering** send real HTML first. **Hydration** then makes that HTML interactive without throwing it away. **Incremental hydration**, on by default in v22, only wakes up the parts that a shopper actually uses.

On the way, you meet:
- choosing a render mode for each route;
- what causes hydration mismatches and how to avoid them;
- what crawlers need;
- the three **Core Web Vitals** (LCP, INP and CLS: speed and stability scores), and which Angular features improve each one;
- how to measure them where it matters: on real phones like Radha's.

## Words you need

| Word | Simple meaning |
|---|---|
| CSR | The browser builds the page with JavaScript |
| SSR | The server builds the page HTML for each request |
| Prerender (SSG) | The HTML is built once, at build time |
| Hydration | Making server HTML interactive without redrawing it |
| Mismatch | The server and browser built different page structures |
| Render mode | The rule for where and when a route is built |
| Crawler | A program that reads pages for search engines |
| Link preview | The card that shows when you share a link |
| CDN | Servers near users that keep copies of files |
| TTFB | Time until the first byte arrives from the server |
| LCP | When the biggest thing on screen appears |
| CLS | How much the page jumps around |
| INP | How long the page takes to react to a tap |
| `@defer` | Load part of a template later |
| Bundle | The JavaScript files the browser downloads |

## The crisis

One page, three visitors: a marketing lead, a search robot and Radha. Compare what each of them gets.

### Year 3, six weeks before the EU and US launch

**Monday 09:10.** A marketing lead pastes a product link into the launch channel to test the campaign. The link preview card says "QuickCart". It has no image, no price and no description. She tries ten more products and gets ten cards that look the same.

**Monday 10:30.** An SEO consultant (search ranking expert), hired for the launch, sends a crawl report:

| Product URLs crawled | With a unique `<title>` | With a meta description | Average HTML size |
|---|---|---|---|
| 11,400 | 0 | 0 | 2.1 kB |

Every page has the same body: an empty `<qc-root></qc-root>` plus script tags. The consultant writes, "Google can run your JavaScript. But it does so in a second, later pass, and when it chooses. Most link-preview bots and many other crawlers never run JavaScript at all. To them, your shop is empty."

**Monday 14:00.** Suresh's real user dashboard has a new filter for cheap Android phones on mobile networks. For product pages, **LCP** at the 75th percentile is **5.8 seconds**. LCP (Largest Contentful Paint) is when the biggest thing on screen, usually the product photo, finishes appearing. Google's "good" limit is 2.5 seconds.

Radha is Suresh's example shopper: a cheap Android phone and weak data. You borrow a phone like hers and record one product page load:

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

Then the page **moves**. No space was kept for the photo. So when it appears, it pushes the price and buttons down 380 pixels. A cookie banner slides in at the top and pushes everything down again. The reviews box loads and pushes things a third time.

**CLS** (Cumulative Layout Shift, a score for how much the page jumps) is **0.27**. "Good" is 0.1 or less. In a support ticket, Radha says she tapped **Add to wishlist** three times by accident. **Add to cart** kept moving away from under her thumb.

This is that visit from Radha's side of the screen:

```mermaid
journey
  title Radha opens a product page, before the fix
  section Loading
    Taps a product link: 3: Radha
    Watches a spinner while the JavaScript boots: 1: Radha
    Sees the photo at last, 5.8 seconds in: 2: Radha
  section Shopping
    Price and buttons drop 380 pixels: 1: Radha
    Cookie banner pushes everything down again: 1: Radha
    Taps Add to wishlist instead of Add to cart: 1: Radha
```

**Tuesday 16:00.** Rohan runs `ng add @angular/ssr` on a branch. Product titles appear in the HTML at last. Then:
- **The server crashes:** `ReferenceError: localStorage is not defined`. The "recently viewed" service reads `localStorage` in its constructor, and Node (the server) has no `localStorage`.
- **After he fixes that, the browser console fills with NG0500 errors** (hydration mismatches) on product pages.
- One seller's description HTML puts a `<div>` inside the `<p>` that shows it.
- The "order in the next 2 hours for same-day dispatch" banner chooses its `@if` branch from `new Date().getHours()`. The server uses UTC time, and Radha's phone does not.
- An outside company's review box rewrites its own DOM as soon as it loads.

**Wednesday 11:00.** Meera, the CTO (technology head), asks her usual question. "What does it cost? We are adding servers to what used to be plain files." Seema, the CFO (finance head), adds hers. "And the EU launch campaign is paying for links that preview as a blank card."

Pooja draws three boxes on the whiteboard:
1. **What HTML do we send for each route?**
2. **How does the browser take over that HTML without throwing it away?**
3. **How do we know it is fast for Radha, not just for us on office Wi-Fi?**

"Six weeks," says Meera.

Pooja says, "That is enough, if we don't try to render the cart on the server."

## How it works in plain English

First you choose where a page is built. Then somebody has to wake it up. Only after that does it make sense to talk about speed.

> [!WARNING]
> Never put personal data in HTML that can be cached. Another visitor could receive it.

### Four ways to serve a page: the restaurant

**In plain English:** a page's HTML can be built in three places: in the shopper's browser, on your server for each visit, or once at build time. Each choice moves work, cost and freshness to a different place.

Think of the four ways to render as four ways a restaurant can feed you:

- **Client-side rendering (CSR) is a meal kit.** You get a box of ingredients (JavaScript) and a recipe, and you cook at home. The box arrives at once, because it is small and the same for everyone. But you eat late, mainly on a weak stove like Radha's phone. A food critic looking through the window sees a closed box.
- **Server-side rendering (SSR) is cooked to order.** The kitchen cooks your dish when you arrive and serves it ready. You eat sooner, and the critic sees real food. But the kitchen works for every guest, which costs servers. A slow kitchen also means a slow first plate (TTFB, time to first byte).
- **Static site generation (SSG, which Angular calls prerendering) is a ready sandwich in the fridge.** It was made this morning, at build time. You get it at once, and it costs almost nothing for each guest. It is only as fresh as when it was made.
- **Hybrid is a real restaurant that does all three.** The bread is made in advance (prerender). Main dishes are cooked to order (SSR). The flaming dessert is finished at your table (CSR), because it is personal and must happen in front of you.

**Hydration** happens after the plate arrives. The food looks perfect, but you cannot eat until the waiter brings a knife and fork. That is the JavaScript that adds event listeners and state.

- **Non-destructive hydration** uses the plate already on the table.
- The old, destructive way took the plate away and served it all again in front of you. The page flickered.
- **Incremental hydration** brings a knife and fork only for the dishes you actually reach for.
- **Event replay** is the waiter remembering that you asked for salt while he was still getting the forks.

A restaurant cannot give the same plate to a thousand guests. But a CDN can give the same ready-made or saved HTML to thousands of shoppers for almost nothing. That is why "cooked to order" plus a short edge cache (a copy near users) is so cheap for product pages.

> **Boundary check:** the render choice changes **when the first pixels appear**. It does not change how much JavaScript the page needs to become interactive. An SSR page with a 2 MB bundle still makes Radha wait before she can tap. Incremental hydration and budgets fix that.

### CSR, SSR, prerender and hybrid compared

**In plain English:** the same four ways, side by side, compared on speed, freshness, bots and running cost.

| | CSR | SSR | Prerender (SSG) | Hybrid |
|---|---|---|---|---|
| **Who builds the HTML** | The browser, after JavaScript runs | The server, on every request | The build, once | Chosen per route |
| **First meaningful paint** | Late: after JS download, start-up and API calls | Early | Earliest, mainly from a CDN | Best for each route |
| **Time to first byte** | Fast: a tiny fixed page frame | Slower: includes render time | Fastest | Depends on the route |
| **Crawlers and link previews** | Weak | Strong | Strong | Strong where it matters |
| **Freshness** | Live | Live | As old as the last build | For each route |
| **Personal content** | Easy | Careful: never save it in shared caches | None in the HTML | Personal parts are browser-only areas |
| **Running cost** | Static hosting | Node servers that grow with traffic | Build time plus static hosting | Some Node servers |
| **Typical Azure host** | Static Web Apps | App Service or Container Apps | Static Web Apps or any static host | App Service or Container Apps, behind Front Door |
| **Angular switch** | Default without SSR | `RenderMode.Server` | `RenderMode.Prerender` | `app.routes.server.ts` |

"So we take SSR for everything?" asks Rohan.

"Read the row about running cost first," says Seema. "Those servers also cost money when nobody is shopping."

"That's why there's a last column," says Pooja. "Each page gets what it needs, and not more."

> **Watch out!** Azure Static Web Apps is very good for SPAs (single-page apps) and prerendered sites. But Angular SSR is not a supported Static Web Apps case. Server-rendered Angular runs on **App Service (Linux, Node)** or **Azure Container Apps**. [Chapter 16](#ng-azure-deploy) covers hosting.

```mermaid
flowchart LR
  subgraph CSR["CSR: Radha's phone does everything"]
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

> **Mini-challenge:** QuickCart Admin needs a login, is used on warehouse PCs, and is never shared as a link. Which column of the table fits it, and what would SSR cost it?

<details><summary>Answer</summary>

CSR. Nothing in Admin needs a crawler or a link preview. The PCs are fast and on good networks, and every page is personal. So SSR would add Node servers, slower first bytes and browser-only traps, with no benefit. That is why Admin stays on Static Web Apps.

</details>

### What happens on an SSR request

**In plain English:** the server runs your Angular app once for this visitor and waits for its data. It turns the result into HTML and sends it with the data inside, so the browser does not ask again.

**The everyday analogy:** a kitchen order slip. The order arrives, and the chef cooks only that table's dish. The chef waits until every part is ready, then sends it out with the slip attached. So the waiter does not go back to ask what was ordered.

This is the life of one product page request with Angular SSR, step by step:

```mermaid
sequenceDiagram
  participant B as Radha's browser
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
1. The server **creates a new app copy for each request**. Root services are new for each request on the server, so they do not leak data between shoppers. Variables at the top of a file are different (see the guardrails).
2. The server **waits until the app is stable**: every waiting HTTP request and every registered pending task is done. Only then does it turn the page into HTML.
3. The API answer is **placed inside the HTML** as transfer state (data passed to the browser), so the browser does not fetch it again.

**A worked example**, with example timings from the after-launch numbers below.

- On a Front Door cache **hit**, Radha's request never reaches the Node server. TTFB is about 0.2 s.
- On a **miss**, Front Door passes it to the origin (the main server). The server calls the product API and renders. TTFB is about 0.5 s.

"So on a miss, she waits again," says Suresh.

"Half a second for the first byte, yes," says Pooja. "But both ways, the HTML already has the image tag. So the photo starts downloading long before the JavaScript has started."

> **Boundary check:** the shopper waits for the server render. Every slow API call it waits for adds to TTFB, for every visitor without a cache hit. Keep server renders to a few calls made at the same time. For example, three calls of 100 ms take 300 ms one after the other, and about 100 ms together. Leave slow or personal things to the browser.

**Edge cases and exceptions:**

- **A stuck API makes the page stuck.** The server waits until the app is stable. So one call with no timeout can hold the answer until something above gives up. Give server-side API calls their own short timeouts.
- **Root services are new for each request. Module variables are not.** A `let cache = new Map()` at the top of a file is shared by every shopper that the process serves.

### Adding SSR to an app

**In plain English:** one CLI command adds a server, a server start file and a list of routes that says how each one is rendered.

For a new project, use the `--ssr` flag (option). For an old one, add the package:

```bash
ng new storefront --ssr
# or, for an existing app:
ng add @angular/ssr
```

The CLI adds a few files. The names below are what recent versions create. Check yours.

| File | Job |
|---|---|
| `src/server.ts` | The Node server start file: an Express app that passes requests to Angular |
| `src/main.server.ts` | Starts the app on the server |
| `src/app/app.config.server.ts` | Providers for the server only, added to your normal `app.config.ts` |
| `src/app/app.routes.server.ts` | **Render mode for each route**: prerender, server or client |

`ng build` then creates two outputs: a `browser` folder (static files, including prerendered HTML) and a `server` folder (the Node app). `ng serve` also runs SSR during development. So you see hydration errors on your laptop, not in production.

**Edge cases and exceptions:**

- **Libraries that touch `window` when imported** crash the server, just like Rohan's `localStorage` read. Load them later inside `afterNextRender`, or behind `@defer`.
- **`ng serve` is not production.** It renders on the server. But build and run the real `server` output at least once in CI (the build pipeline), with production settings, before you trust it.

### The server entry: Angular inside Express

**In plain English:** a small web server gives out files it already has and asks Angular to build everything else.

**The everyday analogy:** a restaurant's front desk.

- Takeaway orders already packed on the shelf (static files) are handed over at once.
- Anyone who wants a table (a page) is sent to the kitchen.
- Someone asking for the toilets (a health check) gets a quick answer without troubling the chef.

`server.ts` is ordinary Node code. Express serves static files first. Everything else goes to `AngularNodeAppEngine`, which:
- compares the URL with your server routes;
- returns prerendered HTML, server-rendered HTML or the empty client page;
- or returns nothing, so Express moves to the next handler (a 404, for example).

You can add your own Express routes too, such as `/sitemap.xml` or health checks. The production code shows the full file.

> **Boundary check:** order matters. Express runs handlers from top to bottom. So register static files and custom routes such as `/sitemap.xml` **before** the Angular catch-all. If not, Angular renders a page for them.

### Render modes per route

**In plain English:** each route gets its own answer to "when is this page's HTML built?": at build time, on each visit, or in the browser.

**A worked example.** Marketing creates a "Back to school" category at 15:00. The nightly build ran at 02:00, so there is no prerendered file for it. The route has `fallback: PrerenderFallback.Server`. So the first visitor gets a server-rendered page instead of a 404, and tonight's build prerenders it like the others.

`app.routes.server.ts` lists your routes again, this time with a **render mode** for each:

| Render mode | What happens | QuickCart uses it for |
|---|---|---|
| `RenderMode.Prerender` | HTML is created at build time. `getPrerenderParams` lists the values to build. | The home page and the \~140 category start pages |
| `RenderMode.Server` | HTML is rendered for each request | Product pages: very important for search, with live price and stock |
| `RenderMode.Client` | The server sends the empty app page. The browser renders, as in CSR. | Cart, checkout and account: personal, and nothing for search engines |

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

> **Aha!** Prerendering gives up freshness to get speed. QuickCart's category pages are rebuilt every night and show "from" prices. Live prices and stock load in the browser. Product pages, where an old price would be a real problem, are server-rendered and saved at Front Door for just 60 seconds. Choose the mode by how often a page's content changes, and how wrong it can afford to be.

> **Watch out!** Never let a shared cache save HTML that has personal data. A server page says "Hi Raju, 3 items in your cart". If the CDN saves it, the next visitor is greeted as Raju. Keep personal content in `RenderMode.Client` routes, or in browser-only areas (see below). Send `Cache-Control: private` for anything rendered with the shopper's cookies.

> **Boundary check:** prerendering time grows with **pages × build time**. About 140 categories take moments. But 11,400 product pages, each calling the API at build time, would make every release wait for the product list. That is one reason products use `RenderMode.Server`.

**Edge cases and exceptions:**

- **A prerendered page is one file for each path.** It cannot change by query string or cookie. So `?sort=price-asc` on a category page must be applied in the browser after hydration.
- **The build machine needs the API.** `getPrerenderParams` runs at build time. So if the product list API is down during the nightly build, the build fails, not the site. Decide if that is what you want.

### Hydration: waking up server HTML without throwing it away

**In plain English:** hydration means Angular takes over the page the server already drew. It does not draw it again. Then it connects the buttons.

When the JavaScript arrives, the server's HTML must become a live app. **Non-destructive hydration**, available since v16, does this by **reusing** the DOM nodes already there:
1. The server adds small notes to the HTML: an `ngh` attribute on component elements, plus a short description of each view's structure.
2. In the browser, Angular runs your components as usual. Where it would *create* a DOM node, it *takes over* the node already on the page.
3. It adds event listeners, and the app is live. Nothing is drawn again and nothing flickers.

You turn it on with `provideClientHydration()` in your app config. New SSR projects include it.

> **Boundary check:** hydration reuses the DOM, not the work. Every hydrated component's JavaScript must still download and run. So a fully hydrated page uses the same main-thread time as before. It just does not flicker.

**Edge case:** **forgetting `provideClientHydration()`** gives you SSR without hydration. The browser throws away the server DOM and renders again, with all the flicker of the old way.

### Why hydration mismatches happen

**In plain English:** the server and the browser must draw exactly the same page structure. If they disagree, Angular cannot match its nodes to those on screen.

**The everyday analogy:** flat-pack furniture instructions say "panel C goes on the left". If someone already moved panel C to the right, the instructions stop making sense there. You must take it apart and build it again.

Hydration has one rule: **the DOM in the browser must have exactly the structure the server rendered**. If Angular expects an element and finds something else, it throws a hydration error. For example, it expects the line "Order today" and finds another element that a different `@if` branch drew. **NG0500** is the one you will see most. The other NG05xx errors are in the error reference on angular.dev.

Rohan's branch hit every common cause:

| Cause | QuickCart example | Fix |
|---|---|---|
| **Changing the DOM directly** | An outside review box moves and rewrites its own nodes | Do DOM work in `afterNextRender`, inside a box Angular does not manage, or replace the box ([Chapter 3](#ng-directives-pipes)) |
| **Wrong HTML nesting** | Seller HTML with a `<div>` placed into a `<p>`. The browser's parser "fixes" it, so the DOM no longer matches what Angular rendered | Put rich content into a `<div>`. Also watch for `<a>` inside `<a>`, and tables without `<tbody>` |
| **Browser-only APIs** | `localStorage` read during rendering: a crash on the server, or a different branch in the browser | Read it in `afterNextRender` and show a placeholder until then |
| **Time, random and locale differences** | `getHours()` picks a different `@if` branch in UTC than on Radha's phone | Render the same structure on both sides. Work it out from a fixed input (see below) |
| **Something between server and browser changes the HTML** | A CDN feature that shrinks HTML and removes comments | Turn that feature off. Angular's notes live in the HTML |

> **Aha!** The same-day banner was not really a hydration bug. It was a business bug that hydration happened to catch. The dispatch cut-off is 14:00 **in the warehouse's time zone**, not on the shopper's phone. Work it out with `Intl.DateTimeFormat` in the warehouse's time zone. This gives the same answer on the server and in the browser, and the answer is also *correct*. Hydration errors often tell you that two machines disagree about the truth.

> **Boundary check:** only the **structure** has to match. Different text or attribute values are just updated by the first change detection pass. So the fix for most mismatches is "keep one structure, change the text".

> **Mini-challenge:** This template sometimes gives an NG0500 error. Why, and what is the smallest fix?
> ```html
> @if (isLowStock()) { <span class="warn">Almost gone</span> } @else { <span>In stock</span> }
> ```
> `isLowStock()` reads a stock signal. The browser updates it over server-sent events (a server stream) as soon as the app starts.

<details><summary>Answer</summary>

The server rendered one branch using its own stock value. In the browser, an update can arrive before hydration ends. Then the `@if` picks the *other* branch. Angular tries to take over DOM nodes that belong to a different template.

The smallest fix keeps **one structure** and changes only text and classes: `<span [class.warn]="isLowStock()">{{ isLowStock() ? 'Almost gone' : 'In stock' }}</span>`. The first change detection pass simply updates text and attribute differences. Only *structure* differences break hydration. Another fix: start the live feed in `afterNextRender`, so nothing changes until hydration is done.

</details>

### ngSkipHydration: the last resort

**In plain English:** a way to say "do not try to take over this part of the page. Throw it away and draw it again in the browser".

**The everyday analogy:** a builder cannot match the wiring of an old room to the plans. So they pull it out and wire it again. It works, but you cannot use the room while it happens.

Some components really cannot be made safe for hydration, usually outside components that change their own DOM. Then add the `ngSkipHydration` attribute to the component's element: `<qc-vendor-reviews ngSkipHydration />`. Angular then **destroys that component's server HTML and renders it again in the browser**. This is destructive hydration, for that part of the page only.

The costs:
- a flash as content is drawn again;
- a possible layout shift;
- work done twice.

It only works on component elements. Treat every `ngSkipHydration` as a ticket with an owner, not as a fix.

> **Boundary check:** skipping covers everything below that element. Put it on a large container, and you are quietly back to destructive rendering for most of the page.

### Incremental hydration and hydrate triggers

**In plain English:** show everything at once. But wake up each part only when a shopper actually uses it.

Normal hydration wakes up the **whole page** as soon as the JavaScript arrives. So it downloads and runs the code for every component, including the reviews at the bottom that most shoppers never scroll to. On Radha's phone that is hundreds of milliseconds of main-thread work. Taps during that time feel slow (INP).

**Incremental hydration** uses `@defer` blocks with **hydrate triggers** (rules for when to wake up). The server renders the block's real content, so crawlers and shoppers see everything. In the browser, the block stays **dehydrated**: you can see it, but it is not interactive yet. Its JavaScript is not even downloaded until the trigger fires.

In **v22, incremental hydration is on by default** with `provideClientHydration()`. You turn it off with `withNoIncrementalHydration()`. (In v19 to v21 you turned it on with `withIncrementalHydration()`.)

| Hydrate trigger | Hydrates when | Good for |
|---|---|---|
| `hydrate on viewport` | The block scrolls into view | Rows of suggestions, sections further down the page |
| `hydrate on interaction` | The shopper clicks, taps or types inside it | Reviews, questions and answers, size pickers |
| `hydrate on hover` | Mouse over it, or focus | Large menus |
| `hydrate on idle` | The browser is free | Things needed soon but not at once |
| `hydrate on immediate` | Right after the rest of the page hydrates | Interactive content just below the visible area |
| `hydrate on timer(500ms)` | After a delay | Rarely the right choice |
| `hydrate when cond` | A condition becomes true | Parts controlled by feature flags (on/off switches) or state |
| `hydrate never` | Never: it stays plain HTML | Product spec tables, legal text, footers |

"Eight triggers?" asks Rohan. "Why don't we just wake everything up a little later?"

"A spec table never has to wake up at all," says Pooja. "And a size picker must wake up when somebody touches it. Ask what the shopper does there."

You can use hydrate triggers and normal triggers together in one block: `@defer (on viewport; hydrate on interaction)`. They cover two different cases:
- **Hydrate triggers apply to the first, server-rendered page load.**
- **Normal triggers apply when the block is rendered in the browser**, for example after moving from a category page inside the app. Then there is no server HTML to hydrate. So the block loads the normal `@defer` way, and its `@placeholder` matters again.

Check the incremental hydration guide for the exact rules in your version, including how `hydrate never` blocks behave when you move around inside the app.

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

**A worked example** (chunk sizes are illustrative). On a product page, the main bundle hydrates the photo gallery and the buy box. The reviews chunk (a separate code file), say 40 kB, and the suggestions chunk, say 30 kB, are not even requested on load.

Most of Radha's visits never scroll to the reviews, so most visits never pay for them. The visits that do need them pay at the moment of the tap.

> **Boundary check:** incremental hydration only applies to content that was **server-rendered inside a `@defer` block** with a hydrate trigger. It does not shrink code outside `@defer`. It does not help browser-rendered routes such as the cart.

**Edge cases and exceptions:**

- **Nested blocks (one inside another) hydrate from the outside in.** When a trigger fires inside a nested block, its parent blocks hydrate first. Deep nesting turns one tap into several downloads.
- **`hydrate never` means never interactive.** A spec table is fine. A "show more" button inside one will never work.

> **Mini-challenge:** Rohan suggests putting the buy box behind `@defer (hydrate on interaction)` to make the main bundle even smaller. Is this a good idea?

<details><summary>Answer</summary>

No. Add to cart is the most important tap. It would now pay for a download plus hydration inside its INP on every visit. Event replay stops the tap being lost, but not being slow. Keep what shoppers touch first in the main part of the page, which hydrates at once.

</details>

### Event replay: clicks before the JavaScript arrives

**In plain English:** taps made before the page is ready are recorded and played again when it is ready, so none are lost.

Every SSR page has a risky moment: you can see the HTML, but the JavaScript is not ready. Radha taps **Add to cart**. Without help, the tap lands on dead HTML and does nothing, so she taps again, harder.

**Event replay** fixes this. A tiny script inside the HTML records events such as clicks on server-rendered elements. When that part of the page hydrates, Angular **plays them again** in order. With incremental hydration, a tap inside a dehydrated block also *starts* that block's hydration. Then it is played again on the live component. For example, Radha taps **Add to cart** one second too early. The tap waits, and when the buy box is ready, the headphones go into the cart.

Event replay is automatic with incremental hydration. In older versions you turned it on with `withEventReplay()`.

This shows both cases: an early tap on the buy box, and a tap inside a dehydrated block:

```mermaid
sequenceDiagram
  participant A as Radha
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

> **Watch out!** Event replay makes taps *work*, but it does not make them *fast*. If a tap starts a download plus hydration, that action's INP includes all of it. Keep the buy box (photos, price, Add to cart) in the main part of the page, which hydrates at once. Delay only what can accept a small wait.

> **Boundary check:** replay delivers the **recorded** events in order. It does not make the app ready sooner. It does not replace idempotent actions (safe to run twice). Check the hydration guide for which event types your version records.

**Edge cases and exceptions:**

- **Impatient double taps.** Radha taps twice before hydration. Both taps are played again, and two items go into the cart. The cart's `add` must treat that as wanted, or guard against it, just like two fast taps after hydration ([Chapter 10](#ng-state)).

### The HTTP transfer cache: don't fetch twice

**In plain English:** the server puts the API answers it used into the page. The browser reads them there, so it does not ask the API again.

**The everyday analogy:** a delivery with the receipt in the bag. You do not phone the shop to ask what you bought. You read the receipt.

Without help, an SSR page fetches its data twice: once on the server to render the HTML, and again in the browser when the app starts. The **HTTP transfer cache** stops that:
1. On the server, `HttpClient` answers are saved and put into the HTML as JSON.
2. In the browser, matching requests made during start-up are answered from that saved copy.
3. When the app is stable, the cache stops and requests go to the network as normal.

It is on by default with `provideClientHydration()`. By default it saves `GET` and `HEAD` requests, and skips requests that carry login headers. You change it with `withHttpTransferCacheOptions()`:
- `filter`: decide for each request whether to save it;
- `includeHeaders`: choose which answer headers to keep;
- `includePostRequests` and `includeRequestsWithAuthHeaders`: choose to save more.

One request can be left out with `{ transferCache: false }`. You can also turn the whole cache off with `withNoHttpTransferCache()`.

"So the browser never asks twice," says Rohan.

"Two traps are left," says Vivek. "And you won't get an error message for either of them."

- **Prerendered pages hold answers from build time.** QuickCart leaves `/api/prices` out of the transfer cache. So prices on prerendered category pages are always fetched fresh. Otherwise, a price from the build at 02:00 would still stand there in the evening.
- **Different URLs on server and browser.** The server may call the API on an internal address while the browser uses the public one. Then the cache keys do not match and you fetch twice. Angular has a setting to map one address to the other for this case. Check the SSR guide for its current name and form.

> **Boundary check:** the cache only answers requests made **during start-up**, with matching keys. A request made after the app is stable, or with a different URL, goes to the network. That is usually exactly what you want for live data.

### PendingTasks: telling the server "not finished yet"

**In plain English:** a way to tell the server "don't send the page yet, I am still working on something".

**The everyday analogy:** a waiter will not carry out a table's plates until every dish is ready, so nobody watches the others eat. `PendingTasks` is the chef shouting "one more minute on the fish".

The server sends the HTML when the app is **stable**: no waiting HTTP requests, no waiting router navigation and no registered pending tasks. `HttpClient`, `httpResource` and the router report their work automatically.

Any other async work the page needs must report itself. If not, the server sends the HTML before the data arrives, with empty sections and no error. Examples are an outside SDK with its own network calls, or a wait that uses `setTimeout`.

You report the work with `inject(PendingTasks).add()`, and call the returned function when it is done. For Observables, `pendingUntilEvent()` from `@angular/core/rxjs-interop` does the same. [Chapter 11](#ng-change-detection) shows the full pattern.

> **Boundary check:** never register work that does not end, such as a live feed or a loop that keeps asking. The server waits for stability. So a task that never ends holds the answer until something above times out. Start those only in the browser.

### What crawlers and link previews need

**In plain English:** bots read your HTML, not your app. Everything you want them to see must be in the HTML the server sends.

**The everyday analogy:** a shop window. People passing by judge the shop by what is on show. A shop dummy still in its box in the storeroom sells nothing. Link preview cards are the shop window for every shared link.

When the HTML is rendered on the server, give each page what bots read:

| Need | Angular tool | Notes |
|---|---|---|
| A unique `<title>` | The `Title` service, or the route's `title` property | "Noise-cancelling headphones · QuickCart" |
| A description | `Meta.updateTag({ name: 'description', ... })` | Shown in search results |
| Link preview cards | Open Graph `og:*` tags and Twitter card tags, through `Meta` | Use full image URLs. The marketing lead's blank card happened because these were missing |
| One canonical URL (the main address) | A `<link rel="canonical">` in the head | Stops copies with `?utm_source=...` from competing with each other |
| Language versions | `<link rel="alternate" hreflang="...">` tags | EU and US launches: `en-GB`, `de-DE`, `fr-FR`, `en-US` ([Chapter 13](#ng-a11y-i18n)) |
| Structured data | A JSON-LD `<script type="application/ld+json">` in the head | Product, price and stock status. It can give richer search results |
| Real status codes | Set the response status during SSR | A missing product must return 404, not a 200 page that says "not found" (search engines call that a "soft 404") |
| A sitemap | `/sitemap.xml`, made by the system that knows every URL | The product list backend, served through `server.ts` |
| Crawl rules | A `robots.txt` in `public/` | Keep crawlers out of `/cart`, `/checkout` and `/account` |

> **Watch out!** Angular removes `<script>` tags from component templates. So you must add JSON-LD to the document head from code. **Escape `<` in the JSON.** A seller who writes `</script>` in a product name could otherwise break out of the tag. That is an XSS hole (attacker code runs in the page) in your search code ([Chapter 9](#ng-http)).

**A worked example.** After the fix, the marketing lead pastes the headphones link again. The preview bot fetches the HTML. It finds `og:title`, `og:description` and a full `og:image` URL. It draws a card with the photo, product name and summary. The canonical URL means the copy with `?utm_source=launch` counts as the same page in search.

> **Boundary check:** good HTML makes your pages **readable**. It does not promise a high ranking or rich results. Search engines decide those. Link preview services also save cards, sometimes for days. So a fixed card may not appear until their copy expires.

**Edge cases and exceptions:**

- **Out of stock is not "not found".** A product that exists but has no stock returns 200 with `OutOfStock` in the JSON-LD. Only a product that does not exist returns 404.
- **Full URLs only.** A relative `og:image` works in the browser and fails without any error in most preview bots.

### Core Web Vitals on one page

**In plain English:** three numbers measured on real visits: how fast the main content appears, how fast the page reacts to taps, and how much it jumps around.

**The everyday analogy:** a restaurant review. How long before your food arrived (LCP)? How fast did the waiter come when you waved (INP)? Did the table shake every time you leaned on it (CLS)?

**A worked example of the 75th percentile.** Take 1,000 product page visits from cheap Android phones in one day. Sort their LCPs from fastest to slowest. The 750th value is the p75.

If it is 2.2 s, at least three visits in four took 2.2 s or less, and the page passes. The slowest 250 still matter, but they no longer decide the score.

Google's **Core Web Vitals** are three measures from real users. Each is judged at the **75th percentile** of real page visits, separately for mobile and desktop. "Good" means at least 75% of visits meet the limit.

| Metric | Measures | Good | Poor |
|---|---|---|---|
| **LCP**, Largest Contentful Paint | Loading: when the main content appears | ≤ 2.5 s | > 4.0 s |
| **INP**, Interaction to Next Paint | Response: from a tap to the next visible update, about the worst one in each visit | ≤ 200 ms | > 500 ms |
| **CLS**, Cumulative Layout Shift | Stability: how much content jumps without warning | ≤ 0.1 | > 0.25 |

INP replaced First Input Delay (FID) as a Core Web Vital in March 2024. CLS adds up layout shifts inside "session windows" (bursts of shifts) and reports the worst window. So a page open for a long time is not punished for every small shift over an hour.

> **Boundary check:** Core Web Vitals are measured on **full page loads**. Route changes inside a single-page app do not give a new LCP. So a fast move from category to product cannot be seen by them. Chrome has been testing how to measure these "soft navigations". Check its status before you depend on it.

### LCP: four parts, and what moves each

**In plain English:** a slow main image is slow for one of four reasons, and each needs a different fix. Measure which one before you change anything.

**The everyday analogy:** a pizza delivery. There is the phone call (TTFB), the wait before the driver leaves (load delay), the ride (load duration) and the walk up the stairs (render delay). A faster scooter does not help if the pizza waited on the counter for twenty minutes. Radha's photo waited "on the counter" for 3.4 s.

web.dev splits LCP into four parts. Fix the biggest one first:

```mermaid
flowchart LR
  T["Time to first byte<br/>server and network"] --> D["Resource load delay<br/>until the image request starts"]
  D --> L["Resource load duration<br/>downloading the image"]
  L --> R["Element render delay<br/>until it is painted"]
```

This is what each part was on Radha's phone before the fix, and what improved it:

| LCP part | Radha before | What moves it in Angular |
|---|---|---|
| **TTFB** | 0.9 s | Prerender where you can. Save SSR HTML at Front Door. Keep server rendering fast (fewer API calls, made at the same time). |
| **Load delay** | 3.4 s: the image tag did not exist until JS started and the API answered | **SSR or prerender** puts the image tag in the HTML. `NgOptimizedImage` `priority` adds a preload hint and high fetch priority. |
| **Load duration** | 1.5 s: a 2.4 MB JPEG | An image CDN loader serves AVIF or WebP at the right width. `sizes` creates a `srcset` for different screens. |
| **Render delay** | Hidden behind JS | Put critical CSS and fonts inside the page. Avoid scripts that block drawing. |

**Edge cases and exceptions:**

- **The LCP element can change.** The top area may be a slider, a video poster or a big heading. Then improve that element. Check which element the attribution build reports.
- **LCP stops at the first input.** After the shopper taps or scrolls, later and larger elements do not count. A test on a page nobody touches can look worse than real visits.

### CLS: reserve the space

**In plain English:** never let something arrive and push what is already on screen out of the way.

**The everyday analogy:** a bus where the seats slide forward each time someone gets on. You aim for a seat and sit on a stranger. Radha aimed for Add to cart and hit Add to wishlist.

Layout shift happens when something appears or grows and pushes other content around. All the fixes mean "keep the space first":
- **Images always have sizes**: `width` and `height`, or `fill` inside a box with a CSS `aspect-ratio`. `NgOptimizedImage` will not render without them.
- **`@defer` placeholders have a fixed height.** Give the `@placeholder` a `min-height` that matches the real block.
- **Banners sit on top, they do not push in.** The cookie banner became a fixed panel at the bottom of the screen. It covers content and does not push it.
- **Changing fonts does not move text.** Use `font-display: swap` with a backup font adjusted with `size-adjust`. Then the change moves almost nothing.
- **Non-destructive hydration does not draw again.** That is another reason to use `ngSkipHydration` rarely.

> **Boundary check:** CLS ignores shifts within half a second of the shopper's own input, such as a panel that opens because she tapped it. It punishes **unexpected** movement, not movement she asked for.

**Edge cases and exceptions:**

- **Animations with `transform` do not count as layout shifts.** Animating `top` or `height` does. So animate with transforms.
- **Content added above the visible area** (a late banner at the top) moves everything the shopper is looking at. Add it below, or on top.

### INP: the SSR trap

**In plain English:** a page that looks ready but is not ready is worse than one that looks as if it is loading.

**The everyday analogy:** a shop with the door open and lights on, while the staff are still filling shelves. You walk in, ask a question, and wait.

SSR makes a page *look* ready sooner. Suppose the whole page then hydrates in one long task. Then the first taps feel *worse*, because the page looks ready to tap but the main thread is busy. For example, Radha sees the button, taps it, and nothing moves. That is the trap. The ways to defend:
- **Incremental hydration**: hydrate the buy box first, and the rest when it is seen or used.
- **Send less JavaScript**, using budgets, `@defer` and bundle analysis (below).
- **Make change detection cheap**: OnPush, signals and zoneless, from [Chapter 11](#ng-change-detection).
- **Split long tasks** in your own event code.

> **Boundary check:** INP counts roughly the **slowest** actions of a visit. One heavy filter tap on a category page can decide the score, even if every other tap is instant. So measure each action, not each page.

### NgOptimizedImage

**In plain English:** an image tag with good habits built in. It keeps space, picks the right size for each device, and loads the important image first.

`NgOptimizedImage` is a directive (a piece that adds behaviour to an element) from `@angular/common`. You use `ngSrc` instead of `src`, and it makes you follow good image habits:

| Feature | What it does |
|---|---|
| `ngSrc` | The image path. Your loader turns it into a CDN URL |
| `width` and `height` (required unless `fill`) | Keep the space and set the shape, which prevents CLS. In development, it warns if the real image shape does not match |
| `priority` | For the LCP image: high fetch priority, loads at once, and a preload hint during SSR. In development, it warns if your LCP image has no `priority` |
| Lazy by default | Every image without `priority` gets `loading="lazy"` (loads only when near the screen) |
| `fill` | The image fills its parent. The parent must be positioned (`relative`, `absolute` or `fixed`) and have a size, for example with `aspect-ratio`. Set the crop with `object-fit` |
| `sizes`, or your own `ngSrcset` | With a loader, `sizes` creates a `srcset` from set breakpoints, so phones download small images |
| Loaders | Built-in loaders for several popular image CDNs, or your own through the `IMAGE_LOADER` token |
| `placeholder` | Shows a tiny blurry version until the real image loads, from your loader or a data URL. Check the image guide for the options |

In development it also warns about images much larger than the size they are shown at. It also warns when a priority image has no `preconnect` to the image server.

> **Boundary check:** `NgOptimizedImage` can only resize what your loader can resize. Without an image CDN behind the loader, `srcset` points at one large file under several names.

**Edge cases and exceptions:**

- **`priority` on everything means `priority` on nothing.** Mark only the LCP image. Several "high priority" images compete for the same early bandwidth.
- **`fill` needs a positioned parent with a size.** Without it, the image shrinks to nothing or fills the wrong box. The gallery's `.hero-frame` shows the pattern.

### Fonts and critical CSS

**In plain English:** put the few styles and font details needed for the first screen straight into the HTML. Then the browser does not have to fetch them before drawing.

Two build settings reduce render delay. Both are on by default in production builds in recent versions:
- **Critical CSS inlining.** The build finds the CSS needed for the first visible area, puts it inside the HTML, and loads the rest without blocking drawing.
- **Font inlining.** The build downloads the CSS for fonts from supported providers, such as Google Fonts, and puts it inside the page. This saves a trip to the server.

In `angular.json`, they are under the `optimization` option as `styles.inlineCritical` and `fonts.inline`. Check the workspace configuration guide for the exact names in your version.

> **Boundary check:** critical CSS is found by studying the rendered page. So styles that only apply after JavaScript runs (an open menu, a changed theme) are not put inside. That is fine, as long as nothing in the first visible area needs them.

### Budgets and bundle analysis

**In plain English:** size limits that fail the build when the app grows, plus a report that shows what made it grow.

**The everyday analogy:** an airline's luggage limit. Nobody argues at the desk about whether 23 kg is "too heavy". The scale decides. Budgets are the scale for your bundles.

**Budgets** in `angular.json` turn "the bundle got bigger" from an opinion into a failed build. Budget types include:
- `initial`: everything needed to start the app;
- `anyScript`: any single script, including lazy chunks (parts loaded later);
- `anyComponentStyle`: the styles of any one component;
- `bundle`, `allScript`, `all` and `any`.

Each budget has a warning limit and an error limit. Budgets check the size of the built files, before compression.

When a budget fails, find out *what* grew:

```bash
ng build --stats-json
# then load the generated stats.json into an esbuild-compatible analyser, such as
# esbuild's online Bundle Size Analyzer (it runs in your browser and uploads nothing)
```

The CLI builder uses esbuild, so the stats file is an esbuild metafile. Check the build docs for where it is written. Common findings:
- a whole date library added for one function;
- a chart library in the main bundle that belongs behind `@defer`;
- a "shared" barrel file (an `index.ts` that exports a whole folder) that pulls half the app into every route.

> **Boundary check:** budgets measure **size**, not work. A small script that runs a heavy loop at start-up passes every budget and still hurts INP. Use budgets together with INP from real users.

**Edge cases and exceptions:**

- **Raising a budget is a decision**, not a fix. QuickCart's rule: a pull request that raises one must include the bundle analysis that explains why.

### `@defer` below the fold

**In plain English:** content far down the page can arrive later. Personal content should only ever arrive in the browser.

Not everything needs server rendering *and* hydration. For content further down the page:
- Use `@defer (on viewport)` when the content should load only if the shopper scrolls to it. On the server, a plain `@defer` renders its `@placeholder`, not its content.
- Use `@defer (hydrate on ...)` when crawlers should see the content (reviews, product details) but its JavaScript can wait.
- Use a plain `@defer (on idle)` for **personal areas** such as "recently viewed". On the server it renders only a placeholder, so personal data never goes into HTML that can be cached.

[Chapter 7](#ng-routing) covers `@defer` triggers, `prefetch` and sub-blocks in detail.

> **Boundary check:** every `@defer` adds a request and a moment of waiting. If the shopper almost always sees something, deferring it only moves the delay later and adds a placeholder to look after.

### Lab data vs field data

**In plain English:** a test on your own machine shows what changed. Measurements from real shoppers show if it matters.

**The everyday analogy:** a car's official fuel use and your daily drive. The test track gives the same result each time and is great for comparing cars. Your hill, your traffic and your heavy foot are the truth.

| | Lab data | Field data |
|---|---|---|
| **What** | One test load on a set device and network | Real visits from real devices and networks |
| **Tools** | Lighthouse, the DevTools Performance panel, WebPageTest | CrUX (the Chrome UX Report: real Chrome users, 28-day rolling, p75), your own RUM using the `web-vitals` library |
| **Good for** | Finding bugs, before and after comparisons, CI checks | The truth. It is what Google uses for Core Web Vitals |
| **Blind spots** | Your laptop is not Radha's phone. INP needs real actions (Lighthouse reports Total Blocking Time as a stand-in) | Slow to react (CrUX covers 28 days). Needs enough traffic. Hard to find causes without extra data. |

"The test is green!" says Rohan.

"On which phone?" asks Suresh.

"On my laptop."

"Then we know that your laptop is happy," says Suresh.

PageSpeed Insights shows both: CrUX real user data at the top, and a Lighthouse test run below.

The **`web-vitals`** library from the Chrome team is the usual way to collect real user data yourself. It gives `onLCP`, `onINP`, `onCLS`, `onFCP` and `onTTFB`. Each reports a measure with a `value`, a `rating` (`good`, `needs-improvement` or `poor`) and an `id`.

Its attribution build adds details, such as which element was the LCP and which action was slowest.

QuickCart sends these to its own endpoint, which passes them to Application Insights ([Chapter 16](#ng-azure-deploy), [Services: observability](#services-observability)).

This shows where each kind of data comes from and what it is for:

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

> **Try this yourself:** Run Lighthouse on your product page on your laptop. Then look up the same URL in PageSpeed Insights. If the test score is green and the real user data is red, your users have slower phones and networks than you. Believe the real user data.

> **Mini-challenge:** Lighthouse in CI says LCP got 300 ms better after a change. CrUX has not moved after a week. Is the change worthless?

<details><summary>Answer</summary>

Not always. CrUX covers a moving 28-day window. After one week, most of its data is still from before the change.

Your own RUM (real user monitoring), cut from the release date, answers sooner. If RUM also shows nothing after enough traffic, the test gain was probably on a path that real visitors do not take.

</details>

### Field data misses visitors who leave early

**Real-user monitoring** is a script in your page that reports how fast real visits were. It can only report visits where it managed to run and send. A visitor who gives up on a slow page may leave no record at all.

So the figures describe the patient visitors. This is called survivorship bias: you count only those who stayed. Your slowest visits are the ones most likely to be missing, and the report looks better than the truth.

For example, say QuickCart's server logs show 1,000 page requests, but only 800 visits send a measurement. These numbers are for illustration. The missing 200 are not random, and you should not treat them as normal visits.

Close the gap like this:

1. Start measuring early. A small inline snippet in the head can note the start before the main bundle loads.
2. Send data as it arrives, not only at the end.
3. Send the rest when the page becomes hidden. Use `visibilitychange` with `navigator.sendBeacon`, because end events such as `unload` are not reliable, especially on mobile.
4. Record an "abandoned before loaded" event, with how long the visitor waited.

To check the result, compare page requests in the server or CDN logs with measurements received. Track that share by device and network. Remove bots first, or the gap looks bigger than it is. Read your percentiles together with this share. A better p75 with more missing visits may not be better at all.

### Radha's before and after

Six weeks later, Radha's phone shows a different shop. The numbers are illustrative but normal. They come from p75 real user data for cheap Android phones on mobile networks:

| Product page | Before | After | What did it |
|---|---|---|---|
| TTFB | 0.9 s | 0.5 s (0.2 s on a Front Door cache hit) | SSR plus a 60-second edge cache |
| LCP | 5.8 s | 2.2 s | Image in the HTML, `priority` preload, an 85 kB AVIF instead of a 2.4 MB JPEG |
| CLS | 0.27 | 0.03 | Image sizes, reserved placeholders, a fixed cookie panel |
| INP | 340 ms | 150 ms | Incremental hydration, OnPush, zoneless, less JavaScript |
| Initial JS, compressed | 480 kB | 210 kB | Budgets, `@defer`, the admin code split out ([Chapter 7](#ng-routing)) |
| Link previews with title and image | 0% | 100% | SSR plus `Meta`, Open Graph and JSON-LD |

> **Boundary check:** these are p75 numbers for one type of device. Desktop visitors were already fine, and the middle value was always better than p75. Say which group you measured. Do not say "the site is now 2.2 seconds".

### What a small third-party script really costs

A script's size is only part of its price. The browser must also **run** it, and on a cheap phone that takes time.

**The everyday analogy:** a small parcel with furniture to build inside. It was light to carry, but your evening is gone.

`async` means the download doesn't stop the page from being read. When it arrives, the script still runs on the main thread (the one worker that also handles taps). The page can't react while it runs.

Ask these questions:

- Does it hide the page until it has picked a headline? That delays what people see.
- Does it load more scripts that nobody has reviewed?
- What can it read, such as form fields?
- What happens if its server is slow?

Then measure. Test the same page with and without it, on a mid-range phone, several times. Compare LCP (when the main content shows), INP (delay after a tap) and layout shifts. Watch real users too.

Give the business both numbers: what the test may earn and what the delay costs. Then they decide.

If you keep it, load it late where you can, choose a server-side variant if possible, and set an end date.

**The mistake:** "it's only thirty kilobytes", agreed without a test, and still there two years later.

## Modern vs legacy, and the trade-offs

Which way is the best? Nobody can answer that without a page in mind. So think of one page of your own, and read the row **When NOT to use** first.

### Render modes

| | CSR only | SSR everywhere | Prerender | Hybrid per route |
|---|---|---|---|---|
| **Why** | Simplest to build and host | Fresh HTML for every page | Fastest and cheapest for each request | The right tool for each page |
| **When to use** | Internal tools behind a login, like QuickCart Admin | Small sites where every page changes and is public | Marketing pages, docs, categories that change daily or less | Public shops with mixed content |
| **When NOT to use** | Public pages, pages that need search or are shared as links | Personal pages. Very high traffic without caching. | Prices and stock that change by the minute. Huge product lists that take hours to build. | Tiny sites, where the extra setup is not worth it |
| **Pros** | Static hosting, no server code | Fresh, crawlable, fast first paint | Instant, cacheable anywhere | Best per route |
| **Cons** | Slow first paint on weak devices. Many bots cannot see it. | Server cost, TTFB, browser-only API traps | Old between builds. Build time grows with page count. | More ideas to learn, two runtimes to test |

> **Mini-challenge:** the EU launch adds a store finder page. It is public, with one page per city (about 300). Opening hours change a few times a year. Which mode?

<details><summary>Answer</summary>

Prerender. It is public, readable by crawlers and changes slowly, and 300 pages build quickly. Add `PrerenderFallback.Server` so a new city works before the next build.

</details>

### Hydration over the years

| Approach | How | Downside |
|---|---|---|
| **Destructive** (Angular Universal, before v16) | Throw away the server DOM and render again in the browser | Flicker, layout shift, work done twice |
| **Non-destructive** (v16+) | Reuse the server DOM and attach listeners | The whole page hydrates at once |
| **Incremental** (default in v22) | Hydrate `@defer` blocks on triggers. Play events again. | Actions inside dehydrated blocks pay the hydration cost |
| `ngSkipHydration` | Destructive for one part | All the old problems, for that part of the page |

The same history as a timeline, with the SSR package changes next to it:

```mermaid
timeline
  title Angular SSR and hydration over the years
  Before v16 : Angular Universal with a separate server module : destructive hydration re-renders the page
  v16 : non-destructive hydration reuses the server DOM
  v17 : SSR moves into the Angular SSR package
  About v19 : server routes with render modes : incremental hydration as an opt-in
  v22 : incremental hydration and event replay on by default
```

> **Legacy vs modern:** Angular Universal used the `@nguniversal/express-engine` package and a separate server module. Since v17, SSR is in `@angular/ssr`. Since about v19, server routes with render modes replaced most hand-written Express logic. If you find `@nguniversal` in a project, plan the move ([Chapter 17](#ng-migration)).

> **Boundary check:** upgrading the Angular version does not change how you hydrate by itself. An app that still has `@nguniversal` code, or `ngSkipHydration` everywhere, keeps paying the old costs until you remove them.

### Other frameworks

| Framework | SSR story | Partial hydration |
|---|---|---|
| **Angular 22** | `@angular/ssr`, per-route render modes | Incremental hydration with `@defer` hydrate triggers, plus event replay |
| **React with Next.js** | Server Components, streaming SSR, static generation | Selective hydration around Suspense boundaries; server components ship no client JS |
| **Vue with Nuxt** | Universal rendering, route rules for prerender, SSR or SPA | Lazy hydration strategies for async components in recent Vue versions |
| **SvelteKit** | SSR by default; per-route `prerender` and `ssr` options | Hydrates the whole page; compiled output is small |
| **Astro** | Static-first "islands" | Islands hydrate on directives such as on-visible |
| **Qwik** | Resumability: no hydration step, it serialises listener state | The extreme end: code loads per interaction |

Angular's incremental hydration belongs to the "islands" family (only small parts become interactive). For an existing Angular app it has one big advantage: the same components and the same `@defer` syntax, not a new framework.

> **Boundary check:** these frameworks differ in where they draw the line, not in the basic laws. Every way still pays for the JavaScript it sends. The only question is when.

### Images, SEO and measurement

| Legacy | Modern | Why |
|---|---|---|
| `<img src>` with no size | `NgOptimizedImage` with `ngSrc`, dimensions or `fill`, `priority` and a loader | No CLS, the right size per device, preloaded LCP |
| `document.title = ...` in the browser only | `Title` and `Meta` during SSR | Bots read the HTML; they don't wait for your JavaScript |
| A Lighthouse score on a slide | RUM with `web-vitals`, split by route and device | It is what Google ranks on, and what Radha feels |
| "It feels fast on my machine" | Budgets in CI, alerts on real user p75 | Slowdowns fail the build or alert the team |

> **How to choose:** Start from each route's visitors and how fresh it must be.
> 1. **Public and slow-changing?** Prerender.
> 2. **Public and changing by the minute?** SSR with a short edge cache.
> 3. **Personal or behind a login?** Render in the browser, or use a browser-only `@defer` area inside an SSR page.
>
> Then hydrate at once only what a shopper touches first. Delay the rest with hydrate triggers. Let real user p75 data, not your laptop, tell you when you are done.

## The production code

> [!IMPORTANT]
> The server and the browser must build the same page structure. Time, random values and browser-only data can break this.

This is QuickCart's shop SSR setup, written for Angular 22. The SSR APIs (`server.ts`, `app.config.server.ts` and `app.routes.server.ts`) are **shape only**. They changed several times between v17 and v20, so check the SSR guide for your exact version. File names follow the v20+ CLI style, such as `product-page.ts`. Older projects use `product-page.component.ts`.

**In plain English:** the server start file passes requests to Angular, and the server routes choose a render mode for each page. The product page sets its search details and status code from data. A small reporter sends real user measures back.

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

> **Watch out!** Before you rely on them, check which `Cache-Control` directives Azure Front Door follows under your caching rules. [SD: caching](#sd-caching) and [Chapter 16](#ng-azure-deploy) cover edge caching and purging (clearing the cache).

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

**`src/app/product/delivery-cutoff.ts`**: one structure, and the warehouse's clock, not the device's.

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

Budgets measure files before compression. That is why the 650 kB `initial` limit matches about 210 kB sent over the network. Hidden source maps let the bundle study tool and your error tracker link code back to source files, without showing the maps to every visitor.

Manoj's pipeline ([Chapter 16](#ng-azure-deploy)) uploads them privately and does not release them.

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

> **Try this yourself:** In a canary build, change `'web-vitals'` to `'web-vitals/attribution'`. The attribution build tells you *which* element was the LCP and *which* action was slow. Check the library's README for the attribution fields in your version. Send only element selectors, never page text.

> **Mini-challenge:** while tidying `server.ts`, Rohan moves the `express.static` line below the Angular handler "so pages are served first". What happens at the next release?

<details><summary>Answer</summary>

Every request for `main-*.js` or a style file now reaches Angular first. The `**` server route matches it. So Angular renders the not-found page and sends HTML where the browser expected JavaScript. The page loads as server HTML that never hydrates. Static files and custom routes must stay above the catch-all.

</details>

### Production guardrails

"Which box do you check first?" asks Meera.

"The second," you say. "A slow page annoys people. A page with a stranger's name on it frightens them."

- [ ] **Every route has a chosen render mode** in `app.routes.server.ts`, reviewed like other code. Personal routes are `RenderMode.Client`.
- [ ] **No personal data in HTML that can be cached.** Personal content lives in browser routes or in plain `@defer` areas. Anything rendered with cookies sends `Cache-Control: private`.
- [ ] **No browser-only APIs during rendering.** Use `window`, `document` measuring, `localStorage` and `matchMedia` only inside `afterNextRender` or `afterEveryRender`. A lint rule or review checklist checks it.
- [ ] **No changeable module-level state in server code.** A variable outside a class is shared by every request in that Node process.
- [ ] **No hydration errors in development and CI.** The end-to-end tests fail on any NG05xx console message ([Chapter 14](#ng-testing)). Every `ngSkipHydration` has a ticket and an owner.
- [ ] **No HTML shrinking that removes comments** anywhere between the server and the browser.
- [ ] **Your own async work reports to `PendingTasks`**, so the server never sends half-finished pages.
- [ ] **Missing products return 404** with `noindex`. Server failures return 5xx, not a 200 error page.
- [ ] **JSON-LD is escaped**, `og:image` URLs are full, every page for search has a canonical URL, and `robots.txt` leaves out cart, checkout and account.
- [ ] **The LCP image uses `NgOptimizedImage` with `priority`**. Every image has sizes, or `fill` in a sized box. Every `@placeholder` keeps its height.
- [ ] **Budgets fail the build**, and any pull request that raises a budget includes the bundle analysis report.
- [ ] **Real user data guides the work**: RUM p75 for LCP, INP and CLS, by route and device type, with alerts at the "good" limits. Lighthouse runs in CI to catch slowdowns, not as the goal.
- [ ] **The SSR server is load-tested** before launch, with Front Door caching on and off. It has a health check and autoscaling ([Chapter 16](#ng-azure-deploy)).

## War stories

All three teams did something sensible. One saved a few kilobytes, one greeted its customers, and one tested the page before the launch.

> **Production war story: the CDN that ate the comments.** This is a well-known public pattern. A team turns on their CDN's "auto-minify HTML" (shrink HTML) feature to save a few kilobytes. Overnight, hydration fails on every page, with errors that do not happen on their own machines. The shrinking tool removed HTML comments, and Angular uses comment nodes as markers for views and containers in server-rendered HTML. The Angular hydration guide warns about exactly this. QuickCart's rule came from reading that page: anything that rewrites HTML between `server.ts` and the browser must leave comments alone.

> **Production war story: "Hi Raju" for everyone.** This was in the second week of the SSR release. For a short time, the server rendered the header's mini-cart on product pages, using the shopper's session cookie. Front Door saved product pages for 60 seconds. The team rolled the change back after about four minutes. Until then, every newly saved page greeted later visitors by name. It used the name of the person whose visit had filled the cache.
>
> Sonu was one of a few hundred shoppers who saw "Hi Raju · 3 items" in the header of a saved headphones page. No order data leaked, because the cart API checked the session itself. But Anjali and the security team still wrote a full incident report.
>
> The fix had three parts:
>
> - The mini-cart moved into a plain `@defer (on immediate)` area (only a placeholder on the server).
> - The server stopped passing cookies on routes that can be cached.
> - A test now fails if the HTML of any `RenderMode.Server` page has text that changes by user.

This is how one cookie became everyone's header:

```mermaid
sequenceDiagram
  participant M as Raju
  participant FD as Azure Front Door
  participant N as SSR server
  participant H as Sonu
  M->>FD: GET the headphones page with his session cookie
  FD->>N: cache miss, cookie forwarded
  N-->>FD: HTML with Hi Raju and 3 items in the header
  FD->>FD: cache it for 60 seconds
  FD-->>M: his own page
  H->>FD: GET the same headphones page
  FD-->>H: cached HTML that greets him as Raju
  Note over FD,H: repeated for about four minutes, for a few hundred shoppers
```

> **Production war story: green in the test, red with real users.** Before the launch, a Lighthouse run on a developer laptop scored 98, and the team celebrated. Two weeks later, CrUX still showed LCP p75 at 3.9 seconds on mobile. The real user data, with attribution, found the cause in one day. An A/B test (comparing two versions) had replaced the product photo with a slider. The slider's first image was **lazy-loaded**, so the browser did not even ask for the LCP image until the layout was finished.
>
> Lazy-loading the LCP image is one of the most common LCP mistakes on the web. `NgOptimizedImage` warns about it in development, but the test used a plain `<img>`. QuickCart now gives every experiment the same image rules, and the RUM dashboard compares LCP for each version.

## Interview corner

"So which is better, SSR or CSR?" asks the interviewer.

"For which page?" you ask back. "The product page and the cart need different answers."

Use an online shop to explain your choices. Say which page uses which mode, and why.

**Q: CSR, SSR, prerendering: when would you use each on an e-commerce site?**
- **Prerender** pages that change slowly and are the same for everyone: home, categories, content.
- **SSR** product pages, which matter a lot for search, have live price and stock, and can be saved at the edge for a short time.
- **Render in the browser** cart, checkout and account. They are personal and have nothing for search engines.

In Angular you set this for each route with `RenderMode` in `app.routes.server.ts`. More in [Tier 2](#ng-interview-tier2).

**Q: What is hydration, and what causes hydration mismatches?**
Hydration makes server-rendered HTML interactive. It reuses the existing DOM and adds listeners, and does not render again. A mismatch happens when the browser's DOM structure is different from the server's. The usual causes are:
- changing the DOM directly;
- wrong HTML nesting that the browser's parser fixes;
- browser-only APIs during rendering;
- time, random or locale values that pick different branches;
- a proxy or CDN that rewrites the HTML.

Fix the cause. Use `ngSkipHydration` only as a last choice.

**Q: Explain incremental hydration and event replay.**
`@defer` blocks with hydrate triggers are fully rendered on the server but stay dehydrated, with no JavaScript, until their trigger fires. The triggers are viewport, interaction, hover, idle, immediate, timer, when, or never. Event replay records early clicks and plays them again after hydration. In v22 both are on by default with `provideClientHydration()`. The trade-off: an action that starts hydration pays the download and hydration cost in its INP. The architect-level discussion is in [Tier 3](#ng-interview-tier3).

**Q: Name the Core Web Vitals, their "good" thresholds, and one Angular tool for each.**
- **LCP ≤ 2.5 s**: SSR or prerender, plus `NgOptimizedImage` with `priority`.
- **INP ≤ 200 ms**: incremental hydration, OnPush and zoneless, less JavaScript.
- **CLS ≤ 0.1**: image sizes and reserved `@defer` placeholders.

All three are judged at the 75th percentile of real visits.

**Q: The Lighthouse score is 95, but Search Console says your pages fail Core Web Vitals. Explain.**
Lighthouse is one test run on one device setup. Core Web Vitals come from real user data: CrUX, the p75 of real Chrome users over 28 days. Real users have slower devices and networks, and INP needs real actions. Add RUM with `web-vitals` and its attribution build to find which routes, devices and elements cause it. Practise it as a debugging exercise in [the practical round](#ng-interview-practical).

## Check your understanding

1. Why does Pooja refuse to render the cart on the server?

<details><summary>Answer</summary>

It is personal and has nothing for search engines. Rendering it on the server adds cost and the risk of personal data in saved HTML, which is exactly how "Hi Raju" happened.

</details>

2. A banner shows "Order before 14:00" on the server and "next-day dispatch" in the browser, using an `@if`. What breaks, and what is the fix?

<details><summary>Answer</summary>

Hydration finds a structure mismatch (NG0500). Work out the cut-off in the warehouse's time zone so both sides agree. Keep one element and change only its text.

</details>

3. Which hydrate trigger for a row of suggestions far down the page?

<details><summary>Answer</summary>

`hydrate on viewport`: it is rendered on the server for crawlers and wakes up only if the shopper scrolls to it.

</details>

4. A product exists but is out of stock. 200 or 404?

<details><summary>Answer</summary>

200, with `OutOfStock` in the JSON-LD. A 404 is only for products that do not exist.

</details>

5. Lighthouse says 98; CrUX says LCP fails. Which do you believe, and what do you do next?

<details><summary>Answer</summary>

CrUX, because it shows real visits. Use your own RUM with the attribution build to find which route, device and element is slow.

</details>

6. An outside SDK fetches stock with its own network calls, and the server HTML arrives with an empty stock label. Why?

<details><summary>Answer</summary>

The server only waits for work it knows about. Report the SDK's work with `PendingTasks` (or move the label to the browser).

</details>

## Key takeaways

- **Choose a render mode for each route**: prerender for slow-changing public pages, SSR for fresh public pages, and browser rendering for personal ones. Never put personal data in HTML that can be cached.
- **Hydration reuses server HTML.** Mismatches come from differences in structure: changing the DOM, wrong nesting, browser-only APIs, time or random values, and tools that rewrite HTML. Use `ngSkipHydration` rarely.
- **Incremental hydration is the default in v22.** Use `@defer` hydrate triggers so JavaScript for content further down does not slow the first load. Event replay keeps early taps working.
- **The HTTP transfer cache and `PendingTasks`** make the server wait for the right data and stop the browser fetching it again.
- **Search needs HTML.** Set `Title`, `Meta`, Open Graph tags, canonical URLs, escaped JSON-LD, real 404s and a sitemap during SSR.
- **Core Web Vitals**: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, all at the 75th percentile of real visits.
- **`NgOptimizedImage`, critical CSS, budgets, bundle analysis and `@defer`** are the main Angular tools for LCP and CLS.
- **Test data finds bugs; real user data is the truth.** Measure on phones like Radha's, with `web-vitals`, by route and device.

## Next steps

- [Chapter 16 · Deploying Angular to Azure](#ng-azure-deploy)
- [Chapter 7 · Routing, guards and lazy loading](#ng-routing)
- [Chapter 11 · Change detection internals and zoneless Angular](#ng-change-detection)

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
