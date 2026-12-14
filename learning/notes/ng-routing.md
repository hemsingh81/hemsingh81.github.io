---
title: Chapter 7 · Routing, guards and lazy loading
track: Angular
date: 2026-12-01
summary: How QuickCart cut a 4.8 MB bundle with lazy routes, kept shoppers out of Admin with canMatch, saved Radhika's edits with canDeactivate, and used resolvers, input binding, preloading, @defer and view transitions to make navigation feel instant.
---

## In short

The router decides three things on every click: **which code to download**, **who may enter** and **what happens to the page you're leaving**. QuickCart got all three wrong at once. Every shopper downloaded the whole Admin app, a curious shopper walked into `/admin/refunds`, and Radhika lost 40 minutes of edits to a mouse button. This chapter fixes all three with lazy routes, functional guards (`canMatch`, `canActivate`, `canActivateChild`, `canDeactivate`), resolvers, route inputs, smart preloading, `@defer` and view transitions, and shows the complete Angular 22 route setup for the Storefront and Admin.

## The crisis

### Year 2: one app to rule them all

Friday, 09:05. Three printouts are taped to the whiteboard in the small meeting room: a bundle chart with one huge block in it, a screenshot of QuickCart's refunds screen with thousands of reposts underneath, and Radhika's Slack message about a mouse button. Riya caps her marker. "Same bug, three times," she says. To see why, go back nine months.

When QuickCart Admin launched (that was [Chapter 5](#ng-signals), with Gopal's live dashboard), it didn't get its own app. It got a folder: `src/app/admin`, inside the Storefront. Tarun's reasoning was sensible at the time: one repo, one build, one deploy, shared buttons and pipes. The route table looked like this:

```ts
// app.routes.ts, year 2 (every import is static, so everything ships in main.js)
import { HomePage } from './storefront/home/home-page';
import { ProductPage } from './storefront/product/product-page';
import { RefundsPage } from './admin/refunds/refunds-page';
import { SalesDashboard } from './admin/dashboard/sales-dashboard';
import { ProductEditor } from './admin/products/product-editor';
// ...140 more imports

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'p/:id', component: ProductPage },
  { path: 'admin/refunds', component: RefundsPage },
  { path: 'admin/dashboard', component: SalesDashboard },
  { path: 'admin/products/:id/edit', component: ProductEditor },
  // ...
];
```

Nothing guarded. Nothing lazy. Over the next nine months, Admin grew a data grid, a charting library, a rich-text editor, a PDF invoice generator and a CSV exporter.

### Tuesday, 08:47: the bundle

Riya Malhotra runs a Lighthouse test on the product page, emulating a mid-range Android phone on throttled 4G. She reads the numbers out loud to nobody in particular.

- `main.js`: **4.8 MB** raw, about **1.1 MB** over the wire.
- Script evaluation: **3.1 seconds** before the page responds to a tap.
- Largest Contentful Paint: **4.9 seconds**.

She opens the bundle analyser and scrolls. "Why," she asks the empty room, "does the headphones page ship a PDF invoice generator?"

```text
main.js  4.8 MB  (illustrative breakdown)
+-- admin data grid ............ 0.9 MB
+-- admin screens (140) ........ 1.1 MB
+-- charting library ........... 0.6 MB
+-- PDF invoice generator ...... 0.5 MB
+-- rich-text editor ........... 0.4 MB
+-- storefront screens ......... 0.9 MB
`-- framework and shared ....... 0.4 MB
```

Over **60%** of every shopper's download is code that only QuickCart staff will ever run.

### Wednesday, 10:12: the curious shopper

A shopper who happens to be a developer opens DevTools, searches `main.js` for "admin" and finds the whole route table: `admin/refunds`, `admin/payouts`, `admin/fraud-rules`. They type `/admin/refunds` into the address bar.

The page renders. The Admin sidebar, the refunds table headers, the filters and a big green **Approve refund** button are all there. The table is empty, and a red toast says "403". The shopper posts a screenshot: *"QuickCart's admin panel is just... public?"* By lunch it has thousands of reposts.

**10:41.** Chetan Mehta pulls the API logs: **41** calls to `/api/admin/*` from that session, every one answered with **403 Forbidden**.

**10:44.** Vivek Chauhan, who owns the APIs: "Every admin endpoint has an authorization policy. Nothing leaked. Not one row."

Naina Oberoi, the CTO, isn't comforted. "Good. Then why does it *look* like we leaked?"

Pallavi Shah, the payments lead, is staring at the screenshot. "There's an **Approve refund** button on the internet. People will think they can press it. I'll be answering emails about this for a week."

What actually leaked: the names of the fraud rules in the sidebar, the internal API paths, and a dozen feature-flag names compiled into the JavaScript. Naina sums it up: "The vault held. But we printed the floor plan and handed it out at the front door."

### Thursday, 16:05: Radhika's Back button

Radhika Pandey, the product manager for Admin, is preparing 18 Black Friday listings. She has spent **40 minutes** on one: the noise-cancelling headphones. New title, six bullet points, nine variant prices and a long description.

Her mouse has a Back button on its side. Reaching for her coffee, she brushes it.

The router does exactly what it's told. It navigates to the product list. The editor component is destroyed, and the form state goes with it. No prompt. No draft. Nothing.

Her Slack message at **16:06** is short: *"I just lost 40 minutes of work to a mouse button. Please tell me this is fixable."*

### Friday: the post-mortem

You put the three incidents side by side. Riya writes one line on the whiteboard:

> **"Our router is a hallway with no doors."**

1. **Everyone downloads every room.** Shoppers pay for Admin code in bytes, battery and seconds.
2. **Any visitor can walk into any room.** The API stops them *taking* anything, but they can see everything.
3. **Leaving a room throws away whatever you were holding.**

Naina asks her two questions. "What does it cost?"

"Two sprints to make the routes lazy," says Riya. "The guards are a day. The rest is discipline."

"And what happens at 3 a.m.?"

"At 3 a.m., an old browser tab tries to download a chunk that last night's deploy deleted," you say. "We'll handle that too."

That's this chapter.

## How it works in plain English

### The router as a building

**In plain English:** the router turns a URL into a screen. On the way, it decides which code to fetch, asks a few questions (may you come in? may you leave?), fetches data if needed, and then builds the page.

Think of your app as an office building, and the router as everything that gets a visitor from the street to the right room.

| In the building | In Angular |
|---|---|
| The street address on the envelope | The URL |
| The directory board in the lobby | The route config, `Routes` |
| The receptionist who reads the address and finds the floor | Route **matching** |
| Floors that aren't even listed for visitors | `canMatch` |
| The doorman at a floor's entrance | `canActivate` |
| A guard who checks you at every room on a floor | `canActivateChild` |
| The coat check that won't let you leave without your coat | `canDeactivate` |
| The concierge who fetches your file before you walk in | A **resolver** |
| Rooms that are only furnished once someone books them | **Lazy loading** |
| A facilities manager who furnishes likely rooms while the lifts are quiet | **Preloading** |
| Furniture delivered to a corner of the room only when you walk over to it | `@defer` |
| A coffee machine that only exists on the 9th floor | Route-level `providers` |

The year 2 QuickCart building had one floor, no doors and every room fully furnished before the front door opened. Let's build the real thing.

Where the analogy breaks: a real building's plans are locked in the architect's office. An Angular app's "plans", the route table and every chunk, are public files any visitor can download and read. That's why the doors in this chapter are about manners and bandwidth, and the vault lives on the server.

```mermaid
flowchart LR
  V["Visitor types<br/>/admin/refunds"] --> D{"Directory: canMatch<br/>Is this floor listed<br/>for you?"}
  D -->|"no"| NF["Not-found page<br/>no admin code downloaded"]
  D -->|"yes"| L["Download the<br/>admin chunk"]
  L --> CD["Coat check on the room<br/>you are leaving<br/>canDeactivate"]
  CD --> CA["Doorman<br/>canActivate and<br/>canActivateChild"]
  CA --> R["Concierge<br/>resolvers fetch data"]
  R --> ROOM["Room opens<br/>component created,<br/>inputs bound"]
```

### One navigation, step by step

Every navigation runs the same pipeline. Knowing the order explains most router bugs you'll ever meet.

```mermaid
sequenceDiagram
  participant U as User
  participant R as Router
  participant CDN as CDN
  participant G as Guards and resolvers
  participant P as New page
  U->>R: clicks a link to /admin/refunds
  R->>R: match routes and run canMatch
  R->>CDN: download lazy chunks for the matched routes
  CDN-->>R: admin chunk
  R->>G: canDeactivate on the page being left
  R->>G: canActivateChild and canActivate, top to bottom
  R->>G: resolvers, only if every guard passed
  R->>P: start the view transition, create the component, bind inputs
  R-->>U: NavigationEnd, then title, scroll position and focus
```

1. **Match.** The router walks the route tree, depth first, and takes the **first** route that fits. While matching, it runs `canMatch` guards. A `false` means "this route doesn't exist for you; keep looking".
2. **Load.** If the matched route uses `loadComponent` or `loadChildren`, the router downloads that chunk now.
3. **Leave.** `canDeactivate` guards on the routes you're leaving get a chance to say "wait".
4. **Enter.** `canActivateChild` and `canActivate` run from the parent route down to the child.
5. **Fetch.** Resolvers run only after every guard has passed.
6. **Render.** Components are created and route data is bound to their inputs. With view transitions on, this happens inside the transition.
7. **Settle.** `NavigationEnd` fires; the title updates and the scroll position is restored.

**A worked example: Radhika opens a product to edit** (timings illustrative, on office Wi-Fi):

| Step | What happens | Time |
|---|---|---|
| Match | `admin` matches; `canMatch: requireRole('staff')` reads the cached session and says yes | 1 ms |
| Load | `admin-routes` is already preloaded; `product-editor` downloads (109 kB over the wire) | 90 ms |
| Leave | The dashboard has no `canDeactivate` | 0 ms |
| Enter | `staffSessionGuard` sees an unexpired staff session | 1 ms |
| Fetch | No resolver: the editor loads its own data | 0 ms |
| Render | Editor created, `productId` bound, skeleton shown | 15 ms |
| Settle | Title becomes "Edit product · QuickCart"; scroll to top | 1 ms |

About a tenth of a second from click to skeleton. The product data arrives afterwards, inside the page.

> **Boundary check:** one navigation at a time. If a new navigation starts while one is in flight, the router cancels the first (it emits `NavigationCancel`) and its later steps never run. Nothing undoes side effects a guard or resolver had already started.

**Edge cases and exceptions:**

- **Double clicks.** A second click on a slow link cancels the first navigation and starts again, re-running every guard and resolver. That's the "resolver that froze the click" war story below.
- **Clicking a link to the page you're on.** By default (`onSameUrlNavigation: 'ignore'`) nothing happens: no guards, no resolvers, no reload. Set it to `'reload'` only if you really need a refresh.
- **A guard that redirects** doesn't continue the current navigation. It cancels it and starts a new one to the redirect target, which runs its own guards. That's how redirect loops are born (see "Guards" below).

> **Mini-challenge:** a route has `canActivate: [authGuard, maintenanceGuard]`. For a signed-out user during maintenance, `authGuard` redirects to `/login` after 300 ms, and `maintenanceGuard` redirects to `/maintenance` after 10 ms. Where does the user end up?

<details><summary>Answer</summary>

`/login`. Both guards start together, but the router decides by **array order**: it waits for `authGuard`, the first in the array, before accepting a later guard's answer. `maintenanceGuard` answered first and still loses. If maintenance should win, put it first.

</details>

> **Aha!** Guards in the same array *start together*. The angular.dev guards guide says the router "does not wait for one guard to finish before starting the next", and that array order decides which result wins. So never write a guard that assumes an earlier guard in the array has already run.

### `provideRouter` and its features

In a standalone app, the whole router is configured with one function call in `app.config.ts`. The extra behaviours are **features**: small functions you pass in, so the code you don't use can be tree-shaken away.

| Feature | What it does | QuickCart uses it for |
|---|---|---|
| `withComponentInputBinding()` | Binds path params, query params, route data and resolved data to component `input()`s | Product IDs and filters as plain inputs |
| `withPreloading(strategy)` | Downloads lazy chunks in the background after the first navigation | A network-aware custom strategy |
| `withViewTransitions(options?)` | Wraps route changes in the browser's View Transitions API | Smooth page-to-page animation |
| `withInMemoryScrolling(options)` | Restores scroll on Back, scrolls to top on new pages, follows `#anchors` | Category pages with long lists |
| `withRouterConfig(options)` | Low-level settings such as `canceledNavigationResolution` and `onSameUrlNavigation` | Keeping browser history correct when a guard says no |
| `withNavigationErrorHandler(fn)` | Called when a navigation throws, for example a chunk fails to download | Recovering from stale tabs after a deploy |
| `withHashLocation()` | `/#/path` URLs for hosts that can't rewrite to `index.html` | Not used; [Chapter 16](#ng-azure-deploy) configures the host properly |

**Edge cases and exceptions:**

- **A forgotten feature fails quietly or loudly, never helpfully.** Without `withComponentInputBinding()`, routed inputs are never set: an `input()` stays at its default, and reading an `input.required()` throws `NG0950`. Without `withInMemoryScrolling()`, nothing errors; pages just open half-way down.
- **Features are root-level.** They're passed to `provideRouter` once. A lazy section can't switch on its own scrolling or preloading rules; it can only add routes and providers.

### Route config: order, matching and the wildcard

**The everyday analogy:** a post-room clerk sorting letters into pigeonholes, left to right. The clerk drops each letter into the **first** pigeonhole whose label fits, even if a better one sits three to the right. The wildcard is the "everything else" sack at the end. Where the analogy breaks: the clerk reads the whole label, but the router matches one URL segment at a time, depth first, so a parent route can "claim" a URL before its children are even considered.

A route is a plain object. The ones you'll write most often:

```ts
{ path: 'p/:productId', loadComponent: () => import('./product-page').then((m) => m.ProductPage) }
{ path: '', pathMatch: 'full', redirectTo: 'dashboard' }
{ path: '**', loadComponent: () => import('./not-found-page').then((m) => m.NotFoundPage) }
```

Three rules prevent most surprises:

- **First match wins.** The router doesn't look for the *best* match; it takes the first one that fits, depth first. Put specific routes before general ones.
- **`pathMatch: 'full'` on empty-path redirects.** Without it, `''` is a prefix of every URL and your redirect fires everywhere.
- **The wildcard `**` goes last.** Anything after it is unreachable. Each lazy section can have its own `**` for a section-specific not-found page.

**A worked example: the "new product" page that never appeared.** Yash adds a create screen to Admin's product routes:

```ts
{ path: 'products/:productId/edit', loadComponent: /* ProductEditor */ },
{ path: 'products/:productId', loadComponent: /* ProductDetail */ },
{ path: 'products/new', loadComponent: /* ProductCreate */ },   // never reached
```

`/admin/products/new` matches `products/:productId` first, with `productId = 'new'`. The detail page asks the API for a product called "new" and gets a 404. Moving `products/new` above the parameter route fixes it: specific before general.

> **Boundary check:** matching only looks at the URL path, segment by segment, plus whatever `canMatch` guards decide. It never looks at query parameters or the fragment, and it won't pick the "most specific" route for you. Order is your job.

**Edge cases and exceptions:**

- **Case matters.** Route paths match case-sensitively, so `/Admin/refunds` doesn't match `admin` and falls to the wildcard. If links in emails use other casing, add a custom `UrlMatcher` or a lower-casing redirect.
- **A wildcard inside an empty-path parent swallows everything.** When the Storefront shell's children can't match `/admin/refunds`, the router backtracks and tries the next root route, which is how `admin` gets its chance. Give the shell its own `**` child and that child matches first: staff land on the Storefront's not-found page and Admin is unreachable. Keep section wildcards inside sections that have a path.

### Lazy loading: from `import()` to a chunk

This is the fix for the 4.8 MB bundle, and it's worth knowing exactly how it works.

**The everyday analogy:** a restaurant kitchen. The eager kitchen cooks every dish on the menu at opening time, just in case; the lazy kitchen cooks each dish when someone orders it. Where the analogy breaks: the first diner to order a dish waits for it to be cooked. Preloading, later in this chapter, is the chef starting the popular dishes once the opening rush is over.

A **static import** (`import { RefundsPage } from './admin/refunds/refunds-page'` at the top of a file) tells the bundler: "I need this before I can run." So the bundler puts it in the same file as you.

A **dynamic import** (`import('./admin/refunds/refunds-page')` as an expression) tells the bundler: "I might need this later; give me a Promise." The Angular CLI's build uses esbuild, and esbuild treats every dynamic `import()` as a **split point**. It puts the imported file, plus everything only that file uses, into a separate **chunk** with a content-hashed name such as `chunk-7QK2LZ3D.js`. Code used by several chunks is pulled into a shared chunk so it's downloaded once.

`loadComponent` and `loadChildren` are just dynamic imports the router calls at the right moment:

```ts
// One component, lazily
{ path: 'refunds', loadComponent: () => import('./refunds/refunds-page').then((m) => m.RefundsPage) }

// A whole section's routes, lazily
{ path: 'admin', loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES) }

