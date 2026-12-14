---
title: Chapter 9 · Routing and the URL as state
track: React
date: 2026-12-01
summary: PulseBoard's Back button wipes filters, shared links lose them, protected pages flash private numbers and route data loads in waterfalls. Client-side routing, React Router v8 data mode, TanStack Router, loaders, validated search params and route-level code splitting fix all four.
---

## In short

A router is a small state machine, and its state is the **URL**. Get that right and four bugs vanish: filters survive Back and refresh, links can be shared, protected pages check access **before** they render, and route data loads in parallel. This chapter builds PulseBoard's router in **React Router v8 data mode**, rebuilds the same screen in **TanStack Router v1**, and compares both with the Next.js App Router.

## The crisis

**Year 2. PulseBoard has been live for three weeks.** [Chapter 8](#react-server-state) tamed its data fetching, and Anushka Rathore's dashboard is fast now. The support queue keeps growing anyway.

On Aarav's monitor there's a sticky note that says "filters gone", with 31 tally marks under it. It's Monday morning.

**Monday, 10:14.** Anushka's analytics manager sends Aarav Ghosh, PulseBoard's product manager, a screen recording:

> "Drops only, sorted by revenue, searching 'festive'. I open one video. I press Back. Everything resets: all formats, sorted by views, search gone. Fourth time this morning."

**10:31.** Aarav wants Anushka to see the same view, so he copies the address bar and sends it. It says `/videos`. That's the whole URL. Anushka opens it on her phone.

> **Anushka:** "Your link shows me last month's shorts. Which numbers are real?"

By Friday the creator-support channel holds **212 screenshots** of PulseBoard tables, because a screenshot is the only way to share a view.

**Wednesday, 18:05. A creator meetup in Mumbai.** At PulseStream's booth, creators take turns signing in to PulseBoard on a demo laptop. One types `/pay` and autocomplete fills in `/payouts`. For about **700 milliseconds** the screen shows the *previous* creator's payout total, ₹18,42,300, then jumps to the sign-in page. The next creator in the queue films it. By 19:00 the clip is in three creator group chats: "PulseBoard shows other people's earnings??"

**18:40.** Sid (Siddharth Nair, backend engineer #1) checks the API logs.

> **Sid:** "Every call from that laptop after sign-out got a 401. My API never sent one creator's payouts to another. Those numbers came from the browser's own memory."

**Thursday, 11:00.** Tejas Iyengar (senior React developer) opens the deep link `/videos/v_42` on a throttled 4G profile: bundle, *then* "who am I?", *then* the videos chunk, *then* its data, *then* the panel chunk, *then* its data. **2.4 seconds** before a number appears.

**Friday, 10:00. The post-mortem.**

> **Tejas:** "The table's filters live in `useState` inside `VideosPage`. Opening a video unmounts the page and throws them away, so Back mounts a fresh page with defaults. The date range lives in the Redux store from Chapter 7: it survives Back, but not a refresh, a new tab or a shared link."
>
> **Mihir Agarwal (junior React developer):** "The flash is mine. `RequireAuth` renders its children, and then a `useEffect` checks the session and redirects. I copied it from a tutorial. The payouts query was still cached from the previous creator, so it painted first."
>
> **Ira Deshpande (CTO):** "And the waterfall?"
>
> **Tejas:** "Every component fetches *after* it renders. Children wait for parents; lazy chunks download before they can ask for data."
>
> **You:** "It's one habit: we treat the URL as decoration. It's the only state that survives Back, refresh, a new tab and a shared link. So: the view goes in the URL, access is checked before rendering, and each route loads its data in parallel, before it renders."

> **Aha!** Mihir's pattern is in countless tutorials. It just runs in the wrong *phase*. A check inside a component runs after rendering; a check in a loader runs before. Same check, different moment, completely different result.

## How it works in plain English

### 1. What a router really is: a state machine over the URL

**In plain English:** a router turns the address bar into screens, and screens back into the address bar, without reloading the page.

**The everyday analogy:** think of the URL as a **save file for the screen**: load it and you're back where you were, with the same page, tab, filters and selected row. Where the analogy breaks: a game's save file holds everything; a URL should hold only what's worth sharing (section 8). A router does three jobs. It **reads** the URL into "which screens, with which parameters". It **writes** a new URL when a link is clicked, without a full page load. And it **listens** for URL changes from outside (Back, Forward) so it can render again.

```mermaid
flowchart LR
  A["Click a Link"] --> B["Router calls preventDefault<br/>no full page load"]
  B --> C["history.pushState<br/>address bar changes"]
  C --> D["Match the URL against<br/>the route tree"]
  D --> E["Run loaders of the<br/>matched routes in parallel"]
  E --> F["Render matched layouts<br/>and page through Outlet"]
  G["Back or Forward button"] -.->|"popstate event"| D
  H["Typed URL, refresh<br/>or shared link"] -.->|"full load of index.html"| D
```

The fastest way to stop treating routers as magic is to write a terrible one, using `useSyncExternalStore` from [Chapter 5](#react-effects):

```tsx
// toy-router.tsx: for understanding only, never ship this
import { useSyncExternalStore, type MouseEvent, type ReactNode } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange); // Back and Forward
  window.addEventListener("toy:navigate", onChange); // our own pushes
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("toy:navigate", onChange);
  };
}

export const useHref = () => useSyncExternalStore(subscribe, () => location.pathname + location.search);

export function ToyLink({ to, children }: { to: string; children: ReactNode }) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return; // new-tab clicks
    event.preventDefault();
    history.pushState(null, "", to);
    window.dispatchEvent(new Event("toy:navigate")); // pushState never fires popstate
  }
  return <a href={to} onClick={onClick}>{children}</a>;
}
```

Real routers do the same: a **real `<a href>`** (so new tabs and screen readers work), modified clicks left alone, and their own "I pushed" signal.

**A real-life worked example:** Anushka clicks **Videos**. The router cancels the full page load, pushes `/videos`, matches three routes, runs their loaders and renders. She presses Back: `popstate` fires, the router matches `/` and renders again. Neither step asks the server for `index.html`.

> **Boundary check:** a router only controls navigations that start inside the app. A typed URL, a refresh or a link from a chat app always reaches the server first, which is section 2's problem.

> **Try this yourself:** In DevTools on any site, run `history.pushState({}, "", "/nowhere")`. The address bar changes and nothing else happens. Press Back: a `popstate` event fires, but if nobody listens, nothing re-renders. A router is the code that listens.

### 2. The History API, and the server's half of the deal

**In plain English:** the browser lets code change the address bar without loading a page; the server must still answer any app URL with the app.

**The everyday analogy:** bookmarks in a book. `pushState` adds a bookmark; `replaceState` moves the current one. The server's fallback is the librarian's rule: whatever page you ask for, you're handed the whole book.

`history.pushState` adds a history entry (Back returns to the previous one); `history.replaceState` overwrites the current one (Back skips it). Neither fires `popstate`; only moving through history does. The newer **Navigation API** (one `navigate` event for every navigation) now works in all the major engines (Chromium since 102, Firefox since 147, Safari since 26.2; check MDN for older versions you still support), though routers hide the difference.

Now the server's half. When Anushka *refreshes* `/videos/v_42`, the browser asks the **server** for that path. There's no such file, so a plain static host returns 404. You need a fallback rule: "for app paths, serve `index.html`". On Azure Static Web Apps that's `navigationFallback` ([Chapter 16](#react-azure-deploy)).

> **Watch out!** Exclude real assets and `/api/*` from the fallback. Otherwise a missing JavaScript chunk comes back as `index.html` with status 200, and the browser fails to parse HTML as JavaScript with a baffling error.

**A real-life worked example:** Anushka refreshes `/videos/v_42`. Without a fallback, the static host answers 404. With `navigationFallback`, it returns `index.html` with a 200, the app boots, and the router matches `/videos/:videoId`.

> **Boundary check:** the fallback answers 200 for every unknown app path, so "not found" must come from the app (section 12), and search engines see a soft 404.

### 3. Nested routes, layouts and `<Outlet />`

**In plain English:** each part of the URL picks one layer of the screen, and parent layers stay put while their children change.

Most screens are boxes inside boxes:

```text
URL:  /videos/v_42?range=90d&format=drop

RootLayout
  progress bar, route announcer, scroll restoration
`-- CreatorLayout
      side nav; requires a signed-in creator
    `-- VideosPage          matches /videos
          filters + table
        `-- VideoPanel      matches /videos/:videoId
              one video's side panel
```

Each URL segment matches one level, and each parent renders `<Outlet />` where its matched child goes: a picture frame with a hole the router drops the child into. **Layout routes** wrap children (`CreatorLayout` has no path, so it's *pathless*). **Index routes** render at the parent's exact path. **Dynamic segments** like `:videoId` capture part of the URL.

> **Aha!** Nesting alone fixes half of Monday's bug. When `VideoPanel` is a *child* of `VideosPage`, opening a video doesn't unmount the list. The list, its scroll position and its state stay put while the panel slides in beside them.

**A real-life worked example:** at `/videos/v_42`, four levels render. Clicking v_43 changes only `:videoId`, so `VideoPanel` re-renders with a new param while `VideosPage`, its table and its scroll stay exactly as they were.

> **Boundary check:** a parent keeps its state only while it stays matched. Go to `/payouts` and `VideosPage` unmounts, taking its `useState` with it: that's why filters belong in the URL.

**Edge cases and exceptions:**

- **Same route, new param, same component.** v_42 to v_43 doesn't remount `VideoPanel`, so local state (an expanded "Comments" section) carries over to the wrong video. Add `key={videoId}`, or keep that state in the URL.
- **A layout route with no `<Outlet />`** silently renders none of its children. If a nested page "never appears", check the parent first.

### 4. React Router v8: three modes, one library

**In plain English:** one library, three levels of help: just matching URLs, matching plus data loading, or a whole app framework.

**The everyday analogy:** hiring a wedding venue as the bare hall, the hall with catering, or the full package with a planner who also runs the day.

PulseBoard already uses React Router, now at **v8**, with every import from `"react-router"`. It runs in **three modes**, and choosing one is the biggest decision you'll make with it:

| Mode | Set up with | Adds |
|---|---|---|
| **Declarative** | `<BrowserRouter>`, `<Routes>`, `<Route>` | URL matching, `<Link>`, `useParams`, `useSearchParams`, `useNavigate`. Data fetching is your problem |
| **Data** | `createBrowserRouter([...])` + `<RouterProvider>` | Loaders, actions, fetchers, `useNavigation`, route `ErrorBoundary`, `lazy`, `useBlocker`, `<ScrollRestoration>`. You own bundling and hosting |
| **Framework** | A Vite plugin and a `routes.ts` file | Route modules, generated types, automatic code splitting, SSR, SPA mode or pre-rendering, `<Link prefetch>` |

**How to pick.** **Declarative** for URL matching only, or as a stepping stone. **Data** for an existing SPA that wants loaders, pending UI and error boundaries without changing its build or hosting: that's **PulseBoard**, a Vite SPA on Static Web Apps that can switch route by route. **Framework** (the successor to Remix) for a new app that wants server rendering or pre-rendering. React Router's React Server Components support is still marked unstable, which is one reason PulseStream Web goes to Next.js instead ([Chapter 12](#react-server-components)).

> **Legacy vs modern:** React Router v5 had `<Switch>`, `<Redirect>`, `useHistory` and the `withRouter` higher-order component that injected `history` and `match` props. v6 brought `<Routes>` and `useNavigate`, v6.4 the data APIs, and by v7 the packages had merged into `react-router`. `this.props.history.push` means pre-hooks code.

**A real-life worked example:** PulseBoard is a Vite SPA with 40 routes on Static Web Apps. Data mode gives it loaders and error boundaries with no change to build or hosting, and the team moved one route a week.

> **Boundary check:** the data APIs only exist under a data router. `useLoaderData`, `useNavigation` and `useBlocker` throw if the app is still wrapped in `<BrowserRouter>`, so switching to `createBrowserRouter` comes first.

### 5. Loaders and actions: fetch before render, in parallel

**In plain English:** a loader starts a page's data fetches the moment the URL is known, all at once, instead of each component asking after it appears.

**The everyday analogy:** a good waiter takes the whole table's order and the kitchen cooks every dish together. The waterfall is ordering each course only after finishing the last.

Here's the waterfall Tejas recorded. Each component only discovers what it needs *after* it renders:

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as CDN
  participant A as API
  B->>C: main bundle
  C-->>B: 900 ms
  B->>A: GET /api/me from the CreatorLayout effect
  A-->>B: 300 ms, then the layout renders its children
  B->>C: videos chunk, lazy import
  C-->>B: 250 ms, then VideosPage mounts
  B->>A: GET video stats from useQuery
  A-->>B: 400 ms
  B->>C: panel chunk
  C-->>B: 200 ms
  B->>A: GET video v_42
  A-->>B: 350 ms, about 2.4 s in total
```

A **loader** is a function attached to a route. When a navigation starts, the router already knows every route that matches the new URL, so it calls **all their loaders at once**, before rendering any of them, while it downloads lazy route code alongside:

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as CDN
  participant A as API
  B->>C: main bundle with the route config and loaders
  C-->>B: 900 ms
  par code
    B->>C: videos chunk and panel chunk
  and data
    B->>A: GET /api/me, once, shared by every loader
    A-->>B: 300 ms
    B->>A: GET video stats and GET video v_42 together
    A-->>B: 400 ms
  end
  Note over B: numbers on screen at about 1.6 s, and later navigations skip /api/me
```

That's **fetch-then-render**; **fetch-on-render** can't avoid waterfalls, because a component can't ask for data before it exists. A loader can return data for `useLoaderData()`, but PulseBoard already has TanStack Query, and two caches are one too many. So its loaders **warm the Query cache** (the pattern from TkDodo's "React Query meets React Router"), and components read from Query:

```ts
// Shape only — check the React Router v8 docs.
export async function videosLoader({ request }: LoaderFunctionArgs) {
  const filters = readFilters(new URL(request.url).searchParams);
  await queryClient.ensureQueryData(videoStatsQuery(filters)); // cached: instant; not cached: fetch now
  return null;
}
// In VideosPage: useSuspenseQuery(videoStatsQuery(filters)) finds it in the cache and never suspends.
```

**Actions** are the write side. React Router's `<Form method="post">`, or `fetcher.Form` for in-place writes, sends `FormData` to a route's `action`. Afterwards the router **revalidates** the page's loaders:

```ts
// Shape only — check the React Router v8 docs.
export async function pinAction({ request, params }: ActionFunctionArgs) {
  const form = await request.formData();
  await apiPost(`/creator/videos/${params.videoId}/pin`, { pinned: form.get("pinned") === "true" });
  await queryClient.invalidateQueries({ queryKey: ["video-stats"] }); // or revalidation finds stale cache
  return { ok: true };
}
// In the row: fetcher.formData holds the pending submission, so the button can show the new state optimistically.
```

> **Watch out!** Router revalidation and TanStack Query are two caches with two ideas of "fresh". **Invalidate the Query keys in the action** (or use `useMutation` for that write instead). Otherwise the loader re-runs, finds cached data and returns the old numbers.

> **Boundary check:** loaders know only the URL and the session. Data that depends on component state (a chart's zoom) still loads in the component. And loaders hold the old page on screen until they finish, so pending UI becomes your job (section 6).

**Edge cases and exceptions:**

- **An interrupted navigation** (Anushka clicks two links quickly) aborts the first loaders' `request.signal`. Pass it to `fetch`, or the abandoned request still costs Sid's API.
- **`ensureQueryData` returns cached data even when it's stale**, without refetching. Check the TanStack Query docs for its `revalidateIfStale` option if loaders must refresh old entries.

> 🔗 **Deep dive:** invalidation itself is in [Ch 8 · Mutations, invalidation and setQueryData](#react-server-state/h-10-mutations-invalidation-and-setquerydata).

> **Mini-challenge:** The creator layout's loader already checks the session. Why does `videosLoader` check it *again*?

<details><summary>Answer</summary>

Because loaders run **in parallel**, not parent-first. By the time the layout's loader decides "signed out", the child's loader has already started. A parent's check doesn't guard a child's loader, so every protected loader checks for itself. It's cheap: the session lives in the Query cache, and concurrent checks share one `/api/me` request. (Newer React Router versions add route middleware for this; check your version's docs. TanStack Router's `beforeLoad` runs parent-first, so there a parent's check *does* guard its children.)

</details>

### 6. Pending UI, error boundaries and lazy routes

**In plain English:** while the next page loads, show a sign of life; when something fails, fail in a small box, not the whole screen.

**The everyday analogy:** an airport lounge with a departures board. You stay in your seat (the old page) while the board says "boarding" (the progress bar). A cancelled flight closes one gate, not the airport.

**Pending UI.** With loaders, the old page stays up until the new data is ready: no blank flash, but the user needs a sign of life. `useNavigation()` reports `"idle"`, `"loading"` or `"submitting"`, plus `navigation.location` (the destination). PulseBoard shows a thin progress bar (delayed 200 ms in CSS so fast navigations never flicker it) and dims the table with `aria-busy` while filters change. `<NavLink>` adds pending and active states and sets `aria-current="page"`.

**Error boundaries.** Any route can have an `ErrorBoundary`. If its loader, action or render throws, the router renders that boundary *in place of that route*, and the layouts above stay up. Without one, the error bubbles to the nearest ancestor that has one. Inside it, `useRouteError()` returns what was thrown, and `isRouteErrorResponse()` separates deliberate HTTP-style errors from real crashes:

```ts
throw data("Video not found", { status: 404 }); // older code threw json(...) or a Response
throw redirect("/login?next=%2Fpayouts");        // redirects are thrown too
```

**Lazy routes.** A route's `lazy` function downloads its code on first match. The trap is putting the **loader** in the lazy chunk: the router must download the chunk before it can start fetching, and the waterfall is back. PulseBoard keeps loaders eager (they're tiny) and components lazy. Recent versions also accept an object form of `lazy` that loads each property separately; check the docs.

**A real-life worked example (illustrative timings).** On slow 4G, Anushka switches the period to 90 days. From 0 to 200 ms nothing changes; at 200 ms the bar appears and the table dims with `aria-busy`; at 900 ms the new rows paint. On office Wi-Fi the answer arrives in 150 ms and the bar never shows.

> **Boundary check:** a route `ErrorBoundary` catches errors from that route's loader, action and render. It doesn't catch errors in click handlers or in async code inside effects; handle those where they happen.

**Edge cases and exceptions:**

- **An error thrown by the boundary itself** bubbles to the next boundary up. Keep boundaries dull and dependency-free.
- **A chunk error after a deploy** looks like any crash unless you detect it; the production boundary offers Reload instead.

### 7. TanStack Router: types all the way down

**In plain English:** TanStack Router is a router built so the TypeScript compiler knows every route, param and search param.

**The everyday analogy:** a ticket barrier that rejects the wrong ticket before you board, rather than a conductor finding you in the wrong carriage halfway to Mumbai.

**TanStack Router v1** does most of what data mode does (nested routes, loaders, pending and error components, lazy routes) and makes one big bet: **everything about a route is type-checked**, including paths, params, search params, loader data and context.

```tsx
<Link to="/videos/$videoId" params={{ videoId: row.id }} search={{ range: "90d" }}>{row.title}</Link>
// "/vidoes"? Compile error. Missing videoId? Compile error. range: "90days"? Compile error.
```

What matters for PulseBoard:

- **`validateSearch`** turns raw search params into a typed object on every navigation (Zod 4 plugs in as a Standard Schema validator). Components read it with `Route.useSearch()`.
- **Search params are JSON-aware**: `?page=2` arrives as the number `2`, and arrays round-trip.
- **`loaderDeps`** names the search params a loader depends on.
- **`beforeLoad`** runs **parent-first**, before any loader: the natural place for auth. What it returns joins the **context** every child receives.
- **`defaultPreload: "intent"`** loads a route's code and data on hover or focus.

Tejas spiked the videos screen in TanStack Router in two days. The team stayed on React Router (switching meant touching 40 routes) but borrowed its best idea: **validate search params with a schema**.

**A real-life worked example:** during the spike Tejas renamed the sort option `watch` to `watchTime`. The compiler flagged three `Link`s still using the old value. In React Router, those links would have shipped and quietly fallen back to sorting by views.

> **Boundary check:** types protect the links **you** write, not URLs people paste. `validateSearch` still has to parse at runtime, and the generated route tree must be regenerated (the plugin does it) or types lag behind the files.

### 8. The URL as state

**In plain English:** anything that defines what someone is looking at, and should survive Back or sharing, goes in the address bar.

**The everyday analogy:** a recipe card: it holds the instructions to recreate the dish, not the dish. Server data is the dish; it stays in the cache.

The rule: **if two people opening the same link should see the same thing, it belongs in the URL.** So the *applied* dashboard filters from [Chapter 7](#react-context-state)'s Redux store move into the URL too; the draft and undo history stay in the store.

| Belongs in the URL | Doesn't |
|---|---|
| Filters, search text, sort column and direction | Half-typed form input (use a draft) |
| Page number or cursor | Hover state, open dropdowns, tooltips |
| Selected tab or item (`/videos/v_42`) | Secrets, tokens, personal data |
| Date range, chart granularity | Huge state, such as a 200-row selection |
| A modal, *if* it should be linkable | Server data (that's the Query cache) |

> **Watch out!** URLs end up in history, server and CDN logs, analytics and the `Referer` header. Never put personal data or secrets in a query string.

**1. Serialise canonically.** One view, one URL: leave out defaults, fix the key order, sort multi-select values, use short readable keys. `?format=drop,live&range=90d` is shareable; JSON in a URL isn't readable.

**2. Validate on the way in.** A URL is **user input**: hand-edited links, stale bookmarks, crawlers. Parse with a schema and **fall back instead of crashing**: Zod's `.catch()` turns `?page=banana` into page 1.

```mermaid
flowchart LR
  U["URL<br/>?range=90d, format=drop, sort=revenue"] --> P["readFilters<br/>Zod schema with fallbacks"]
  P --> F["Typed Filters object"]
  F --> Q["Query key<br/>video-stats plus filters"]
  Q --> T["Table and charts"]
  T -->|"user changes a filter"| W["setFilters<br/>push or replace"]
  W --> U
```

> **Watch out!** `z.coerce.boolean()` calls `Boolean(value)`, and `Boolean("false")` is `true`. So `?archived=false` would show archived videos. Use `z.enum(["true", "false"])` with a transform, or Zod 4's `z.stringbool()` (check the docs).

**3. Push or replace?** Each URL write decides what Back does:

| Change | Mode | Why |
|---|---|---|
| Open a video, switch tab, next page | **push** | It feels like "going somewhere"; Back should return |
| First character of a new search | **push** | Back returns to the unfiltered list |
| Later keystrokes, slider drags | **replace** | Back shouldn't replay "r", "re", "red" |
| Redirects (`/analytics` to `/videos`) | **replace** | Back must not bounce into the redirect |

**4. Debounce URL writes.** In data mode every search-param change is a navigation that re-runs loaders. Browsers also throttle rapid history updates, and some throw an error past their limit. Debounce typing (about 300 ms) and commit sliders on release.

**5. Beware the echo.** A debounced search box briefly has **two** truths: the input's text and the URL's `q`. When your own write lands 300 ms later, the box mustn't "correct" itself to that older value mid-typing; when the URL changes from *outside* (Back, "Clear filters"), it must follow. The production code remembers what it last wrote: a match is an echo, anything else came from outside.

> **Aha!** `range=28d` means "the last 28 days *when you open it*", so Aarav's Monday link shows different numbers on Thursday. That's right for a bookmark and wrong for "look at this spike". PulseBoard's **Copy link** menu offers both: "this view" (relative) and "this exact data" (absolute `from` and `to` dates).

Libraries such as **nuqs** offer type-safe search-param state with adapters for several routers (check its docs). TanStack Router builds it in.

**A real-life worked example:** Aarav's view becomes `/videos?format=drop&q=festive&range=90d&sort=revenue`. He sends it; Anushka sees exactly his table. Ticking "live" then "drop", or "drop" then "live", both produce `format=drop,live`: one canonical URL, one Query cache entry.

> **Boundary check:** URLs have practical length limits in proxies, CDNs and servers (often a few kilobytes; check yours), and everything in them is a string you must parse. Big selections and anything private stay out.

**Edge cases and exceptions:**

- **Repeated keys.** `?format=drop&format=live` from a hand-built link: `readFilters` uses `params.get`, so only `drop` survives. That's acceptable if canonical links never repeat keys; use `getAll` if outside tools generate them.
- **Spaces and `+`.** `URLSearchParams` encodes a space as `+`; build URLs with it, never by string concatenation, or "festive sale" breaks.

### 9. Protected routes done right

**In plain English:** decide whether someone may see a page before drawing any of it, and let the server make the final call.

**The everyday analogy:** a club checks ID at the door (the loader), not after you've reached the bar (the effect). The bartender still checks before serving (the API).

The Mumbai flash, step by step: Mihir's `RequireAuth` rendered `children` at once; `PayoutsPage` called `useQuery`, and the previous creator's payouts were **still in the in-memory cache** (sign-out cleared the cookie, not the cache), so they painted; *then* the effect ran and redirected. The cure is to **decide before rendering**:

```mermaid
flowchart TB
  N["Navigation to /payouts"] --> L["Loader runs before<br/>any component renders"]
  L --> S["Check the session<br/>cached, or from /api/me"]
  S -->|"signed out"| R["throw redirect to /login<br/>with a safe next path"]
  S -->|"wrong role"| X["throw a 403<br/>route error boundary"]
  S -->|"allowed"| D["Fetch payouts<br/>then render"]
  D --> API["ASP.NET Core API<br/>checks the token again"]
  API -.->|"401 or 403 if not allowed"| X
```

The rules PulseBoard adopted:

- **Check in the loader (or `beforeLoad`), never in an effect.** Nothing renders until the check passes.
- **The server is the real security boundary.** Route guards are UX: they decide what to *show*. Anyone can call your API from DevTools, so it checks the token and role on **every** request. Sid's API did, which is why Mumbai was a cached-data problem, not a breach.
- **Sign-out clears everything:** `queryClient.clear()`, then a **full page load** to `/login`, which drops every in-memory cache, store and closure. On shared devices that's the only sign-out you can trust.
- **Validate `?next=`.** A login page that redirects anywhere is an **open redirect**: a link to your real domain that lands on an attacker's look-alike after sign-in. Allow same-origin paths only, and check again on the server ([Chapter 15](#react-security)).
- **403 or 404?** If merely knowing a resource exists is sensitive (another creator's unreleased Drop), answer 404.

> **Boundary check:** a loader check runs per navigation. A session that expires while a page sits open isn't noticed until the next navigation or API call, so handle a 401 from any query globally: clear and go to sign-in.

**Edge cases and exceptions:**

- **The back-forward cache.** After sign-out, Back can restore the previous page from the browser's memory, numbers and all. Listen for `pageshow` with `event.persisted` and re-check the session; check current browser behaviour for `no-store` pages.
- **Other tabs.** Signing out in one tab leaves another tab's cache full. Broadcast sign-out (a `BroadcastChannel` or `storage` event) and reload them too.

> 🔗 **Deep dive:** the Angular track makes the same point in [Guards are UX; the API is security](#ng-routing/h-guards-are-ux-the-api-is-security).

> **Legacy vs modern:** Class-era guards were higher-order components (`withAuth(Component)`) checking in `componentDidMount`: the same "render, then check" flaw. Angular's router has long run guards (`canActivate`) and resolvers before activation, Vue Router has `beforeEach`, and SvelteKit has `load` functions. "Decide and load in the route, before render" is where every framework ended up.

### 10. Code splitting and preloading on intent

**In plain English:** ship each page's code only when someone goes there, and start fetching it the moment they look likely to.

**The everyday analogy:** a kitchen doesn't prep every dish at opening. When a diner lingers over the dessert menu, the pastry chef warms the oven.

Route-level splitting is the cheapest big win in a dashboard: most users never open half the routes. The cost is that the first visit to a route downloads its chunk. **Preloading on intent** hides it: someone who hovers over or focuses a link usually clicks, and the 100–300 ms in between is often enough to fetch the chunk *and* its data.

| Router | Preload on intent |
|---|---|
| React Router, framework mode | `<Link prefetch="intent">` |
| React Router, data mode | By hand: `onPointerEnter` and `onFocus` call the lazy `import()` and `prefetchQuery` |
| TanStack Router | `defaultPreload: "intent"`, or `preload="intent"` per link |
| Next.js App Router | `<Link>` prefetches automatically in production |

Here's what the hover buys, in time order, using PulseBoard's data-mode version:

```mermaid
sequenceDiagram
  participant U as Creator
  participant L as Videos NavLink
  participant C as CDN
  participant A as API
  participant R as Router
  U->>L: pointer enters or focus lands
  par code
    L->>C: lazy import of the videos chunk
    C-->>L: chunk kept by the module system
  and data
    L->>A: prefetchQuery for video stats
    A-->>L: stats land in the Query cache
  end
  Note over U,L: the 100 to 300 ms before the click is often enough
  U->>R: click
  R->>R: loader finds the stats cached and the chunk loaded
  R-->>U: Videos renders without a wait
```

Preload on intent, not "just in case": on a budget phone, eager preloading steals bandwidth from what's on screen.

**A real-life worked example (illustrative).** The payouts chunk is about 300 KB and most PulseBoard sessions never open it, so splitting saves every one of those users the download. For the rest, a 200 ms hover before the click is usually enough to have chunk and data ready.

> **Boundary check:** touch screens have no hover; `pointerenter` fires a moment before the tap, so the head start is tiny. Preload key routes on focus, or once the first page is idle.

**Edge cases and exceptions:**

- **A long list of links** preloads on every hover as the pointer sweeps across. Preload only navigation links, or wait a short delay before starting.
- **Old tabs after a deploy** preload chunks that no longer exist. The `.catch` in `preloadVideos` keeps that quiet; the real navigation reports it.

> 🔗 **Deep dive:** the Query side is [Ch 8 · Prefetching: on hover and on route](#react-server-state/h-13-prefetching-on-hover-and-on-route).

### 11. Scroll restoration

**In plain English:** Back should return you to the same spot on the page, not the top.

**The everyday analogy:** a ribbon bookmark for every page you've visited, not just one for the book.

In an SPA the browser can't know when your content has rendered, so the router restores scroll. Data mode's `<ScrollRestoration />` saves it per history entry and restores it **after loaders finish**, when the content is there. Pass `preventScrollReset` when filters change or a side panel opens, so the page doesn't jump to the top. TanStack Router has a `scrollRestoration` router option.

**A real-life worked example:** Anushka scrolls to row 140, opens a video on a separate page, and presses Back. The loaders finish, the table renders, and only then does the router scroll to row 140.

> **Boundary check:** by default this restores the window's scroll. A table inside its own scrolling `div`, or a virtualised list that hasn't measured its rows yet, needs its own handling; check your router's docs.

### 12. 404s, redirects and old URLs

**In plain English:** three different "not here" cases need three different answers.

**The everyday analogy:** the post office: a street that doesn't exist (catch-all), a real street with no such house (loader 404), and a family that moved and left a forwarding address (redirect).

A catch-all route (`path: "*"`) handles unknown paths. Unknown *things* (`/videos/v_nope`) match a real route, so the loader throws a 404 and that route's boundary says "video not found" *inside* the layout. Renamed routes get redirect routes that keep the search string. An SPA can't send a real 404 *status* (the server already returned `index.html` with a 200). Fine behind a sign-in, not for SEO-critical pages: another reason PulseStream Web moves to server rendering in [Chapter 12](#react-server-components).

The three cases as one decision:

```mermaid
flowchart TB
  u["A URL arrives"] --> m{"Does it match<br/>a route?"}
  m -->|"no"| cat["Catch-all route, path *<br/>We couldn't find that page"]
  m -->|"a renamed beta path"| red["Redirect route<br/>keeps the search string"]
  red --> same["Same view under the new path<br/>filters intact"]
  m -->|"yes"| ld["The route's loader runs"]
  ld -->|"the thing exists"| ok["Render inside the layout"]
  ld -->|"the API says 404"| nf["Loader throws a 404"]
  nf --> b["That route's ErrorBoundary<br/>video not found, layout stays up"]
```

**A real-life worked example:** a beta bookmark, `/analytics/videos?range=90d`, hits the redirect route and lands on `/videos?range=90d` with the filter intact. `/videos/v_nope` renders "We couldn't find that" inside the panel, with the table still beside it.

> **Boundary check:** redirect routes keep the search string but loaders never see the `#hash`, which isn't sent with the request. Don't hide meaning in fragments you'll need after a redirect.

### 13. Accessibility: when the page changes without a page load

**In plain English:** when the page changes without reloading, tell everyone, including people who can't see the change.

**The everyday analogy:** a train pulls into a station. Sighted passengers read the platform sign; everyone else relies on the announcement.

After a full page load, a screen reader announces the new title. After a client-side navigation it says **nothing**, and focus stays on a link that may no longer exist. Avni Chaturvedi (product designer and accessibility champion) set three rules:

1. **Update the title.** React 19 hoists a `<title>` rendered anywhere into the document head, so each page renders its own.
2. **Move focus to the new `<h1>`** (with `tabIndex={-1}`) when the **path** changes, and never on a filter change.
3. **Announce** the new title in a polite live region.

Next.js's App Router has a built-in route announcer; elsewhere you add one (about 25 lines, below). User testing the Gatsby team published in 2019 supports moving focus to a heading or skip link near the top. Test with real assistive technology ([Chapter 13](#react-a11y-design-system)).

**A real-life worked example:** a screen-reader user opens **Payouts**. The title becomes "Payouts · PulseBoard", focus lands on the "Payouts" heading, and the live region says the title. They change the period filter: the URL changes, but the path doesn't, so focus stays on the filter.

> **Boundary check:** focusing the heading *and* announcing the title can make some screen readers say it twice. Test with NVDA and VoiceOver and keep whichever pair sounds right. More in [Ch 13 · Keyboard support and focus management](#react-a11y-design-system/h-4-keyboard-support-and-focus-management).

## Trade-offs and anti-patterns

| Concept | Why | Use when | Don't use when | Pros | Cons |
|---|---|---|---|---|---|
| **Loaders** | Start every fetch as soon as the URL is known | Data you can derive from the URL | Data only the component knows (chart zoom), optional below-the-fold widgets | No waterfalls, no empty flash; a home for auth, 404s, redirects | Old page lingers, so you design pending UI; two caches with Query |
| **URL as state** | Survives Back, refresh, new tabs, sharing | Anything a teammate should see from your link | Secrets, personal data, huge selections, menus, unsaved input | Shareable, bookmarkable, a URL is a test fixture | Everything is a string: parse, validate, serialise, debounce; length limits |
| **Guards in loaders** | Decide before render | Every route needing a user or role | As the *only* protection | No flash; clean redirect with `next` | Each protected loader repeats the check (cheap when cached) |
| **Lazy routes** | Ship only the code people visit | Big or rare routes: payouts, the Drop editor | Tiny routes, the landing route | Smaller first load | Chunk errors after deploys; first visit pays unless preloaded |

### Choosing a router

| | React Router v8 (data or framework) | TanStack Router v1 | Next.js App Router |
|---|---|---|---|
| **Routes** | Route objects, or `routes.ts` with route modules | File-based (generated tree) or code-based | Folders in `app/` with `page.tsx` and `layout.tsx` |
| **Data** | Loaders and actions; server loaders in framework mode | Loaders, `beforeLoad`, typed context; pairs with TanStack Query | Server Components fetch; Server Functions write |
| **Typed search params** | Strings you validate yourself | Built in with `validateSearch` | Strings you validate yourself |
| **Pending and errors** | `useNavigation`, route `ErrorBoundary` | `pendingComponent`, `errorComponent`, `notFoundComponent` | `loading.tsx`, `error.tsx`, `not-found.tsx` |
| **Preloading** | `<Link prefetch>` (framework); manual in data mode | `preload="intent"` | Automatic in production |
| **Server rendering** | Framework mode (RSC still unstable) | Via TanStack Start (check its stability notes) | Built in, with React Server Components |
| **Best fit** | Existing SPAs; full-stack apps on Vite | Type-heavy dashboards and SPAs | SEO-critical, server-rendered apps |

**PulseBoard** stays on React Router data mode (an SPA behind sign-in); **PulseStream Web** moves to the Next.js App Router in [Chapter 12](#react-server-components). Starting PulseBoard today, TanStack Router would be a serious contender for its search-param typing alone.

### Common mistakes

1. Filters in `useState` on a page that unmounts. Put them in the URL.
2. Auth checks in `useEffect`. Check in loaders or `beforeLoad`.
3. Treating the client guard as security. The API is the boundary.
4. Following `?next=` blindly: an open redirect.
5. Loaders inside lazy chunks: the waterfall returns.
6. Actions without Query invalidation: old numbers after a write.
7. Pushing a history entry per keystroke: Back becomes useless.
8. Trusting search params. `?page=-5` arrives one day; validate with fallbacks.
9. Not clearing caches on sign-out. Shared devices leak the previous user's data.

### How to choose

> **The rule:** If two people opening the same link should see the same thing, put it in the URL and validate it. If a route needs data, load it in the route, before render, in parallel. If a route needs permission, decide in the loader, enforce it in the API and clear everything on sign-out. Then pick the router whose type safety fits your team.

> **Mini-challenge:** Aarav asks for two features: "compare two videos side by side", which creators share with their managers, and "select up to 200 rows for a bulk price change". Where does each selection live?

<details><summary>Answer</summary>

Comparison goes in the URL, `?compare=v_42,v_77`: two short IDs that a manager should see from the link. The bulk selection stays in component or store state: it's huge, unshareable and throwaway, and 200 IDs would make a fragile URL.

</details>

## The production code

PulseBoard's router in React Router v8 **data mode**, with TanStack Query and Zod 4. Components are plain typed functions with named exports. There's no `React.FC`: it adds nothing now that React 18 removed its implicit `children`, and plain functions handle generics better. Router code is **shape only — check the React Router v8 docs** for exact names.

**`src/api/http.ts`**

```ts
import type { z } from "zod";

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function apiGet<T>(path: string, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { credentials: "include", headers: { Accept: "application/json" }, signal });
  if (!response.ok) throw new HttpError(response.status, `GET ${path} failed with ${response.status}`);
  return schema.parse(await response.json());
}
```

**`src/auth/session.ts`**

```ts
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, HttpError } from "../api/http";

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

const userSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  roles: z.array(z.enum(["creator", "manager", "editor"])),
});

export type SessionUser = z.infer<typeof userSchema>;
export type Role = SessionUser["roles"][number];
export type Session = { status: "signed-in"; user: SessionUser } | { status: "signed-out" };

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async ({ signal }): Promise<Session> => {
    try {
      return { status: "signed-in", user: await apiGet("/me", userSchema, signal) };
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) return { status: "signed-out" };
      throw error;
    }
  },
  staleTime: 60_000,
});

/** Shared devices: drop every cache, then a full page load throws away all in-memory state. */
export async function signOut(): Promise<void> {
  await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
  queryClient.clear();
  window.location.assign("/login");
}
```

**`src/auth/guards.ts`**: the protected-route checks.

```ts
// Shape only — check the React Router v8 docs.
import { data, redirect, type LoaderFunctionArgs } from "react-router";
import { queryClient, sessionQuery, type Role, type SessionUser } from "./session";

/** Runs before render. fetchQuery reuses a fresh cached session and dedupes concurrent calls. */
export async function requireUser(request: Request): Promise<SessionUser> {
  const session = await queryClient.fetchQuery(sessionQuery);
  if (session.status === "signed-out") {
    const url = new URL(request.url);
    throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  return session.user;
}

export async function requireRole(request: Request, allowed: readonly Role[]): Promise<SessionUser> {
  const user = await requireUser(request);
  if (!user.roles.some((role) => allowed.includes(role))) {
    throw data("Your role doesn't include payouts. Ask the account owner for access.", { status: 403 });
  }
  return user;
}

export async function creatorLoader({ request }: LoaderFunctionArgs) {
  return { user: await requireUser(request) };
}

/** Same-origin paths only: "https://evil.example" and "//evil.example" both become "/". */
export function safeNextPath(raw: string | null): string {
  if (!raw) return "/";
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
```

**`src/routes/filters.ts`**: the Zod schema for the URL.

```ts
import { z } from "zod";

export const RANGES = ["7d", "28d", "90d", "365d"] as const;
export const FORMATS = ["short", "live", "drop"] as const;

// .default() makes a key optional in links; .catch() turns junk into the default instead of an error.
export const filtersSchema = z.object({
  range: z.enum(RANGES).default("28d").catch("28d"),
  q: z.string().trim().max(80).default("").catch(""),
  format: z.array(z.enum(FORMATS)).default([]).catch([]),
  sort: z.enum(["views", "revenue", "watchTime"]).default("views").catch("views"),
  dir: z.enum(["asc", "desc"]).default("desc").catch("desc"),
  page: z.coerce.number().int().min(1).max(500).default(1).catch(1),
});

export type Filters = z.output<typeof filtersSchema>;
export const DEFAULT_FILTERS: Filters = filtersSchema.parse({});

/** URLSearchParams to typed Filters. Never throws. */
export function readFilters(params: URLSearchParams): Filters {
  const raw = Object.fromEntries(Object.keys(DEFAULT_FILTERS).map((key) => [key, params.get(key) ?? undefined]));
  return filtersSchema.parse({ ...raw, format: raw.format?.split(",").filter(Boolean) });
}

/** Filters to URLSearchParams: defaults omitted, values canonical, unrelated params kept. */
export function writeFilters(filters: Filters, base: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(base);
  for (const key of Object.keys(DEFAULT_FILTERS)) next.delete(key);
  if (filters.range !== DEFAULT_FILTERS.range) next.set("range", filters.range);
  if (filters.q) next.set("q", filters.q);
  if (filters.format.length > 0) next.set("format", [...new Set(filters.format)].sort().join(","));
  if (filters.sort !== DEFAULT_FILTERS.sort) next.set("sort", filters.sort);
  if (filters.dir !== DEFAULT_FILTERS.dir) next.set("dir", filters.dir);
  if (filters.page !== DEFAULT_FILTERS.page) next.set("page", String(filters.page));
  return next;
}
```

**`src/routes/use-filters.ts`**: the URL-synced filter hook.

```ts
// Shape only — check the React Router v8 docs.
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { readFilters, writeFilters, type Filters } from "./filters";

export function useFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<Filters>, history: "push" | "replace" = "push") => {
      // Call once per event: the functional form doesn't queue updates like React's setState.
      setSearchParams(
        (current) => {
          const merged: Filters = { ...readFilters(current), ...patch };
          if (!("page" in patch)) merged.page = 1; // a new view starts at page 1
          return writeFilters(merged, current);
        },
        { replace: history === "replace", preventScrollReset: true },
      );
    },
    [setSearchParams],
  );

  return [filters, setFilters] as const;
}
```

**`src/routes/videos/SearchBox.tsx`**: debounced, and safe from the echo.

```tsx
import { useEffect, useId, useState } from "react";
import { useFilters } from "../use-filters";

export function SearchBox() {
  const [filters, setFilters] = useFilters();
  const inputId = useId();
  const [text, setText] = useState(filters.q);
  const [seenQ, setSeenQ] = useState(filters.q); // last q seen in the URL
  const [writtenQ, setWrittenQ] = useState(filters.q); // last q we wrote ourselves

  // The URL changed. Not our own echo? Then it came from Back, a link or "Clear filters": follow it.
  if (filters.q !== seenQ) {
    setSeenQ(filters.q);
    if (filters.q !== writtenQ) {
      setText(filters.q);
      setWrittenQ(filters.q);
    }
  }

  useEffect(() => {
    const next = text.trim();
    if (next === writtenQ) return;
    const timer = window.setTimeout(() => {
      setWrittenQ(next);
      setFilters({ q: next }, writtenQ === "" ? "push" : "replace"); // first search pushes, refinements replace
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, writtenQ, setFilters]);

  return (
    <div role="search">
      <label htmlFor={inputId}>Search videos</label>
      <input id={inputId} type="search" autoComplete="off" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  );
}
```

**`src/routes/videos/queries.ts`**: queries plus the eager loaders.

> **Mini-challenge:** `SearchBox`'s input has `maxLength={80}`, matching the schema's `.max(80)`. Remove it, and a creator pastes an 85-character video title. What do the table and the search box show 300 ms later?

<details><summary>Answer</summary>

The URL gets the 85-character `q`, but `readFilters` fails `.max(80)` and `.catch("")` turns it into an empty search, so the table shows every video. Worse, if a search such as "festive" was already applied, the box sees the URL's `q` change to `""`, a value it didn't write, and "follows" it: the creator's text vanishes. Keeping input limits and schema limits equal stops valid typing from ever hitting the fallback.

</details>

```ts
// Shape only — check the React Router v8 docs.
import { queryOptions } from "@tanstack/react-query";
import { data, type LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { apiGet, HttpError } from "../../api/http";
import { requireRole, requireUser } from "../../auth/guards";
import { queryClient } from "../../auth/session";
import { FORMATS, readFilters, type Filters } from "../filters";

const videoSchema = z.object({ id: z.string(), title: z.string(), format: z.enum(FORMATS), views: z.number(), revenueMinor: z.number() });
const videoPageSchema = z.object({ rows: z.array(videoSchema), page: z.number(), pageCount: z.number() });

export const videoStatsQuery = (filters: Filters) =>
  queryOptions({
    queryKey: ["video-stats", filters],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ ...filters, format: filters.format.join(","), page: String(filters.page) });
      return apiGet(`/creator/videos?${params}`, videoPageSchema, signal);
    },
  });

export const videoQuery = (videoId: string) =>
  queryOptions({
    queryKey: ["video", videoId],
    queryFn: ({ signal }) => apiGet(`/creator/videos/${encodeURIComponent(videoId)}`, videoSchema, signal),
  });

export async function videosLoader({ request }: LoaderFunctionArgs) {
  await requireUser(request); // loaders run in parallel: each protected loader checks for itself
  await queryClient.ensureQueryData(videoStatsQuery(readFilters(new URL(request.url).searchParams)));
  return null;
}

export async function videoPanelLoader({ request, params }: LoaderFunctionArgs) {
  await requireUser(request);
  const videoId = params.videoId ?? "";
  try {
    await queryClient.ensureQueryData(videoQuery(videoId));
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) throw data("Video not found", { status: 404 });
    throw error;
  }
  return { videoId };
}

export async function payoutsLoader({ request }: LoaderFunctionArgs) {
  await requireRole(request, ["creator", "manager"]); // decided before anything renders
  return null; // then warm the payouts query here, exactly as videosLoader does
}
```

**`src/routes/videos/VideosPage.tsx`** and **`VideoPanel.tsx`**

```tsx
// Shape only — check the React Router v8 docs.
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useLoaderData, useLocation, useNavigation } from "react-router";
import { FORMATS, RANGES, filtersSchema, type Filters } from "../filters";
import { useFilters } from "../use-filters";
import { type videoPanelLoader, videoQuery, videoStatsQuery } from "./queries";
import { SearchBox } from "./SearchBox";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function VideosPage() {
  const [filters, setFilters] = useFilters();
  const { data } = useSuspenseQuery(videoStatsQuery(filters));
  const location = useLocation();
  const navigation = useNavigation();
  const refreshing = navigation.state === "loading" && navigation.location.pathname === location.pathname;
  const toggle = (f: Filters["format"][number]) =>
    setFilters({ format: filters.format.includes(f) ? filters.format.filter((x) => x !== f) : [...filters.format, f] });

  return (
    <div className="videos-layout">
      <section aria-labelledby="videos-title">
        <title>Videos · PulseBoard</title>
        <h1 id="videos-title">Videos</h1>
        <SearchBox />
        <label>
          Period
          <select value={filters.range} onChange={(e) => setFilters({ range: filtersSchema.shape.range.parse(e.target.value) })}>
            {RANGES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Format</legend>
          {FORMATS.map((f) => (
            <label key={f}><input type="checkbox" checked={filters.format.includes(f)} onChange={() => toggle(f)} /> {f}</label>
          ))}
        </fieldset>
        <table aria-busy={refreshing} className={refreshing ? "is-refreshing" : undefined}>
          <thead><tr><th scope="col">Video</th><th scope="col">Views</th><th scope="col">Revenue</th></tr></thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                {/* Keep the filters when opening the panel, and don't jump to the top. */}
                <td><Link to={{ pathname: `/videos/${row.id}`, search: location.search }} preventScrollReset>{row.title}</Link></td>
                <td>{row.views.toLocaleString("en-IN")}</td>
                <td>{inr.format(row.revenueMinor / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <nav aria-label="Pagination">
          <button type="button" disabled={filters.page <= 1} onClick={() => setFilters({ page: filters.page - 1 })}>Previous</button>
          <span>Page {data.page} of {data.pageCount}</span>
          <button type="button" disabled={filters.page >= data.pageCount} onClick={() => setFilters({ page: filters.page + 1 })}>Next</button>
        </nav>
      </section>
      <Outlet />
    </div>
  );
}

export function VideoPanel() {
  const { videoId } = useLoaderData<typeof videoPanelLoader>();
  const { data: video } = useSuspenseQuery(videoQuery(videoId));
  const location = useLocation();
  return (
    <aside aria-labelledby="video-panel-title">
      <h2 id="video-panel-title">{video.title}</h2>
      <p>{video.views.toLocaleString("en-IN")} views · {inr.format(video.revenueMinor / 100)}</p>
      <Link to={{ pathname: "/videos", search: location.search }} preventScrollReset>Close</Link>
    </aside>
  );
}
```

**`src/routes/RouteErrorBoundary.tsx`**

```tsx
// Shape only — check the React Router v8 docs.
import { useEffect, type ReactNode } from "react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

// What browsers say when a dynamic import fails, typically an old tab after a deploy.
const CHUNK_LOAD_ERROR = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

export function RouteErrorBoundary() {
  const error = useRouteError();

  useEffect(() => {
    if (!isRouteErrorResponse(error)) reportError(error); // real crashes go to telemetry (Chapter 16)
  }, [error]);

  if (isRouteErrorResponse(error)) {
    if (error.status === 404) return <ErrorPanel title="We couldn't find that" body="It may have been deleted." />;
    if (error.status === 403) return <ErrorPanel title="You don't have access" body={String(error.data)} />;
  }
  if (error instanceof Error && CHUNK_LOAD_ERROR.test(error.message)) {
    const reload = <button type="button" onClick={() => window.location.reload()}>Reload</button>;
    return <ErrorPanel title="PulseBoard has been updated" body="Reload; your filters are in the URL." action={reload} />;
  }
  return <ErrorPanel title="Something went wrong" body="Try again, or go back to your videos." />;
}

function ErrorPanel({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <section className="error-panel">
      <title>{`${title} · PulseBoard`}</title>
      <h1>{title}</h1>
      <p>{body}</p>
      {action ?? <Link to="/videos">Back to videos</Link>}
    </section>
  );
}
```

**`src/layouts/layouts.tsx`**: root layout, route announcer and creator layout with preload on intent.

```tsx
// Shape only — check the React Router v8 docs.
import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, ScrollRestoration, useLoaderData, useLocation, useNavigation } from "react-router";
import type { creatorLoader } from "../auth/guards";
import { queryClient, signOut } from "../auth/session";
import { DEFAULT_FILTERS } from "../routes/filters";
import { videoStatsQuery } from "../routes/videos/queries";

/** On path changes (not filter changes): focus the new h1 and announce the title. */
function RouteAnnouncer() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (previousPath.current === pathname) return; // first load, and Strict Mode's second run
    previousPath.current = pathname;
    const heading = document.querySelector<HTMLElement>("main h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    setMessage(document.title);
  }, [pathname]);

  return <div className="visually-hidden" aria-live="polite" aria-atomic="true">{message}</div>;
}

export function RootLayout() {
  const navigation = useNavigation();
  return (
    <>
      {/* CSS delays the bar by 200 ms, so fast navigations never flash it. */}
      <div className="route-progress" data-active={navigation.state !== "idle"} aria-hidden="true" />
      <RouteAnnouncer />
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

// import() is cached by the module system and prefetchQuery respects staleTime, so repeats are cheap.
function preloadVideos() {
  void import("../routes/videos/VideosPage").catch(() => undefined); // a real navigation reports errors
  void queryClient.prefetchQuery(videoStatsQuery(DEFAULT_FILTERS));
}

export function CreatorLayout() {
  const { user } = useLoaderData<typeof creatorLoader>();
  const canSeePayouts = user.roles.includes("creator") || user.roles.includes("manager"); // UX only
  return (
    <div className="creator-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <nav aria-label="PulseBoard">
        <NavLink to="/videos" onPointerEnter={preloadVideos} onFocus={preloadVideos}>Videos</NavLink>
        {canSeePayouts && <NavLink to="/payouts">Payouts</NavLink>}
        <button type="button" onClick={() => void signOut()}>Sign out {user.displayName}</button>
      </nav>
      <main id="main">
        <Outlet />
      </main>
    </div>
  );
}
```

Here's the route tree that `router.tsx` builds, with what each level owns:

```mermaid
flowchart TB
  root["RootLayout<br/>ErrorBoundary and HydrateFallback"]
  root --> login["login<br/>lazy component"]
  root --> creator["CreatorLayout<br/>creatorLoader checks the session"]
  root --> nf["path *<br/>catch-all 404"]
  creator --> idx["index<br/>redirects to videos"]
  creator --> vid["videos<br/>eager loader, lazy component, boundary"]
  vid --> panel[":videoId<br/>eager loader, lazy panel, boundary"]
  creator --> pay["payouts<br/>requireRole in the loader"]
  creator --> old["analytics/*<br/>redirect that keeps the search"]
```

**`src/router.tsx`** and **`src/main.tsx`**

```tsx
// Shape only — check the React Router v8 docs.
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, redirect, RouterProvider } from "react-router"; // DOM apps may import RouterProvider from "react-router/dom"
import { creatorLoader } from "./auth/guards";
import { queryClient } from "./auth/session";
import { CreatorLayout, RootLayout } from "./layouts/layouts";
import { RouteErrorBoundary } from "./routes/RouteErrorBoundary";
import { payoutsLoader, videoPanelLoader, videosLoader } from "./routes/videos/queries";

export const router = createBrowserRouter([
  {
    Component: RootLayout,
    ErrorBoundary: RouteErrorBoundary,
    HydrateFallback: () => <p role="status">Loading PulseBoard…</p>, // while the first loaders run
    children: [
      { path: "login", lazy: async () => ({ Component: (await import("./routes/LoginPage")).LoginPage }) },
      {
        Component: CreatorLayout,
        loader: creatorLoader,
        // Filter changes only touch the search string: skip the layout's session check.
        shouldRevalidate: ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) =>
          formMethod !== undefined || currentUrl.pathname !== nextUrl.pathname ? defaultShouldRevalidate : false,
        children: [
          { index: true, loader: () => redirect("/videos") },
          {
            path: "videos",
            loader: videosLoader, // eager loader, lazy component
            lazy: async () => ({ Component: (await import("./routes/videos/VideosPage")).VideosPage }),
            ErrorBoundary: RouteErrorBoundary,
            children: [
              {
                path: ":videoId",
                loader: videoPanelLoader,
                lazy: async () => ({ Component: (await import("./routes/videos/VideosPage")).VideoPanel }),
                ErrorBoundary: RouteErrorBoundary, // a missing video errors inside the panel only
              },
            ],
          },
          {
            path: "payouts",
            loader: payoutsLoader,
            lazy: async () => ({ Component: (await import("./routes/PayoutsPage")).PayoutsPage }),
            ErrorBoundary: RouteErrorBoundary,
          },
          // Beta bookmarks: /analytics/videos?range=90d becomes /videos?range=90d.
          { path: "analytics/*", loader: ({ request }) => redirect(`/videos${new URL(request.url).search}`) },
        ],
      },
      { path: "*", Component: () => <main id="main"><h1>We couldn't find that page</h1></main> },
    ],
  },
]);

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");
createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
```

`LoginPage` links to the BFF's sign-in with `safeNextPath(searchParams.get("next"))`; the BFF validates it again. `PayoutsPage` reads its query like `VideoPanel`.

### The same filters in TanStack Router

Tejas's spike: file-based routes, typed context, `beforeLoad` auth and `validateSearch`. It reuses `filtersSchema`, `sessionQuery` and `videoStatsQuery`, moved to `src/features/` because the plugin treats files under `src/routes/` as routes. `__root.tsx` uses `createRootRouteWithContext<{ queryClient: QueryClient }>()`, so every route's context is typed. Shape only — check the TanStack Router docs for current plugin and option names.

**`vite.config.ts`**

```ts
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The router plugin goes before the React plugin; autoCodeSplitting lazy-loads route components.
export default defineConfig({ plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react()] });
```

**`src/routes/_creator.tsx`**: a pathless layout whose one check guards every child.

```tsx
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { sessionQuery } from "../features/session";

// beforeLoad runs parent-first, before any child loader.
// (login.tsx declares validateSearch with an optional `next`, so this typed redirect compiles.)
export const Route = createFileRoute("/_creator")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.fetchQuery(sessionQuery);
    if (session.status === "signed-out") throw redirect({ to: "/login", search: { next: location.href } });
    return { user: session.user }; // merged into every child's context
  },
  component: () => <main id="main"><Outlet /></main>,
});
```

**`src/routes/_creator/videos.tsx`**

```tsx
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { filtersSchema, type Filters } from "../../features/filters";
import { videoStatsQuery } from "../../features/videos";

export const Route = createFileRoute("/_creator/videos")({
  validateSearch: filtersSchema, // Zod 4 as Standard Schema; older setups use @tanstack/zod-adapter
  loaderDeps: ({ search }) => search, // re-run the loader only when these change
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(videoStatsQuery(deps)),
  pendingMs: 300, // only show a pending component if loading is slower than this
  component: VideosPage,
});

function VideosPage() {
  const filters = Route.useSearch(); // typed Filters, already validated
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(videoStatsQuery(filters));
  const setFilters = (patch: Partial<Filters>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }), replace });

  return (
    <section>
      <h1>Videos</h1>
      <button type="button" onClick={() => setFilters({ sort: "revenue" })}>Sort by revenue</button>
      <Link to="/videos" search={{ range: "90d", format: ["drop"] }}>Drops this quarter</Link>
      <p>{data.rows.length} videos on this page</p>
    </section>
  );
}
```

In `main.tsx`, create the router with `createRouter({ routeTree, context: { queryClient }, defaultPreload: "intent", defaultPreloadStaleTime: 0, scrollRestoration: true })`. Setting `defaultPreloadStaleTime: 0` lets TanStack Query decide freshness. Then register its type with `declare module "@tanstack/react-router" { interface Register { router: typeof router } }` and render `<RouterProvider router={router} />` inside `QueryClientProvider`.

### Production guardrails

- [ ] Shareable view state is in the URL, **validated with fallbacks**, serialised canonically.
- [ ] Detail views are nested routes; the list stays mounted and the search string is kept.
- [ ] **Push** for destinations, **replace** for refinements and redirects; URL writes are debounced.
- [ ] Protected routes decide **before render**; in React Router every protected loader checks for itself.
- [ ] The API enforces authentication and roles on every request.
- [ ] Sign-out clears the Query cache and reloads; per-user query keys include the account ID.
- [ ] `next` and `returnUrl` accept same-origin paths only, on client **and** server.
- [ ] Eager loaders, lazy components, preload on intent; actions invalidate Query keys.
- [ ] Error boundaries per route; deliberate 404s and 403s; chunk errors offer Reload; a catch-all 404.
- [ ] Scroll restoration on; path changes set the title, focus the `<h1>` and announce it.
- [ ] Tests open deep links with search params and press Back ([Chapter 14](#react-testing)).

## War stories

> **Production war story: the login link that sent people elsewhere.** A well-known public pattern: a sign-in page redirects to `?next=` unchecked. Attackers email a link to the *real* domain (passing every "check the address" training) whose `next` points at a look-alike asking for the password "again". PulseBoard's first sign-in flow passed `next` straight to the BFF's `returnUrl`; a security review caught it first. The fix: `safeNextPath` on the client, the same check in the BFF. OWASP's cheat sheet on unvalidated redirects describes exactly this.

> **Production war story: the slider that crashed Safari.** A date-range slider wrote `?from=…&to=…` with `replace` on every `input` event, dozens of times a second. Chrome quietly throttled; some iPads hit the browser's limit on history updates, threw a `SecurityError`, and the error boundary replaced the chart. The fix: local state while dragging, one URL write on release. History writes are an expensive side effect.

> **Production war story: Back after a deploy.** A release deleted the old hashed chunks, so tabs opened earlier hit "Failed to fetch dynamically imported module" on their next lazy route, and the boundary showed a stack trace. Now it detects chunk errors and offers **Reload**, which loses nothing because the filters live in the URL. Old assets are also kept for a while after each deploy ([Chapter 16](#react-azure-deploy)).

## Interview corner

**Q: Filters disappear when the user presses Back. Why, and where should they live?**
Back re-mounts the page, so component state is gone, and a global store doesn't match the history entry. Put filters in search params, validate them with fallbacks, serialise canonically and use replace for refinements. More in [Tier 2](#react-interview-tier2).

**Q: How do you build a protected route without flashing private content?**
Decide before rendering, in a loader or `beforeLoad`, and throw a redirect. In React Router each protected loader checks for itself, because loaders run in parallel. Clear caches on sign-out. And say it: the API is the real boundary, and the guard is UX. More in [Tier 3](#react-interview-tier3).

**Q: How do router loaders and TanStack Query fit together?**
The loader decides *when* to fetch (`ensureQueryData`, early and in parallel); Query decides *how* to cache. Writes invalidate Query keys.

**Q: `push` or `replace`?**
Push when the user "went somewhere"; replace for refinements and redirects. Back should step through decisions, not keystrokes. See [Tier 1](#react-interview-tier1).

**Q: Design routing for a 30-route dashboard with shareable, type-safe filters.**
Nested layouts, eager loaders and lazy components, validated search params, intent preloading, per-section boundaries, API-backed guards and focus management. Practise it in [Live coding and frontend system design](#react-interview-practical).

## Check your understanding

1. Filters live in `useState` in `VideosPage`. Why does Back reset them?

<details><summary>Answer</summary>

Opening a video on a separate route unmounts the page; Back mounts a fresh one with defaults. Put them in the URL.

</details>

2. Why did Mumbai show the previous creator's payouts for 700 ms?

<details><summary>Answer</summary>

The guard checked in an effect, after rendering, and sign-out had cleared the cookie but not the Query cache.

</details>

3. Typing "red" into search: push or replace for each keystroke?

<details><summary>Answer</summary>

Push the first change, replace the refinements, debounced, so Back steps through decisions, not letters.

</details>

4. You move a route's loader into its lazy chunk. What happens to the deep-link timeline?

<details><summary>Answer</summary>

The waterfall returns: the chunk must download before the fetch can start. Keep loaders eager.

</details>

5. Opening v_43 straight after v_42 keeps v_42's expanded comments. Why?

<details><summary>Answer</summary>

Same route, same component, new param: React reuses the instance. Key it by `videoId` or put that state in the URL.

</details>

6. New dashboard, heavy on shareable filters, SPA behind sign-in: which router would you start with?

<details><summary>Answer</summary>

TanStack Router is a strong contender for typed search params; React Router data mode is equally reasonable if the team knows it. Next.js only if you need server rendering.

</details>

## Key takeaways

1. **The URL is state**: the only state that survives Back, refresh, new tabs and sharing.
2. **A URL is user input.** Validate with fallbacks; serialise canonically.
3. **Push for destinations, replace for refinements**; debounce typing.
4. **Nested routes** keep lists mounted while details open.
5. **Loaders fetch before render, in parallel.** Eager loaders, lazy components, intent preloading.
6. **Guards decide before rendering; the API decides for real.** Clear caches on sign-out.
7. **Pick the mode, then the router:** data mode for existing SPAs, TanStack Router for typed search params, Next.js for server rendering.
8. **Make navigation audible:** title, focus, announcement.

## Sources

- React Router docs: Picking a mode; Data mode routing, loaders, actions, pending UI, error boundaries, `lazy`, `useSearchParams`, `useNavigation`, `ScrollRestoration`: https://reactrouter.com/
- TanStack Router docs: Search params, Data loading, External data loading, Authenticated routes, Preloading, Code splitting: https://tanstack.com/router/latest
- TanStack Query docs: `queryOptions`, `ensureQueryData`, `fetchQuery`, `useSuspenseQuery`: https://tanstack.com/query/latest
- Dominik Dorfmeister (TkDodo), "React Query meets React Router": https://tkdodo.eu/blog/react-query-meets-react-router
- Next.js docs: App Router layouts and pages, linking and navigating, loading UI, error handling: https://nextjs.org/docs/app
- react.dev: `useSyncExternalStore`, `lazy`, `<title>`, "You Might Not Need an Effect": https://react.dev/
- MDN: History API, Navigation API, `URLSearchParams`, ARIA live regions: https://developer.mozilla.org/
- Zod docs: `.catch()`, `.default()`, coercion: https://zod.dev/
- nuqs: https://github.com/47ng/nuqs
- OWASP Cheat Sheet Series, Unvalidated Redirects and Forwards: https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
- Marcy Sutton, "What we learned from user testing of accessible client-side routing techniques", Gatsby blog (2019).
- Vite docs, load error handling (`vite:preloadError`): https://vite.dev/guide/build
- Microsoft Learn, Configure Azure Static Web Apps (`navigationFallback`): https://learn.microsoft.com/azure/static-web-apps/configuration
