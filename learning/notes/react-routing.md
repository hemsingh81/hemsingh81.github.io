---
title: Chapter 9 · Routing and the URL as state
track: React
date: 2026-12-01
summary: PulseBoard's Back button wipes filters, shared links lose them, protected pages flash private numbers and route data loads in waterfalls. Client-side routing, React Router v8 data mode, TanStack Router, loaders, validated search params and route-level code splitting fix all four.
---

A sticky note hangs on Mohan's screen. It says "filters gone", and under it are 31 small marks. After this chapter, you can build pages that survive the Back button, a refresh and a shared link. You can also decide who may see a page before anybody sees it.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a router connects the address bar to screens.
- Keep filters and other view choices in the URL.
- Load page data early and in parallel with loaders.
- Protect private pages before they are drawn.
- Choose between React Router, TanStack Router and Next.js.

## In short

A router is the code that turns web addresses into screens. It is a small state machine, and its state is the **URL** (the web address). Get that right and four bugs go away:

- filters stay after Back and refresh;
- links can be shared;
- protected pages check access **before** they are drawn;
- page data loads in parallel (at the same time).

We build PulseBoard's router in **React Router v8 data mode**, and the same screen again in **TanStack Router v1**. Then we compare both with the Next.js App Router.

## Words you need

| Word | Simple meaning |
|---|---|
| Route | A rule that links a URL to a screen |
| URL | The web address in the address bar |
| Search params | The part of the URL after `?` |
| Path param | A changing part of the path, such as `:videoId` |
| Nested route | A route shown inside another route |
| Layout | The shared frame around pages |
| Loader | A function that fetches data before the page is drawn |
| Action | A function that handles a write, such as saving a form |
| Lazy loading | Download code only when it is needed |
| Guard | A check that decides who may see a page |
| Redirect | Send the user to a different URL |
| Deep link | A link straight to one inner page |
| Validate | Check that a value is correct before using it |

## The crisis