// If the file uses `export default`, you can skip the .then()
{ path: 'account', loadChildren: () => import('./account/account.routes') }
```

```mermaid
flowchart TB
  subgraph INITIAL["Initial download: every visitor"]
    M["main.js<br/>framework, app shell,<br/>route table"]
  end
  subgraph STORE["Storefront chunks: on navigation"]
    H["home-page"]
    P["product-page"]
    C["cart and checkout"]
  end
  subgraph ADMIN["Admin chunks: staff only"]
    A["admin-routes<br/>and admin shell"]
    R["refunds-page"]
    E["product-editor<br/>with rich-text editor"]
    D["sales-dashboard"]
  end
  M --> H
  M --> P
  M --> C
  M -.->|"only if canMatch passes"| A
  A --> R
  A --> E
  A --> D
```

After the change, `ng build` prints two tables. The second one is the one you care about:

```console
Initial chunk files  | Names             |  Raw size | Estimated transfer size
main-XN4G2KQ7.js     | main              | 214.30 kB |                58.90 kB
chunk-5LZ3QH2M.js    | -                 |  61.12 kB |                18.40 kB
styles-RT6ZV2WA.css  | styles            |  14.80 kB |                 3.30 kB

Lazy chunk files     | Names             |  Raw size | Estimated transfer size
chunk-QK7R2PLA.js    | orders-routes     | 902.40 kB |               196.10 kB
chunk-ZB4N6Y1T.js    | sales-chart       | 611.70 kB |               142.80 kB
chunk-H2W8MD5C.js    | product-editor    | 448.20 kB |               109.30 kB
chunk-JD3P9XKE.js    | admin-routes      | 208.90 kB |                49.70 kB
chunk-8VQ5TF2N.js    | product-page      | 139.60 kB |                36.20 kB
...
```

> **Boundary check:** lazy loading doesn't shrink your total code; it moves it off the first page. The first visit to a lazy route pays a round trip, and nested lazy routes chain: `admin-routes`, then `orders-routes`, then whatever those import, one after another. Keep nesting shallow on routes people hit cold.

**Edge cases and exceptions:**

- **Barrel files.** `import { Money } from '../shared'` through an `index.ts` that also re-exports a chart component can drag the chart into the initial chunk. Import from the file itself, or keep barrels small.
- **Computed import paths.** ``import(`./pages/${name}`)`` can't be analysed reliably, so the bundler can't split it cleanly. Keep `import()` arguments as string literals.
- **Side effects at module level.** A lazy file that registers something when it loads (a global listener, a polyfill) now runs that code only when the route loads, not at startup. Move app-wide set-up into `app.config.ts`.

> **Watch out!** One stray static import undoes the split. If a Storefront component does `import { REFUND_STATUSES } from '../admin/refunds/refund-status'`, that file, and everything *it* imports, lands in the Storefront's chunk again. Shared things belong in a shared folder that imports nothing from features. ([Chapter 15](#ng-micro-frontends) turns this rule into a lint error with Nx module boundaries.)

> **Mini-challenge:** after the split, `main.js` is still 1.4 MB. The analyser shows the charting library inside it. No Storefront file imports the chart. What's the likeliest cause?

<details><summary>Answer</summary>

A static import path that ends at the chart without naming it. Usually a barrel: the app shell imports something small from `admin/index.ts` (a role constant, say) and the barrel re-exports the dashboard, which imports the chart. Follow the import chain in the analyser from `main` to the chart, then import the constant from its own file or move it to a shared folder.

</details>

> **Try this yourself:** Run `ng build --stats-json` and drop the generated stats file into esbuild's bundle analyser (esbuild.github.io/analyze). Find the biggest thing in your initial bundle and ask, "Does every visitor need this on the first page?" [Chapter 12](#ng-ssr) adds budgets so CI fails when the answer changes.

If you're migrating an older app full of `component:` routes, the CLI has a schematic that converts them to lazy routes: `ng generate @angular/core:route-lazy-loading` (check `ng generate @angular/core:` for the current list of migrations).

### Route-level providers: a floor with its own facilities

**In plain English:** a route can bring its own services. They exist only for that part of the app, and their code ships with that part's chunk.

A route can declare `providers`. When it does, the router creates an **environment injector** for that route, and the route and all its children use it. (Injectors are covered in depth in [Chapter 4](#ng-di).)

```ts
{
  path: 'admin',
  canMatch: [requireRole('staff')],
  loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
}

