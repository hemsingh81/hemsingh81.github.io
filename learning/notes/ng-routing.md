---
title: Chapter 7 · Routing, guards and lazy loading
track: Angular
date: 2026-12-01
summary: How QuickCart cut a 4.8 MB bundle with lazy routes, kept shoppers out of Admin with canMatch, saved Divya's edits with canDeactivate, and used resolvers, input binding, preloading, @defer and view transitions to make navigation feel instant.
---

Forty minutes of work, one press of a button, and all of it is gone. There was no error message, because nothing had failed. After this chapter you can decide what happens when somebody leaves a page, who may see one, and what a phone has to download for it. And you'll know what a route guard can't do.

## Learning objectives

After reading this page, you'll be able to:

- Explain the steps of one navigation
- Split an app into smaller downloads with lazy loading
- Choose between `canMatch`, `canActivate` and `canDeactivate`
- Load data with resolvers or inside the component
- Explain why a route guard is not security

## In short

The router is the part of Angular that handles page addresses. It decides three things on every click: **which code to download**, **who may enter** and **what happens to the page you are leaving**. QuickCart got all three wrong at the same time:

- every shopper downloaded the whole Admin app;
- a curious shopper walked into `/admin/refunds`;
- Divya lost 40 minutes of edits because of a mouse button.

This chapter fixes all three with lazy routes, functional guards (`canMatch`, `canActivate`, `canActivateChild`, `canDeactivate`), resolvers, route inputs, smart preloading, `@defer` and view transitions. It shows the complete Angular 22 route setup for the Storefront and Admin.

## Words you need

| Word | Simple meaning |
|---|---|
| Route | A rule that links a URL to a screen |
| Bundle | The JavaScript files the browser downloads |
| Chunk | One separate piece of that code |
| Lazy loading | Download code only when it is needed |
| Preloading | Download code early, in the background |
| Guard | A function that says yes or no to a page change |
| Resolver | Gets data before the page is shown |
| Navigation | Moving from one page to another |
| Redirect | Send the user to a different page |
| Path parameter | A changing part of the URL, such as an ID |
| Query parameter | The part after `?` in a URL |
| Skeleton | Grey shapes shown while content loads |
| Below the fold | Lower on the page, seen only after scrolling |
| SPA | One web page that changes its content without reloading |

## The crisis

Three days, three complaints. At first, they seem to have nothing to do with each other.

### Year 2: one app to rule them all

It is Friday, 09:05. Three printouts are taped to the whiteboard in the small meeting room:

- a chart of the bundle with one huge block in it;
- a screenshot of QuickCart's refunds screen, shared thousands of times;
- Divya's Slack message about a mouse button.

Pooja puts the cap on her marker pen. "It is the same bug, three times," she says. To see why, we go back nine months.