**Year 2. PulseBoard has been live for three weeks.** [Chapter 8](#react-server-state) fixed its data fetching, and Priya's dashboard is fast now. But support requests still keep growing.

On Mohan's screen there is a sticky note that says "filters gone", with 31 marks under it. It is Monday morning.

**Monday, 10:14.** Priya's analytics manager sends a screen recording to Mohan, PulseBoard's product manager:

> "Drops only, sorted by revenue, searching 'festive'. I open one video. I press Back. Everything resets: all formats, sorted by views, search gone. Fourth time this morning."

**10:31.** Mohan wants Priya to see the same view, so he copies the address bar and sends it. It says `/videos`. That's the whole URL. Priya opens it on her phone.

> **Priya:** "Your link shows me last month's shorts. Which numbers are real?"

By Friday, the creator support channel holds **140 screenshots** of PulseBoard tables. A screenshot is the only way to share what you see.

**Wednesday, 18:05. A creator meeting in Mumbai.** At PulseStream's stand, creators take turns signing in to PulseBoard on a demo laptop. One types `/pay` and the browser completes it to `/payouts`.

For about **700 milliseconds** the screen shows the *previous* creator's payout total, ₹18,42,300. Then it jumps to the sign-in page. The next creator in line films it.

By 19:00 the video is in three creator group chats: "PulseBoard shows other people's earnings??"

**18:40.** Amit (backend engineer #1) checks the API logs.

> **Amit:** "Every call from that laptop after sign-out got a 401. My API never sent one creator's payouts to another. Those numbers came from the browser's own memory."

**Thursday, 11:00.** Karan (senior React developer) opens a deep link, `/videos/v_42`, on a slowed 4G connection. The steps happen one after another:

1. the main code file (bundle);
2. "who am I?";
3. the videos code piece (chunk);
4. its data;
5. the panel chunk;
6. its data.

It takes **2.4 seconds** before a number appears.

**Friday, 10:00. The review after the incident.**

> **Karan:** "The table's filters are in `useState` inside `VideosPage`. Opening a video removes that page and throws them away. So Back creates a new page with default values. The date range is in the Redux store from Chapter 7. It survives Back, but not a refresh, a new tab or a shared link."
>
> **Rohan (junior React developer):** "The flash is mine. `RequireAuth` renders its children, and then a `useEffect` checks the session and redirects. I copied it from a tutorial. The payouts query was still cached from the previous creator, so it painted first."
>
> **Meera (CTO):** "And the waterfall?"
>
> **Karan:** "Every component fetches *after* it renders. Children wait for parents. Lazy chunks must download before they can ask for data."
>
> **You:** "It is one habit: we treat the URL as decoration. It is the only state that survives Back, refresh, a new tab and a shared link. So: the view goes in the URL. Access is checked before rendering. Each route loads its data in parallel, before it renders."

> **Aha!** Many tutorials contain Rohan's pattern. It just runs at the wrong *time*. A check inside a component runs after drawing. A check in a loader runs before. It is the same check at a different moment, with a completely different result.

## How it works in plain English

Read this part with two questions in mind. What does the address know? And when does the app look at it?

> [!IMPORTANT]
> Users can change a URL by hand. Check every value from it and use a safe default.

### 1. What a router really is: a state machine over the URL

**In plain English:** a router turns the address bar into screens, and screens back into the address bar, without reloading the page.

**The everyday analogy:** think of the URL as a **saved game for the screen**. Load it and you are back where you were: same page, tab, filters and selected row. But a saved game holds everything. A URL should only hold what is worth sharing (section 8).

A router does three jobs:

1. It **reads** the URL: which screens, with which values.
2. It **writes** a new URL when a link is clicked, without loading a new page.
3. It **listens** for URL changes from outside (Back, Forward), so it can draw again.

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

The best way to see that a router is not magic is to write a very simple one. This uses `useSyncExternalStore` from [Chapter 5](#react-effects):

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

Real routers do the same. They use a **real `<a href>`** (so new tabs and screen readers work). They do not catch special clicks, such as Ctrl+click. They send their own "the URL changed" signal.

**A real-life worked example:** Priya clicks **Videos**. The router stops the full page load, adds `/videos` to history, matches three routes, runs their loaders and draws the screen. She presses Back. `popstate` fires, the router matches `/` and draws again. Neither step asks the server for `index.html`.

> **Boundary check:** a router only controls page changes that start inside the app. A typed URL, a refresh or a link from a chat app always goes to the server first. That is the problem in section 2.

> **Try this yourself:** In DevTools on any site, run `history.pushState({}, "", "/nowhere")`. The address bar changes and nothing else happens. Press Back: a `popstate` event fires, but if nobody listens, nothing is drawn again. A router is the code that listens.

### 2. The History API, and the server's half of the deal

**In plain English:** the browser lets code change the address bar without loading a page. The server must still answer any app URL with the app.

**The everyday analogy:** bookmarks in a book. `pushState` adds a new bookmark. `replaceState` moves the current one. The server's fallback rule is like a librarian who gives you the whole book, whatever page you ask for.

`history.pushState` adds a history entry, so Back returns to the earlier one. `history.replaceState` writes over the current entry, so Back skips it. For example, Priya opens a video from the list. With push, Back returns to the list. With replace, the list's entry is gone, and Back goes further back. Neither fires `popstate`. Only moving through history does.

The newer **Navigation API** has one `navigate` event for every page change. It now works in all the major browsers (Chromium since 102, Firefox since 147, Safari since 26.2; check MDN for older versions you still support). Routers hide the difference.

Now the server's part. When Priya *refreshes* `/videos/v_42`, the browser asks the **server** for that path. There is no such file, so a plain file host returns 404 (not found). You need a fallback rule: "for app paths, send `index.html`". On Azure Static Web Apps this is `navigationFallback` ([Chapter 16](#react-azure-deploy)).

> **Watch out!** Leave real files and `/api/*` out of the fallback. If not, a missing JavaScript file comes back as `index.html` with status 200. The browser then tries to read HTML as JavaScript and shows a confusing error.

**A real-life worked example:** Priya refreshes `/videos/v_42`. Without a fallback, the file host answers 404. With `navigationFallback`, it returns `index.html` with a 200. The app starts, and the router matches `/videos/:videoId`.

> **Boundary check:** the fallback answers 200 for every unknown app path. So the app itself must show "not found" (section 12), and search engines see a "soft 404" (a missing page that reports success).

### 3. Nested routes, layouts and `<Outlet />`

**In plain English:** each part of the URL chooses one layer of the screen. Parent layers stay while their children change.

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

Each part of the URL matches one level. Each parent renders `<Outlet />` where its matched child goes. It is like a picture frame with a hole, and the router puts the child into the hole.

- **Layout routes** wrap children. `CreatorLayout` has no path, so it is *pathless*.
- **Index routes** show at the parent's exact path.
- **Dynamic segments**, like `:videoId`, take a value from the URL.

> **Aha!** Nesting alone fixes half of Monday's bug. When `VideoPanel` is a *child* of `VideosPage`, opening a video does not remove the list. The list, its scroll position and its state stay while the panel slides in beside them.

**A real-life worked example:** at `/videos/v_42`, four levels are drawn. Clicking v_43 changes only `:videoId`. So `VideoPanel` renders again with a new value, while `VideosPage`, its table and its scroll stay exactly the same.

> **Boundary check:** a parent keeps its state only while it still matches the URL. Go to `/payouts`, and `VideosPage` is removed with its `useState`. That is why filters belong in the URL.

**Edge cases and exceptions:**

- **Same route, new value, same component.** Going from v_42 to v_43 does not create a new `VideoPanel`. So local state (an open "Comments" section) carries over to the wrong video. Add `key={videoId}`, or keep that state in the URL.
- **A layout route with no `<Outlet />`** shows none of its children, with no error. If a nested page "never appears", check the parent first.

### 4. React Router v8: three modes, one library

**In plain English:** one library with three levels of help: only matching URLs, matching plus data loading, or a full app framework.

**The everyday analogy:** renting a wedding hall: only the empty hall, the hall with food, or the full package with a planner who also runs the day.

PulseBoard already uses React Router, now at **v8**, with every import from `"react-router"`. It runs in **three modes**. Choosing one is the biggest decision you will make with it:

| Mode | Set up with | Adds |
|---|---|---|
| **Declarative** | `<BrowserRouter>`, `<Routes>`, `<Route>` | URL matching, `<Link>`, `useParams`, `useSearchParams`, `useNavigate`. You handle data fetching yourself |
| **Data** | `createBrowserRouter([...])` + `<RouterProvider>` | Loaders, actions, fetchers, `useNavigation`, route `ErrorBoundary`, `lazy`, `useBlocker`, `<ScrollRestoration>`. You own bundling and hosting |
| **Framework** | A Vite plugin and a `routes.ts` file | Route modules, generated types, automatic code splitting, SSR, SPA mode or pre-rendering, `<Link prefetch>` |

**How to choose.**

- **Declarative:** for URL matching only, or as a first step.
- **Data:** for an existing SPA that wants loaders, waiting screens and error boundaries without changing its build or hosting. That is **PulseBoard**, a Vite SPA on Static Web Apps that can move one route at a time.
- **Framework** (the next version of Remix): for a new app that wants server rendering or pre-rendering (pages built in advance).

React Router's support for React Server Components is still marked unstable. That is one reason PulseStream Web goes to Next.js instead ([Chapter 12](#react-server-components)).

> **Legacy vs modern:** React Router v5 had `<Switch>`, `<Redirect>`, `useHistory` and the `withRouter` higher-order component that added `history` and `match` props. v6 brought `<Routes>` and `useNavigate`. v6.4 brought the data APIs. By v7 the packages had joined into `react-router`. If you see `this.props.history.push`, the code is from before hooks.

**A real-life worked example:** PulseBoard is a Vite SPA with 40 routes on Static Web Apps. Data mode gives it loaders and error boundaries with no change to build or hosting. The team moved one route a week.

> **Boundary check:** the data APIs only work under a data router. `useLoaderData`, `useNavigation` and `useBlocker` throw an error if the app is still inside `<BrowserRouter>`. So move to `createBrowserRouter` first.

### 5. Loaders and actions: fetch before render, in parallel

**In plain English:** a loader starts fetching a page's data as soon as the URL is known, all at once. Components do not wait to appear before they ask.

**The everyday analogy:** a good waiter takes the whole table's order, and the kitchen cooks everything together. A waterfall is ordering each course only after you finish the last one.

Here is the waterfall that Karan recorded. Each component only finds out what it needs *after* it renders:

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

A **loader** is a function attached to a route. When a page change starts, the router already knows every route that matches the new URL. So it calls **all their loaders at once**, before it draws any of them. It downloads lazy route code at the same time:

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

This is **fetch-then-render**. **Fetch-on-render** cannot avoid waterfalls, because a component cannot ask for data before it exists.

A loader can return data for `useLoaderData()`. But PulseBoard already has TanStack Query, and two caches are one too many. For example, one could still hold the old price while the other has the new one. So its loaders **fill the Query cache in advance** (the pattern from TkDodo's "React Query meets React Router"), and components read from Query:

```ts
// Shape only — check the React Router v8 docs.
export async function videosLoader({ request }: LoaderFunctionArgs) {
  const filters = readFilters(new URL(request.url).searchParams);
  await queryClient.ensureQueryData(videoStatsQuery(filters)); // cached: instant; not cached: fetch now
  return null;
}
// In VideosPage: useSuspenseQuery(videoStatsQuery(filters)) finds it in the cache and never suspends.
```

**Actions** are for writes. React Router's `<Form method="post">`, or `fetcher.Form` for writes without changing page, sends `FormData` to a route's `action`. After that, the router **revalidates** (runs again) the page's loaders:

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

> **Watch out!** Router revalidation and TanStack Query are two caches with two ideas of "fresh". **Invalidate the Query keys in the action** (or use `useMutation` for that write). If not, the loader runs again, finds cached data and returns the old numbers.

> **Boundary check:** loaders know only the URL and the session. Data that depends on component state (a chart zoom) still loads in the component. Also, loaders keep the old page on screen until they finish. So showing "loading" becomes your job (section 6).

**Edge cases and exceptions:**

- **An interrupted page change** (Priya clicks two links fast) cancels the first loaders' `request.signal`. Pass it to `fetch`, or the dropped request still costs Amit's API.
- **`ensureQueryData` returns cached data even when it is stale**, without fetching again. Check the TanStack Query docs for its `revalidateIfStale` option if loaders must refresh old data.

> 🔗 **Deep dive:** invalidation itself is in [Ch 8 · Mutations, invalidation and setQueryData](#react-server-state/h-10-mutations-invalidation-and-setquerydata).

> **Mini-challenge:** The creator layout's loader already checks the session. Why does `videosLoader` check it *again*?

<details><summary>Answer</summary>

Because loaders run **in parallel**, not parent first. When the layout's loader decides "signed out", the child's loader has already started. A parent's check does not protect a child's loader, so every protected loader checks for itself.

It is cheap: the session is in the Query cache, and checks at the same time share one `/api/me` request.

Newer React Router versions add route middleware for this; check your version's docs. TanStack Router's `beforeLoad` runs parent first, so there a parent's check *does* protect its children.

</details>

### 6. Pending UI, error boundaries and lazy routes

**In plain English:** while the next page loads, show that something is happening. When something fails, fail in a small box, not on the whole screen.

**The everyday analogy:** an airport waiting area with a flight board. You stay in your seat (the old page) while the board says "boarding" (the progress bar). A cancelled flight closes one gate, not the airport.

**Pending (waiting) screens.** There is no blank flash any more, but now something else is missing.

> **Mohan:** "I click, and nothing happens. Is it broken?"
>
> **Karan:** "No, it's loading. With loaders, the old page stays until the new data is ready."
>
> **Mohan:** "Then tell me! I've clicked three times."

`useNavigation()` reports `"idle"`, `"loading"` or `"submitting"`, plus `navigation.location` (where you are going).

PulseBoard shows a thin progress bar. CSS delays it by 200 ms, so fast page changes never make it flash. It also dims the table with `aria-busy` while filters change. `<NavLink>` adds pending and active styles and sets `aria-current="page"`.

**Error boundaries.** Any route can have an `ErrorBoundary`. If its loader, action or render throws, the router shows that boundary *in place of that route*. The layouts above stay. Without one, the error moves up to the nearest parent that has one. Inside it, `useRouteError()` returns what was thrown. `isRouteErrorResponse()` separates expected HTTP-style errors from real crashes:

```ts
throw data("Video not found", { status: 404 }); // older code threw json(...) or a Response
throw redirect("/login?next=%2Fpayouts");        // redirects are thrown too
```

**Lazy routes.** A route's `lazy` function downloads its code the first time it matches. The trap is putting the **loader** in the lazy chunk. Then the router must download the chunk before it can start fetching, and the waterfall is back.

PulseBoard loads loaders at the start (they are tiny) and components lazily. Recent versions also accept an object form of `lazy` that loads each property on its own; check the docs.

**A real-life worked example (illustrative timings).** On slow 4G, Priya changes the period to 90 days.

- From 0 to 200 ms, nothing changes.
- At 200 ms the bar appears and the table dims with `aria-busy`.
- At 900 ms the new rows appear.

On office Wi-Fi the answer arrives in 150 ms, and the bar never shows.

> **Boundary check:** a route `ErrorBoundary` catches errors from that route's loader, action and render. It does not catch errors in click handlers or in async code inside effects. Handle those where they happen.

**Edge cases and exceptions:**

- **An error thrown by the boundary itself** moves up to the next boundary. Keep boundaries simple, with no dependencies.
- **A missing code file after a release** looks like any other crash unless you detect it. The production boundary offers a Reload button for this.

### 7. TanStack Router: types all the way down

**In plain English:** TanStack Router is a router built so that the TypeScript compiler knows every route, path value and search value.

**The everyday analogy:** a ticket gate that refuses the wrong ticket before you board. This is better than a ticket checker who finds you on the wrong train halfway to Mumbai.

**TanStack Router v1** does most of what data mode does (nested routes, loaders, pending and error components, lazy routes). It makes one big choice: **everything about a route is type-checked**. That includes paths, path values, search values, loader data and context.

```tsx
<Link to="/videos/$videoId" params={{ videoId: row.id }} search={{ range: "90d" }}>{row.title}</Link>
// "/vidoes"? Compile error. Missing videoId? Compile error. range: "90days"? Compile error.
```

What matters for PulseBoard:

- **`validateSearch`** turns raw search values into a typed object on every page change (Zod 4 works as a Standard Schema validator). Components read it with `Route.useSearch()`.
- **Search values understand JSON**: `?page=2` arrives as the number `2`, and arrays survive the round trip.
- **`loaderDeps`** names the search values a loader depends on.
- **`beforeLoad`** runs **parent first**, before any loader. It is the natural place for sign-in checks. What it returns is added to the **context** that every child gets.
- **`defaultPreload: "intent"`** loads a route's code and data when the user hovers or focuses a link.

Karan built a trial version of the videos screen in TanStack Router in two days.

> **Meera:** "Two days, and you like it. So we switch?"
>
> **Karan:** "Then we change 40 routes. I'd rather stay, and borrow its best idea: **check search values with a schema**."

**A real-life worked example:** during the trial, Karan renamed the sort option `watch` to `watchTime`. The compiler marked three `Link`s that still used the old value. In React Router, those links would have been released, and would quietly fall back to sorting by views.

> **Boundary check:** types protect the links **you** write, not URLs that people paste. `validateSearch` still must check at runtime. The generated route tree must be created again (the plugin does this), or the types fall behind the files.

### 8. The URL as state

**In plain English:** anything that describes what someone is looking at, and should survive Back or sharing, goes in the address bar.

**The everyday analogy:** a recipe card holds the instructions to make the dish again, not the dish. Server data is the dish. It stays in the cache.

Here is the rule: **if two people who open the same link should see the same thing, it belongs in the URL.** For example, "Drops only, sorted by revenue" belongs there. An open menu doesn't. So the *applied* dashboard filters also move into the URL. They come from the Redux store in [Chapter 7](#react-context-state). The draft and undo history stay in the store.

| Belongs in the URL | Doesn't |
|---|---|
| Filters, search text, sort column and direction | Half-typed form input (use a draft) |
| Page number or cursor | Hover state, open dropdowns, tooltips |
| Selected tab or item (`/videos/v_42`) | Secrets, tokens, personal data |
| Date range, chart granularity | Huge state, such as a 200-row selection |
| A modal, *if* it should be linkable | Server data (that's the Query cache) |

> **Watch out!** URLs are saved in history, server and CDN logs, analytics and the `Referer` header. Never put personal data or secrets in a query string.

**1. Write the URL in one standard way.** One view gives one URL. Leave out default values, keep the same key order, sort lists of values, and use short readable keys. `?format=drop,live&range=90d` is easy to share. JSON in a URL is hard to read.

**2. Check values when they come in.** A URL is **user input**: links edited by hand, old bookmarks, search engine robots. Check it with a schema and **use a default instead of crashing**. Zod's `.catch()` turns `?page=banana` into page 1.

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
| Open a video, switch tab, next page | **push** | It feels like "going somewhere", so Back should return |
| First character of a new search | **push** | Back returns to the unfiltered list |
| Later key presses, slider drags | **replace** | Back should not replay "r", "re", "red" |
| Redirects (`/analytics` to `/videos`) | **replace** | Back must not return into the redirect |

**4. Debounce URL writes** (wait until typing stops). In data mode, every search value change is a page change that runs loaders again. Browsers also limit fast history updates, and some throw an error past their limit. Wait about 300 ms after typing, and save sliders when released.

**5. Watch for the echo.** A debounced search box has **two** versions of the truth for a short time: the text in the box and `q` in the URL. For example, the box already says "festive", and the URL still says "fest".

- When your own write arrives 300 ms later, the box must not "correct" itself back to that older value while you type.
- When the URL changes from *outside* (Back, "Clear filters"), the box must follow.

The production code remembers what it last wrote. A match is an echo. Anything else came from outside.

> **Aha!** `range=28d` means "the last 28 days *when you open it*". So Mohan's Monday link shows different numbers on Thursday. That is right for a bookmark and wrong for "look at this jump". PulseBoard's **Copy link** menu offers both: "this view" (relative) and "this exact data" (fixed `from` and `to` dates).

Libraries such as **nuqs** offer type-safe search value state, with adapters for several routers (check its docs). TanStack Router has this built in.

**A real-life worked example:** Mohan's view becomes `/videos?format=drop&q=festive&range=90d&sort=revenue`. He sends it, and Priya sees exactly his table. Ticking "live" then "drop", or "drop" then "live", both give `format=drop,live`: one standard URL and one Query cache entry.

> **Boundary check:** proxies, CDNs and servers limit URL length (often a few kilobytes; check yours). Everything in a URL is text that you must convert. Keep big selections and anything private out.

**Edge cases and exceptions:**

- **Repeated keys.** A hand-made link may have `?format=drop&format=live`. `readFilters` uses `params.get`, so only `drop` is kept. That is fine if your standard links never repeat keys. Use `getAll` if outside tools create them.
- **Spaces and `+`.** `URLSearchParams` writes a space as `+`. Build URLs with it, never by joining text, or "festive sale" breaks.

### 9. Protected routes done right

**In plain English:** decide whether someone may see a page before you draw any of it. Let the server make the final decision.

**The everyday analogy:** a club checks ID at the door (the loader), not after you reach the bar (the effect). The bartender still checks before serving (the API).

The Mumbai flash, step by step:

1. Rohan's `RequireAuth` drew `children` at once.
2. `PayoutsPage` called `useQuery`, and the previous creator's payouts were **still in the memory cache**. Sign-out cleared the cookie, not the cache. So they appeared on screen.
3. *Then* the effect ran and redirected.

The fix is to **decide before drawing**:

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

- **Check in the loader (or `beforeLoad`), never in an effect.** Nothing is drawn until the check passes.
- **The server is the real security check.** Route guards are for the user experience: they decide what to *show*. Anyone can call your API from DevTools, so the API checks the token and role on **every** request. Amit's API did. That is why Mumbai was a cached data problem, not a data breach.
- **Sign-out clears everything:** `queryClient.clear()`, then a **full page load** to `/login`. That removes every cache, store and saved value in memory. On shared devices, it is the only sign-out you can trust.
- **Check `?next=`.** A login page that redirects anywhere is an **open redirect**. This is a link to your real site that sends the user to a fake copy after sign-in. Allow only paths on your own site, and check again on the server ([Chapter 15](#react-security)).
- **403 or 404?** Sometimes just knowing that something exists is sensitive (another creator's unreleased Drop). Then answer 404.

> **Boundary check:** a loader check runs on each page change. If a session ends while a page is open, nothing notices until the next page change or API call. So handle a 401 from any query in one global place: clear data and go to sign-in.

**Edge cases and exceptions:**

- **The back-forward cache.** After sign-out, Back can bring back the previous page from the browser's memory, with its numbers. Listen for `pageshow` with `event.persisted` and check the session again. Check how current browsers treat `no-store` pages.
- **Other tabs.** After sign-out in one tab, another tab still has a full cache. Send a sign-out message (a `BroadcastChannel` or `storage` event) and reload them too.

> 🔗 **Deep dive:** the Angular track makes the same point in [Guards are UX; the API is security](#ng-routing/h-guards-are-ux-the-api-is-security).

> **Legacy vs modern:** in the class era, guards were higher-order components (`withAuth(Component)`) that checked in `componentDidMount`. They had the same "draw first, then check" bug. Angular's router has long run guards (`canActivate`) and resolvers before a page opens. Vue Router has `beforeEach`, and SvelteKit has `load` functions. Every framework now agrees: "decide and load in the route, before drawing".

### 10. Code splitting and preloading on intent

**In plain English:** download each page's code only when someone goes there. Start downloading it as soon as they seem likely to.

**The everyday analogy:** a kitchen does not prepare every dish at opening time. When a guest looks long at the dessert menu, the cook warms the oven.

Splitting code by route is the cheapest big gain in a dashboard, because most users never open half the routes. The cost: the first visit to a route downloads its chunk (code piece).

**Preloading on intent** hides this cost. Someone who hovers over or focuses a link usually clicks it. The 100–300 ms in between is often enough to fetch the chunk *and* its data.

| Router | Preload on intent |
|---|---|
| React Router, framework mode | `<Link prefetch="intent">` |
| React Router, data mode | By hand: `onPointerEnter` and `onFocus` call the lazy `import()` and `prefetchQuery` |
| TanStack Router | `defaultPreload: "intent"`, or `preload="intent"` per link |
| Next.js App Router | `<Link>` prefetches automatically in production |

Here is what the hover gains, in time order, with PulseBoard's data mode version:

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

Preload only when the user shows interest, not "just in case". For example, nobody should download the payouts page only because its link is on the screen. On a cheap phone, too much preloading takes network speed away from what is on screen.

**A real-life worked example (illustrative).** The payouts chunk is about 300 KB, and most PulseBoard sessions never open it. So splitting saves every one of those users the download. For the others, a 200 ms hover before the click is usually enough to have the chunk and data ready.

> **Boundary check:** touch screens have no hover. `pointerenter` fires just before the tap, so you gain very little. Preload key routes on focus, or after the first page is idle.

**Edge cases and exceptions:**

- **A long list of links** starts a preload on every hover as the mouse moves across. Preload only menu links, or wait a short time before you start.
- **Old tabs after a release** preload code files that no longer exist. The `.catch` in `preloadVideos` keeps this quiet. The real page change reports it.

> 🔗 **Deep dive:** the Query side is [Ch 8 · Prefetching: on hover and on route](#react-server-state/h-13-prefetching-on-hover-and-on-route).

### 11. Scroll restoration

**In plain English:** Back should return you to the same place on the page, not the top.

**The everyday analogy:** a bookmark for every page you visited, not only one for the whole book.

> **Rohan:** "The browser knows where I was. Why doesn't it just scroll there?"
>
> **Karan:** "In an SPA, it can't know when your table has appeared. And without a table, there is no row 140."

So the router restores the scroll position. Data mode's `<ScrollRestoration />` saves it for each history entry. It restores it **after loaders finish**, when the content is there. Pass `preventScrollReset` when filters change or a side panel opens, so the page does not jump to the top. TanStack Router has a `scrollRestoration` router option.

**A real-life worked example:** Priya scrolls to row 140, opens a video on a separate page and presses Back. The loaders finish, the table renders, and only then does the router scroll to row 140.

> **Boundary check:** by default this restores only the window's scroll. A table inside its own scrolling `div`, or a virtualised list that has not measured its rows yet, needs extra work. Check your router's docs.

### 12. 404s, redirects and old URLs

**In plain English:** there are three different kinds of "not here", and they need three different answers.

**The everyday analogy:** the post office. A street that does not exist (catch-all). A real street with no such house (loader 404). A family that moved and left a new address (redirect).

- A catch-all route (`path: "*"`) handles unknown paths.
- Unknown *things* (`/videos/v_nope`) match a real route. So the loader throws a 404, and that route's boundary says "video not found" *inside* the layout.
- Renamed routes get redirect routes that keep the search string.

An SPA cannot send a real 404 *status*, because the server already sent `index.html` with a 200. That is fine behind a sign-in, but not for pages that search engines must rank. This is another reason PulseStream Web moves to server rendering in [Chapter 12](#react-server-components).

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

**A real-life worked example:** an old beta bookmark, `/analytics/videos?range=90d`, reaches the redirect route. It opens `/videos?range=90d` with the filter still there. `/videos/v_nope` shows "We couldn't find that" inside the panel, with the table still beside it.

> **Boundary check:** redirect routes keep the search string. But loaders never see the `#hash` part, which is not sent with the request. Do not put important information there if you need it after a redirect.

### 13. Accessibility: when the page changes without a page load

**In plain English:** when the page changes without reloading, tell everyone, including people who cannot see the change.

**The everyday analogy:** a train arrives at a station. People who can see read the sign. Everyone else depends on the spoken message.

After a full page load, a screen reader (software that reads the screen aloud) reads the new title. After a page change inside the app it says **nothing**, and focus stays on a link that may not exist any more. Simran (product designer, who leads accessibility work) set three rules:

1. **Update the title.** React 19 moves a `<title>` written anywhere into the document head, so each page writes its own.
2. **Move focus to the new `<h1>`** (with `tabIndex={-1}`) when the **path** changes, and never on a filter change.
3. **Announce** the new title in a polite live region (an area the screen reader reads when it changes).

The Next.js App Router has a built-in route announcer. In other setups you add one (about 25 lines, below). User testing that the Gatsby team published in 2019 supports moving focus to a heading or skip link near the top. Test with real screen readers ([Chapter 13](#react-a11y-design-system)).

**A real-life worked example:** a screen reader user opens **Payouts**. The title becomes "Payouts · PulseBoard", focus moves to the "Payouts" heading, and the live region says the title. Then they change the period filter. The URL changes but the path does not, so focus stays on the filter.

> **Boundary check:** focusing the heading *and* announcing the title can make some screen readers say it twice. Test with NVDA and VoiceOver and keep the pair that sounds right. More in [Ch 13 · Keyboard support and focus management](#react-a11y-design-system/h-4-keyboard-support-and-focus-management).

## Trade-offs and anti-patterns

Read the column "Don't use when" first. It tells you where each idea stops helping.

| Concept | Why | Use when | Don't use when | Pros | Cons |
|---|---|---|---|---|---|
| **Loaders** | Start every fetch as soon as the URL is known | Data you can work out from the URL | Data only the component knows (chart zoom), optional widgets far down the page | No waterfalls, no empty flash; one place for sign-in checks, 404s, redirects | Old page stays for a while, so you design waiting states; two caches with Query |
| **URL as state** | Survives Back, refresh, new tabs, sharing | Anything a colleague should see from your link | Secrets, personal data, huge selections, menus, unsaved input | Can be shared and bookmarked; a URL can be used in tests | Everything is text: you must convert, check, write and debounce; length limits |
| **Guards in loaders** | Decide before drawing | Every route that needs a user or role | As the *only* protection | No flash; clean redirect with `next` | Each protected loader repeats the check (cheap when cached) |
| **Lazy routes** | Send only the code people visit | Big or rare routes: payouts, the Drop editor | Tiny routes, the first page | Smaller first load | Missing files after releases; first visit is slower unless preloaded |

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

**PulseBoard** stays on React Router data mode (an SPA behind sign-in). **PulseStream Web** moves to the Next.js App Router in [Chapter 12](#react-server-components).

> **Mohan:** "And if we started PulseBoard today?"
>
> **You:** "Then TanStack Router would be a strong choice, just for its typed search values. But we don't start today. We have 40 routes and 31 marks on your note."

### Common mistakes

1. Filters in `useState` on a page that gets removed. Put them in the URL.
2. Sign-in checks in `useEffect`. Check in loaders or `beforeLoad`.
3. Treating the browser guard as security. The API is the real check.
4. Following `?next=` without checking it: an open redirect.
5. Loaders inside lazy chunks: the waterfall comes back.
6. Actions that do not invalidate Query: old numbers after a write.
7. Adding a history entry on every key press: Back becomes useless.
8. Trusting search values. `?page=-5` will arrive one day; check and use defaults.
9. Not clearing caches on sign-out. Shared devices show the previous user's data.

### How to choose

> **The rule:**
>
> - If two people who open the same link should see the same thing, put it in the URL and check it.
> - If a route needs data, load it in the route, before drawing, in parallel.
> - If a route needs permission, decide in the loader, enforce it in the API and clear everything on sign-out.
> - Then pick the router whose type safety fits your team.

> **Mini-challenge:** Mohan asks for two features. One is "compare two videos side by side", which creators share with their managers. The other is "select up to 200 rows for a bulk price change" (change many prices at once). Where does each selection live?

<details><summary>Answer</summary>

The comparison goes in the URL, `?compare=v_42,v_77`: two short IDs that a manager should see from the link. The bulk selection stays in component or store state. It is huge, nobody shares it and it is used once. Also, 200 IDs would make a URL that breaks easily.

</details>

## The production code

PulseBoard's router comes first, with its sign-in checks. After it, you find the same filters in a second router, so you can compare them.

> [!WARNING]
> Never redirect to an address from the URL without checking it. Attackers can use it to send users to a fake site.

PulseBoard's router in React Router v8 **data mode**, with TanStack Query and Zod 4. Components are plain typed functions with named exports. There is no `React.FC`: it adds nothing now that React 18 removed its hidden `children`, and plain functions work better with generics.

Router code is **shape only — check the React Router v8 docs** for exact names.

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

The URL gets the 85-character `q`. But `readFilters` fails `.max(80)`, and `.catch("")` turns it into an empty search. So the table shows every video.

It can be worse. Suppose a search such as "festive" was already applied. The box sees the URL's `q` change to `""`, a value it did not write. It "follows" it, and the creator's text disappears. If the input limit and the schema limit are equal, correct typing never reaches the default.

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

Here is the route tree that `router.tsx` builds, and what each level is responsible for:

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

`LoginPage` links to the BFF's sign-in with `safeNextPath(searchParams.get("next"))`. The BFF checks it again. `PayoutsPage` reads its query like `VideoPanel`.

### The same filters in TanStack Router

This is Karan's trial version: routes from files, typed context, sign-in checks in `beforeLoad` and `validateSearch`. It reuses `filtersSchema`, `sessionQuery` and `videoStatsQuery`. These moved to `src/features/`, because the plugin treats files under `src/routes/` as routes. `__root.tsx` uses `createRootRouteWithContext<{ queryClient: QueryClient }>()`, so the context of every route is typed. Shape only — check the TanStack Router docs for current plugin and option names.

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

> **Mohan:** "How do I know that it really works?"
>
> **Karan:** "Set some filters. Press Back, refresh the page, and open the link on your phone. If it's the same table each time, you can throw your note away."

- [ ] View state that can be shared is in the URL, **checked with defaults**, written in one standard way.
- [ ] Detail views are nested routes; the list stays on screen and the search string is kept.
- [ ] **Push** for new places, **replace** for small changes and redirects; URL writes are debounced.
- [ ] Protected routes decide **before drawing**; in React Router every protected loader checks for itself.
- [ ] The API checks sign-in and roles on every request.
- [ ] Sign-out clears the Query cache and reloads; query keys for user data include the account ID.
- [ ] `next` and `returnUrl` accept only paths on your own site, in the browser **and** on the server.
- [ ] Loaders load at the start, components load lazily, preload on intent; actions invalidate Query keys.
- [ ] Error boundaries for each route; planned 404s and 403s; missing code errors offer Reload; a catch-all 404.
- [ ] Scroll restoration on; a path change sets the title, focuses the `<h1>` and announces it.
- [ ] Tests open deep links with search values and press Back ([Chapter 14](#react-testing)).

## War stories

A login link, a slider and a release. At first, none of them looked like a routing problem.

> **Production war story: the login link that sent people elsewhere.** A well-known public pattern: a sign-in page redirects to `?next=` without checking it. Attackers email a link to the *real* domain, so it passes every "check the address" training. Its `next` points to a fake copy that asks for the password "again". PulseBoard's first sign-in flow passed `next` straight to the BFF's `returnUrl`. A security review caught it first. The fix: `safeNextPath` in the browser and the same check in the BFF. OWASP's short guide on unchecked redirects describes exactly this.

> **Production war story: the slider that crashed Safari.** A date range slider wrote `?from=…&to=…` with `replace` on every `input` event, dozens of times a second. Chrome silently slowed it down. Some iPads reached the browser's limit on history updates and threw a `SecurityError`, and the error boundary replaced the chart. The fix: keep the value in local state while dragging, and write the URL once on release. Writing history is an expensive action.

> **Production war story: Back after a release.** A release deleted the old code files (with hashed names). Tabs opened earlier then showed "Failed to fetch dynamically imported module" on their next lazy route, and the boundary showed technical error text. Now it detects missing code errors and offers **Reload**, which loses nothing because the filters are in the URL. The team also keeps old files for a while after each release ([Chapter 16](#react-azure-deploy)).

## Interview corner

Say what you would do and why. Start with a small case, for example "a manager presses Back and loses the filters".

**Q: Filters disappear when the user presses Back. Why, and where should they live?**
Back creates the page again, so component state is gone. A global store does not follow the history entry. Put filters in search values, check them with defaults, write them in one standard way, and use replace for small changes. More in [Tier 2](#react-interview-tier2).

**Q: How do you build a protected route without flashing private content?**
Decide before drawing, in a loader or `beforeLoad`, and throw a redirect. In React Router each protected loader checks for itself, because loaders run in parallel. Clear caches on sign-out. And say this: the API is the real security check, and the guard is for user experience. More in [Tier 3](#react-interview-tier3).

**Q: How do router loaders and TanStack Query fit together?**
The loader decides *when* to fetch (`ensureQueryData`, early and in parallel). Query decides *how* to cache. Writes invalidate Query keys.

**Q: `push` or `replace`?**
Push when the user "went somewhere". Replace for small changes and redirects. Back should step through decisions, not key presses. See [Tier 1](#react-interview-tier1).

**Q: Design routing for a 30-route dashboard with shareable, type-safe filters.**
Use nested layouts, loaders loaded at the start and lazy components. Add checked search values and preloading on intent. Give each section a boundary. Back guards with the API, and manage focus. Practise it in [Live coding and frontend system design](#react-interview-practical).

## Check your understanding

1. Filters live in `useState` in `VideosPage`. Why does Back reset them?

<details><summary>Answer</summary>

Opening a video on a separate route removes the page. Back creates a new one with default values. Put the filters in the URL.

</details>

2. Why did Mumbai show the previous creator's payouts for 700 ms?

<details><summary>Answer</summary>

The guard checked in an effect, after drawing. Also, sign-out had cleared the cookie but not the Query cache.

</details>

3. Typing "red" into search: push or replace for each keystroke?

<details><summary>Answer</summary>

Push the first change and replace the later ones, debounced. Then Back steps through decisions, not letters.

</details>

4. You move a route's loader into its lazy chunk. What happens to the deep-link timeline?

<details><summary>Answer</summary>

The waterfall comes back: the chunk must download before the fetch can start. Keep loaders loaded at the start.

</details>

5. Opening v_43 straight after v_42 keeps v_42's expanded comments. Why?

<details><summary>Answer</summary>

Same route, same component, new value: React reuses the same component. Give it a `videoId` key, or put that state in the URL.

</details>

6. New dashboard, heavy on shareable filters, SPA behind sign-in: which router would you start with?

<details><summary>Answer</summary>

TanStack Router is a strong choice for typed search values. React Router data mode is just as sensible if the team knows it. Use Next.js only if you need server rendering.

</details>

## Key takeaways

1. **The URL is state**: the only state that survives Back, refresh, new tabs and sharing.
2. **A URL is user input.** Check it and use defaults. Write it in one standard way.
3. **Push for new places, replace for small changes**; debounce typing.
4. **Nested routes** keep lists on screen while details open.
5. **Loaders fetch before drawing, in parallel.** Load loaders at the start, components lazily, and preload on intent.
6. **Guards decide before drawing; the API makes the real decision.** Clear caches on sign-out.
7. **Choose the mode, then the router:** data mode for existing SPAs, TanStack Router for typed search values, Next.js for server rendering.
8. **Make page changes heard:** title, focus, announcement.

## Next steps

- [Chapter 10 · Forms and validation](#react-forms)
- [Chapter 15 · Frontend security](#react-security)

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