// admin.routes.ts
export const ADMIN_ROUTES: Routes = [
  { path: '', providers: [AdminApi], children: [/* ... */] },
];
```

Two good things happen. `AdminApi` only exists inside Admin, so a Storefront component that tries to inject it gets a clear error. And because it's referenced only from the admin route file, its code lives in the admin chunk, not in `main.js`.

**A worked example: the Storefront component that reached for Admin.** Yash's "recently viewed" widget on the Storefront tries `inject(AdminApi)` to reuse a product lookup. In development the page fails at once with an `NG0201` no-provider error. That's the design working: without the route-level provider, the widget would have pulled `AdminApi`, and the Admin code it imports, back into every shopper's download. The fix is a small `CatalogApi` method on the Storefront side.

**Edge cases and exceptions:**

- **Provided twice, two instances.** If a service is `providedIn: 'root'` and also listed in a route's `providers`, components under that route get a second, separate instance. State written in one is invisible in the other: [Chapter 4's second-cart bug](#ng-di/h-component-providers-vs-viewproviders-where-the-second-cart-came-from) in a new costume.
- **A dialog opened from Admin** through a root-level dialog service is created from the root injector, so it can't see `AdminApi` unless you pass the route's injector in when you open it.

> **Watch out!** A route's environment injector is not a "per visit" scope. Once created, it is normally kept when you navigate away and back, so a service provided there keeps its state for the rest of the session. (Check the router docs for your version if you need injector cleanup.) For state that should reset on every visit, provide the service in the *component's* `providers`.

### Guards: one doorman per question

A **guard** is a function the router calls to ask permission. In modern Angular, guards are plain functions that can call `inject()`. Each guard type answers one question:

| Guard | The question | Runs | Typical use |
|---|---|---|---|
| `CanMatchFn` | "Should this route even **exist** for this user?" | During matching, **before** lazy code downloads | Role-based sections, feature flags, A/B variants |
| `CanActivateFn` | "May this user **enter** this route?" | After matching | Sign-in required |
| `CanActivateChildFn` | "May this user enter **any child** of this route?" | Before every child activation | Session freshness for a whole section |
| `CanDeactivateFn<T>` | "May this user **leave** this component?" | When navigating away | Unsaved changes |

Every guard can return:

- `true`: go ahead.
- `false`: stop. (For `canMatch`, it means "try the next route".)
- A `UrlTree` or a `RedirectCommand`: go somewhere else instead.
- A `Promise` or `Observable` of any of those. The router uses the first value and unsubscribes.

**`canMatch` is the one that fixes the curious shopper.** It runs while the router is still deciding which route the URL belongs to. If it returns `false`, the router acts as if the admin route isn't in the table, moves on, and lands on the not-found page. The admin chunk is never requested. The shopper sees a generic 404, not a half-rendered refunds screen.

**`RedirectCommand`** (added in v18) is a redirect with options. A plain `UrlTree` can only say *where*. A `RedirectCommand` can also say *how*, using the same options as `router.navigate`:

```ts
// Show the "no access" page but keep the URL the user typed in the address bar
return new RedirectCommand(router.parseUrl('/admin/no-access'), { skipLocationChange: true });
```

**`canDeactivate` is the one that saves Radhika.** It receives the component instance being left, so the component can answer "do you have unsaved changes?". The cleanest way is a small interface plus a `dirty` signal in the component. You'll see the full version in the production code.

> **Watch out!** `canDeactivate` only covers navigations **the router sees**: link clicks, `router.navigate` and the browser's Back and Forward buttons. It does **not** fire when the user refreshes, closes the tab or types a new URL. For those, the page also needs a `beforeunload` listener. Use both.

There's one more subtle thing about Back. When the user presses Back, the browser changes the URL *first*, and only then does Angular run guards. If `canDeactivate` says no, the router has to repair the browser history. By default (`'replace'`) it puts the old URL back with `replaceState`, which can leave history slightly out of step, so the *next* Back press goes somewhere surprising. Setting `withRouterConfig({ canceledNavigationResolution: 'computed' })` makes the router track the history position and restore it properly.

Here's Thursday's Back press again, with the guard in place:

```mermaid
sequenceDiagram
  participant Rad as Radhika
  participant B as Browser
  participant R as Router
  participant G as unsavedChangesGuard
  participant E as ProductEditor
  Rad->>B: brushes the mouse Back button
  B->>R: the URL has already changed to the product list
  R->>G: canDeactivate on the editor being left
  G->>E: hasUnsavedChanges
  E-->>G: true, the dirty signal is set
  G->>Rad: Leave without saving?
  Rad-->>G: Cancel
  G-->>R: false
  R->>B: puts the history position back, computed mode
  Note over Rad,E: the editor and its 40 minutes of edits stay on screen