When QuickCart Admin was launched (in [Chapter 5](#ng-signals), with Pankaj's live dashboard), it did not get its own app. It got a folder, `src/app/admin`, inside the Storefront. Amit's reason was sensible at the time: one repository, one build, one deployment, and shared buttons and pipes. The route table looked like this:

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

No guards. No lazy loading. Over the next nine months, Admin gained a data table, a chart library, a text editor with formatting, a PDF invoice generator and a CSV export tool.

### Tuesday, 08:47: the bundle

Pooja runs a Lighthouse test (Google's page speed test) on the product page. It imitates a mid-range Android phone on a slow 4G network. She reads the numbers aloud to nobody in particular.

- `main.js`: **4.8 MB** raw, about **1.1 MB** over the wire.
- Script evaluation: **3.1 seconds** before the page responds to a tap.
- Largest Contentful Paint: **4.9 seconds**.

She opens the bundle analyser (a tool that shows what is in the bundle) and scrolls. "Why," she asks the empty room, "does the headphones page include a PDF invoice generator?"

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

More than **60%** of every shopper's download is code that only QuickCart staff will ever run.

### Wednesday, 10:12: the curious shopper

A shopper who is also a developer opens DevTools. They search `main.js` for "admin" and find the whole route table: `admin/refunds`, `admin/payouts`, `admin/fraud-rules`. They type `/admin/refunds` into the address bar.

The page appears. It shows the Admin sidebar, the column headers of the refunds table, the filters and a large green **Approve refund** button. The table is empty, and a red message says "403" (not allowed).

The shopper posts a screenshot: *"QuickCart's admin panel is just... public?"* By lunch it has been shared thousands of times.

**10:41.** Suresh pulls the API logs: **41** calls to `/api/admin/*` from that session, every one answered with **403 Forbidden**.

**10:44.** Vivek, who owns the APIs: "Every admin endpoint has an authorization policy. Nothing leaked. Not one row."

Meera, the CTO, does not feel better. "Good. Then why does it *look* like we leaked?"

Anjali, the payments lead, is looking at the screenshot. "There is an **Approve refund** button on the internet. People will think they can press it. I will be answering emails about this for a week."

What really leaked: the names of the fraud rules in the sidebar, the internal API paths, and about twelve feature flag names built into the JavaScript. Meera says it like this: "The safe stayed closed. But we printed a map of the building and gave it out at the front door."

### Thursday, 16:05: Divya's Back button

Divya, the product manager for Admin, is preparing 18 Black Friday product pages. She has spent **40 minutes** on one, the noise-cancelling headphones. It has a new title, six bullet points, nine prices for different versions and a long description.

Her mouse has a Back button on its side. As she reaches for her coffee, she touches it by accident.

The router does exactly what it is told. It goes to the product list. The editor component is destroyed, and the form content goes with it. No question. No draft. Nothing.

Her Slack message at **16:06** is short: *"I just lost 40 minutes of work to a mouse button. Please tell me this is fixable."*

### Friday: the post-mortem

You look at the three problems side by side. Pooja writes one line on the whiteboard:

> **"Our router is a corridor with no doors."**

1. **Everyone downloads every room.** Shoppers pay for Admin code in data, battery and waiting time.
2. **Any visitor can walk into any room.** The API stops them from *taking* anything, but they can see everything.
3. **Leaving a room throws away whatever you were holding.**

Meera asks her two questions. First: "What does it cost?"

"Two sprints (two-week work periods) to make the routes lazy," says Pooja. "The guards take one day. The rest is careful work."

"And what happens at 3 a.m.?"

"At 3 a.m., an old browser tab tries to download a chunk that last night's deploy deleted," you say. "We'll handle that too."

That's this chapter.

## How it works in plain English

We follow one visitor from the street to the right room. Then each tool on the way gets its own look.

> [!WARNING]
> A route guard only changes what the user sees. The API must check permission on every request.

### The router as a building

**In plain English:** the router turns a URL into a screen. On the way, it decides which code to download and asks a few questions (may you come in? may you leave?). It gets data if needed, and then builds the page.

Think of your app as an office building. The router is everything that takes a visitor from the street to the right room.

| In the building | In Angular |
|---|---|
| The street address on the envelope | The URL |
| The directory board in the lobby | The route config, `Routes` |
| The receptionist who reads the address and finds the floor | Route **matching** |
| Floors that are not even listed for visitors | `canMatch` |
| The doorkeeper at the entrance of a floor | `canActivate` |
| A guard who checks you at every room on a floor | `canActivateChild` |
| The cloakroom that will not let you leave without your coat | `canDeactivate` |
| The assistant who gets your file before you walk in | A **resolver** |
| Rooms that get furniture only when someone books them | **Lazy loading** |
| A building manager who prepares likely rooms while the lifts are quiet | **Preloading** |
| Furniture brought to one corner of a room only when you walk towards it | `@defer` |
| A coffee machine that exists only on the 9th floor | Route-level `providers` |

The year 2 QuickCart building had one floor, no doors, and every room fully furnished before the front door opened. Let us build a proper one.

But the plans of a real building are locked in the architect's office. An Angular app's "plans", the route table and every chunk, are public files that any visitor can download and read.

"So if the refunds floor isn't on the board, nobody gets in?" Anjali asks.

"Nobody *finds* it," you say. "The doors in this chapter are about politeness and saving data. The safe is on the server."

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

Every navigation goes through the same steps. If you know the order, you can explain most router bugs.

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

1. **Match.** The router searches the route tree, going deep first, and takes the **first** route that fits. While matching, it runs `canMatch` guards. A `false` means "this route does not exist for you; keep looking".
2. **Load.** If the matched route uses `loadComponent` or `loadChildren`, the router downloads that chunk now.
3. **Leave.** The `canDeactivate` guards on the routes you are leaving can say "wait".
4. **Enter.** `canActivateChild` and `canActivate` run from the parent route down to the child.
5. **Get data.** Resolvers run only after every guard has passed.
6. **Draw.** Components are created, and route data is passed to their inputs. With view transitions on, this happens inside the transition (the animation).
7. **Finish.** `NavigationEnd` fires. The page title updates and the scroll position is restored.

**A worked example: Divya opens a product to edit** (timings illustrative, on office Wi-Fi):

| Step | What happens | Time |
|---|---|---|
| Match | `admin` matches; `canMatch: requireRole('staff')` reads the cached session and says yes | 1 ms |
| Load | `admin-routes` is already preloaded; `product-editor` downloads (109 kB over the wire) | 90 ms |
| Leave | The dashboard has no `canDeactivate` | 0 ms |
| Enter | `staffSessionGuard` sees an unexpired staff session | 1 ms |
| Fetch | No resolver: the editor loads its own data | 0 ms |
| Render | Editor created, `productId` bound, skeleton shown | 15 ms |
| Settle | Title becomes "Edit product · QuickCart"; scroll to top | 1 ms |

It takes about a tenth of a second from click to skeleton. The product data arrives later, inside the page.

> **Limits:** there is one navigation at a time. If a new one starts while one is still running, the router cancels the first (it emits `NavigationCancel`), and its later steps never run. But nothing undoes changes that a guard or resolver had already started.

**Special cases:**

- **Double clicks.** A second click on a slow link cancels the first navigation and starts again. Every guard and resolver runs again. See the war story "the resolver that froze the click" below.
- **Clicking a link to the page you are already on.** By default (`onSameUrlNavigation: 'ignore'`), nothing happens: no guards, no resolvers, no reload. Set it to `'reload'` only if you really need a refresh.
- **A guard that redirects** does not continue the current navigation. It cancels it and starts a new one to the new page, which runs its own guards. This is how redirect loops happen (see "Guards" below).

> **Small test:** a route has `canActivate: [authGuard, maintenanceGuard]`. A signed-out user visits during maintenance. `authGuard` redirects to `/login` after 300 ms. `maintenanceGuard` redirects to `/maintenance` after 10 ms. Where does the user end up?

<details><summary>Answer</summary>

`/login`. Both guards start together, but the router decides by the **order in the array**. It waits for `authGuard`, the first in the array, before it accepts the answer of a later guard. `maintenanceGuard` answered first and still loses. If maintenance should win, put it first.

</details>

> **Key idea:** Guards in the same array *start together*. The angular.dev guards guide says the router "does not wait for one guard to finish before starting the next", and that array order decides which result wins. So never write a guard that assumes an earlier guard in the array has already run.

### `provideRouter` and its features

In a standalone app, one function call in `app.config.ts` sets up the whole router. Extra behaviour comes from **features**: small functions that you pass in. Code that you do not use can then be left out of the build.

"My category page opens half-way down," Rohan says. "And there's no error."

"Then a feature is missing in this list," Pooja says. "The router doesn't complain. It just does less."

| Feature | What it does | QuickCart uses it for |
|---|---|---|
| `withComponentInputBinding()` | Binds path params, query params, route data and resolved data to component `input()`s | Product IDs and filters as plain inputs |
| `withPreloading(strategy)` | Downloads lazy chunks in the background after the first navigation | A network-aware custom strategy |
| `withViewTransitions(options?)` | Wraps route changes in the browser's View Transitions API | Smooth animation between pages |
| `withInMemoryScrolling(options)` | Restores scroll on Back, scrolls to top on new pages, follows `#anchors` | Category pages with long lists |
| `withRouterConfig(options)` | Low-level settings such as `canceledNavigationResolution` and `onSameUrlNavigation` | Keeping browser history correct when a guard says no |
| `withNavigationErrorHandler(fn)` | Called when a navigation throws, for example a chunk fails to download | Recovering from stale tabs after a deploy |
| `withHashLocation()` | `/#/path` URLs for hosts that can't rewrite to `index.html` | Not used; [Chapter 16](#ng-azure-deploy) configures the host properly |

**Special cases:**

- **A missing feature gives little help.** Without `withComponentInputBinding()`, route inputs are never set: an `input()` keeps its default, and reading an `input.required()` throws `NG0950`. Without `withInMemoryScrolling()`, there is no error; pages just open half-way down.
- **Features are for the whole app.** You pass them to `provideRouter` once. A lazy section cannot turn on its own scrolling or preloading rules. It can only add routes and providers.

### Route config: order, matching and the wildcard

**The everyday example:** a mail clerk who sorts letters into boxes, from left to right. The clerk puts each letter into the **first** box whose label fits, even if a better box is further to the right.

The wildcard is the "everything else" bag at the end. But the clerk reads the whole label. The router matches one part of the URL at a time, going deep first.

So a parent route can "claim" a URL before its children are even checked.

A route is a normal object. These are the ones you will write most often:

```ts
{ path: 'p/:productId', loadComponent: () => import('./product-page').then((m) => m.ProductPage) }
{ path: '', pathMatch: 'full', redirectTo: 'dashboard' }
{ path: '**', loadComponent: () => import('./not-found-page').then((m) => m.NotFoundPage) }
```

Three rules prevent most surprises:

- **The first match wins.** The router does not look for the *best* match. It takes the first one that fits, going deep first. Put specific routes before general ones.
- **`pathMatch: 'full'` on redirects with an empty path.** Without it, `''` matches the start of every URL, and your redirect runs everywhere.
- **The wildcard `**` goes last.** Nothing after it can ever be reached. Each lazy section can have its own `**` for its own "page not found" screen.

**A worked example: the "new product" page that never appeared.** Rohan adds a create screen to the product routes of Admin:

```ts
{ path: 'products/:productId/edit', loadComponent: /* ProductEditor */ },
{ path: 'products/:productId', loadComponent: /* ProductDetail */ },
{ path: 'products/new', loadComponent: /* ProductCreate */ },   // never reached
```

`/admin/products/new` matches `products/:productId` first, with `productId = 'new'`. The detail page asks the API for a product called "new" and gets a 404 (not found). Moving `products/new` above the parameter route fixes it: specific before general.

> **Limits:** matching only looks at the URL path, part by part, plus what the `canMatch` guards decide. It never looks at query parameters or the `#` part. For example, `/p/101` and `/p/101?color=black` are the same route. And it does not choose the "most specific" route for you. You must set the order.

**Special cases:**

- **Capital letters matter.** Route paths are case-sensitive, so `/Admin/refunds` does not match `admin` and goes to the wildcard. If links in emails use different capitals, add a custom `UrlMatcher` or a redirect to lower case.
- **A wildcard inside a parent with an empty path catches everything.** Say the children of the Storefront shell cannot match `/admin/refunds`. Then the router goes back and tries the next root route. This is how `admin` gets its chance. If you give the shell its own `**` child, that child matches first. Then staff see the Storefront's "not found" page, and nobody can reach Admin. Put section wildcards only inside sections that have a path.

### Lazy loading: from `import()` to a chunk

This is the fix for the 4.8 MB bundle, so it is worth knowing exactly how it works.

**The everyday example:** a restaurant kitchen. An eager kitchen cooks every dish on the menu at opening time, just in case. A lazy kitchen cooks each dish when someone orders it.

But in a lazy kitchen, the first guest who orders a dish must wait for it. Preloading, later in this chapter, is like the chef starting the popular dishes after the busy opening time.

A **static import** is `import { RefundsPage } from './admin/refunds/refunds-page'` at the top of a file. It tells the bundler (the build tool that joins files): "I need this before I can run." So the bundler puts it in the same file as yours.

A **dynamic import** is `import('./admin/refunds/refunds-page')` used inside the code. It tells the bundler: "I may need this later; give me a Promise." The Angular CLI build uses esbuild (a bundler). esbuild treats every dynamic `import()` as a **split point**.

It puts the imported file, plus everything that only that file uses, into a separate **chunk**. The chunk has a name with a code made from its content, such as `chunk-7QK2LZ3D.js`. Code used by several chunks goes into a shared chunk, so it is downloaded once.

`loadComponent` and `loadChildren` are just dynamic imports that the router calls at the right moment:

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

After the change, `ng build` prints two tables. The second one is the important one:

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

> **Limits:** lazy loading does not make your total code smaller. It moves code off the first page. The first visit to a lazy route costs one trip to the server. Nested lazy routes load one after another: `admin-routes`, then `orders-routes`, then whatever those import. Keep nesting small on routes that people open directly.

**Special cases:**

- **Barrel files** (an `index.ts` that exports many files). `import { Money } from '../shared'` through an `index.ts` that also exports a chart component can pull the chart into the first chunk. Import from the file itself, or keep barrels small.
- **Import paths built from variables.** ``import(`./pages/${name}`)`` cannot be analysed well, so the bundler cannot split it cleanly. Write `import()` paths as fixed strings.
- **Code that runs when a file loads.** A lazy file may register something when it loads (a global listener, a polyfill). That code now runs only when the route loads, not at startup. Move setup for the whole app into `app.config.ts`.

> **Watch out!** One static import in the wrong place undoes the split. If a Storefront component does `import { REFUND_STATUSES } from '../admin/refunds/refund-status'`, that file, and everything *it* imports, is in the Storefront chunk again. Put shared things in a shared folder that imports nothing from features. ([Chapter 15](#ng-micro-frontends) makes this rule a lint error with Nx module boundaries.)

> **Small test:** after the split, `main.js` is still 1.4 MB. The analyser shows the chart library inside it. No Storefront file imports the chart. What is the most likely cause?

<details><summary>Answer</summary>

A chain of static imports that leads to the chart without naming it. Usually it is a barrel. The app shell imports something small from `admin/index.ts` (for example a role constant).

The barrel also exports the dashboard, which imports the chart. Follow the import chain in the analyser from `main` to the chart. Then import the constant from its own file, or move it to a shared folder.

</details>

> **Try this yourself:** Run `ng build --stats-json` and load the stats file into esbuild's bundle analyser (esbuild.github.io/analyze). Find the biggest thing in your first bundle. Ask, "Does every visitor need this on the first page?" [Chapter 12](#ng-ssr) adds budgets (size limits) so CI fails when the answer changes.

You may be moving an older app full of `component:` routes. The CLI has a schematic (code conversion tool) that changes them to lazy routes: `ng generate @angular/core:route-lazy-loading`. (Check `ng generate @angular/core:` for the current list of migrations.)

### Route-level providers: a floor with its own facilities

**In plain English:** a route can bring its own services. They exist only for that part of the app, and their code is in the chunk of that part.

A route can declare `providers`. Then the router creates an **environment injector** (the object that holds services) for that route, and the route and all its children use it. (Injectors are explained fully in [Chapter 4](#ng-di).)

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

This gives two good results. `AdminApi` only exists inside Admin, so a Storefront component that tries to inject it gets a clear error. Also, only the admin route file refers to it, so its code is in the admin chunk, not in `main.js`.

**A worked example: the Storefront component that used an Admin service.** Rohan's "recently viewed" widget on the Storefront tries `inject(AdminApi)` to reuse a product search. In development, the page fails at once with an `NG0201` "no provider" error.

That is the design working. Without the route-level provider, the widget would have pulled `AdminApi`, and the Admin code it imports, back into every shopper's download. The fix is a small `CatalogApi` method on the Storefront side.

**Special cases:**

- **Provided twice, two instances.** A service may be `providedIn: 'root'` and also listed in a route's `providers`. Then components under that route get a second, separate instance. Data written in one cannot be seen in the other. This is [Chapter 4's second-cart bug](#ng-di/h-component-providers-vs-viewproviders-where-the-second-cart-came-from) again in a different form.
- **A dialog opened from Admin** by a root-level dialog service is created from the root injector. So it cannot see `AdminApi` unless you pass the route's injector in when you open it.

> **Watch out!** A route's environment injector does not start fresh on each visit. Once created, Angular normally keeps it when you leave and come back. So a service provided there keeps its data for the rest of the session. (You may need the injector to be cleaned up. If so, check the router docs for your version.) Some data should reset on every visit. For that data, provide the service in the *component's* `providers`.

### Guards: one doorman per question

A **guard** is a function that the router calls to ask for permission. In modern Angular, guards are normal functions that can call `inject()`. Each type of guard answers one question:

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

**`canMatch` is the one that fixes the curious shopper problem.** It runs while the router is still deciding which route the URL belongs to. If it returns `false`, the router acts as if the admin route is not in the table.

It moves on and reaches the "not found" page. The admin chunk is never requested. The shopper sees a normal 404 page, not a half-drawn refunds screen.

**`RedirectCommand`** (added in v18) is a redirect with options. A plain `UrlTree` can only say *where* to go. A `RedirectCommand` can also say *how*, with the same options as `router.navigate`:

```ts
// Show the "no access" page but keep the URL the user typed in the address bar
return new RedirectCommand(router.parseUrl('/admin/no-access'), { skipLocationChange: true });
```

**`canDeactivate` is the one that saves Divya.** It receives the component that is being left, so the component can answer "do you have changes that are not saved?". The cleanest way is a small interface plus a `dirty` signal (true when something changed) in the component. The full version is in the production code.

> **Watch out!** `canDeactivate` only covers page changes that **the router sees**: link clicks, `router.navigate` and the browser's Back and Forward buttons. It does **not** run when the user refreshes, closes the tab or types a new URL. For those, the page also needs a `beforeunload` listener. Use both.

There is one more detail about Back. When the user presses Back, the browser changes the URL *first*, and only then does Angular run the guards. If `canDeactivate` says no, the router must repair the browser history.

By default (`'replace'`), it puts the old URL back with `replaceState`. This can leave the history slightly wrong, so the *next* Back press goes to an unexpected page. With `withRouterConfig({ canceledNavigationResolution: 'computed' })`, the router keeps track of the position in history and restores it correctly.

This is Thursday's Back press again, with the guard in place:

```mermaid
sequenceDiagram
  participant Rad as Divya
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

> **Limits:** guards run only when a navigation happens. Suppose Anjali's refunds role is removed while the refunds page is open. Nothing changes on her screen until she navigates. `canActivateChild` checks again on every move inside Admin, but only the API can stop the next request.

**Special cases:**

- **Redirect loops.** Suppose you put `authGuard` on `/login` by mistake. A signed-out user is sent to `/login`, and its guard sends them to `/login` again, and so on. The navigations loop, and the tab looks frozen. Never protect the target page of a redirect with the same condition.
- **A guard that never answers.** Think of an `Observable` that never sends a value, such as a `BehaviorSubject` still waiting for the session. It holds the navigation for ever with no error. Give async guards a `timeout` and a fallback.
- **Slow guards slow every click.** `staffSessionGuard` runs before every Admin page. So it reads the saved session and only calls the server when the session has expired. A network call on every move would add its delay to every navigation.

> **Watch out!** `inject()` only works in an **injection context**. For a guard, that means *before the first `await`*. This code crashes with `NG0203`:
>
> ```ts
> export const badGuard: CanActivateFn = async () => {
>   await somethingAsync();
>   const auth = inject(AuthStore); // NG0203: inject() must be called from an injection context
>   return auth.isSignedIn();
> };
> ```
>
> Call every `inject()` in the first lines of the guard, then `await`.

> **Small test:** A signed-in shopper without the staff role visits `/admin/refunds`. Your admin route has `canMatch: [requireRole('staff')]`, and the app has `{ path: '**', ... }` at the end. What does the shopper see, and does the browser download any admin JavaScript?

<details><summary>Answer</summary>

The guard returns `false`. So the router skips the admin route as if it did not exist and keeps matching. The next route that fits is the wildcard, so the shopper sees the normal "not found" page.

`canMatch` runs *before* `loadChildren`, so the admin chunk is never requested. (But see "Preloading" below: a careless preloading rule can still download it in the background.)

</details>

**A worked example: four visitors try `/admin/refunds`.**

| Visitor | `requireRole('staff')` on `admin` | `requireRole('refunds')` on `refunds` | What they see | Admin code downloaded |
|---|---|---|---|---|
| Signed-out shopper | Redirects to `/login?returnUrl=/admin/refunds` | Never runs | The sign-in page | None |
| Signed-in shopper | `false`: the route doesn't exist | Never runs | The root not-found page | None |
| Pankaj: staff, no refunds role | `true` | `false`: falls through to Admin's wildcard | Admin's not-found page, inside the Admin shell | The Admin shell, not the refunds page |
| Anjali: staff with the refunds role | `true` | `true` | The refunds page | Shell and refunds chunk |

### Guards are UX; the API is security

This is the most important sentence in the chapter, so here it is on its own line:

> **A route guard decides what the user *sees*. Only the server decides what the user can *do*.**

**The everyday example:** an usher in a theatre and the safe in the ticket office. The usher shows you the right door and politely stops you at the staff corridor. But a determined person can walk past the usher.

The money is safe because it is in a locked safe, not because of the usher. Guards are ushers. API authorization (the server checking permission) is the safe.

Why a guard can never give security:

- **The code is public.** Every chunk, including the admin ones, is on a CDN (file delivery network) at a URL that can be guessed. Anyone can download and read it. `canMatch` stops the *browser* from asking for it. It does not make the file secret.
- **The browser belongs to the user.** They can pause in DevTools, change any signal, change any function and call your API directly with `curl`.
- **So:** never put secrets in frontend code (API keys, hidden admin URLs that are "secret because nobody knows them", limits used by fraud rules). Every API endpoint checks permission itself, every time.

The angular.dev guide says it clearly: "Never rely on client-side guards as the sole source of access control." At QuickCart, the guard stops shoppers from walking into Admin. It also keeps the bundle small. What really kept the refunds safe was Vivek's API. It has a permission rule on every admin endpoint. For example, the whole world saw the green **Approve refund** button, and it couldn't move one euro.

[Chapter 9](#ng-http) covers the API side (cookies, CSRF and the BFF). [Managed identity and Key Vault](#services-security) covers where real secrets are kept.

**A worked example: what the curious shopper could and couldn't do.**

| They tried | Guard's part | API's part | Result |
|---|---|---|---|
| Typing `/admin/refunds` (before the fix) | None: no guard | Not involved yet | The empty Admin shell rendered |
| The 41 calls to `/api/admin/*` | Irrelevant: the browser made them | Authorization policy on every endpoint | 41 × 403, no data |
| Reading route names and flag names in `main.js` | None | None | They leaked; nothing could stop it |
| Typing `/admin/refunds` (after the fix) | `canMatch` says no | Not involved | The not-found page, and no Admin code downloaded |

> **Limits:** `canMatch` keeps Admin chunks off shoppers' devices, but the files are still on the CDN. Anyone who knows or guesses a chunk name can download it. So treat everything sent to a browser as public: route names, flag names, error messages and comments too.

**Special cases:**

- **Source maps in production.** A source map (`.map` file) shows the original source code. If you deploy these files, anyone can get the source and comments with one request. Do not deploy them, or upload them only to your error monitoring tool.
- **Feature flag names.** Flags checked in the browser show their names, and names like `fraud-rules-v2-bypass` tell people things. Check sensitive flags on the server and send only the result.

### Getting data in: resolvers vs loading in the component

A page needs data. You can load it in two places. The main difference is **how the wait feels**.

A **resolver** (`ResolveFn<T>`) runs *during* the navigation. The router waits for it. So the old page stays on screen until the data arrives, and then the new page appears complete. For example, a shopper taps on the headphones, and for 600 ms the old list just stands there.

**Loading in the component** with `httpResource` or `resource` ([Chapter 6](#ng-rxjs)) means the router finishes immediately. The new page appears at once with a skeleton, and the data fills it in.

```text
Resolver:  click
           -[ old page stays, nothing seems to happen ]-
           600 ms -> new page, complete

Resource:  click -> new page with skeleton
           ---------------------------------------------
           600 ms -> data fills in
```

Both take 600 ms. They do not *feel* the same. With a resolver and no sign of progress, users think the click did not work and click again. With a resource, they see a reaction at once, but the page may jump if the skeleton has the wrong size.

**The everyday example:** a restaurant. The resolver waiter brings nothing until the whole meal is ready, then brings it all at once. The resource waiter brings bread immediately and then each dish as it is ready.

But the resolver waiter can also come back and say "the kitchen has none of that" before you sit down. That is exactly the 404 case.

| | Resolver | Resource in the component |
|---|---|---|
| First paint of new page | After the data arrives | Immediately, with a skeleton |
| Can redirect before render (404, no access) | Yes, by returning a `RedirectCommand` | Only after rendering, which can flash |
| Title and meta tags ready at render | Yes | Later |
| Partial rendering (header now, reviews later) | No, all or nothing | Yes |
| Needs a global progress indicator | Yes, or the click feels dead | No |
| Re-runs when params change on the same component | Yes, by default | Yes, automatically, because params are signals |
| Testing | A plain function | Tested with the component |

The simple rule at QuickCart:

- **Use a resolver** when the data decides *whether* the page should show. For example, a missing product should become a 404 before anything appears. Also use it when search engines need the title before the page is drawn. Or use it when the data is small and fast.
- **Load in the component** for everything else: lists, dashboards, anything slow, and anything you can show part by part.
- **Never** put slow data that is not essential in a resolver. The product page does not need to wait for reviews.

> **Limits:** a resolver blocks the whole navigation, so its slowest call decides how long the click takes. By default, it runs again only when path or matrix parameters change (`runGuardsAndResolvers: 'paramsChange'`). A change in the query string such as `?sort=price-desc` does not run it again unless you set that option.

**Special cases:**

- **A resolver that finishes without a value** (an `Observable` that sends nothing, such as `EMPTY`) cancels the navigation. The user clicks and nothing happens, with no error. Return `null` or a `RedirectCommand` instead.
- **A resolver that throws an error** becomes a `NavigationError`, which `withNavigationErrorHandler` handles. Catch the cases you understand, such as 404, and pass the others on, as `productResolver` does.

> **Small test:** the product page shows reviews from a resolver that takes 1.8 s at busy times. The product itself takes 200 ms. What do you change, and what do shoppers notice?

<details><summary>Answer</summary>

Keep the product in the resolver (it decides between the page and a 404, and gives the title). Move the reviews into the page with `httpResource` inside a `@defer (on viewport)` block. Clicks now finish in about 200 ms instead of 1.8 s.

The reviews load lower down on the page while the shopper is still looking at the photos.

</details>

> **Old vs new:** Class resolvers that implement `Resolve<T>` still work, but the functional `ResolveFn<T>` is shorter and uses `inject()`. Since v18, a resolver can also return a `RedirectCommand` instead of data. So the "product not found" redirect can be next to the data request.

### Route state as inputs: `withComponentInputBinding()`

The old way to read a route parameter took several steps:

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

The API docs say the router passes in four sources, listed here from weakest to strongest:

1. **Query parameters** (`?sort=price-asc`),
2. **Path and matrix parameters** (`:productId`),
3. **Static route `data`**,
4. **Resolved data**, which is stronger than everything else.

"I gave `sort` a default value, and it's still `undefined`," Rohan says.

"The router writes into that input on every navigation," Pooja says. "No key in the URL means `undefined`. Your default is gone, so put it into the transform."

You need to know three things:

- **Missing means `undefined`.** If there is no matching key, the router sets the input to `undefined`, even if you gave it a default. This stops old values staying after a query parameter is removed. Use an input `transform` if you need a fallback value.
- **Everything from the URL is a string.** `?page=2` arrives as `'2'`. Use a transform to turn it into a number.
- **The same component instance is often reused.** Going from `/p/101` to `/p/102` keeps the same `ProductPage` and only updates `productId`. It is a signal, so everything calculated from it with `computed` or `httpResource` updates too. Code that read the parameter once in the constructor did *not* update, which was a common bug.

**A worked example: what `CategoryPage` receives** for `/c/headphones?sort=cheapest&page=abc`:

| Input | Raw value from the router | After the transform |
|---|---|---|
| `categorySlug` | `'headphones'` | `'headphones'` |
| `sort` | `'cheapest'` (not a valid order) | `'popular'` |
| `page` | `'abc'` | `1` |

A shopper who edits the URL by hand, or follows a broken link in an old email, gets a sensible page instead of an API error.

> **Small test:** a shopper opens `/p/101?productId=999`. `ProductPage` takes `productId` as an input. Which value does it get?

<details><summary>Answer</summary>

`'101'`. Path parameters are stronger than query parameters, so `:productId` from the path wins. If resolved data or static `data` used the same key, that would win over both. Give inputs different names from query parameters to avoid this problem completely.

</details>

> **Key idea:** In v22, `paramsInheritanceStrategy` is `'always'` by default. A child route now sees the parameters of its parents too. So a component under `sellers/:sellerId/products/:productId` can receive both `sellerId` and `productId` as inputs. If a parent and a child both have a parameter with the same name, rename one. Do not depend on which one wins.

### Preloading: guessing the next room

Lazy loading has a cost: the first click into a lazy section waits for a download. **Preloading** hides that wait by downloading chunks *in the background* after the first page has loaded.

"Then we preload everything, and nobody ever waits," Rohan says.

"Sonu has turned on Save-Data in his browser," you say. "He has told us what he wants. Are we listening?"

| Strategy | What it does | Good for |
|---|---|---|
| `NoPreloading` (the default) | Downloads a chunk only when you navigate to it | Very large apps, metered connections |
| `PreloadAllModules` | Downloads every lazy route shortly after the first navigation | Small apps with fast users |
| A custom `PreloadingStrategy` | You decide, route by route | Almost every real app |

**The everyday example:** a waiter who puts bread on the table before you order, because almost everyone wants bread. That is clever, unless the guest cannot eat bread. Preloading guesses what you will need next, and a wrong guess uses up someone's mobile data.

A custom strategy (your own rule) is one method: `preload(route, load)`. Call `load()` to download the code of the route, or return `EMPTY` to skip it.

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

The connection checks use the **Network Information API** (`navigator.connection`). `saveData` is `true` when the user has asked the browser to use less data. `effectiveType` says roughly how fast the connection is (`'slow-2g'`, `'2g'`, `'3g'` or `'4g'`). Not every browser supports it. So treat a missing value as "unknown", not "fast".

**A worked example: what QuickCart's strategy preloads**, two seconds after the first page:

| Visitor | Category, product and cart chunks | Admin chunk |
|---|---|---|
| Raju, signed-in shopper, home Wi-Fi | Yes | No: he lacks `staff` |
| Sonu, shopper with Save-Data on | No | No |
| Pankaj, staff, office network | Yes | Yes |
| A browser without `navigator.connection` | Yes, after the same 2-second delay: the strategy skips only when it knows the connection is slow | Only for staff |

> **Limits:** preloading downloads **and runs** code (a dynamic import runs the file). So it costs CPU and battery as well as data. It is also a guess: every preloaded byte that is never used is wasted on someone's limited data plan. That is why each route must be chosen one by one.

> **Watch out!** The `RouterPreloader` API docs say that routes protected by the old `canLoad` guard are not preloaded. They say nothing like this about `canMatch`. In practice, `PreloadAllModules` does download chunks behind a `canMatch` guard. So as soon as Rohan turned on `PreloadAllModules`, every shopper started to download the admin chunk again, in the background. Do not depend on the guard to stop preloading. Use your own rule that **chooses routes one by one** and checks roles itself. Then check it in the Network tab.

### `@defer`: lazy loading inside a page

Lazy routes split code **between** pages. `@defer` splits code **inside** one page. The product page needs the photos and the Buy button at once. The reviews, recommendations and size guide can wait.

```html
@defer (on viewport) {
  <qc-product-reviews [productId]="product().id" />
} @placeholder {
  <section class="reviews-skeleton" aria-hidden="true"></section>
}
```

The compiler moves `ProductReviews` (and everything that only it uses) into its own chunk. The page shows the **placeholder** (a temporary box). When the placeholder scrolls into view, Angular downloads the chunk and shows the real component instead.

```mermaid
flowchart LR
  PH["@placeholder<br/>shown first"] -->|"trigger fires"| LD["@loading<br/>chunk downloading"]
  LD -->|"success"| MAIN["Main content<br/>rendered"]
  LD -->|"failure"| ER["@error<br/>shown"]
  PF["prefetch trigger"] -.->|"downloads early,<br/>does not render"| LD
```

**The everyday example:** a hotel room where the small fridge is filled only when you open its door. Most guests never open it, so most rooms never pay to fill it. But the guest who does open it must wait a moment.

That is why `prefetch` exists: the fridge is filled quietly when the guest walks towards it. For example, the size guide arrives while Raju's mouse is still on its way to the click.

**Triggers** decide *when* it loads:

| Trigger | Fires when | QuickCart example |
|---|---|---|
| `on idle` (the default) | The browser is idle (`requestIdleCallback`) | Recommendations |
| `on viewport` | The placeholder, or a referenced element, enters the viewport | Reviews further down the page |
| `on interaction` | The user clicks or presses a key on it | "Size guide" panel |
| `on hover` | The pointer hovers it or it gets focus | Mini-cart preview |
| `on immediate` | Right after the page is drawn, without waiting for idle time | A less important widget that you want very soon but not in the main chunk |
| `on timer(2s)` | After a delay | A chat widget |
| `when condition` | A condition becomes true; a **one-time** switch | `when cartOpen()` |

You can combine them. With several `on` triggers, any one of them starts the load. A separate **prefetch** trigger downloads the code early without showing it:

```html
@defer (on interaction(sizeGuideButton); prefetch on hover(sizeGuideButton)) { ... }
```

"And what do I see before the reviews arrive?" Simran asks.

"A grey box," Rohan says.

"How tall? If it's too small, the text jumps away while I'm reading it."

**Sub-blocks** control what the user sees while waiting:

- `@placeholder (minimum 500ms)`: what shows before the trigger. `minimum` keeps it on screen at least that long, so a fast load does not flash.
- `@loading (after 100ms; minimum 1s)`: what shows while the chunk downloads. `after` waits before showing it (so fast loads never show a spinner). `minimum` keeps it long enough so it does not flash.
- `@error`: what shows if the download fails.

Some rules are enforced by the compiler, and some are not:

- **Deferred components must be standalone. You must not use them outside `@defer` blocks in the same file.** You might also use the component elsewhere in the template, or in a `viewChild()` query. Then it loads at the start, and `@defer` saves nothing.
- **A placeholder used as the trigger needs one single root element.** `on viewport`, `on interaction` and `on hover` watch the root of the placeholder.
- **`when` works only one way.** After the block has been drawn, it never goes back to the placeholder, even if the condition becomes false again.
- **Do not defer what is on screen at the first load.** The defer guide warns about components visible on the first screen. Deferring them makes the page jump more (a worse Cumulative Layout Shift). Defer content lower down, and give placeholders the real size.
- **Nested blocks need different triggers.** Two `@defer` blocks, one inside the other, with the same trigger start together and cause requests one after another.

**A worked example: Raju's visit to the headphones page.**

| Moment | Reviews block | Recommendations block | Size guide block |
|---|---|---|---|
| Page renders | Placeholder (480 px tall) | Placeholder | Nothing yet |
| Browser idle, about a second later | Code prefetched, not rendered | Code downloaded and rendered | Nothing |
| He hovers "Size guide" | No change | No change | Code prefetched |
| He clicks "Size guide" | No change | No change | Rendered at once, code already there |
| He scrolls to reviews | Rendered; its `httpResource` now fetches the reviews | No change | No change |

Only the parts that he actually reached cost anything.

> **Limits:** `@defer` delays **code** and drawing, not data that the parent has already loaded. Its `@error` block covers only a failed chunk download. If the deferred component's own HTTP call fails, the component must show that itself, as `ProductReviews` does.

**Special cases:**

- **Placeholders with no height.** An `on viewport` placeholder with no height may count as "in view" at the first draw, so everything loads at once. Give placeholders the size of the real content. This also stops the page from jumping.
- **Keyboard users and `on hover`.** The hover trigger also starts on focus, so keyboard users get the early download too. `on interaction` starts on click and key presses. Do not write your own mouse-only trigger with `when`.

> **Small test:** to make the product page "faster", Rohan puts the product photos at the top of the page inside `@defer (on viewport)`. The Lighthouse score gets worse. Why?

<details><summary>Answer</summary>

The photo area is the Largest Contentful Paint element (the biggest thing drawn first), and it is on screen at the first load. Deferring it adds a chunk download before the biggest image can even start, so LCP gets slower.

If the placeholder is not exactly the same size, the page also jumps. Defer content lower down, never the main image at the top.

</details>

**How `@defer` works with server-side rendering.** On the server, a defer block draws its `@placeholder` (or nothing), and triggers are ignored. They start working in the browser after hydration (when JavaScript connects to the server's HTML).

That is fine for recommendations, but bad for reviews if you want search engines to see them. **Incremental hydration** (on by default in v22) fixes this with `hydrate` triggers. `@defer (hydrate on viewport)` draws the real content on the server.

It only *hydrates* it (connects its JavaScript) when it scrolls into view. [Chapter 12](#ng-ssr) explains this in detail.

> **Key idea:** The viewport trigger accepts an options object with `IntersectionObserver` settings such as `rootMargin`. v22.3 added a `scrollMargin` option. So you can start loading a little before the block appears: `@defer (on viewport({rootMargin: '200px'})) { ... }`. Check the defer guide for the options your version supports.

### View transitions, scrolling, titles and errors

These four small features make a single-page app feel finished.

**View transitions.** The browser's View Transitions API takes a picture of the old page, lets Angular change the page, then animates between the two. `withViewTransitions()` connects the router to it, and it is **stable from v22.3**.

In a browser without this API, the router just updates the page without animation, so it is safe to turn on. You style it with CSS selectors such as `::view-transition-old(root)` and `::view-transition-new(root)`. Put these styles in your global style file, not in component styles, and respect `prefers-reduced-motion` (the user's setting for less animation).

**Scrolling.** By default, a single-page app keeps the scroll position when you move to another page, which feels broken. You click a product at the bottom of a category page and arrive at the bottom of the product page.

`withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })` scrolls new pages to the top, restores the old position on Back, and follows `#fragment` links.

**Titles.** Each route can have a `title` (a string, or a `ResolveFn<string>`). A custom `TitleStrategy` builds the final title in one place: "Noise-cancelling headphones · QuickCart". Screen reader users hear the title after a page change. So this is about accessibility, not decoration ([Chapter 13](#ng-a11y-i18n)).

**Errors.** If a navigation fails (a resolver fails, or a chunk cannot be downloaded), the router sends `NavigationError`. `withNavigationErrorHandler(fn)` handles all of them in one place. The handler runs in an injection context, so it can call `inject()`.

If it returns a `RedirectCommand`, the error becomes a redirect. The most common chunk error in production comes from **old tabs after a deployment**. For example, Pankaj opened Admin at 06:40, and a new version goes live at noon. The tab's `main.js` asks for `chunk-H2W8MD5C.js`, but the new deployment deleted it.

The usual fix is one full reload to the target URL. [Chapter 16](#ng-azure-deploy) covers the hosting side, which keeps old chunks for some time.

> **Limits:** the one-reload rule fixes old tabs. It cannot fix a deployment that is really broken. If the new chunk is missing for everyone, the second failure goes to `/error`, and that is correct: a reload loop would hide the outage. The real fix is to keep old chunks available for some time after each deployment ([Chapter 16](#ng-azure-deploy)).

**Special cases:**

- **The saved marker stays after the problem.** `handleNavigationError` remembers in `sessionStorage` the URL it reloaded for. If the same tab meets a missing chunk for the same URL after a later deployment, it skips the reload and shows the error page. Clearing the marker on the next successful `NavigationEnd` fixes this.
- **Unsaved work and reloads.** A chunk error while leaving the product editor causes a full reload, which `canDeactivate` cannot stop. Here, the `beforeunload` question and the local draft save Divya.

### What changed in the v22 router

- **`paramsInheritanceStrategy` is now `'always'` by default.** Before (`'emptyOnly'`), a child route received the parent's parameters only in a few special cases. Check any code that reads `route.params` and expects only the child's own parameters.
- **`provideRoutes` was removed.** It was left over from the NgModule time. Use `provideRouter` at the root and `loadChildren` for sections. Check the v22 update guide if `ng update` reports it.
- **View transitions are stable** (since v22.3).
- Functional guards and resolvers, `RedirectCommand` and input binding are all mature and recommended. Class-based guards still work, and `mapToCanActivate` and similar functions can wrap old ones while you migrate.

## Modern vs legacy, and the trade-offs

If you inherit an older app, start with the column "Legacy". That's what you'll find when you open it.

### Lazy loading

| | Legacy | Modern |
|---|---|---|
| Syntax | `loadChildren: './admin/admin.module#AdminModule'` (string, long removed), later `() => import(...).then((m) => m.AdminModule)` | `loadComponent` for one component, `loadChildren` returning `Routes` |
| Unit of laziness | An NgModule, with its declarations and providers | A component or a routes file |
| Scoped services | `providers` in the lazy NgModule | `providers` on the route |
| Bundler | webpack | esbuild via the application builder |

- **Why:** shoppers no longer pay for code they will never run. QuickCart's first download went from 4.8 MB to about 290 kB raw.
- **When to use:** every route that isn't the landing page, and every section used by a subset of users.
- **When NOT to use:** the first screen that most users see. A lazy home page only adds one more trip to the server before anything appears.
- **Pros:** smaller first download, faster start, natural borders between features.
- **Cons:** the first visit to a lazy route waits for a download (preloading fixes this), and old tabs can meet missing chunks after a deployment.

### Guards

| | Legacy | Modern |
|---|---|---|
| Shape | `@Injectable` classes implementing `CanActivate`, `CanLoad`, and so on | `CanActivateFn`, `CanMatchFn`, and so on, as plain functions |
| Dependencies | Constructor injection | `inject()` at the top of the function |
| Blocking lazy code | `canLoad` (deprecated) | `canMatch` |
| Redirect | Return a `UrlTree` | `UrlTree` or `RedirectCommand` with navigation options |
| Guard with a setting | A class plus `data` on the route | A function that builds the guard: `requireRole('refunds')` |

- **Why:** functional guards are shorter, easy to combine and easy to test.
- **When to use:** `canMatch` for "this section doesn't exist for you". Use `canActivate` for "sign in first". Use `canActivateChild` for checks on every page in a section. Use `canDeactivate` for unsaved work.
- **When NOT to use:** do not use a guard as security. Do not use it for logic that belongs in the page itself. Showing a "read-only" banner is the job of a component, not a guard.
- **Pros:** clear behaviour for the user, no half-drawn pages, no wasted downloads.
- **Cons:** slow async guards delay every navigation. Guards are easy to get around, which is only fine if the API is protected.

### Data loading

- **Why resolvers:** the page appears complete, and redirects happen before anything is shown.
- **Why resources:** instant navigation, and the page can appear part by part.
- **When NOT to use resolvers:** slow or non-critical data.
- **When NOT to use resources:** data that decides whether the page exists at all.

### Route state

- **Legacy:** `ActivatedRoute.paramMap.subscribe(...)`, plus `ngOnDestroy` cleanup.
- **Modern:** `input()` with `withComponentInputBinding()`.
- **Why:** there are no subscriptions to manage, and parameters become signals that `computed` and `httpResource` can follow.
- **When NOT to use:** components that must not depend on the URL. A reusable `ProductCard` should get inputs from its parent, not from the router. Use input binding only for *routed* components.
- **Cons:** an input can now be set by the router *or* by a parent, which can be confusing. Name inputs clearly, and remember that missing parameters become `undefined`.

### `@defer` vs the old ways

| | How it was done | Trade-off |
|---|---|---|
| Angular before v17 | `ViewContainerRef.createComponent` plus a manual `import()`, or a lazy NgModule just for one widget | A lot of code; easy to get wrong |
| React | `React.lazy()` plus `<Suspense fallback>` | Similar idea; the trigger is "when rendered", so viewport and idle triggers are hand-written |
| Vue | `defineAsyncComponent()` | Similar; Vue 3.5 added lazy hydration strategies |
| Angular now | `@defer` with triggers you declare, prefetch and timed sub-blocks | The compiler splits the code; the triggers are built in |

- **Why:** reduce the cost of a page to what the user sees first.
- **When to use:** heavy UI that is lower on the page or used only after a click: reviews, charts, editors, maps, chat widgets.
- **When NOT to use:** anything on the first screen, or tiny components where the extra request costs more than it saves.
- **Pros:** code is split with no configuration, and loading states are built in.
- **Cons:** extra requests, the page may jump, and search engines cannot see the content unless you use `hydrate` triggers with server-side rendering.

### Preloading and view transitions

- **Preloading:** use your own rule that chooses routes. Avoid `PreloadAllModules` in apps with sections limited by role, or with users on slow networks.
- **View transitions:** turn them on. Browsers without them still work. Keep animations short (150 to 250 ms) and respect the reduced motion setting. Avoid them on pages that change many times a second, such as live dashboards.

> **How to choose:**
>
> - Make every route lazy except the landing page (the first page).
> - Use `canMatch` to hide sections, `canActivate` to require sign-in, and `canDeactivate` wherever users type.
> - Load data in the component by default. Use a resolver only when the data decides whether the page should exist.
> - Receive route parameters as inputs.
> - Preload by choosing routes, never by default.
> - Defer anything lower on the page that costs more than a few kilobytes.
> - And never, ever treat a guard as security.

## The production code

This is QuickCart's routing after the post-mortem. The Storefront and Admin are in one app (until [Chapter 15](#ng-micro-frontends) splits them), with every guard, a resolver, a preloading rule and three `@defer` blocks. It is Angular 22: standalone components, signals, `inject()`, the `host` property and built-in control flow.

Files use the CLI's names from v20 (`product-page.ts`); older projects use `.component.ts`. New v22 apps are zoneless and use OnPush by default. So there is no `provideZonelessChangeDetection()` call and no `changeDetection` setting below.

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

Together, the two route files form this tree. Each guard is on the branch it protects:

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

    // Keep a local draft while the form is dirty: the last line of defence for Divya.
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

`Recommendations` and `SizeGuide` follow the same pattern: a standalone component with a signal input and its own `httpResource`.

**src/app/storefront/category/category-page.ts**

This page loads its data in the component and does not use a resolver. It reads its filters straight from the query string.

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

This is the 3 a.m. case from the post-mortem, handled by that code:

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

A resolver with no sign of progress feels like a click that did nothing. This bar appears only if a navigation takes longer than 150 ms.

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

The chart library is 600 kB. Pankaj looks at the order table first, so the chart can wait until it is near the screen.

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

"I have five minutes," Meera says. "What do I check myself?"

"Open the shop as a shopper, with the Network tab," Pooja says. "Count the admin chunks. The right number is zero."

- [ ] Every route except the landing page uses `loadComponent` or `loadChildren`.
- [ ] An `initial` budget in `angular.json` fails the build if the first bundle grows past your limit.
- [ ] No file in the Storefront imports anything from `admin/` (enforce this with lint rules; see [Chapter 15](#ng-micro-frontends)).
- [ ] Sections limited by role use `canMatch`. The preloading rule only loads chosen routes and checks roles. Check the Network tab as a shopper: zero admin chunks.
- [ ] **Every API endpoint checks permission on the server.** Guards are only for user experience. No secrets in the bundle.
- [ ] Guards call `inject()` before any `await`.
- [ ] Every route with a big form has `canDeactivate` **and** a `beforeunload` listener, and long forms keep a local draft.
- [ ] `canceledNavigationResolution: 'computed'` is set, so a blocked Back press leaves the history correct.
- [ ] Resolvers only load small, essential data. Anything slow loads in the component. There is a navigation progress bar.
- [ ] Routed components read parameters with `input()` and handle `undefined`. Query parameters are converted with transforms.
- [ ] `@defer` is used only for content lower down, placeholders have real sizes, and nested blocks use different triggers.
- [ ] `withNavigationErrorHandler` handles chunk load errors with one reload, and the host keeps old chunks for some time after a deployment ([Chapter 16](#ng-azure-deploy)).
- [ ] Wildcard routes are last, both at the root and in each lazy section.
- [ ] Every page has a route title, and view transitions respect `prefers-reduced-motion`.

## War stories

In the first story, the page really did get faster. That's why nobody looked any closer.

> [!CAUTION]
> `canMatch` doesn't stop the preloader. Preloading everything can download sections the user can't open.

> **Production war story:** *The preloader that undid the guard.* A month after the fix, Rohan saw a problem. The first visit to the cart from the product page felt slow. He turned on `PreloadAllModules` to help. It worked. It also made every shopper download all of Admin in the background, about 3 MB. This is because `canMatch` does not stop the preloader. Nobody noticed for two weeks. Then a shopper with a limited data plan wrote to ask a question. Why does QuickCart's home page "download 3 MB after it has finished loading"? **Lesson:** preloading is a decision you must make on purpose. Choose routes one by one, check roles in the rule, and add a CI check. For example, a Playwright test loads the home page as a shopper. It checks that no request matches the names of admin chunks.

> **Production war story:** *The resolver that froze the click.* The order detail page in Admin used a resolver. It loaded the order, its payments, its shipments and its audit history. That was four API calls, about 2.4 seconds at busy times. The old page stayed on screen, nothing moved, and staff clicked again. Each extra click started a new navigation. That cancelled the first one and started all four calls again. **Lesson:** a resolver should load only what decides whether the page exists. Here, that was the order itself (to show 404 for a bad ID). Everything else moved into `httpResource` calls in the component. The team also added a navigation progress bar to the app shell.

> **Production war story:** *`NG0203` at 3 a.m.* A developer changed the role guard to check a feature flag first: `await flags.ready()`, *then* `inject(AuthStore)`. In development, the flags were already saved, so the promise finished instantly and all seemed fine. In production, the first navigation after a fresh start threw `NG0203: inject() must be called from an injection context`. The night team saw an empty Admin page. Suresh's alert fired at 03:12. **Lesson:** in any guard, resolver or async function near an `effect`, make all the `inject()` calls first, then `await`.

## Interview corner

There's one sentence that you should say before anybody asks for it: a guard isn't security.

**Q: What's the difference between `canMatch` and `canActivate`?**
`canMatch` runs while the router is matching routes. If it returns `false`, the router treats the route as if it did not exist and keeps looking. So the lazy chunk is never downloaded, and the user usually sees a "not found" page. `canActivate` runs after a route has matched (and its code has loaded) and decides whether the user may enter. Use `canMatch` for "this section does not exist for you" and `canActivate` for "sign in first". Neither one is security. More in the [Tier 1 bank](#ng-interview-tier1).

**Q: How do you stop a user from losing form changes that are not saved?**
Use three layers. First, a `canDeactivate` guard that asks the component (with a `hasUnsavedChanges()` method that uses a dirty signal) and shows a confirm dialog. Second, a `beforeunload` listener for refresh, tab close and typed URLs, which the router never sees. Third, for long forms, a local draft. Also mention `canceledNavigationResolution: 'computed'`, which keeps the browser history correct when a Back press is blocked. More questions in the [Tier 2 bank](#ng-interview-tier2).

**Q: Resolver or loading in the component?**
A resolver blocks navigation until the data arrives. So the page appears complete and can redirect (for example to a 404) before anything is shown. But the click can feel dead without a progress bar. Loading in the component with `httpResource` changes page instantly and shows a skeleton. Use resolvers for small, essential data that decides the page. Use resources for everything else.

**Q: You turned on lazy loading, but the initial bundle is still huge. How do you investigate?**
Build with `--stats-json` and look at the result in esbuild's analyser. Look for static imports that cross from one feature to another. Look for barrel files (`index.ts`) that export a whole feature. Look for heavy libraries imported in the app shell. Also look for components used outside their `@defer` block. Then add a budget so the problem cannot come back. This is a common [live debugging scenario](#ng-interview-practical).

**Q: Design the routing for an app with a public shop and an internal admin area in the same codebase.**
- Make everything lazy except the landing page.
- Put Admin behind `canMatch` with role checks.
- Use route-level providers for services that only Admin needs.
- Use a preloading rule that checks the role and the network.
- Use `canDeactivate` on editors.
- Check permission on the server at every endpoint.
- As the teams grow, deploy Admin separately or on a separate host.

The architecture discussion is in the [Tier 3 bank](#ng-interview-tier3).

## Check your understanding

1. Why must every `inject()` in an async guard come before the first `await`?

<details><summary>Answer</summary>

`inject()` only works in an injection context. For a guard, that lasts only for its first synchronous part (before any waiting). After an `await`, the call throws `NG0203`, often only in production, where the timing is different.

</details>

2. Divya refreshes the browser with unsaved edits. Which protection fires: `canDeactivate` or `beforeunload`?

<details><summary>Answer</summary>

`beforeunload`. A refresh never reaches the router, so `canDeactivate` does not run. That is why editors need both, plus a local draft.

</details>

3. A route's resolver returns an `Observable` that finishes without sending a value. What does the user see?

<details><summary>Answer</summary>

Nothing. The navigation is cancelled and the old page stays, with no error. Return `null` or a `RedirectCommand` instead of finishing with nothing.

</details>

4. You need a "product not found" page without first showing an empty product page. Resolver or `httpResource` in the component?

<details><summary>Answer</summary>

A resolver, returning a `RedirectCommand` to the not-found page on a 404. Use resources for data that doesn't decide whether the page exists.

</details>

5. Why is `PreloadAllModules` risky in an app with a role-gated Admin section?

<details><summary>Answer</summary>

It downloads every lazy route, including those behind `canMatch`. So every shopper silently downloads Admin. Use a rule that chooses routes and checks roles itself.

</details>

6. Where should the permission check that protects refunds actually be?

<details><summary>Answer</summary>

On the server, on every refunds endpoint. Guards only decide what the browser shows. Anyone can call the API directly.

</details>

## Key takeaways

1. **The router decides what is downloaded, who enters and what is kept.** QuickCart got all three wrong at once.
2. **A dynamic `import()` is a split point.** `loadComponent` and `loadChildren` turn routes into chunks. One static import in the wrong place undoes it.
3. **`canMatch` hides a section and its code.** A `false` makes the route disappear, and the chunk is never downloaded.
4. **Guards are for user experience. The API is security.** Chunks are public and browsers can be changed. Check permission on the server for every request.
5. **`canDeactivate` plus `beforeunload` plus a draft** is how you never lose a user's work.
6. **Call `inject()` before `await`** in every async guard and resolver.
7. **Resolvers block; resources fill in the page.** Resolve only what decides whether the page exists.
8. **`withComponentInputBinding()` turns URLs into signal inputs.** Missing keys become `undefined`, and everything from the URL is a string.
9. **Preload by choosing routes.** `PreloadAllModules` ignores `canMatch` and ignores your users' data plans.
10. **`@defer` splits a page.** Use it only lower down, with placeholders of real size, `prefetch` for fast reaction to clicks, and `hydrate` triggers for server-rendered content.
11. **Finish the experience:** view transitions (stable in v22.3), scroll restoration, titles, and an error handler for missing old chunks.

Next: Divya's next request is a form with 60 fields for new EU sellers, and a price that reaches the API as the string "1,299.00". Go to [Chapter 8: Enterprise forms](#ng-forms).

## Next steps

- [Chapter 8 · Enterprise forms: reactive forms and Signal Forms](#ng-forms)
- [Chapter 12 · SSR, hydration and Core Web Vitals](#ng-ssr)
- [Chapter 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends)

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