```

> **Boundary check:** guards run when a navigation happens, and only then. If Pallavi's refunds role is removed while the refunds page is open, nothing changes on her screen until she navigates. `canActivateChild` re-checks on every move inside Admin, but only the API can stop the next request.

**Edge cases and exceptions:**

- **Redirect loops.** Put `authGuard` on `/login` by mistake and a signed-out user is redirected to `/login`, whose guard redirects to `/login`, and so on: navigations loop and the tab looks frozen. Never guard the page a guard redirects to with the same condition.
- **A guard that never answers.** An `Observable` that never emits, such as a `BehaviorSubject` still waiting for the session, holds the navigation forever with no error. Give async guards a `timeout` and a fallback.
- **Slow guards slow every click.** `staffSessionGuard` runs before every Admin page, so it reads the cached session and only calls the server when the session has expired. A network call on every move would add its latency to every navigation.

> **Watch out!** `inject()` only works in an **injection context**, which for a guard means *synchronously, before the first `await`*. This crashes with `NG0203`:
>
> ```ts
> export const badGuard: CanActivateFn = async () => {
>   await somethingAsync();
>   const auth = inject(AuthStore); // NG0203: inject() must be called from an injection context
>   return auth.isSignedIn();
> };
> ```
>
> Call every `inject()` on the first lines of the guard, then `await`.

> **Mini-challenge:** A signed-in shopper without the staff role visits `/admin/refunds`. Your admin route has `canMatch: [requireRole('staff')]`, and the app has `{ path: '**', ... }` at the end. What does the shopper see, and does the browser download any admin JavaScript?

<details><summary>Answer</summary>

The guard returns `false`, so the router skips the admin route as if it didn't exist and keeps matching. The next route that fits is the wildcard, so the shopper sees the ordinary not-found page. Because `canMatch` runs *before* `loadChildren`, the admin chunk is never requested. (But see "Preloading" below: a careless preloading strategy can still download it in the background.)

</details>

**A worked example: four visitors try `/admin/refunds`.**

| Visitor | `requireRole('staff')` on `admin` | `requireRole('refunds')` on `refunds` | What they see | Admin code downloaded |
|---|---|---|---|---|
| Signed-out shopper | Redirects to `/login?returnUrl=/admin/refunds` | Never runs | The sign-in page | None |
| Signed-in shopper | `false`: the route doesn't exist | Never runs | The root not-found page | None |
| Gopal: staff, no refunds role | `true` | `false`: falls through to Admin's wildcard | Admin's not-found page, inside the Admin shell | The Admin shell, not the refunds page |
| Pallavi: staff with the refunds role | `true` | `true` | The refunds page | Shell and refunds chunk |

### Guards are UX; the API is security

This is the most important sentence in the chapter, so here it is on its own line:

> **A route guard decides what the user *sees*. Only the server decides what the user can *do*.**

**The everyday analogy:** a theatre usher and the safe in the box office. The usher points you to the right door and politely turns you away from the staff corridor, but anyone determined can walk past them. The takings are safe because they're in a locked safe, not because of the usher. Guards are ushers; API authorization is the safe.

Why a guard can never be security:

- **The code is public.** Every chunk, including the admin ones, sits on a CDN at a guessable URL. Anyone can download and read it. `canMatch` stops the *browser* from asking for it; it doesn't make the file secret.
- **The browser belongs to the user.** They can pause in DevTools, flip any signal, patch any function and call your API directly with `curl`.
- **So:** never put secrets in frontend code (API keys, hidden admin URLs that are "secret because nobody knows them", fraud-rule thresholds). Every API endpoint enforces its own authorization, every time.

The angular.dev guide says it plainly: "Never rely on client-side guards as the sole source of access control." At QuickCart, the guard keeps shoppers from wandering into Admin and keeps the bundle small. Vivek's API, with an authorization policy on every admin endpoint, is what actually kept the refunds safe. [Chapter 9](#ng-http) covers the API side (cookies, CSRF and the BFF), and [Managed identity and Key Vault](#services-security) covers where real secrets live.

**A worked example: what the curious shopper could and couldn't do.**

| They tried | Guard's part | API's part | Result |
|---|---|---|---|
| Typing `/admin/refunds` (before the fix) | None: no guard | Not involved yet | The empty Admin shell rendered |
| The 41 calls to `/api/admin/*` | Irrelevant: the browser made them | Authorization policy on every endpoint | 41 × 403, no data |
| Reading route names and flag names in `main.js` | None | None | They leaked; there was nothing to stop it |
| Typing `/admin/refunds` (after the fix) | `canMatch` says no | Not involved | The not-found page, and no Admin code downloaded |

> **Boundary check:** `canMatch` keeps Admin chunks off shoppers' devices, but the files are still on the CDN. Anyone who knows or guesses a chunk name can fetch it. So treat everything that ships to a browser as public: route names, flag names, error messages and comments included.

**Edge cases and exceptions:**

- **Source maps in production.** If `.map` files are deployed, the original source, comments and all, is one request away. Either don't deploy them, or upload them only to your error-monitoring tool.
- **Feature-flag names.** Flags evaluated in the browser expose their names, and names like `fraud-rules-v2-bypass` tell a story. Evaluate sensitive flags on the server and send only the result.

### Getting data in: resolvers vs loading in the component

A page needs data. There are two places to fetch it, and the difference is mostly about **how the wait feels**.

A **resolver** (`ResolveFn<T>`) runs *during* navigation. The router waits for it, so the old page stays on screen until the data arrives, and then the new page appears complete.

**Loading in the component** with `httpResource` or `resource` ([Chapter 6](#ng-rxjs)) means the router finishes immediately. The new page appears at once with a skeleton, and the data fills in.

```text
Resolver:  click
           -[ old page stays, nothing seems to happen ]-
           600 ms -> new page, complete

Resource:  click -> new page with skeleton
           ---------------------------------------------
           600 ms -> data fills in
```

Both take 600 ms. They don't *feel* the same. With a resolver and no feedback, users think the click didn't work and click again. With a resource, they get instant feedback but risk a layout shift if the skeleton is the wrong size.

**The everyday analogy:** a restaurant. The resolver waiter brings nothing until the whole meal is ready, then serves it all at once. The resource waiter brings bread straight away and the dishes as they come. Where the analogy breaks: the resolver waiter can also come back and say "the kitchen's out of that" before you sit down, which is exactly the 404 case.

| | Resolver | Resource in the component |
|---|---|---|
| First paint of new page | After the data arrives | Immediately, with a skeleton |
| Can redirect before render (404, no access) | Yes, by returning a `RedirectCommand` | Only after rendering, which can flash |
| Title and meta tags ready at render | Yes | Later |
| Partial rendering (header now, reviews later) | No, all or nothing | Yes |
| Needs a global progress indicator | Yes, or the click feels dead | No |
| Re-runs when params change on the same component | Yes, by default | Yes, automatically, because params are signals |
| Testing | A plain function | Tested with the component |

The rule of thumb at QuickCart:

- **Use a resolver** when the data decides *whether* the page should render (a missing product should become a 404 before anything flashes), when SEO needs the title before render, or when the data is small and fast.
- **Load in the component** for everything else: lists, dashboards, anything slow, and anything you can show piece by piece.
- **Never** put slow, non-critical data in a resolver. Reviews don't need to block the product page.

> **Boundary check:** a resolver blocks the whole navigation, so its slowest call sets the pace of the click. By default it re-runs only when path or matrix parameters change (`runGuardsAndResolvers: 'paramsChange'`); a query-string change such as `?sort=price-desc` won't re-run it unless you set that option.

**Edge cases and exceptions:**

- **A resolver that completes without a value** (an `Observable` that emits nothing, such as `EMPTY`) cancels the navigation. The user clicks and nothing happens, with no error. Return `null`, or a `RedirectCommand`, instead.
- **A resolver that throws** becomes a `NavigationError`, handled by `withNavigationErrorHandler`. Catch the cases you understand, such as 404, and let the rest through, as `productResolver` does.

> **Mini-challenge:** the product page shows reviews from a resolver that takes 1.8 s at peak. The product itself takes 200 ms. What do you change, and what do shoppers notice?

<details><summary>Answer</summary>

Keep the product in the resolver (it decides between the page and a 404, and supplies the title) and move reviews into the page with `httpResource` inside a `@defer (on viewport)` block. Clicks now land in about 200 ms instead of 1.8 s, and reviews fill in below the fold while the shopper is still looking at the photos.

</details>

> **Legacy vs modern:** Class resolvers implementing `Resolve<T>` still work, but functional `ResolveFn<T>` is shorter and uses `inject()`. Since v18 a resolver can also return a `RedirectCommand` instead of data, so the "product not found" redirect lives next to the fetch.

### Route state as inputs: `withComponentInputBinding()`

The old way to read a route parameter was a small ceremony:

```ts
// Legacy: subscribe to ActivatedRoute
private readonly route = inject(ActivatedRoute);
productId$ = this.route.paramMap.pipe(map((p) => p.get('productId')!));
```

With `withComponentInputBinding()`, the router sets your component's inputs directly:

```ts
// Modern: the :productId path param arrives as a signal input
readonly productId = input.required<string>();
```

According to the API docs, the router binds four sources, from lowest to highest precedence:

1. **Query parameters** (`?sort=price-asc`),
2. **Path and matrix parameters** (`:productId`),
3. **Static route `data`**,
4. **Resolved data**, which wins over everything else.

Three things to know:

- **Missing means `undefined`.** If there's no matching key, the router sets the input to `undefined`, even if you gave it a default. That stops stale values hanging around after a query param is removed. Use an input `transform` if you need a fallback.
- **Everything from the URL is a string.** `?page=2` arrives as `'2'`. Use a transform to turn it into a number.
- **The same component instance is often reused.** Going from `/p/101` to `/p/102` keeps the `ProductPage` and just updates `productId`. Because it's a signal, anything derived from it with `computed` or `httpResource` updates too. Code that read the param once in the constructor did *not*, which was a classic bug.

**A worked example: what `CategoryPage` receives** for `/c/headphones?sort=cheapest&page=abc`:

| Input | Raw value from the router | After the transform |
|---|---|---|
| `categorySlug` | `'headphones'` | `'headphones'` |
| `sort` | `'cheapest'` (not a valid order) | `'popular'` |
| `page` | `'abc'` | `1` |

A shopper who edits the URL by hand, or a broken link in an old email, gets a sensible page instead of an API error.

> **Mini-challenge:** a shopper opens `/p/101?productId=999`. `ProductPage` binds `productId` as an input. Which value does it get?

<details><summary>Answer</summary>

`'101'`. Path parameters have higher precedence than query parameters, so `:productId` from the path wins. If resolved data or static `data` used the same key, that would win over both. Keep input names distinct from query-parameter names to avoid the puzzle entirely.

</details>

> **Aha!** In v22, `paramsInheritanceStrategy` defaults to `'always'`. A child route now sees its parents' params too, so a component under `sellers/:sellerId/products/:productId` can bind both `sellerId` and `productId` as inputs. If a parent and child both declare a param with the same name, rename one; don't rely on which one wins.

### Preloading: guessing the next room

Lazy loading has a cost: the first click into a lazy section waits for a download. **Preloading** hides that wait by downloading chunks *in the background* after the first page has loaded.

| Strategy | What it does | Good for |
|---|---|---|
| `NoPreloading` (the default) | Downloads a chunk only when you navigate to it | Very large apps, metered connections |
| `PreloadAllModules` | Downloads every lazy route shortly after the first navigation | Small apps with fast users |
| A custom `PreloadingStrategy` | You decide, route by route | Almost every real app |

**The everyday analogy:** a waiter who puts the bread basket on the table before you order, because almost everyone wants bread. Clever, unless the diner is gluten-free. Preloading guesses what you'll need next, and a wrong guess costs someone else's data plan.

A custom strategy is one method: `preload(route, load)`. Call `load()` to download the route's code, or return `EMPTY` to skip it.

```mermaid
flowchart TB
  S["Router finishes the<br/>first navigation"] --> Q1{"Route marked<br/>data.preload?"}
  Q1 -->|"no"| SKIP["Skip"]
  Q1 -->|"yes"| Q2{"Needs a role the<br/>user does not have?"}
  Q2 -->|"yes"| SKIP
  Q2 -->|"no"| Q3{"Save-Data on or<br/>2G connection?"}
  Q3 -->|"yes"| SKIP
  Q3 -->|"no"| W["Wait 2 seconds<br/>so the first page wins"]
  W --> LOAD["Download the chunk"]
```

The connection checks use the **Network Information API** (`navigator.connection`). `saveData` is `true` when the user has asked their browser to use less data, and `effectiveType` reports roughly how fast the connection is (`'slow-2g'`, `'2g'`, `'3g'` or `'4g'`). Not every browser supports it, so treat a missing value as "unknown", not "fast".

**A worked example: what QuickCart's strategy preloads**, two seconds after the first page:

| Visitor | Category, product and cart chunks | Admin chunk |
|---|---|---|
| Manoj, signed-in shopper, home Wi-Fi | Yes | No: he lacks `staff` |
| Harish, shopper with Save-Data on | No | No |
| Gopal, staff, office network | Yes | Yes |
| A browser without `navigator.connection` | Yes, after the same 2-second delay: the strategy skips only when it knows the connection is slow | Only for staff |

> **Boundary check:** preloading downloads **and evaluates** code (a dynamic import runs the module), so it costs CPU and battery as well as bytes. And it's a guess: every preloaded byte that's never used is waste on someone's metered connection, which is why routes opt in one by one.

> **Watch out!** The `RouterPreloader` API docs say routes protected by the old `canLoad` guard are not preloaded. They say nothing of the kind about `canMatch`, and in practice `PreloadAllModules` happily downloads chunks that sit behind a `canMatch` guard. So the moment Yash switched on `PreloadAllModules`, every shopper started downloading the admin chunk again, in the background. Don't rely on the guard to block preloading: use a custom strategy that **opts routes in** and checks roles itself, then confirm it in the Network tab.

### `@defer`: lazy loading inside a page

Lazy routes split code **between** pages. `@defer` splits code **within** a page. The product page needs the gallery and the Buy button immediately; the reviews, recommendations and size guide can wait.

```html
@defer (on viewport) {
  <qc-product-reviews [productId]="product().id" />
} @placeholder {
  <section class="reviews-skeleton" aria-hidden="true"></section>
}
```

The compiler moves `ProductReviews` (and everything only it uses) into its own chunk. The page renders the **placeholder**; when the placeholder scrolls into view, Angular downloads the chunk and swaps in the real component.

```mermaid
flowchart LR
  PH["@placeholder<br/>shown first"] -->|"trigger fires"| LD["@loading<br/>chunk downloading"]
  LD -->|"success"| MAIN["Main content<br/>rendered"]
  LD -->|"failure"| ER["@error<br/>shown"]
  PF["prefetch trigger"] -.->|"downloads early,<br/>does not render"| LD
```

**The everyday analogy:** a hotel room where the minibar is stocked only when you open its door. Most guests never open it, so most rooms never pay for stocking it. Where the analogy breaks: the guest who does open it waits a moment, which is why `prefetch` exists: stock it quietly when the guest walks towards it.

**Triggers** decide *when*:

| Trigger | Fires when | QuickCart example |
|---|---|---|
| `on idle` (the default) | The browser is idle (`requestIdleCallback`) | Recommendations |
| `on viewport` | The placeholder, or a referenced element, enters the viewport | Reviews further down the page |
| `on interaction` | The user clicks or presses a key on it | "Size guide" panel |
| `on hover` | The pointer hovers it or it gets focus | Mini-cart preview |
| `on immediate` | Right after the page renders, without waiting for idle | Non-critical widget you want ASAP but not in the main chunk |
| `on timer(2s)` | After a delay | A chat widget |
| `when condition` | A condition becomes true; a **one-time** switch | `when cartOpen()` |

You can combine them. Several `on` triggers are OR-ed, and a separate **prefetch** trigger downloads the code early without rendering it:

```html
@defer (on interaction(sizeGuideButton); prefetch on hover(sizeGuideButton)) { ... }
```

**Sub-blocks** shape the waiting experience:

- `@placeholder (minimum 500ms)`: what shows before the trigger. `minimum` keeps it on screen at least that long, so a fast load doesn't flicker.
- `@loading (after 100ms; minimum 1s)`: what shows while the chunk downloads. `after` waits before showing it (so fast loads never show a spinner), and `minimum` keeps it up long enough not to flash.
- `@error`: what shows if the download fails.

The rules the compiler enforces, and the ones it doesn't:

- **Deferred dependencies must be standalone, and must not be referenced outside `@defer` blocks in the same file.** If the component is also used elsewhere in the template, or in a `viewChild()` query, it's loaded eagerly and the `@defer` saves nothing.
- **A placeholder used as a trigger element needs a single root element.** `on viewport`, `on interaction` and `on hover` watch the placeholder's root.
- **`when` is one-way.** Once the block has rendered, it never goes back to the placeholder, even if the condition becomes false again.
- **Don't defer what's on screen at first load.** The defer guide warns that deferring components visible in the initial viewport hurts Cumulative Layout Shift. Defer below the fold, and give placeholders the real size.
- **Nested blocks need different triggers.** Two nested `@defer` blocks with the same trigger fire together and cause a waterfall of requests.

**A worked example: Manoj's visit to the headphones page.**

| Moment | Reviews block | Recommendations block | Size guide block |
|---|---|---|---|
| Page renders | Placeholder (480 px tall) | Placeholder | Nothing yet |
| Browser idle, about a second later | Code prefetched, not rendered | Code downloaded and rendered | Nothing |
| He hovers "Size guide" | No change | No change | Code prefetched |
| He clicks "Size guide" | No change | No change | Rendered at once, code already there |
| He scrolls to reviews | Rendered; its `httpResource` now fetches the reviews | No change | No change |

Only what he actually reached cost anything.

> **Boundary check:** `@defer` defers **code** and rendering, not data that the parent already fetched. And its `@error` block covers only a failed chunk download. If the deferred component's own HTTP call fails, that's the component's job to show, as `ProductReviews` does.

**Edge cases and exceptions:**

- **Zero-height placeholders.** An `on viewport` placeholder with no height may already count as "in view" on first render, so everything loads at once. Size placeholders like the real thing, which also prevents layout shift.
- **Keyboard users and `on hover`.** The hover trigger also fires on focus, so keyboard users get the prefetch too. `on interaction` fires on click and key presses. Don't hand-roll a mouse-only trigger with `when`.

> **Mini-challenge:** to "speed up" the product page, Yash wraps the product image gallery at the top of the page in `@defer (on viewport)`. Lighthouse gets worse. Why?

<details><summary>Answer</summary>

The gallery is the Largest Contentful Paint element, and it's on screen at first load. Deferring it adds a chunk download before the biggest image can even start, so LCP rises, and if the placeholder isn't the gallery's exact size, the swap shifts the layout too. Defer below the fold; never the hero.

</details>

**How `@defer` behaves with server-side rendering.** On the server, a defer block renders its `@placeholder` (or nothing), and triggers are ignored. They start working in the browser after hydration. That's fine for recommendations, but bad for reviews if you want search engines to see them. **Incremental hydration** (on by default in v22) fixes that with `hydrate` triggers: `@defer (hydrate on viewport)` renders the real content on the server and only *hydrates* it (attaches its JavaScript) when it scrolls into view. [Chapter 12](#ng-ssr) goes deep on this.

> **Aha!** The viewport trigger accepts an options object with `IntersectionObserver` settings such as `rootMargin`, and v22.3 added a `scrollMargin` option, so you can start loading a little before the block actually appears: `@defer (on viewport({rootMargin: '200px'})) { ... }`. Check the defer guide for the options your version supports.

### View transitions, scrolling, titles and errors

These four small features are what make an SPA feel finished.

**View transitions.** The browser's View Transitions API takes a snapshot of the old page, lets Angular swap the DOM, then animates between the two. `withViewTransitions()` wires the router into it, and it's **stable as of v22.3**. When a browser doesn't support the API, the router just updates the DOM without animation, so it's safe to turn on. You style it with CSS pseudo-elements such as `::view-transition-old(root)` and `::view-transition-new(root)`. Put those styles in your global stylesheet, not in component styles, and respect `prefers-reduced-motion`.

**Scrolling.** By default, a SPA keeps the scroll position when you navigate, which feels broken: you click a product at the bottom of a category page and land at the bottom of the product page. `withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })` scrolls new pages to the top, restores the old position on Back, and follows `#fragment` links.

**Titles.** Each route can declare a `title` (a string, or a `ResolveFn<string>`). A custom `TitleStrategy` lets you build the final title in one place: "Noise-cancelling headphones · QuickCart". Screen-reader users hear the title on navigation, so this is accessibility, not decoration ([Chapter 13](#ng-a11y-i18n)).

**Errors.** If a navigation throws (a resolver fails, or a chunk can't be downloaded), the router emits `NavigationError`. `withNavigationErrorHandler(fn)` lets you react in one place. The handler runs in an injection context, so it can call `inject()`, and if it returns a `RedirectCommand`, the error becomes a redirect. The most common chunk error in production comes from **old tabs after a deploy**: the tab's `main.js` asks for `chunk-H2W8MD5C.js`, and the new deploy deleted it. The usual fix is one full reload to the target URL; [Chapter 16](#ng-azure-deploy) covers the hosting side, which keeps old chunks around for a while.

> **Boundary check:** the one-reload rule fixes stale tabs; it can't fix a deploy that is genuinely broken. If the new chunk is missing for everyone, the second failure lands on `/error`, and that's correct: a reload loop would hide the outage. Keeping old chunks available for a while after each deploy is the real fix ([Chapter 16](#ng-azure-deploy)).

**Edge cases and exceptions:**

- **The marker outlives the incident.** `handleNavigationError` remembers the URL it reloaded for in `sessionStorage`. If the same tab hits a stale chunk for the same URL after a later deploy, it skips the reload and shows the error page. Clearing the marker on the next successful `NavigationEnd` closes that gap.
- **Unsaved work and reloads.** A chunk error while leaving the product editor triggers a full reload, which `canDeactivate` can't intercept. The `beforeunload` prompt and the local draft are what save Radhika here.

### What changed in the v22 router

- **`paramsInheritanceStrategy` now defaults to `'always'`.** Previously (`'emptyOnly'`), a child route only inherited parent params in a few special cases. Check any code that reads `route.params` and assumed it would only contain the child's own params.
- **`provideRoutes` was removed.** It was a leftover from the NgModule era. Use `provideRouter` at the root and `loadChildren` for sections; check the v22 update guide if `ng update` flags it.
- **View transitions are stable** (since v22.3).
- Functional guards and resolvers, `RedirectCommand` and input binding are all mature, recommended patterns. Class-based guards still work, and `mapToCanActivate` and friends can wrap old ones while you migrate.

## Modern vs legacy, and the trade-offs

### Lazy loading

| | Legacy | Modern |
|---|---|---|
| Syntax | `loadChildren: './admin/admin.module#AdminModule'` (string, long removed), later `() => import(...).then((m) => m.AdminModule)` | `loadComponent` for one component, `loadChildren` returning `Routes` |
| Unit of laziness | An NgModule, with its declarations and providers | A component or a routes file |
| Scoped services | `providers` in the lazy NgModule | `providers` on the route |
| Bundler | webpack | esbuild via the application builder |

- **Why:** shoppers stop paying for code they'll never run. QuickCart's initial download went from 4.8 MB to about 290 kB raw.
- **When to use:** every route that isn't the landing page, and every section used by a subset of users.
- **When NOT to use:** the first screen most users see. Making the home page lazy just adds a second round trip before anything renders.
- **Pros:** smaller initial download, faster startup, natural boundaries between features.
- **Cons:** the first visit to a lazy route waits for a download (fix with preloading), and old tabs can hit missing chunks after a deploy.

### Guards

| | Legacy | Modern |
|---|---|---|
| Shape | `@Injectable` classes implementing `CanActivate`, `CanLoad`, and so on | `CanActivateFn`, `CanMatchFn`, and so on, as plain functions |
| Dependencies | Constructor injection | `inject()` at the top of the function |
| Blocking lazy code | `canLoad` (deprecated) | `canMatch` |
| Redirect | Return a `UrlTree` | `UrlTree` or `RedirectCommand` with navigation options |
| Parameterised guard | A class plus `data` on the route | A factory function: `requireRole('refunds')` |

- **Why:** functional guards are shorter, composable and easy to test.
- **When to use:** `canMatch` for "this section doesn't exist for you", `canActivate` for "sign in first", `canActivateChild` for checks on every page in a section, `canDeactivate` for unsaved work.
- **When NOT to use:** as security; or for logic that belongs in the page itself (showing a "read-only" banner is a component concern, not a guard).
- **Pros:** clear UX, no half-rendered pages, no wasted downloads.
- **Cons:** slow async guards delay every navigation; guards are easy to bypass, which is fine only if the API holds.

### Data loading

- **Why resolvers:** the page renders complete, and redirects happen before anything flashes.
- **Why resources:** instant navigation and partial rendering.
- **When NOT to use resolvers:** slow or non-critical data.
- **When NOT to use resources:** data that decides whether the page exists at all.

### Route state

- **Legacy:** `ActivatedRoute.paramMap.subscribe(...)`, plus `ngOnDestroy` cleanup.
- **Modern:** `input()` with `withComponentInputBinding()`.
- **Why:** no subscriptions to manage, and params become signals that `computed` and `httpResource` can track.
- **When NOT to use:** components that must not be coupled to the URL. A reusable `ProductCard` should take inputs from its parent, not from the router. Keep input binding for *routed* components.
- **Cons:** an input can now be set by the router *or* a parent, which can be confusing. Name inputs clearly, and remember missing params become `undefined`.

### `@defer` vs the old ways

| | How it was done | Trade-off |
|---|---|---|
| Angular before v17 | `ViewContainerRef.createComponent` plus a manual `import()`, or a lazy NgModule just for one widget | Lots of code; easy to get wrong |
| React | `React.lazy()` plus `<Suspense fallback>` | Similar idea; the trigger is "when rendered", so viewport and idle triggers are hand-written |
| Vue | `defineAsyncComponent()` | Similar; Vue 3.5 added lazy hydration strategies |
| Angular now | `@defer` with declarative triggers, prefetch and timed sub-blocks | The compiler does the splitting; the trigger vocabulary is built in |

- **Why:** cut the cost of a page down to what the user sees first.
- **When to use:** heavy, below-the-fold or interaction-only UI: reviews, charts, editors, maps, chat widgets.
- **When NOT to use:** anything in the first viewport, or tiny components where the extra request costs more than it saves.
- **Pros:** zero-config code splitting, built-in loading states.
- **Cons:** extra requests, possible layout shift, and content invisible to crawlers unless you use `hydrate` triggers with SSR.

### Preloading and view transitions

- **Preloading:** use a custom, opt-in strategy. Avoid `PreloadAllModules` in apps with role-gated sections or users on slow networks.
- **View transitions:** turn them on; they degrade gracefully. Keep animations short (150 to 250 ms) and honour reduced motion. Avoid them on pages that change many times a second, such as live dashboards.

> **How to choose:** Make every route lazy except the landing page. Use `canMatch` to hide sections, `canActivate` to require sign-in and `canDeactivate` wherever users type. Load data in the component by default and reach for a resolver only when the data decides whether the page should exist. Bind route params as inputs. Preload by opting routes in, never by default. Defer anything below the fold that costs more than a few kilobytes. And never, ever treat a guard as security.

## The production code

Here is QuickCart's routing after the post-mortem: the Storefront and Admin in one app (until [Chapter 15](#ng-micro-frontends) splits them), with every guard, a resolver, a preloading strategy and three `@defer` blocks. It's Angular 22: standalone components, signals, `inject()`, the `host` property and built-in control flow. Files use the v20+ CLI naming (`product-page.ts`); older projects use `.component.ts`. New v22 apps are zoneless and default to OnPush, so there's no `provideZonelessChangeDetection()` call and no `changeDetection` setting below.

**src/app/app.config.ts**

```ts
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  provideRouter,
  TitleStrategy,
  ViewTransitionInfo,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withPreloading,
  withRouterConfig,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { NetworkAwarePreloading } from './core/navigation/network-aware-preloading';
import { QuickCartTitleStrategy } from './core/navigation/quickcart-title-strategy';
import { handleNavigationError } from './core/navigation/navigation-errors';

function skipForReducedMotion({ transition }: ViewTransitionInfo): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    transition.skipTransition();
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withPreloading(NetworkAwarePreloading),
      withViewTransitions({ onViewTransitionCreated: skipForReducedMotion }),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      // When a guard cancels a Back/Forward navigation, put browser history back exactly.
      withRouterConfig({ canceledNavigationResolution: 'computed' }),
      withNavigationErrorHandler(handleNavigationError),
    ),
    { provide: TitleStrategy, useClass: QuickCartTitleStrategy },
  ],
};
```

**src/app/app.routes.ts**

```ts
import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth-guard';
import { requireRole } from './core/auth/role-guard';
import { productResolver } from './storefront/product/product-resolver';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./storefront/shell/storefront-shell').then((m) => m.StorefrontShell),
    children: [
      {
        path: '',
        title: 'Electronics and home goods',
        loadComponent: () => import('./storefront/home/home-page').then((m) => m.HomePage),
      },
      {
        path: 'c/:categorySlug',
        title: 'Shop by category',
        data: { preload: true },
        loadComponent: () => import('./storefront/category/category-page').then((m) => m.CategoryPage),
      },
      {
        path: 'p/:productId',
        // The title comes from the resolved product; see QuickCartTitleStrategy.
        resolve: { product: productResolver },
        data: { preload: true },
        loadComponent: () => import('./storefront/product/product-page').then((m) => m.ProductPage),
      },
      {
        path: 'cart',
        title: 'Your cart',
        data: { preload: true },
        loadComponent: () => import('./storefront/cart/cart-page').then((m) => m.CartPage),
      },
      {
        path: 'checkout',
        canActivate: [authGuard],
        loadChildren: () => import('./storefront/checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES),
      },
      {
        path: 'account',
        canActivate: [authGuard],
        loadChildren: () => import('./storefront/account/account.routes'), // default export
      },
    ],
  },
  {
    // Shoppers never match this route, so they never download a byte of Admin.
    path: 'admin',
    canMatch: [requireRole('staff')],
    data: { preload: true, preloadForRole: 'staff' },
    loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () => import('./core/auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'error',
    title: 'Something went wrong',
    loadComponent: () => import('./core/navigation/error-page').then((m) => m.ErrorPage),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./core/navigation/not-found-page').then((m) => m.NotFoundPage),
  },
];
```

**src/app/admin/admin.routes.ts**

```ts
import { Routes } from '@angular/router';
import { requireRole } from '../core/auth/role-guard';
import { staffSessionGuard } from '../core/auth/staff-session-guard';
import { unsavedChangesGuard } from '../core/navigation/unsaved-changes-guard';
import { AdminApi } from './admin-api';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/admin-shell').then((m) => m.AdminShell),
    // One environment injector for all of Admin. AdminApi's code lives in this chunk.
    providers: [AdminApi],
    // Re-checked before every Admin page, not just the first.
    canActivateChild: [staffSessionGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard',
        loadComponent: () => import('./dashboard/sales-dashboard').then((m) => m.SalesDashboard),
      },
      {
        path: 'orders',
        title: 'Orders',
        loadChildren: () => import('./orders/orders.routes').then((m) => m.ORDER_ROUTES),
      },
      {
        path: 'products/:productId/edit',
        title: 'Edit product',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./products/product-editor').then((m) => m.ProductEditor),
      },
      {
        // Staff without the refunds role fall through to the Admin not-found page.
        path: 'refunds',
        title: 'Refunds',
        canMatch: [requireRole('refunds')],
        loadComponent: () => import('./refunds/refunds-page').then((m) => m.RefundsPage),
      },
      {
        path: '**',
        title: 'Not found',
        loadComponent: () => import('./shell/admin-not-found').then((m) => m.AdminNotFound),
      },
    ],
  },
];
```

Together, the two route files form this tree, with each guard on the branch it protects:

```mermaid
flowchart LR
  root["Root routes"]
  sf["Storefront shell<br/>empty path"]
  pub["Home, category<br/>and cart pages"]
  prod["p/:productId<br/>productResolver first"]
  auth["checkout and account<br/>canActivate authGuard"]
  adm["admin<br/>canMatch requireRole staff<br/>preloaded for staff only"]
  shell["AdminShell<br/>providers AdminApi<br/>canActivateChild staffSessionGuard"]
  ad1["dashboard and orders"]
  ed["products/:productId/edit<br/>canDeactivate unsavedChangesGuard"]
  rf["refunds<br/>canMatch requireRole refunds"]
  anf["Admin wildcard<br/>Admin not-found page"]
  misc["login and error"]
  nf["Root wildcard<br/>Page not found"]
  root --> sf
  root --> adm
  root --> misc
  root --> nf
  sf --> pub
  sf --> prod
  sf --> auth
  adm -->|"lazy admin chunk"| shell
  shell --> ad1
  shell --> ed
  shell --> rf
  shell --> anf
```

**src/app/core/auth/auth-store.ts**

```ts
import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export type Role = 'staff' | 'refunds' | 'catalog' | 'ops';

export interface Session {
  readonly userId: string;
  readonly displayName: string;
  readonly roles: readonly Role[];
  /** Epoch milliseconds. */
  readonly expiresAt: number;
}

/**
 * Holds the signed-in session. The session comes from the BFF's /api/session endpoint,
 * which reads an HttpOnly cookie (Chapter 9). The frontend never sees a token.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly session = signal<Session | null>(null);
  private loading: Promise<Session | null> | null = null;

  readonly user = this.session.asReadonly();
  readonly isSignedIn = computed(() => this.session() !== null);

  hasRole(role: Role): boolean {
    return this.session()?.roles.includes(role) ?? false;
  }

  isExpired(now = Date.now()): boolean {
    const current = this.session();
    return current === null || current.expiresAt <= now;
  }

  /** Loads the session once and shares the same Promise with every caller. */
  ensureSession(): Promise<Session | null> {
    this.loading ??= firstValueFrom(this.http.get<Session>('/api/session')).then(
      (session) => {
        this.session.set(session);
        return session;
      },
      () => {
        this.session.set(null);
        return null;
      },
    );
    return this.loading;
  }

  /** Forget the cached session so the next ensureSession() asks the server again. */
  invalidate(): void {
    this.session.set(null);
    this.loading = null;
  }
}
```

**src/app/core/auth/auth-guard.ts**

```ts
import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { AuthStore } from './auth-store';

/** Sign-in required. Sends the user to /login and back again afterwards. */
export const authGuard: CanActivateFn = async (_route, state) => {
  // Every inject() goes before the first await: after it, we're outside the injection context.
  const auth = inject(AuthStore);
  const router = inject(Router);

  const session = await auth.ensureSession();
  if (session && !auth.isExpired()) {
    return true;
  }
  return new RedirectCommand(router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }));
};
```

**src/app/core/auth/role-guard.ts**

```ts
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthStore, Role } from './auth-store';

/**
 * A canMatch guard factory. If the user lacks the role, the route "doesn't exist":
 * the router keeps matching, lands on a not-found page, and never downloads the chunk.
 */
export function requireRole(role: Role): CanMatchFn {
  return async (_route, segments) => {
    const auth = inject(AuthStore);
    const router = inject(Router);

    const session = await auth.ensureSession();
    if (!session) {
      // Signed out: offer sign-in. Segments are relative to the parent route;
      // for the top-level /admin route they are the whole path.
      const returnUrl = '/' + segments.map((s) => s.path).join('/');
      return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
    }
    // Signed in without the role: false means "try the next route", which is the 404 page.
    return auth.hasRole(role);
  };
}
```

**src/app/core/auth/staff-session-guard.ts**

```ts
import { inject } from '@angular/core';
import { CanActivateChildFn, RedirectCommand, Router } from '@angular/router';
import { AuthStore } from './auth-store';

/** Runs before every Admin page. Staff sessions are short; re-check them on each move. */
export const staffSessionGuard: CanActivateChildFn = async (_childRoute, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (!auth.isExpired() && auth.hasRole('staff')) {
    return true;
  }
  auth.invalidate();
  const session = await auth.ensureSession(); // the BFF may have refreshed the cookie
  if (session?.roles.includes('staff')) {
    return true;
  }
  return new RedirectCommand(
    router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url, reason: 'expired' } }),
  );
};
```

**src/app/core/navigation/unsaved-changes-guard.ts**

```ts
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanDeactivateFn } from '@angular/router';

/** Any routed component that can hold unsaved work implements this. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /**
   * window.confirm keeps this sample runnable and is keyboard and screen-reader friendly.
   * QuickCart's real version opens a CDK dialog from the design system (Chapter 13).
   */
  confirm(options: ConfirmOptions): Promise<boolean> {
    if (!this.isBrowser) {
      return Promise.resolve(true);
    }
    return Promise.resolve(window.confirm(`${options.title}\n\n${options.message}`));
  }
}

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => {
  if (!component.hasUnsavedChanges()) {
    return true;
  }
  // A forced sign-out must never be blocked; the editor keeps a local draft anyway.
  if (nextState.url.startsWith('/login')) {
    return true;
  }
  return inject(ConfirmService).confirm({
    title: 'Leave without saving?',
    message: 'You have unsaved changes on this product. If you leave now, they will be lost.',
  });
};
```

**src/app/admin/admin-api.ts**

```ts
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface AdminProduct {
  readonly id: string;
  readonly title: string;
  readonly bullets: readonly string[];
  readonly description: string;
}

export type ProductUpdate = Omit<AdminProduct, 'id'>;

/** Provided by the Admin route, not in root, so it only exists (and only ships) in Admin. */
@Injectable()
export class AdminApi {
  private readonly http = inject(HttpClient);

  saveProduct(id: string, update: ProductUpdate): Promise<void> {
    return firstValueFrom(this.http.put<void>(`/api/admin/products/${encodeURIComponent(id)}`, update));
  }
}
```

**src/app/admin/products/product-editor.ts**

```ts
import { Component, effect, inject, input, PLATFORM_ID, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, PristineChangeEvent, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, filter, map } from 'rxjs';
import { AdminApi, AdminProduct } from '../admin-api';
import { HasUnsavedChanges } from '../../core/navigation/unsaved-changes-guard';

@Component({
  selector: 'qc-product-editor',
  imports: [ReactiveFormsModule],
  templateUrl: './product-editor.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class ProductEditor implements HasUnsavedChanges {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** The :productId path param, bound by withComponentInputBinding. */
  readonly productId = input.required<string>();

  protected readonly product = httpResource<AdminProduct>(
    () => `/api/admin/products/${encodeURIComponent(this.productId())}`,
  );

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    bullets: [''],
    description: ['', [Validators.maxLength(5000)]],
  });

  /** True from the first edit until a save or reload. Chapter 8 explains form.events. */
  protected readonly dirty = toSignal(
    this.form.events.pipe(
      filter((event): event is PristineChangeEvent => event instanceof PristineChangeEvent),
      map((event) => !event.pristine),
    ),
    { initialValue: false },
  );

  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  private readonly draft = toSignal(this.form.valueChanges.pipe(debounceTime(1000)));

  constructor() {
    // Copy the loaded product into the form. The form is not a signal API,
    // so syncing into it is a legitimate job for an effect.
    effect(() => {
      if (!this.product.hasValue()) {
        return;
      }
      const loaded = this.product.value();
      untracked(() =>
        this.form.reset({
          title: loaded.title,
          bullets: loaded.bullets.join('\n'),
          description: loaded.description,
        }),
      );
    });

    // Keep a local draft while the form is dirty: the last line of defence for Radhika.
    effect(() => {
      const value = this.draft();
      if (!this.isBrowser || !value || !this.dirty()) {
        return;
      }
      try {
        localStorage.setItem(`qc-draft-product-${this.productId()}`, JSON.stringify(value));
      } catch {
        // Storage can be full or blocked; the guard and beforeunload still protect the user.
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  /** Refresh, tab close and typed URLs never reach the router, so the browser must ask. */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    const value = this.form.getRawValue();
    try {
      await this.api.saveProduct(this.productId(), {
        title: value.title,
        bullets: value.bullets.split('\n').map((line) => line.trim()).filter(Boolean),
        description: value.description,
      });
      this.form.reset(value); // the saved value becomes the new clean baseline
      if (this.isBrowser) {
        localStorage.removeItem(`qc-draft-product-${this.productId()}`);
      }
    } catch {
      this.saveError.set('Saving failed. Your changes are still here; try again in a moment.');
    } finally {
      this.saving.set(false);
    }
  }
}
```

**src/app/admin/products/product-editor.html**

```html
@if (product.hasValue()) {
  <form [formGroup]="form" (ngSubmit)="save()" class="editor">
    <header class="editor__header">
      <h1>Edit product</h1>
      @if (dirty()) {
        <span class="badge" role="status">Unsaved changes</span>
      }
    </header>

    <label for="title">Title</label>
    <input id="title" formControlName="title" autocomplete="off" />

    <label for="bullets">Bullet points, one per line</label>
    <textarea id="bullets" formControlName="bullets" rows="6"></textarea>

    <label for="description">Description</label>
    <textarea id="description" formControlName="description" rows="12"></textarea>

    @if (saveError(); as message) {
      <p role="alert" class="error">{{ message }}</p>
    }

    <button type="submit" [disabled]="saving()">
      {{ saving() ? 'Saving…' : 'Save' }}
    </button>
  </form>
} @else if (product.error()) {
  <p role="alert">
    We couldn't load this product.
    <button type="button" (click)="product.reload()">Try again</button>
  </p>
} @else {
  <p role="status">Loading product…</p>
}
```

**src/app/storefront/product/catalog-api.ts**

```ts
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly currency: string;
  readonly category: string;
  readonly imageUrl: string;
  readonly summary: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);

  getProduct(id: string): Observable<Product> {
    return this.http.get<Product>(`/api/catalog/products/${encodeURIComponent(id)}`);
  }
}
```

**src/app/storefront/product/product-resolver.ts**

```ts
import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CatalogApi, Product } from './catalog-api';

/**
 * Resolves the product before the page renders, so a missing product becomes a
 * not-found page without flashing an empty shell, and the title is ready at render.
 */
export const productResolver: ResolveFn<Product> = async (route) => {
  const catalog = inject(CatalogApi);
  const router = inject(Router);
  const id = route.paramMap.get('productId') ?? '';

  try {
    return await firstValueFrom(catalog.getProduct(id));
  } catch (error) {
    if (error instanceof HttpErrorResponse && error.status === 404) {
      // Show the not-found page but keep the URL the shopper followed.
      return new RedirectCommand(router.parseUrl('/not-found'), { skipLocationChange: true });
    }
    throw error; // becomes a NavigationError, handled by handleNavigationError
  }
};
```

**src/app/storefront/product/product-page.ts**

```ts
import { Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Product } from './catalog-api';
import { ProductReviews } from './product-reviews';
import { Recommendations } from './recommendations';
import { SizeGuide } from './size-guide';

@Component({
  selector: 'qc-product-page',
  // Deferred components are imported normally; the compiler splits them because
  // the template only uses them inside @defer blocks.
  imports: [CurrencyPipe, ProductReviews, Recommendations, SizeGuide],
  templateUrl: './product-page.html',
})
export class ProductPage {
  /** Resolved by productResolver, bound by withComponentInputBinding. */
  readonly product = input.required<Product>();
}
```

**src/app/storefront/product/product-page.html**

```html
<article class="product">
  <img class="product__image" [src]="product().imageUrl" [alt]="product().name" width="640" height="640" />

  <section class="product__buy-box">
    <h1>{{ product().name }}</h1>
    <p class="product__price">{{ product().price | currency: product().currency }}</p>
    <p>{{ product().summary }}</p>
    <button #sizeGuideButton type="button" class="link-button">Size guide</button>
  </section>

  <!-- Reviews: below the fold. Fetch the code when the browser is idle, render on scroll. -->
  @defer (on viewport; prefetch on idle) {
    <qc-product-reviews [productId]="product().id" />
  } @placeholder (minimum 300ms) {
    <section class="reviews-skeleton" aria-hidden="true"></section>
  } @loading (after 150ms; minimum 400ms) {
    <p class="muted" role="status">Loading reviews…</p>
  } @error {
    <p class="muted">Reviews are unavailable right now.</p>
  }

  <!-- Recommendations: nice to have, never urgent. -->
  @defer (on idle) {
    <qc-recommendations [productId]="product().id" />
  } @placeholder {
    <div class="reco-skeleton" aria-hidden="true"></div>
  }

  <!-- Size guide: only if asked for. Hovering the button prefetches the code. -->
  @defer (on interaction(sizeGuideButton); prefetch on hover(sizeGuideButton)) {
    <qc-size-guide [category]="product().category" />
  }
</article>
```

**src/app/storefront/product/product-reviews.ts**

```ts
import { Component, input } from '@angular/core';
import { httpResource } from '@angular/common/http';

interface Review {
  readonly id: string;
  readonly rating: number;
  readonly title: string;
  readonly body: string;
}

/** A typical deferred component: it brings its own data, so the page doesn't wait for it. */
@Component({
  selector: 'qc-product-reviews',
  template: `
    <section class="reviews" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading">Customer reviews</h2>
      @if (reviews.hasValue()) {
        @for (review of reviews.value(); track review.id) {
          <article class="review">
            <h3>{{ review.title }}</h3>
            <p>Rated {{ review.rating }} out of 5</p>
            <p>{{ review.body }}</p>
          </article>
        } @empty {
          <p>No reviews yet.</p>
        }
      } @else if (reviews.error()) {
        <p>Reviews are unavailable right now.</p>
      } @else {
        <p role="status">Loading reviews…</p>
      }
    </section>
  `,
})
export class ProductReviews {
  readonly productId = input.required<string>();

  protected readonly reviews = httpResource<Review[]>(
    () => `/api/catalog/products/${encodeURIComponent(this.productId())}/reviews`,
  );
}
```

`Recommendations` and `SizeGuide` follow the same shape: a standalone component with a signal input and its own `httpResource`.

**src/app/storefront/category/category-page.ts**

This page loads in the component instead of using a resolver, and reads its filters straight from the query string.

```ts
import { Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';

type SortOrder = 'popular' | 'price-asc' | 'price-desc';

interface ProductSummary {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly currency: string;
}

interface ProductPage {
  readonly items: readonly ProductSummary[];
  readonly totalPages: number;
}

const SORT_ORDERS: readonly SortOrder[] = ['popular', 'price-asc', 'price-desc'];

/** Query params arrive as strings or undefined; transforms turn them into safe values. */
function toSortOrder(value: string | undefined): SortOrder {
  return SORT_ORDERS.includes(value as SortOrder) ? (value as SortOrder) : 'popular';
}

function toPageNumber(value: string | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

@Component({
  selector: 'qc-category-page',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './category-page.html',
})
export class CategoryPage {
  readonly categorySlug = input.required<string>(); // path param :categorySlug
  readonly sort = input<SortOrder, string | undefined>('popular', { transform: toSortOrder }); // ?sort=
  readonly page = input<number, string | undefined>(1, { transform: toPageNumber }); // ?page=

  protected readonly products = httpResource<ProductPage>(() => ({
    url: `/api/catalog/categories/${encodeURIComponent(this.categorySlug())}/products`,
    params: { sort: this.sort(), page: this.page() },
  }));
}
```

**src/app/storefront/category/category-page.html**

```html
<nav class="sort" aria-label="Sort products">
  <a routerLink="." [queryParams]="{ sort: 'popular', page: null }" queryParamsHandling="merge">Most popular</a>
  <a routerLink="." [queryParams]="{ sort: 'price-asc', page: null }" queryParamsHandling="merge">Price: low to high</a>
  <a routerLink="." [queryParams]="{ sort: 'price-desc', page: null }" queryParamsHandling="merge">Price: high to low</a>
</nav>

@if (products.hasValue()) {
  <ul class="grid" [attr.aria-busy]="products.isLoading()">
    @for (item of products.value().items; track item.id) {
      <li>
        <a [routerLink]="['/p', item.id]">{{ item.name }}</a>
        <span>{{ item.price | currency: item.currency }}</span>
      </li>
    }
  </ul>
  @if (page() < products.value().totalPages) {
    <a routerLink="." [queryParams]="{ page: page() + 1 }" queryParamsHandling="merge">Next page</a>
  }
} @else if (products.error()) {
  <p role="alert">We couldn't load this category. <button type="button" (click)="products.reload()">Try again</button></p>
} @else {
  <ul class="grid grid--skeleton" aria-hidden="true">
    @for (slot of [1, 2, 3, 4, 5, 6, 7, 8]; track slot) {
      <li class="skeleton-card"></li>
    }
  </ul>
}
```

**src/app/core/navigation/network-aware-preloading.ts**

```ts
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PreloadingStrategy, Route } from '@angular/router';
import { catchError, EMPTY, Observable, switchMap, timer } from 'rxjs';
import { AuthStore, Role } from '../auth/auth-store';

/** navigator.connection is not in TypeScript's DOM types, and not in every browser. */
interface NetworkInformationLike {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

/**
 * Opt-in, role-aware, network-aware preloading:
 *  - only routes with data.preload === true,
 *  - never routes that need a role the user lacks (canMatch does NOT stop preloading),
 *  - never on Save-Data or 2G connections,
 *  - and only after a short delay, so the first page always wins the network.
 */
@Injectable({ providedIn: 'root' })
export class NetworkAwarePreloading implements PreloadingStrategy {
  private readonly auth = inject(AuthStore);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (!this.isBrowser || !this.shouldPreload(route)) {
      return EMPTY;
    }
    return timer(2_000).pipe(
      switchMap(() => load()),
      catchError(() => EMPTY), // a failed preload is not an error; the real navigation will retry
    );
  }

  private shouldPreload(route: Route): boolean {
    if (route.data?.['preload'] !== true) {
      return false;
    }
    const requiredRole = route.data?.['preloadForRole'] as Role | undefined;
    if (requiredRole && !this.auth.hasRole(requiredRole)) {
      return false;
    }
    const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
    if (connection?.saveData) {
      return false;
    }
    if (connection?.effectiveType && /(^|-)2g$/.test(connection.effectiveType)) {
      return false;
    }
    return true;
  }
}
```

**src/app/core/navigation/quickcart-title-strategy.ts**

```ts
import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

function deepestChild(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  let current = route;
  while (current.firstChild) {
    current = current.firstChild;
  }
  return current;
}

/** "Noise-cancelling headphones · QuickCart". One place, every page. */
@Injectable({ providedIn: 'root' })
export class QuickCartTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    // Product pages take their title from the resolved product; others use the route title.
    const product = deepestChild(snapshot.root).data['product'] as { name?: string } | undefined;
    const pageTitle = product?.name ?? this.buildTitle(snapshot);
    this.title.setTitle(pageTitle ? `${pageTitle} · QuickCart` : 'QuickCart');
  }
}
```

**src/app/core/navigation/navigation-errors.ts**

```ts
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationError, RedirectCommand, Router } from '@angular/router';

// Chrome, Safari and Firefox word a failed dynamic import differently.
const CHUNK_LOAD_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

const RELOAD_MARKER = 'qc-chunk-reload';

/** Runs in an injection context. Returning a RedirectCommand turns the error into a redirect. */
export function handleNavigationError(error: NavigationError): RedirectCommand | undefined {
  const router = inject(Router);
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const message = error.error instanceof Error ? error.error.message : String(error.error);

  if (isBrowser && CHUNK_LOAD_ERROR.test(message)) {
    // An old tab asked for a chunk that a newer deploy replaced. Reload once into the target URL.
    try {
      if (sessionStorage.getItem(RELOAD_MARKER) !== error.url) {
        sessionStorage.setItem(RELOAD_MARKER, error.url);
        location.assign(error.url);
        return undefined;
      }
    } catch {
      // Storage blocked: fall through to the error page rather than risk a reload loop.
    }
  }

  // Chapter 16 sends this to Application Insights.
  console.error('Navigation failed', error.url, error.error);
  return new RedirectCommand(router.parseUrl('/error'), { skipLocationChange: true });
}
```

Here's the 3 a.m. case from the post-mortem, run through that handler:

```mermaid
sequenceDiagram
  participant T as Old tab
  participant R as Router
  participant CDN as CDN
  participant H as handleNavigationError
  participant S as sessionStorage
  T->>R: opens a product editor link
  R->>CDN: fetch chunk-H2W8MD5C.js
  CDN-->>R: not found, last night's deploy deleted it
  R->>H: NavigationError with a chunk-load message
  H->>S: already reloaded for this URL?
  alt not yet
    H->>S: remember this URL
    H->>T: location.assign, one full reload
    Note over T: the fresh page loads the new main.js and its chunks
  else already tried once
    H-->>R: RedirectCommand to /error, keeping the URL
  end
```

**src/app/core/navigation/navigation-progress.ts**

A resolver without feedback feels like a dead click. This bar appears only if a navigation takes longer than 150 ms.

```ts
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { filter, map, of, switchMap, timer } from 'rxjs';

@Component({
  selector: 'qc-navigation-progress',
  template: `
    @if (visible()) {
      <div class="nav-progress" role="progressbar" aria-label="Loading page"></div>
    }
  `,
  styles: `
    .nav-progress {
      position: fixed;
      inset: 0 0 auto 0;
      height: 3px;
      background: var(--qc-accent);
      animation: grow 2s ease-out forwards;
      z-index: 1000;
    }
    @keyframes grow {
      from { transform: scaleX(0.05); transform-origin: left; }
      to { transform: scaleX(0.9); transform-origin: left; }
    }
  `,
})
export class NavigationProgress {
  private readonly router = inject(Router);

  protected readonly visible = toSignal(
    this.router.events.pipe(
      filter(
        (e) =>
          e instanceof NavigationStart ||
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError,
      ),
      map((e) => e instanceof NavigationStart),
      switchMap((started) => (started ? timer(150).pipe(map(() => true)) : of(false))),
    ),
    { initialValue: false },
  );
}
```

**src/app/app.html**

```html
<qc-navigation-progress />
<router-outlet />
```

**src/app/admin/dashboard/sales-dashboard.html**

The chart library is 600 kB. Gopal looks at the order table first, so the chart can wait until it's near the screen.

```html
<h1>Today</h1>
<qc-order-summary [totals]="totals()" />

@defer (on viewport; prefetch on idle) {
  <qc-sales-chart [series]="series()" />
} @placeholder {
  <div class="chart-frame" aria-hidden="true"></div>
} @loading (after 200ms; minimum 500ms) {
  <div class="chart-frame chart-frame--loading" role="status">Loading chart…</div>
} @error {
  <div class="chart-frame" role="alert">The chart couldn't load. Refresh the page to try again.</div>
}
```

**src/styles.scss** (view transitions belong in global styles)

```scss
::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 180ms;
  animation-timing-function: ease-out;
}

// Size skeletons like the real thing, so @defer never shifts the layout.
.reviews-skeleton { min-height: 480px; }
.reco-skeleton { min-height: 320px; }
.chart-frame { min-height: 360px; }

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}
```

**angular.json** (excerpt): a budget so the 4.8 MB bundle can never come back quietly

```json
{
  "budgets": [
    { "type": "initial", "maximumWarning": "350kB", "maximumError": "500kB" },
    { "type": "anyComponentStyle", "maximumWarning": "6kB", "maximumError": "10kB" }
  ]
}
```

### The result (illustrative)

| What a visitor downloads | Before | After |
|---|---|---|
| Shopper, home page (raw) | 4.8 MB | \~290 kB |
| Shopper, home page (over the wire) | \~1.1 MB | \~80 kB |
| Shopper, product page, extra | 0 (it was all already there) | \~140 kB, plus reviews when scrolled to |
| Staff, Admin dashboard, extra | 0 | \~210 kB shell, plus \~600 kB chart when scrolled to |
| Admin code downloaded by shoppers | 100% | 0% |
| Product page LCP, mid-range phone on 4G (lab) | 4.9 s | 2.2 s |

### Production guardrails

- [ ] Every route except the landing page uses `loadComponent` or `loadChildren`.
- [ ] An `initial` budget in `angular.json` fails the build if the initial bundle grows past your limit.
- [ ] No file in the Storefront imports anything from `admin/` (enforce with lint rules; see [Chapter 15](#ng-micro-frontends)).
- [ ] Role-gated sections use `canMatch`, and the preloading strategy is opt-in and role-aware. Check the Network tab as a shopper: zero admin chunks.
- [ ] **Every API endpoint enforces authorization on the server.** Guards are UX only. No secrets in the bundle.
- [ ] Guards call `inject()` before any `await`.
- [ ] Every form-heavy route has `canDeactivate` **and** a `beforeunload` listener, and long forms keep a local draft.
- [ ] `canceledNavigationResolution: 'computed'` is set so a blocked Back press leaves history correct.
- [ ] Resolvers only fetch small, critical data; anything slow loads in the component. A navigation progress indicator exists.
- [ ] Routed components read params with `input()` and handle `undefined`; query params are parsed with transforms.
- [ ] `@defer` is used only below the fold, placeholders have real dimensions, and nested blocks use different triggers.
- [ ] `withNavigationErrorHandler` handles chunk-load errors with a single reload, and the host keeps old chunks for a while after deploys ([Chapter 16](#ng-azure-deploy)).
- [ ] Wildcard routes are last, both at the root and in each lazy section.
- [ ] Route titles are set for every page, and view transitions respect `prefers-reduced-motion`.

## War stories

> **Production war story:** *The preloader that undid the guard.* A month after the fix, Yash noticed the product page felt slow on the first visit to the cart, and switched on `PreloadAllModules` to help. It worked. It also made every shopper download all of Admin in the background, about 3 MB, because `canMatch` doesn't stop the preloader. Nobody noticed for two weeks, until a shopper on a capped data plan wrote in to ask why QuickCart's home page "downloads 3 MB after it has finished loading". **Lesson:** preloading is a policy decision. Opt routes in, check roles in the strategy, and add a CI check (a Playwright test that loads the home page as a shopper and asserts no request matches the admin chunk names).

> **Production war story:** *The resolver that froze the click.* The order detail page in Admin used a resolver that fetched the order, its payments, its shipments and its audit history: four API calls, about 2.4 seconds at peak. The old page stayed on screen, nothing moved, and operators clicked again. Each extra click started a new navigation, which cancelled the first and started all four calls again. **Lesson:** a resolver should fetch only what decides whether the page exists. Here, that was the order itself (to 404 a bad ID). Everything else moved into `httpResource` calls in the component, and a navigation progress bar went into the shell.

> **Production war story:** *`NG0203` at 3 a.m.* A well-meant refactor made the role guard check a feature flag first: `await flags.ready()`, *then* `inject(AuthStore)`. In development, the flags were cached, so the promise resolved instantly and everything seemed fine. In production, the first navigation after a cold start threw `NG0203: inject() must be called from an injection context`, and the Admin showed a blank page to the night shift. Chetan's alert fired at 03:12. **Lesson:** in any guard, resolver or `effect`-adjacent async function, do all the `inject()` calls first, then await.

## Interview corner

**Q: What's the difference between `canMatch` and `canActivate`?**
`canMatch` runs during route matching. If it returns `false`, the router treats the route as if it didn't exist and keeps looking, so the lazy chunk is never downloaded and the user typically lands on a not-found page. `canActivate` runs after a route has matched (and its code has loaded) and decides whether the user may enter. Use `canMatch` for "this section doesn't exist for you" and `canActivate` for "sign in first". Neither is security. More in the [Tier 1 bank](#ng-interview-tier1).

**Q: How do you stop a user losing unsaved form changes?**
Three layers. A `canDeactivate` guard that asks the component (via a `hasUnsavedChanges()` method backed by a dirty signal) and shows a confirm dialog. A `beforeunload` listener for refresh, tab close and typed URLs, which the router never sees. And for long forms, a local draft. Mention `canceledNavigationResolution: 'computed'` to keep browser history correct when a Back press is blocked. Follow-ups in the [Tier 2 bank](#ng-interview-tier2).

**Q: Resolver or loading in the component?**
A resolver blocks navigation until data arrives, so the page renders complete and can redirect (for example to a 404) before anything flashes, but the click can feel dead without a progress indicator. Loading in the component with `httpResource` navigates instantly and shows a skeleton. Use resolvers for small, critical, page-deciding data; use resources for everything else.

**Q: You turned on lazy loading, but the initial bundle is still huge. How do you investigate?**
Build with `--stats-json` and inspect it in esbuild's analyser. Look for static imports that cross feature boundaries, barrel files (`index.ts`) that re-export a whole feature, heavy libraries imported in the app shell, and components referenced outside their `@defer` block. Then add a budget so it can't regress. This is a classic [live debugging scenario](#ng-interview-practical).

**Q: Design the routing for an app with a public storefront and an internal admin in the same codebase.**
Lazy everything except the landing page; Admin behind `canMatch` with role checks; route-level providers for Admin-only services; a role-aware, network-aware preloading strategy; `canDeactivate` on editors; server-side authorization on every endpoint; and, as the teams grow, separate deployables or a separate host for Admin. The architecture discussion is in the [Tier 3 bank](#ng-interview-tier3).

## Check your understanding

1. Why must every `inject()` in an async guard come before the first `await`?

<details><summary>Answer</summary>

`inject()` only works in an injection context, which for a guard lasts only for its synchronous start. After an `await`, the call throws `NG0203`, often only in production, where timing differs.

</details>

2. Radhika refreshes the browser with unsaved edits. Which protection fires: `canDeactivate` or `beforeunload`?

<details><summary>Answer</summary>

`beforeunload`. A refresh never reaches the router, so `canDeactivate` doesn't run. That's why editors need both, plus a local draft.

</details>

3. A route's resolver returns an `Observable` that completes without emitting. What does the user see?

<details><summary>Answer</summary>

Nothing. The navigation is cancelled and the old page stays, with no error. Return `null` or a `RedirectCommand` instead of completing empty.

</details>

4. You need a "product not found" page without flashing an empty product layout. Resolver or `httpResource` in the component?

<details><summary>Answer</summary>

A resolver, returning a `RedirectCommand` to the not-found page on a 404. Use resources for data that doesn't decide whether the page exists.

</details>

5. Why is `PreloadAllModules` risky in an app with a role-gated Admin section?

<details><summary>Answer</summary>

It downloads every lazy route, including those behind `canMatch`, so every shopper silently downloads Admin. Use an opt-in strategy that checks roles itself.

</details>

6. Where should the authorization that protects refunds actually live?

<details><summary>Answer</summary>

On the server, on every refunds endpoint. Guards only decide what the browser shows; anyone can call the API directly.

</details>

## Key takeaways

1. **The router decides what's downloaded, who enters and what's kept.** QuickCart got all three wrong at once.
2. **Dynamic `import()` is a split point.** `loadComponent` and `loadChildren` turn routes into chunks; one stray static import undoes it.
3. **`canMatch` hides a section and its code.** A `false` makes the route vanish and the chunk is never fetched.
4. **Guards are UX. The API is security.** Chunks are public, browsers are hackable; authorize every request on the server.
5. **`canDeactivate` plus `beforeunload` plus a draft** is how you never lose a user's work.
6. **Call `inject()` before `await`** in every async guard and resolver.
7. **Resolvers block; resources stream.** Resolve only what decides whether the page exists.
8. **`withComponentInputBinding()` turns URLs into signal inputs.** Missing keys become `undefined`; everything from the URL is a string.
9. **Preload by opting in.** `PreloadAllModules` ignores `canMatch` and ignores your users' data plans.
10. **`@defer` splits a page.** Below the fold only, real-sized placeholders, `prefetch` for snappy interactions, `hydrate` triggers for SSR content.
11. **Finish the experience:** view transitions (stable in v22.3), scroll restoration, titles, and a navigation error handler for stale chunks.

Next: Radhika's next requirement is a 60-field onboarding form for EU sellers, and a price that arrives at the API as the string "1,299.00". On to [Chapter 8: Enterprise forms](#ng-forms).

## Sources

- angular.dev: [Routing overview](https://angular.dev/guide/routing)
- angular.dev: [Control route access with guards](https://angular.dev/guide/routing/route-guards)
- angular.dev: [Customizing route behavior](https://angular.dev/guide/routing/customizing-route-behavior) (preloading, `canceledNavigationResolution`, route reuse)
- angular.dev: [Reading route state](https://angular.dev/guide/routing/read-route-state)
- angular.dev: [Route transition animations](https://angular.dev/guide/routing/route-transition-animations) (view transitions)
- angular.dev: [Deferred loading with @defer](https://angular.dev/guide/templates/defer)
- angular.dev API: [withComponentInputBinding](https://angular.dev/api/router/withComponentInputBinding), [ResolveFn](https://angular.dev/api/router/ResolveFn), [withNavigationErrorHandler](https://angular.dev/api/router/withNavigationErrorHandler), [RouterPreloader](https://angular.dev/api/router/RouterPreloader)
- angular.dev: [Version compatibility](https://angular.dev/reference/versions) and the [Angular update guide](https://angular.dev/update-guide)
- web.dev: [Route preloading strategies in Angular](https://web.dev/articles/route-preloading-in-angular)
- web.dev: [Largest Contentful Paint](https://web.dev/articles/lcp) and [Cumulative Layout Shift](https://web.dev/articles/cls)
- MDN: [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)
- MDN: [Network Information API](https://developer.mozilla.org/en-US/docs/Web/API/Network_Information_API)
- MDN: [Window: beforeunload event](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event)
- MDN: [import() (dynamic import)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import)
- esbuild: [Bundle size analyzer](https://esbuild.github.io/analyze/)
