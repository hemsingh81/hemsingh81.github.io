---
title: Chapter 12 · SSR, Server Components and React 19
track: React
date: 2026-12-01
summary: Creator profiles must rank in search and show link previews, but the SPA ships 2.1 MB of JavaScript and an empty shell, so PulseStream Web moves to the Next.js 16 App Router with rendering strategies, hydration, streaming, React Server Components, Server Actions with useActionState and useOptimistic, use(), error and loading boundaries and Cache Components.
---

## In short

A single-page app sends an empty HTML page and a big bundle, and the phone builds everything. That's terrible for search engines, link previews and budget phones. **Server-side rendering** sends real HTML first. **React Server Components** go further: components that only *show* data run on the server and ship **no JavaScript at all**, while small **Client Components** handle the interactive bits. **Server Functions** let a button call the server directly, and React 19's `useActionState`, `useOptimistic` and `use()` make that feel instant. This chapter moves PulseStream Web to the **Next.js 16 App Router**, and explains when *not* to (PulseBoard stays a SPA).

## The crisis

**Year 3, three weeks after the Mega Drop. Monday, 09:30.**

Twenty people are on the call, cameras half on, coffee in hand. The agenda says "Mega Drop retro, 10 minutes". It won't be.

Ishaan Kapoor (CEO) opens the weekly meeting with his phone held up to the camera.

> **Ishaan:** "Anushka posted her PulseStream profile link to 30 million people on another app. This is what they saw."

The link preview is a grey box with one word: **PulseStream**. No photo, no name, no bio.

> **Ishaan:** "Her manager sent me this screenshot with three question marks. That was our biggest free marketing moment of the year."

It gets worse.

- **Search.** Googling "anushka rathore pulsestream" shows the profile at position 14, titled "PulseStream" with the description "Loading…". Of the **2 million** creator profiles, almost none rank for the creator's own name.
- **Kunal**, in Pune, shares a creator's link in his college WhatsApp group. Blank preview. Nobody taps it.
- **Savita**, on her budget Android phone with patchy data, taps a shared profile link. The server sends a 1 KB HTML file containing an empty `div`. Then the phone downloads **2.1 MB of JavaScript** (about 640 KB compressed), parses it, runs it, *then* asks the API for the profile, *then* renders. White screen for **9.8 seconds**, spinner until **12.4 seconds**.

Nikhil Bose (SRE lead) shares the field data: on creator profile pages, **LCP at the 75th percentile is 6.8 seconds** on mobile (good is 2.5). And **41%** of visitors arriving from shared links leave before anything appears.

> **Gauri Patil (network and edge):** "We could detect crawlers at Front Door and serve them a prerendered snapshot."
>
> **Tejas Iyengar (Web Platform lead):** "Google's own docs call that 'dynamic rendering' a workaround, not a long-term solution. And it does nothing for Savita."
>
> **Parth Desai (full-stack TypeScript):** "The real fix is to send real HTML. I've prototyped the creator page on Next.js 16 with Server Components. The header and clips are rendered on the server, the Follow button is the only interactive part. The page ships about 190 KB of JavaScript instead of 2.1 MB."
>
> **Aarav Ghosh (PulseBoard PM):** "Are we moving PulseBoard too? Please say no. I have a roadmap."
>
> **You:** "No. PulseBoard is behind a login, nobody searches for it, and every pixel is interactive and live. It stays a Vite SPA. PulseStream Web is the opposite: public, shared, SEO-critical and mostly read-only. That's exactly what Server Components are for."
>
> **Ira Deshpande (CTO):** "Then here's the plan. Parth owns the Next.js server side and the Server Actions. Tejas owns the migration route by route. Gauri, the HTML now needs caching at the edge for anonymous visitors. And nobody ships a Server Action without input validation and an auth check. I read the advisories too."

> **Aha!** A SPA makes **every visitor's phone** do the work of building the page, including crawlers that won't, and phones that can barely manage. Server rendering moves that work to **your** computers, once, close to the data.

## How it works in plain English

### 1. Five ways to render a page

**In plain English:** every web page needs HTML. The only questions are who builds it (the visitor's phone, your build server or your server at request time) and how long the result may be reused.

**The everyday analogy:** think of a restaurant.

- **Client-side rendering (CSR)** is a **meal kit**. The restaurant hands you a box of ingredients and a recipe card. You cook at home. The plate is empty until you finish, and how long it takes depends on *your* kitchen. Savita's kitchen is small.
- **Static site generation (SSG)** is **sandwiches made at dawn**, stacked in the display fridge. Instant to serve, the same for everyone, but maybe a few hours old.
- **Incremental static regeneration (ISR)** is the display fridge with a **"best before 10 minutes"** rule. After 10 minutes, the next customer still gets the old sandwich instantly, while the kitchen quietly makes a fresh batch for the customer after them. (This is **stale-while-revalidate**, the same idea as in [the caching chapter](#sd-caching).)
- **Server-side rendering (SSR)** is **cooked to order**. Fresh and personal, but every customer waits for the kitchen, and the kitchen works for every customer.
- **Partial prerendering (PPR)** is a plate that arrives **instantly** with the pre-made parts (bread, salad from the fridge) and **marked gaps** where the hot dishes will go. The kitchen sends those over as soon as they're ready.

And **hydration** is the waiter coming round with the cutlery. The food looks ready the moment it lands, but you can't actually eat (click, type) until the cutlery arrives.

Where the analogy breaks: a restaurant serves one table at a time. A CDN serves the same dawn sandwich to a million people at once, which is why cached strategies are so cheap, and why one mistake in a cached page reaches a million people too.

| Strategy | HTML made | First paint | Fresh? | Server cost | SEO and previews | PulseStream example |
|---|---|---|---|---|---|---|
| **CSR** | In the browser, after JS runs | Slow, worst on budget phones | Yes | Lowest | Poor | PulseBoard (behind login) |
| **SSG** | At build time | Fastest, CDN-cached | As of the last build | None per request | Excellent | Help pages, legal pages |
| **ISR** | At build, refreshed after a time or on demand | Fast | Slightly stale, bounded | Low | Excellent | Creator profiles (public parts) |
| **SSR** | Per request | Good, waits for data | Yes | Highest | Excellent | Order history, personalised pages |
| **PPR** | Static shell at build, dynamic holes per request | Shell instantly, holes stream in | Shell cached, holes fresh | Medium | Excellent | Creator profile: cached header plus viewer's Follow state |

```mermaid
flowchart TB
  subgraph CSR["CSR: Savita's phone does everything"]
    C1["Empty HTML shell"] --> C2["Download and run 2.1 MB JS"]
    C2 --> C3["Fetch profile from API"]
    C3 --> C4["Render, first content at 12 s"]
  end
  subgraph SSRS["Streaming SSR with Server Components"]
    S1["Server renders header HTML<br/>close to the data"] --> S2["Shell and header painted<br/>at about 1.5 s"]
    S2 --> S3["Clips stream into place"]
    S3 --> S4["Small JS hydrates<br/>only the Follow button"]
  end
```

> **Aha!** These aren't app-wide choices any more. In the Next.js App Router you choose **per component**: the creator header is cached for hours, the clip grid for minutes, and the viewer's Follow state is rendered fresh per request, all on one page.

**A real-life worked example: Anushka's link, served two ways.** Suppose 300,000 people tap her profile in the first hour (illustrative: 1% of 30 million). With plain SSR, that's 300,000 renders and 300,000 profile reads from the Core API. With the header cached for an hour, it's roughly one render per cache per hour; the only per-request work is the small Follow hole for signed-in viewers. Same page, same HTML, several orders of magnitude less server work for the public part.

> **Boundary check:** the strategy names describe where HTML comes from, not how fresh the data is. A cached shell can be an hour old; an SSR page can be slow for everyone. And HTML that a CDN may cache must never contain anything personal.

**Edge cases and exceptions:**

- **You can't prerender 2 million profiles** in a build window. Prerender the top 500 (`generateStaticParams`) and render the rest on first request.
- **Stale-while-revalidate serves one stale page by design.** That's fine for visitors and wrong for the creator who just edited her bio; section 8's `updateTag` handles her.

### 2. Hydration, and why it breaks

**In plain English:** the server sends a picture of the page. Hydration is React bringing the picture to life by attaching itself to every element, and it only works if what React draws matches the picture exactly.

**The everyday analogy:** a play whose set is built before the audience arrives. The actors must walk on and hit their chalk marks; if the set has a door where the script says window, that scene gets rebuilt on stage. Where the analogy breaks: React doesn't stop the whole play. It rebuilds only the mismatched part, but that's a client render you thought you'd saved.

When the server sends HTML, the browser paints it immediately. But that HTML is "dead": no click handlers, no state. **Hydration** is React, running in the browser, walking the existing HTML, building its component tree to match it, and attaching event handlers. In code, it's `hydrateRoot(container, <App />)` instead of `createRoot`; frameworks call it for you.

Hydration assumes one thing: **the browser renders exactly what the server rendered.** When they differ, you get a **hydration mismatch**. React 19 reports it as one clear diff instead of a pile of warnings, and recovers by re-rendering that part on the client, which throws away the server's work for that section.

Common causes:

| Cause | Example | Fix |
|---|---|---|
| Time | "Drop starts in 14 minutes" computed with `Date.now()` | Render an absolute time on the server; switch to a countdown after hydration |
| Randomness | `Math.random()` ids | `useId()` for ids |
| Environment checks | `typeof window !== "undefined" ? A : B` during render | Read browser-only values after hydration (`useSyncExternalStore` with a server snapshot, or an effect) |
| Locale and time zone | `toLocaleString()` with server defaults | Pass an explicit locale and time zone to `Intl` |
| Invalid HTML nesting | a `<div>` inside a `<p>` | The browser "fixes" the HTML, so the trees differ; fix the markup |
| Browser extensions | Extensions injecting attributes into `<body>` | `suppressHydrationWarning` on that one element, as a last resort |

The production code includes a hydration-safe Drop countdown.

> **Watch out!** Hydration is the **uncanny valley** of SSR: the page *looks* ready, but taps don't work until the JavaScript for that part has loaded and hydrated. Shipping less client JavaScript (section 4) shrinks the valley. Selective hydration (section 3) prioritises the part the user is touching.

**A real-life worked example: a countdown that can't agree with itself.** The server renders Anushka's next Drop at 19:45:40 IST as "starts in 14m 20s". Savita's phone finishes downloading JavaScript and hydrates at 19:45:49 and computes "14m 11s". The text differs, React reports a mismatch and re-renders that subtree on the client. The fix in the production code renders the absolute time on both sides and switches to the live countdown only after hydration.

> **Boundary check:** `suppressHydrationWarning` works one level deep only (that element's own text and attributes), and it hides the warning without fixing the difference. A mismatch high in the tree throws away the server's work for everything below it.

**Edge cases and exceptions:**

- **Browser translation tools** rewrite text nodes after load and can confuse React on later updates. Test with them on, and keep live-updating text in its own elements.
- **Edge features that rewrite HTML** (minifiers, injected scripts) break hydration in ways that never show up locally. Turn them off for hydrated pages, and test through the real edge path.

### 3. Streaming SSR with Suspense

**In plain English:** send the page in pieces as each piece is ready, instead of waiting for the slowest one.

**The everyday analogy:** a waiter who brings the starters as soon as they're plated rather than holding the whole order for the slow risotto. Where the analogy breaks: once the first bytes leave, you can't change the HTTP status or headers. A 404 discovered later can't become a real 404 response.

Classic SSR had a problem: the server must fetch **everything** before sending the first byte. One slow query (the clip grid, 900 ms) delays the whole page.

**Streaming** fixes that. The server sends the HTML it can produce right away, with each `<Suspense>` boundary's **fallback** in place. As each boundary's data resolves, React sends that section's HTML **in the same HTTP response**, plus a tiny inline script that swaps it into position.

```mermaid
sequenceDiagram
  participant P as Savita phone
  participant N as Next.js server
  participant A as Core API
  P->>N: GET /creators/anushka
  N->>A: creator profile, cached
  N-->>P: shell, header HTML, Suspense fallbacks
  Note over P: First paint, name and bio visible
  N->>A: clips and recent Drops in parallel
  A-->>N: clips
  N-->>P: clip grid HTML chunk and swap script
  A-->>N: recent Drops
  N-->>P: recent Drops chunk
  Note over P: Response complete, full HTML for crawlers
  P->>P: JS arrives, hydrate Follow button first
```

Two more tricks come with it:

- **Selective hydration.** Each Suspense boundary hydrates independently. If Savita taps the Follow button while the rest of the page is still hydrating, React hydrates that boundary first.
- **Batched reveals (React 19.2).** During SSR, React briefly batches the reveal of streamed boundaries, so content appears in fewer, larger steps instead of popping in piece by piece. (Check react.dev for the details.)

Under the hood, these are React DOM's streaming server APIs (`renderToPipeableStream` for Node.js streams, `renderToReadableStream` for Web Streams). React 19.2 also added **partial prerendering** APIs (`prerender` and `resume`): prerender a static shell ahead of time, then resume rendering the dynamic holes per request. Next.js builds its Cache Components model on these ideas.

> **Watch out!** Crawlers and link-preview bots read the **finished** HTML, and most don't run JavaScript. Content that only appears after client-side fetching is invisible to them. Content inside Suspense boundaries that stream from the server is fine, because it's in the response. Metadata (`<title>`, Open Graph tags) must be in the `<head>`; recent Next.js versions can stream metadata to browsers while blocking for known bots. Check `htmlLimitedBots` in the Next.js docs for your version, and test with the real preview tools.

**A real-life worked example: three sections, three speeds.** Say the cached header takes 40 ms, recent Drops 300 ms and the clip grid 900 ms (illustrative, apart from the 900 ms above). Classic SSR sends nothing for about 900 ms. Streaming sends the shell and header after about 40 ms, the Drops chunk at about 300 ms and the clips at about 900 ms. The response finishes at the same moment either way; what moves is the moment Savita first sees Anushka's name.

> **Boundary check:** streaming doesn't make slow data faster: the response still ends with the slowest query. And anything between the server and the browser that buffers the whole response, such as some compression or proxy settings, quietly undoes it. Test through the real edge path, not just on localhost.

**Edge cases and exceptions:**

- **Status codes after the first byte.** With `loading.tsx` in place, the shell streams before the page runs, so a `notFound()` in the page can't change the status from 200; Next.js signals it in the streamed content instead, for example with a `noindex` tag. Check the docs for your version, and test 404s with a crawler tool.
- **Popcorn pages.** Twenty tiny boundaries make the page jump twenty times. Put boundaries around meaningful sections; React 19.2's batched reveals help but don't replace design.

### 4. React Server Components: what runs where

**In plain English:** components that only *show* things can run on the server and send the result, not their code. Only the parts that respond to taps need to travel to the phone.

Here's the big idea. In the App Router, **components are Server Components by default.**

| | Server Component | Client Component |
|---|---|---|
| Marked by | Nothing (the default) | Its module, or a module that imports it, starts with `"use client"` |
| Runs | On the server only, at build time or per request | On the server for the first HTML, **and** in the browser |
| Can be `async` and `await` data | Yes | No (use `use()` or a data library) |
| Can read secrets, databases, internal APIs | Yes | Never |
| State, effects, event handlers | No | Yes |
| Browser APIs (`window`, `localStorage`) | No | Yes, after hydration |
| Its code ships to the browser | **No** | Yes |

**The everyday analogy:** in the restaurant, some dishes are fully cooked in the kitchen and arrive finished. No recipe card travels with them. Those are **Server Components**. Some dishes come with a small tabletop burner because you cook them at your table (sizzling, interactive). Those are **Client Components**, and the burner (their JavaScript) has to be carried out. Where the analogy breaks: the burner is lit in the kitchen first, for the first HTML, so "client" code must also survive running on the server.

**A real-life worked example: where Parth's 190 KB comes from.** Suppose `CreatorHeader` uses a date library (about 70 KB, illustrative) to print "Joined March 2023". As a Server Component, the library runs on the server and Savita downloads only the words. `FollowButton` is the one leaf that ships: its own few KB plus React's client runtime and the router, which every page pays once. Each Server Component you keep is weight that never reaches her phone.

#### The RSC payload

When Server Components render, the output isn't HTML. It's the **RSC payload**: a compact, serialised description of the rendered tree. It contains:

- the HTML-like elements and text the Server Components produced;
- **references** to Client Components (which code chunk to load) and the **props** to give them;
- placeholders for Suspense boundaries that will stream in later.

```text
CONCEPTUAL SHAPE ONLY. The real wire format is
internal, compact and changes between versions.

<main>
  <header>
    <h1>"Anushka Rathore"</h1>
    <p>"Sneakers, streetwear and the occasional
        chaos."</p>
    [client reference: FollowButton,
       chunk follow-button.js
       props: { creatorId: "c1f3...",
                following: false,
                followers: 29800000 }]
  </header>
  [suspense boundary: fallback ClipGridSkeleton,
     content streams later]
</main>
```

On the **first visit**, Next.js turns this payload into HTML on the server (that's SSR) and also embeds it so React can hydrate. On **later navigations**, the router fetches just the payload, and React merges the new tree into the page **without losing client state** (a half-typed comment survives).

> **Aha!** **RSC and SSR are different things that work together.** SSR answers "how do we get HTML for the first load?" RSC answers "which components' code never needs to reach the browser?" Client Components are still server-rendered for the first HTML.

> **Boundary check:** the payload is public. Anyone can read it in DevTools, so everything in it, including props to Client Components, must be safe to show ([Chapter 15](#react-security)).

#### `"use client"` marks a door, not a room

This is the most misunderstood line in modern React.

`"use client"` at the top of a module says: **"this module is an entry point into the client bundle."** That module, and **everything it imports**, becomes client code. It does not mean "this only runs in the browser": Client Components render on the server for the first HTML too.

```mermaid
flowchart TB
  subgraph SERVER["Server module graph, never shipped"]
    P["CreatorPage<br/>async Server Component"]
    H["CreatorHeader<br/>Server Component"]
    G["ClipGrid<br/>cached Server Component"]
    D["lib/data<br/>server-only, secrets"]
  end
  subgraph CLIENT["Client module graph, shipped and hydrated"]
    F["FollowButton<br/>use client entry"]
    R["RecentDrops<br/>use client entry"]
    C["DropCountdown<br/>imported by RecentDrops"]
  end
  P --> H
  P --> G
  G --> D
  H -->|"serialisable props"| F
  P -->|"a promise as a prop"| R
  R --> C
```

`DropCountdown` has no directive of its own, but it's imported by a client module, so it's client code. Put `"use client"` on the **leaves** that need interactivity, not on layouts or pages. Every `"use client"` high in the tree drags everything below it into the bundle.

#### Props that cross the boundary must be serialisable

Props from a Server Component to a Client Component travel over the network inside the payload. React can serialise:

- primitives (strings, numbers, bigints, booleans, `undefined`, `null`, and symbols registered with `Symbol.for`);
- plain objects and arrays of serialisable values, plus `Map`, `Set`, typed arrays and `ArrayBuffer`;
- `Date`;
- **Promises** (the client reads them with `use()`);
- JSX, including Server Components rendered as elements;
- **Server Functions** (references to functions marked `"use server"`).

React can't serialise ordinary functions (event handlers), class instances, or objects with custom prototypes. Pass `creator.id`, not the `creator` model class.

#### Server Components inside Client Components: pass them as children

A Client Component **can't import** a Server Component (the import would pull server code into the client graph). But it **can render** one it receives as `children` or any other prop:

```tsx
// ClientTabs is a Client Component (state for the active tab).
// The panels are Server Components, rendered on the server and passed in as finished output.
<ClientTabs
  clips={<ClipGrid creatorId={creator.id} />}
  about={<CreatorAbout creatorId={creator.id} />}
/>
```

This is the "lift content up" pattern from [Chapter 11](#react-performance), working across the network boundary.

#### Fencing off server code with `server-only`

```ts
import "server-only";
```

Put that line at the top of any module that touches secrets, sessions or internal APIs. If anyone imports it from client code, even indirectly, **the build fails**. It turns "oops, we shipped our API key in the bundle" into a compile error. (The opposite package, `client-only`, guards browser-only modules.)

React 19.3 also lets Server Components render a `<Context>` provider (check react.dev for exactly how values reach Client Components below it).

> **Boundary check:** Server Components can't hold state or answer a tap, and a navigation to a dynamic one costs a server round trip. Moving work to the server shrinks the bundle but adds server work on every request, unless that work is cached.

**Edge cases and exceptions:**

- **Libraries that use hooks but lack `"use client"`** fail when imported into a Server Component. Re-export them from a small file of your own that starts with `"use client"`.
- **Big props travel twice on first load**: once as HTML and once inside the embedded payload. Pass the 12 fields the UI needs, not a 2 MB array.

> **Mini-challenge:** A junior developer wants a "Copy profile link" button in the header, so they add `"use client"` to `CreatorHeader.tsx`. What happens to the bundle, and to `ViewerFollowSlot`, which the page passes in as `children`? What's the better fix?

<details><summary>Answer</summary>

`CreatorHeader` and everything it imports (the JSON-LD building, any formatting helpers) join the client bundle, and its props must now be serialisable. `ViewerFollowSlot` stays a Server Component: it's rendered by the page and passed in as finished output, which is the children pattern above. The better fix is a tiny `CopyLinkButton` leaf with its own `"use client"`, leaving the header on the server.

</details>

### 5. Server Functions and Server Actions

**In plain English:** write a function that runs on the server, then call it from a button as if it were local. React turns the call into an HTTP request for you.

**The everyday analogy:** a table buzzer. You press it, and a waiter carries your order to the kitchen; you never walk in. Where the analogy breaks: anyone can press any buzzer with any message, and nobody checks the table unless your code does.

The Follow button needs to change data on the server. Before, that meant an API route, a `fetch` call, loading state, error state and cache invalidation, all written by hand. Now:

```ts
"use server";

export async function setFollow(input: unknown) {
  // runs ONLY on the server
}
```

- `"use server"` at the top of a file marks **every export** as a **Server Function**. It can also go at the top of an `async` function body, for an inline function defined in a Server Component.
- The bundler replaces the function on the client with a **reference**. Calling it sends a POST request with the serialised arguments. The server runs it and returns the serialised result. In Next.js, the same response can carry an updated RSC payload for the page, so the UI and the data update in **one round trip**.
- **Naming:** React calls them **Server Functions**. When one is passed to a form's `action` prop or called inside a transition, it's used as a **Server Action**. Next.js docs say "Server Actions". Same thing.

**A real-life worked example: Kunal taps Follow.** One `POST` carries the action's reference and `{ creatorId, follow: true }`. On the server, `setFollow` validates, reads the session, calls the Core API and calls `refresh()`. The single response brings back `{ ok: true }` **and** a fresh render of the follow slot. On his mobile data that's about 300 ms, with no API route, no client fetch code and no cache-busting.

> **Boundary check:** Server Actions are `POST`s: never cached, and Next.js dispatches them from one client one at a time (check the docs). They're for changing data. Reading data belongs in Server Components or route handlers.

**Edge cases and exceptions:**

- **Deploys change action IDs.** A tab opened before a deploy can call an action the new server doesn't recognise. Catch that error and offer "Reload to get the latest version".
- **Request size limits.** Next.js caps action bodies (1 MB by default at the time of writing; `serverActions.bodySizeLimit`). Upload videos straight to storage, not through an action.

#### Progressive enhancement

`<form action={serverFunction}>` works **before JavaScript loads**. The browser submits the form natively; the server runs the action and returns the new page. After hydration, React intercepts the submit and does it without a full reload. On Savita's patchy connection, "Add to bag" works even if the JavaScript is still downloading. (`useActionState` takes an optional **permalink** argument to support this; see section 6.)

#### Every Server Function is a public endpoint

> **Watch out!** A Server Function looks like a function call, but it's an **HTTP endpoint that anyone on the internet can call with any arguments**. The fact that your UI only calls `setFollow` with a real creator id means nothing. Inside **every** Server Function:
>
> 1. **Validate** every argument with a schema (Zod). Treat it as untrusted input.
> 2. **Authenticate**: who is calling? Read the session on the server; never accept a user id as an argument.
> 3. **Authorise**: is this caller allowed to do *this* to *that* resource? Don't take a creator id for "edit my profile"; derive it from the session.
> 4. **Never trust client-sent prices, roles or totals.** Don't even accept them.
> 5. **Rate-limit** expensive actions ([resilience](#sd-resilience)) and **return minimal data** and generic errors.

Next.js adds defence in depth (check its data security guide for your version): it compares the `Origin` header with the host to block cross-site POSTs, it doesn't expose actions your code never uses, and it encrypts values that inline actions close over. None of that is authorisation. That's your job.

> **Production war story:** **React2Shell, December 2025 (real event).** On 3 December 2025, **CVE-2025-55182** was published with a CVSS score of **10.0**: unauthenticated remote code execution through **Server Function endpoints**. It affected React's RSC packages (`react-server-dom-webpack`, `-parcel` and `-turbopack`) in 19.0, 19.1.0–19.1.1 and 19.2.0, and reached frameworks that bundle them, including Next.js 15 and 16. The first patched versions (19.0.1, 19.1.2, 19.2.1) closed the RCE but were still exposed to new issues in the same code. Follow-up advisories on 11 December 2025 covered denial of service (CVE-2025-55184, CVE-2025-67779) and source-code exposure (CVE-2025-55183), and another denial-of-service issue (CVE-2026-23864) followed on 26 January 2026. The patched baselines are **19.0.4, 19.1.5 and 19.2.4** and later. The lessons PulseStream took: **your framework bundles React's server packages**, so you must track them; **patch and redeploy fast**; a WAF rule is only a stopgap; keep an **SBOM** and dependency alerts. [Chapter 15](#react-security) tells PulseStream's side of the emergency patch.

### 6. The React 19 Action hooks

**In plain English:** three small hooks that remember the last result, know when a form is busy, and show the likely answer early.

**The everyday analogy:** a busy café counter. Your receipt is the last result (`useActionState`), the "making your order" light is `useFormStatus`, and "it's on its way" before it leaves the kitchen is `useOptimistic`. Where the analogy breaks: the café can be wrong, so every optimistic answer needs a "sorry, we're out" plan.

React 19 ships a small toolkit for Actions. Here's what each one does.

#### `useActionState`: the result of the last submit

```tsx
const [state, formAction, isPending] = useActionState(addToCart, initialState, permalink);
```

- You give it an action `(previousState, formData) => newState` (often a Server Function) and an initial state.
- It gives back the **current state** (the last result), a **wrapped action** to pass to `<form action>`, and **`isPending`**.
- The optional **permalink** is the URL the form should go to if it's submitted before JavaScript loads (progressive enhancement).

It replaces the old "`useState` for loading, `useState` for error, `useState` for result, `try/catch` in `onSubmit`" dance. [Chapter 10](#react-forms) uses it for small forms such as Invite a teammate; the big Drop-creation form uses React Hook Form.

#### `useFormStatus`: is my parent form submitting?

```tsx
import { useFormStatus } from "react-dom";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? "Adding…" : "Add to bag"}</button>;
}
```

It reads the status of the **nearest parent `<form>`**, a bit like a context. It must be called in a component rendered **inside** the form, not in the component that renders the form. That makes reusable submit buttons trivial.

#### `useOptimistic`: show the answer before the server gives it

When Kunal taps Follow, he shouldn't wait 300 ms on mobile data to see "Following".

```tsx
const [optimistic, setOptimistic] = useOptimistic(actualState, (current, next: boolean) => ({ ...current, following: next }));
```

- While an Action is running, `optimistic` shows the temporary value you set.
- When the Action **finishes**, React goes back to showing `actualState`, the real value from the server. On success, the server's new value has arrived, so nothing visibly changes. On failure, the real value never changed, so the UI **rolls back automatically**.
- You must call `setOptimistic` inside an Action or transition (a form action, or `startTransition`).

The sequence for the Follow button:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant F as FollowButton
  participant S as setFollow Server Action
  participant A as Core API
  K->>F: tap Follow
  F->>F: setOptimistic following true
  Note over F: Shows Following instantly
  F->>S: POST action reference and arguments
  S->>S: validate input, read session
  S->>A: PUT follower
  A-->>S: 204 No Content
  S->>S: refresh uncached data
  S-->>F: result and fresh RSC payload
  F->>F: transition settles, real state replaces optimistic
```

**A real-life worked example: a Follow that fails.** Kunal taps Follow during a busy Drop. At 0 ms the button says "Following". At about 300 ms the action returns `{ ok: false }` because the API answered 429. The transition settles, `optimistic` falls back to the real state, the button says "Follow" again, and "Slow down a little and try again." appears. Nobody wrote rollback code.

> **Boundary check:** optimistic UI is for actions that are reversible and almost always succeed. And `useActionState` queues submissions and runs them in order, so a double tap queues rather than races, but the state lives in the component and vanishes if it unmounts.

**Edge cases and exceptions:**

- **Stale errors.** A message from the last failure must be cleared on retry, which is why `toggle` calls `setError(null)` first.
- **The follower count may not visibly move.** `Intl` compact formatting in `en-IN` shows Anushka's 29.8 million followers as "3 Cr", so a plus one is invisible; the button label carries the feedback.

> **Mini-challenge:** Why does `FollowButton` ignore a tap while `isPending` is true? What would a quick double tap do without the check?

<details><summary>Answer</summary>

The second tap would compute `next` from the optimistic value, now `true`, and send `follow: false`. Kunal meant one Follow, but double taps are common on phones, so he'd end up unfollowed, with the button flickering twice. The guard keeps one request in flight and matches what he meant.

</details>

#### `use()`: read a promise (or a context)

`use(promise)` reads the value of a promise during render. If it isn't resolved yet, the component **suspends** and the nearest `<Suspense>` shows its fallback. If it rejects, the nearest **error boundary** catches it. Unlike hooks, `use` **can be called conditionally**. (It also reads context: `use(ThemeContext)`.)

The killer pattern: a Server Component **starts** a fetch without awaiting it and passes the **promise** to a Client Component. The server doesn't block on it, the promise streams to the client, and the Client Component reads it with `use()`.

```tsx
// Server Component
const dropsPromise = getRecentDrops(creator.id); // not awaited
return <RecentDrops dropsPromise={dropsPromise} />;

// Client Component
const drops = use(dropsPromise);
```

> **Watch out!** Don't create a promise **during render in a Client Component** and pass it to `use()`. Each render creates a new promise, which suspends again, forever. Promises for `use()` should come from a Server Component, a framework, or a cache (like TanStack Query, [Chapter 8](#react-server-state)).

### 7. Suspense, error boundaries, `loading.tsx` and `error.tsx`

**In plain English:** wrap each slow or risky piece of the page, so waiting or failing in one place doesn't blank the whole screen.

**The everyday analogy:** watertight compartments in a ship. A leak floods one compartment, not the hull. Where the analogy breaks: compartments only exist where you built walls, and a leak in the layout floods everything below it.

**Suspense** says "while this part isn't ready, show this fallback". It covers lazy code ([Chapter 11](#react-performance)), data read with `use()` or framework data, and streaming.

**Error boundaries** say "if this part throws, show this instead of a blank page". React still only supports them as **class components** (there's no hook), so most apps use the small `react-error-boundary` library or their framework's version.

Next.js gives you both as **files**:

- **`loading.tsx`** in a route folder wraps that route's page in a Suspense boundary. On navigation, the layout stays interactive and the loading UI shows instantly.
- **`error.tsx`** wraps the route segment in an error boundary. It must be a **Client Component**, and it receives the `error` (in production, server error messages are replaced with a generic message and a `digest` you can look up in your logs) and a `reset` function to retry. (Check the Next.js docs for your version's exact props.)
- **`not-found.tsx`** renders when you call `notFound()`.
- **`global-error.tsx`** catches errors in the root layout itself.

Conceptually, Next.js nests them like this for each route segment:

```tsx
<Layout>
  <ErrorBoundary fallback={<Error />}>
    <Suspense fallback={<Loading />}>
      <Page />
    </Suspense>
  </ErrorBoundary>
</Layout>
```

So an error in the page is caught *inside* the layout: the navigation bar survives, and only the page area shows the error.

**A real-life worked example: the clips API returns 500.** The creator page has a Suspense boundary per section but an error boundary only at the route (`error.tsx`). So when `getClips` throws, the whole page, header and Drops included, becomes "We couldn't load this creator". Wrap `ClipGrid` in its own error boundary and only the clips area shows "Clips are taking a break"; the name, bio and Follow button stay. Put error boundaries where a failure is survivable.

> **Boundary check:** error boundaries catch errors during rendering. They don't catch errors in event handlers, in `setTimeout` callbacks, or inside a Server Action (return a result for those, as `setFollow` does).

**Edge cases and exceptions:**

- **`error.tsx` doesn't catch its own segment's layout.** An error in `layout.tsx` goes to the parent segment's boundary, and in the root layout to `global-error.tsx`.
- **`reset()` re-renders on the client only.** If the failure came from server data, refresh the route as well (check the Next.js error-handling docs for the current pattern).

### 8. Next.js 16 App Router essentials

**In plain English:** folders are routes, special file names are behaviours, and caching is something you switch on per function.

**The everyday analogy:** a building with standard room names. Put a file called `loading.tsx` in a folder and the building knows it's the waiting room. Where the analogy breaks: the names change between major versions (`middleware.ts` became `proxy.ts`), so last year's floor plan may be wrong.

Next.js **16.4.x** is the current stable line (use the latest patch). The pieces PulseStream uses:

- **File-system routes.** `app/creators/[handle]/page.tsx` is the page for `/creators/anushka`. `layout.tsx` wraps pages and **persists across navigations** (it doesn't re-render or lose state).
- **Default exports.** Pages, layouts, `loading.tsx`, `error.tsx` and `not-found.tsx` must use **default exports**. That's the framework's convention and the one exception to our named-exports rule.
- **Async `params`.** Since Next.js 15, `params` and `searchParams` are **Promises**. You `await params` in the page.
- **Route handlers** (`route.ts`) export `GET`, `POST` and other functions that take a Web `Request` and return a `Response`. Use them for webhooks, the RUM endpoint from Chapter 11, and the mobile app. For your own UI's mutations, prefer Server Actions.
- **Metadata API.** Export a `metadata` object or a `generateMetadata` function from a page or layout: title, description, canonical URL, Open Graph and Twitter cards. There's also an `opengraph-image.tsx` file convention for generating preview images (check the docs).
- **`proxy.ts` replaces `middleware.ts`** (Next.js 16). Export a `proxy` function; it runs on **Node.js** before a request reaches your routes. Use it for redirects, rewrites, headers and *optimistic* auth checks. `middleware.ts` is deprecated but kept for the Edge runtime.
- **Turbopack** is the default bundler for development and builds since 16.0. The minimum Node.js version is 20.9.

> **Watch out!** `proxy.ts` is a **gatekeeper at the door, not the security guard in every room**. A real 2025 Next.js advisory (CVE-2025-29927) showed that middleware-only authorisation could be bypassed with a crafted header. Use the proxy for cheap redirects, and **always** check authorisation again in the page, the data function and the Server Action.

#### Cache Components: `"use cache"`, `cacheLife` and tags

With **`cacheComponents: true`** (on by default for new `create-next-app` projects since 16.4; Next.js has said version 17 will make it the default everywhere, so check the release notes), the rule is simple: **nothing is cached unless you say so.**

- **`"use cache"`** at the top of a file, a component or an async function caches its output. The cache key includes its arguments (which must be serialisable) and the values it closes over.
- **`cacheLife("hours")`** inside the cached scope sets how long it stays fresh. There are built-in profiles such as `"seconds"`, `"minutes"`, `"hours"`, `"days"`, `"weeks"` and `"max"`, and you can define your own. (Check the docs for each profile's exact stale, revalidate and expire times.)
- **`cacheTag("creator:anushka")`** labels the entry so you can invalidate it later.
- **`updateTag(tag)`** (Server Actions only) expires the tag **and** makes the current request read fresh data: **read-your-writes**. Anushka edits her bio and sees the new one immediately.
- **`revalidateTag(tag, "max")`** marks the tag stale with **stale-while-revalidate** semantics: the next visitors get the cached version while it refreshes in the background. The one-argument form is deprecated; pass a profile.
- **`refresh()`** (Server Actions only) refreshes the **uncached** parts of the page for the client, without touching the cache.
- Runtime data (`cookies()`, `headers()`, `searchParams`) can't be read inside a `"use cache"` scope. Read it outside and pass plain values in, or keep that part **uncached inside a Suspense boundary**.

This is how **partial prerendering** works in Next.js 16: at build time, everything static or cached becomes the **static shell**; uncached, per-request parts become **holes** inside Suspense boundaries that stream in per request. If you read runtime data outside a Suspense boundary, the build tells you. (Check the Cache Components docs for the exact rules in your version.)

```mermaid
flowchart LR
  subgraph SHELL["Static shell, prerendered and cached"]
    L["Root layout"]
    H["Creator header<br/>use cache, hours"]
    G["Clip grid<br/>use cache, minutes"]
  end
  subgraph HOLES["Dynamic holes, per request, streamed"]
    F["Follow state and count<br/>reads the session"]
    B["Cart badge<br/>reads the session"]
  end
  L --> H
  L --> G
  H -.->|"Suspense"| F
  L -.->|"Suspense"| B
```

> **Aha!** The cache decision is now **per component and per function**, written next to the code that fetches the data. Gauri can cache the shell at Front Door for anonymous visitors ([networking and CDN](#sd-networking)), and the personal holes still come fresh.

**A real-life worked example: Anushka edits her bio, two ways.** With `revalidateTag("creator:anushka", "max")`, the tag goes stale but her next page load still serves the cached header while it refreshes, so she sees her old bio, presses Save again, and messages support. With `updateTag`, the same request reads fresh data and she sees the new bio at once. Visitors, meanwhile, get the cheap stale-while-revalidate behaviour from the clip webhook. Use the tool that matches who is looking. (Why invalidation is the hard part is in [System Design · Caching](#sd-caching/h-5-invalidation-the-hard-part).)

> **Boundary check:** when you self-host, the default `"use cache"` store lives in each server's memory (check the self-hosting docs). With four instances behind Front Door, each has its own copy, and a tag expired on one isn't expired on the others unless you configure a shared cache handler.

**Edge cases and exceptions:**

- **Arguments are the cache key.** Pass an object containing a timestamp or a request id and every call is a miss. Pass ids and plain values.
- **`params` is a Promise.** Forget the `await` and a URL ends up containing `[object Promise]`; typed props catch this at build time.

> **Mini-challenge:** Gauri scales PulseStream Web to four instances with the default cache. Anushka's bio edit lands on instance 2, which calls `updateTag`. Who still sees the old bio, and for how long?

<details><summary>Answer</summary>

Anyone served by instances 1, 3 or 4, until their own `cacheLife("hours")` entries expire, plus anyone getting HTML that Front Door cached. Anushka herself sees the new bio only while her requests hit instance 2. The fix is a shared cache handler, so tags expire everywhere, plus a purge or short edge lifetime for profile HTML.

</details>

### 9. React 19 document metadata and resource preloading

**In plain English:** any component can now say "put this in the page's head" or "start downloading this early", and React sorts out the order.

**The everyday analogy:** wedding guests passing notes to the MC, who reads them in the right order instead of everyone shouting at once. Where the analogy breaks: in Next.js the Metadata API is already the MC, and two MCs talk over each other.

Outside Next.js (for example in PulseBoard, a Vite SPA), React 19 handles the `<head>` for you:

- **Document metadata.** Render `<title>`, `<meta>` and `<link>` **anywhere** in your components; React **hoists** them into `<head>`. No more `react-helmet`.
- **Stylesheet precedence.** `<link rel="stylesheet" href="..." precedence="default">` lets React insert stylesheets in the right order and wait for them before revealing content that needs them.
- **Resource preloading.** `preload`, `preinit`, `preconnect` and `prefetchDNS` from `react-dom` tell the browser about resources early. Call them during render; React de-duplicates them and, during SSR, places the hints early in the stream.

```tsx
import { preconnect, preload } from "react-dom";

export function CampaignPage({ campaign }: { campaign: { name: string; heroUrl: string } }) {
  preconnect("https://media.pulsestream.example");
  preload(campaign.heroUrl, { as: "image", fetchPriority: "high" });
  return (
    <>
      <title>{`${campaign.name} · PulseBoard`}</title>
      <meta name="robots" content="noindex" />
      <img src={campaign.heroUrl} alt="" width={1200} height={400} />
    </>
  );
}
```

In Next.js, prefer the **Metadata API** for `<head>` tags: it understands layouts, merging and streaming.

**A real-life worked example: a PulseBoard campaign page.** The `preconnect` lets the browser open the connection to the media host while React is still rendering, and the `preload` fetches the hero at high priority. On a laptop on office Wi-Fi that might save 100 ms (illustrative); on Savita's patchy data, a connection set-up can cost far more. The `title` also updates the tab and history entry as Anushka's team switches campaigns.

> **Boundary check:** a `title` rendered by a client-side SPA helps tabs, history and screen readers, not crawlers that don't run JavaScript. For SEO you still need server-rendered HTML.

**Edge cases and exceptions:**

- **Preloads you never use** waste the visitor's data, and browsers warn about them in the console. Preload only what the first screen needs.
- **A preload with the wrong `as` value** can download the file twice. Match `as` to how the resource is really used.

### 10. When NOT to use Server Components, and how others do it

**In plain English:** Server Components shine on public, read-mostly pages. A private, live, all-interactive dashboard gains little from them and pays for a server it didn't need.

**The everyday analogy:** you don't build a restaurant kitchen to run a vending machine. Where the analogy breaks: PulseBoard still has servers behind it (Sid's API); it just doesn't need React rendering on one.

**PulseBoard stays a Vite SPA.** Here's the reasoning you gave Aarav:

- It's **behind a login**: no SEO, no link previews.
- Nearly **every widget is interactive**: filters, editable tables, drag-to-zoom charts.
- Its numbers are **live** over WebSockets; the server-render would be stale in a second.
- Heavy **client state** (filters in the URL, TanStack Query caches, undo stacks) lives in the browser anyway.
- RSC would add a **Node.js server tier** to run, scale and patch, for very little gain. A static SPA on **Static Web Apps** is cheaper and simpler ([Chapter 16](#react-azure-deploy)).

The same reasoning as a map, using the examples from the strategy table in section 1. The placements are judgement calls, not measurements:

```mermaid
quadrantChart
  title Where PulseStream pages sit
  x-axis Read mostly --> Interactive and live
  y-axis Private behind login --> Public and shared
  quadrant-1 Server shell with client islands
  quadrant-2 Cached Server Components
  quadrant-3 Server-rendered per request
  quadrant-4 SPA territory
  Help pages: [0.1, 0.8]
  Creator profiles: [0.3, 0.92]
  Order history: [0.25, 0.2]
  PulseBoard: [0.88, 0.12]
```

| Approach | Model | Ships JS for | Good fit |
|---|---|---|---|
| **Next.js App Router** | Server Components by default, Client Components as islands of interactivity, Server Actions, Cache Components | Client Components only | Public, content-heavy React apps with SEO needs |
| **React Router v8, Framework mode** | Route `loader` and `action` functions run on the server; route components render on the server and hydrate (its RSC support is still marked unstable) | Every route component | Data-driven apps that want web-standard forms and loaders (shape only, check the React Router v8 docs) |
| **Angular SSR with hydration** | Server rendering, hydration and incremental hydration with `@defer` triggers (see the Angular track) | The whole component tree, hydrated lazily | Angular teams; check the Angular docs for current features |
| **Astro islands** | Static HTML by default; individual "islands" (React, Vue or Svelte components) hydrate with directives such as `client:visible` | Islands only | Content sites, docs, marketing pages |
| **TanStack Start** | Full-stack React on TanStack Router with server functions (check its current stability notes) | Route components | Teams already deep in TanStack Router |
| **Vite SPA** | Everything renders in the browser | Everything | Dashboards behind a login, like PulseBoard |

**A real-life worked example: the morning React2Shell landed.** PulseStream Web and the onboarding microsite needed emergency patches, redeploys and a WAF stopgap. PulseBoard, static files on Static Web Apps with no Server Components, needed nothing ([Chapter 15](#react-security)). A server tier you don't run is a server tier you don't patch at 09:05.

> **Boundary check:** "SPA" isn't a vow never to render on a server. PulseBoard's public sign-up page could be a static HTML page. The decision is per route, not per company.

> **Legacy vs modern:** In the Next.js **Pages Router**, data loading lived in `getServerSideProps`, `getStaticProps` and `getInitialProps`, and **every** page component shipped to the browser. In the **App Router**, the component *is* the data loader (`async` Server Components), and only Client Components ship. API routes for your own mutations become Server Actions; `react-helmet` becomes React 19 metadata or the Metadata API; `ReactDOM.hydrate` (removed in React 19) becomes `hydrateRoot`; and in Next.js 16, `middleware.ts` becomes `proxy.ts`.

## Trade-offs and anti-patterns

### Each concept at a glance

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **SSR / streaming** | Real HTML fast, close to the data | Public pages, SEO, slow devices | Logged-in dashboards with live data | Fast first paint, crawlable | Server cost, hydration valley |
| **SSG / ISR / Cache Components** | Do the work once, serve it many times | Content that's the same for many visitors | Per-user or second-by-second data | CDN-fast, cheap | Staleness; invalidation design |
| **Server Components** | Zero client JS for display-only UI | Data-heavy, read-mostly UI | Highly interactive widgets | Smaller bundles, direct data access | New mental model; server tier to run and patch |
| **Client Components** | Interactivity | Inputs, state, effects, browser APIs | Display-only content | Full React | Ship JS, hydrate |
| **Server Actions** | Mutations without hand-written APIs | Forms, buttons in a Next.js app | Public APIs for other clients (use route handlers or your API) | One round trip, progressive enhancement | Public endpoints: validation and auth are on you |
| **`useOptimistic`** | Instant feedback | Likes, follows, toggles, chat sends | Payments, stock reservation, anything that mustn't lie | Feels instant, auto rollback | Must design the failure message |
| **`use()` with passed promises** | Don't block the server on slow data | Non-critical sections | Data needed for metadata or above-the-fold | Streams naturally | Needs Suspense and error boundaries |

### Common mistakes

1. **`"use client"` at the top of a layout or page.** Everything below becomes client code; you've rebuilt the SPA with extra steps. Push the directive down to the interactive leaves.
2. **Importing a server module from a Client Component.** Without `server-only`, secrets can end up in the bundle.
3. **Passing non-serialisable props** (class instances, event handlers) from Server to Client Components.
4. **Sequential `await`s in a Server Component.** `await a(); await b(); await c();` is a server-side waterfall. Start them together with `Promise.all`, or split them into sibling components with their own Suspense boundaries.
5. **No Suspense boundaries.** One slow query blocks the whole page.
6. **Trusting Server Action input.** Ids, quantities, roles and prices from the client are attacker-controlled.
7. **Authorisation only in `proxy.ts`.** It's a first filter, not your security model.
8. **Caching personal data in a shared cache.** Reading the session inside `"use cache"` doesn't work, and passing a user id in to "make it work" fills a shared cache with personal data. Keep per-user parts uncached inside Suspense.
9. **`useFormStatus` in the component that renders the form.** It reads the *parent* form; put it in a child.
10. **Creating promises during client render for `use()`.**
11. **Hydration mismatches from time, randomness and locale.** And silencing them with `suppressHydrationWarning` everywhere instead of fixing them.
12. **Optimistic UI for things that must not lie.** "Added to bag" before stock is reserved is fine; "Payment successful" before PayFlex confirms is not.
13. **Leaving React's server packages unpatched** because "we don't use Server Actions much". Your framework still bundles them.

### How to choose

> **The rule:** Render on the server what is **public, shared and read-mostly**; cache it as close to the user as its freshness allows. Ship JavaScript only for what is **interactive**, as small Client Component leaves. Keep **personal** data uncached and inside Suspense. Keep apps that are **private, live and interactive** end-to-end as SPAs.

```mermaid
flowchart TB
  Q1{"Needs SEO or<br/>link previews?"}
  Q1 -->|"no"| Q2{"Behind login, live data,<br/>mostly interactive?"}
  Q2 -->|"yes"| SPA["Vite SPA<br/>like PulseBoard"]
  Q2 -->|"no"| Q3
  Q1 -->|"yes"| Q3{"Same content for<br/>most visitors?"}
  Q3 -->|"yes, changes rarely"| ST["Cached Server Components<br/>use cache with long cacheLife"]
  Q3 -->|"mostly, with personal parts"| PP["Static shell plus<br/>personal holes in Suspense"]
  Q3 -->|"no, per request"| DY["Dynamic Server Components<br/>streamed with Suspense"]
  ST --> I["Interactive bits as small<br/>Client Components"]
  PP --> I
  DY --> I
```

> **Mini-challenge:** Ishaan wants a public **live Drop page**: shareable, with a preview image, a product card, a chat that updates every second, and a "people watching" count. Where does each part go?

<details><summary>Answer</summary>

Metadata and the product card: Server Components, cached briefly and tagged by Drop, so previews and crawlers get real HTML. The chat and watcher count: Client Component leaves fed by a WebSocket, because second-by-second data is stale before a server render finishes. The viewer's Add to bag state: an uncached hole inside Suspense. A server shell with client islands, like the top-right quadrant of the map above.

</details>

## The production code

PulseStream Web on **Next.js 16.4.x** (use the latest patch) with **React 19.3**, TypeScript `strict`. All Next.js-specific code below is **shape only — check the Next.js 16 docs for your version**; file conventions and cache APIs have moved quickly across releases.

As in every chapter, we type props on the parameter instead of using `React.FC`: it adds nothing since React 18 removed its implicit `children`, and it makes generics and parameter defaults clumsier.

```text
app/
  layout.tsx
  creators/[handle]/
    page.tsx              Server Component, metadata,
                          streamed sections
    CreatorHeader.tsx     Server Component
    ViewerFollowSlot.tsx  Server Component, dynamic,
                          per viewer
    ClipGrid.tsx          cached Server Component
    loading.tsx  error.tsx  not-found.tsx
  actions/
    follow.ts  cart.ts  profile.ts   Server Actions
  api/revalidate/route.ts   signed webhook from
                            the Core API
components/
  FollowButton.tsx  AddToCartForm.tsx
  RecentDrops.tsx  DropCountdown.tsx  skeletons.tsx
lib/
  auth.ts  core-api.ts  types.ts
  data/creators.ts
proxy.ts
next.config.ts
```

### 1. Configuration

**`next.config.ts`**

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true, // default for new apps since 16.4; explicit for clarity
  reactCompiler: true, // Chapter 11; needs babel-plugin-react-compiler installed
  output: "standalone", // for App Service or Container Apps, Chapter 16
  images: {
    remotePatterns: [{ protocol: "https", hostname: "media.pulsestream.example" }],
  },
};

export default nextConfig;
```

### 2. Server-only plumbing

**`lib/core-api.ts`**

```ts
import "server-only";

type CoreApiOptions = Omit<RequestInit, "headers"> & {
  sessionToken?: string;
  correlationId?: string;
  timeoutMs?: number;
};

/** The one way Next.js talks to the ASP.NET Core API (the BFF pattern, see services-gateways). */
export async function coreApi(
  path: string,
  { sessionToken, correlationId, timeoutMs = 3_000, ...init }: CoreApiOptions = {},
): Promise<Response> {
  const baseUrl = process.env.CORE_API_URL;
  if (!baseUrl) throw new Error("CORE_API_URL is not set");

  const headers = new Headers({ accept: "application/json" });
  if (init.body !== undefined) headers.set("content-type", "application/json");
  if (sessionToken) headers.set("authorization", `Bearer ${sessionToken}`);
  if (correlationId) headers.set("x-correlation-id", correlationId);

  return fetch(new URL(path, baseUrl), {
    ...init,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
}
```

**`lib/types.ts`** (shared by server and client; no secrets, no `server-only`)

```ts
export type Creator = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  verified: boolean;
};

export type DropStatus = "upcoming" | "live" | "ended";

export type DropSummary = {
  id: string;
  title: string;
  coverUrl: string;
  startsAt: string; // ISO 8601
  status: DropStatus;
};

export type Clip = { id: string; title: string; thumbnailUrl: string; views: number };
```

**`lib/auth.ts`**

```ts
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { z } from "zod";
import { coreApi } from "./core-api";

const ViewerSchema = z.object({
  id: z.uuid(),
  handle: z.string(),
  status: z.enum(["active", "suspended"]),
  roles: z.array(z.enum(["viewer", "creator", "moderator"])),
});

export type Viewer = z.infer<typeof ViewerSchema>;
export type Session = { token: string; viewer: Viewer };

/**
 * One session lookup per request, however many components ask (React's cache()).
 * The cookie is httpOnly and set by the BFF login flow (Chapter 15).
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get("__Host-ps_session")?.value;
  if (!token) return null;

  const response = await coreApi("/me", { sessionToken: token });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Session lookup failed with ${response.status}`);

  return { token, viewer: ViewerSchema.parse(await response.json()) };
});
```

### 3. Cached data functions

**`lib/data/creators.ts`**

```ts
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { coreApi } from "../core-api";
import type { Clip, Creator, DropSummary } from "../types";

const CreatorSchema = z.object({
  id: z.uuid(),
  handle: z.string(),
  displayName: z.string(),
  bio: z.string(),
  avatarUrl: z.url(),
  coverUrl: z.url(),
  verified: z.boolean(),
});

const DropSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  coverUrl: z.url(),
  startsAt: z.iso.datetime(),
  status: z.enum(["upcoming", "live", "ended"]),
});

const ClipSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  thumbnailUrl: z.url(),
  views: z.number().int().nonnegative(),
});

/** Public profile: the same for everyone, changes rarely. Invalidated by tag. */
export async function getCreator(handle: string): Promise<Creator | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(`creator:${handle}`);

  const response = await coreApi(`/creators/${encodeURIComponent(handle)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Creator lookup failed with ${response.status}`);
  return CreatorSchema.parse(await response.json());
}

export async function getRecentDrops(creatorId: string): Promise<readonly DropSummary[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`creator-drops:${creatorId}`);

  const response = await coreApi(`/creators/${creatorId}/drops?limit=6`);
  if (!response.ok) throw new Error(`Drops lookup failed with ${response.status}`);
  return z.array(DropSchema).parse(await response.json());
}

export async function getClips(creatorId: string): Promise<readonly Clip[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`creator-clips:${creatorId}`);

  const response = await coreApi(`/creators/${creatorId}/clips?limit=24`);
  if (!response.ok) throw new Error(`Clips lookup failed with ${response.status}`);
  return z.array(ClipSchema).parse(await response.json());
}

/** Handles to prerender at build: the most-visited profiles. */
export async function getTopCreatorHandles(limit: number): Promise<readonly string[]> {
  const response = await coreApi(`/creators/top?limit=${limit}`);
  if (!response.ok) return [];
  return z.array(z.object({ handle: z.string() })).parse(await response.json()).map((c) => c.handle);
}
```

> **Aha!** Notice what is **not** cached: anything about the viewer, and the follower count. The count changes thousands of times a minute for Anushka; caching it would make the Follow button's count jump backwards after an optimistic update. It's read fresh, per request, from Sid's Redis-backed counter, inside a Suspense boundary.

### 4. The creator profile page

**`app/creators/[handle]/page.tsx`**

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecentDrops } from "@/components/RecentDrops";
import { ClipGridSkeleton, FollowSkeleton, RecentDropsSkeleton } from "@/components/skeletons";
import { getCreator, getRecentDrops, getTopCreatorHandles } from "@/lib/data/creators";
import { ClipGrid } from "./ClipGrid";
import { CreatorHeader } from "./CreatorHeader";
import { ViewerFollowSlot } from "./ViewerFollowSlot";

type CreatorPageProps = { params: Promise<{ handle: string }> };

/** Prerender the most-visited profiles at build time; others render on first request. */
export async function generateStaticParams() {
  const handles = await getTopCreatorHandles(500);
  return handles.map((handle) => ({ handle }));
}

export async function generateMetadata({ params }: CreatorPageProps): Promise<Metadata> {
  const { handle } = await params;
  const creator = await getCreator(handle); // same cached call as the page: no second request
  if (!creator) return { title: "Creator not found", robots: { index: false } };

  const title = `${creator.displayName} (@${creator.handle})`;
  const description = creator.bio.length > 155 ? `${creator.bio.slice(0, 152)}…` : creator.bio;
  const url = `/creators/${creator.handle}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      title,
      description,
      url,
      images: [{ url: creator.coverUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [creator.coverUrl] },
  };
}

export default async function CreatorPage({ params }: CreatorPageProps) {
  const { handle } = await params;
  const creator = await getCreator(handle);
  if (!creator) notFound();

  // Start the fetch, don't await it: the promise streams to the client.
  const dropsPromise = getRecentDrops(creator.id);

  return (
    <main className="creator-page">
      <CreatorHeader creator={creator}>
        <Suspense fallback={<FollowSkeleton />}>
          <ViewerFollowSlot creatorId={creator.id} handle={creator.handle} />
        </Suspense>
      </CreatorHeader>

      <section aria-labelledby="drops-title">
        <h2 id="drops-title">Recent Drops</h2>
        <Suspense fallback={<RecentDropsSkeleton />}>
          <RecentDrops dropsPromise={dropsPromise} />
        </Suspense>
      </section>

      <section aria-labelledby="clips-title">
        <h2 id="clips-title">Clips</h2>
        <Suspense fallback={<ClipGridSkeleton />}>
          <ClipGrid creatorId={creator.id} />
        </Suspense>
      </section>
    </main>
  );
}
```

**`app/creators/[handle]/CreatorHeader.tsx`** (a Server Component: no directive, no JavaScript shipped)

```tsx
import Image from "next/image";
import type { ReactNode } from "react";
import type { Creator } from "@/lib/types";

type CreatorHeaderProps = { creator: Creator; children: ReactNode };

export function CreatorHeader({ creator, children }: CreatorHeaderProps) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      name: creator.displayName,
      alternateName: `@${creator.handle}`,
      description: creator.bio,
      image: creator.avatarUrl,
    },
  };

  return (
    <header className="creator-header">
      {/* The cover is the LCP element: load it eagerly at high priority.
          (Next.js has changed its own "priority" prop over time; check the Image docs.) */}
      <Image
        src={creator.coverUrl}
        alt=""
        width={1200}
        height={400}
        loading="eager"
        fetchPriority="high"
        className="cover"
      />
      <Image src={creator.avatarUrl} alt={creator.displayName} width={96} height={96} className="avatar" />
      <h1>
        {creator.displayName}
        {creator.verified && <span aria-label="Verified creator"> ✓</span>}
      </h1>
      <p className="handle">@{creator.handle}</p>
      {/* Plain text: JSX escapes it. Rich-text bios are a Chapter 15 story. */}
      <p className="bio">{creator.bio}</p>
      {children}
      <script
        type="application/ld+json"
        // Escape "<" so a bio can never close the script tag (Chapter 15).
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </header>
  );
}
```

**`app/creators/[handle]/ClipGrid.tsx`** (an async, cached Server Component)

```tsx
import Image from "next/image";
import Link from "next/link";
import { getClips } from "@/lib/data/creators";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact" });

type ClipGridProps = { creatorId: string };

export async function ClipGrid({ creatorId }: ClipGridProps) {
  const clips = await getClips(creatorId);

  if (clips.length === 0) return <p>No clips yet.</p>;

  return (
    <ul className="clip-grid">
      {clips.map((clip) => (
        <li key={clip.id}>
          <Link href={`/clips/${clip.id}`}>
            <Image src={clip.thumbnailUrl} alt="" width={320} height={568} loading="lazy" />
            <span className="clip-title">{clip.title}</span>
            <span className="clip-views">{compact.format(clip.views)} views</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

**`app/creators/[handle]/ViewerFollowSlot.tsx`** (dynamic: reads the session, so it lives inside Suspense)

```tsx
import Link from "next/link";
import { z } from "zod";
import { FollowButton } from "@/components/FollowButton";
import { getSession } from "@/lib/auth";
import { coreApi } from "@/lib/core-api";

const FollowInfo = z.object({ following: z.boolean(), followers: z.number().int().nonnegative() });

type ViewerFollowSlotProps = { creatorId: string; handle: string };

export async function ViewerFollowSlot({ creatorId, handle }: ViewerFollowSlotProps) {
  const session = await getSession();

  if (!session) {
    return (
      <Link className="follow-login" href={`/login?next=${encodeURIComponent(`/creators/${handle}`)}`}>
        Log in to follow
      </Link>
    );
  }

  try {
    const response = await coreApi(`/creators/${creatorId}/follow-info`, { sessionToken: session.token });
    if (!response.ok) return null; // the profile still works without the button
    const info = FollowInfo.parse(await response.json());
    return <FollowButton creatorId={creatorId} following={info.following} followers={info.followers} />;
  } catch {
    // A timeout throws instead of returning a response. Degrade the same way.
    return null;
  }
}
```

### 5. Follow: a Server Action plus `useOptimistic`

**`app/actions/follow.ts`**

```ts
"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { coreApi } from "@/lib/core-api";

const FollowInput = z.object({
  creatorId: z.uuid(),
  follow: z.boolean(),
});

export type FollowResult = { ok: true } | { ok: false; message: string };

export async function setFollow(input: unknown): Promise<FollowResult> {
  // 1. Validate: the argument came over the network from anyone.
  const parsed = FollowInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That didn't work. Please try again." };

  // 2. Authenticate from the server-side session, never from an argument.
  const session = await getSession();
  if (!session) return { ok: false, message: "Please log in to follow creators." };

  // 3. Authorise.
  if (session.viewer.status !== "active") return { ok: false, message: "Your account can't follow right now." };

  const { creatorId, follow } = parsed.data;
  const response = await coreApi(`/me/following/${creatorId}`, {
    method: follow ? "PUT" : "DELETE",
    sessionToken: session.token,
  });

  if (response.status === 429) return { ok: false, message: "Slow down a little and try again." };
  if (!response.ok && response.status !== 404) return { ok: false, message: "That didn't work. Please try again." };

  // Re-render the uncached parts of the page (the follow slot) with fresh data.
  refresh();
  return { ok: true };
}
```

**`components/FollowButton.tsx`**

```tsx
"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setFollow } from "@/app/actions/follow";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

type FollowView = { following: boolean; followers: number };

type FollowButtonProps = FollowView & { creatorId: string };

export function FollowButton({ creatorId, following, followers }: FollowButtonProps) {
  const [optimistic, setOptimistic] = useOptimistic<FollowView, boolean>(
    { following, followers },
    (current, next) =>
      current.following === next
        ? current
        : { following: next, followers: current.followers + (next ? 1 : -1) },
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    if (isPending) return; // one request at a time
    const next = !optimistic.following;
    setError(null);
    startTransition(async () => {
      setOptimistic(next); // instant "Following"
      const result = await setFollow({ creatorId, follow: next });
      if (!result.ok) setError(result.message); // the optimistic value rolls back on its own
    });
  }

  return (
    <div className="follow">
      <button type="button" aria-pressed={optimistic.following} onClick={toggle}>
        {optimistic.following ? "Following" : "Follow"}
      </button>
      <span className="follower-count">{compact.format(optimistic.followers)} followers</span>
      {error && (
        <p role="alert" className="follow-error">
          {error}
        </p>
      )}
    </div>
  );
}
```

> **Try this yourself:** In DevTools, throttle the network to "Slow 4G" and make `setFollow` return `{ ok: false }`. Tap Follow: it flips to "Following" instantly, then flips back with the error when the action finishes. You wrote no rollback code.

### 6. Add to bag: Zod validation, auth checks and `useActionState`

Here's one tap on "Add to bag", from the form to the Core API and back. The action checks before it calls anything, and the API makes the business decision:

```mermaid
sequenceDiagram
  participant S as Savita
  participant F as AddToCartForm
  participant A as addToCart Server Action
  participant C as Core API
  S->>F: picks a size and taps Add to bag
  F->>A: POST FormData, natively or after hydration
  A->>A: getSession, then check the account is active
  A->>A: safeParse productId, size and quantity
  A->>C: POST /me/cart/items with the session token
  alt stock and limits allow it
    C-->>A: cartCount
    A->>A: refresh so the cart badge re-renders
    A-->>F: status added
  else 409, 403 or 429
    C-->>A: sold out, limit reached or too busy
    A-->>F: status rejected with a friendly message
  end
```

**`app/actions/cart.ts`**

```ts
"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { coreApi } from "@/lib/core-api";

const AddToCartInput = z.object({
  productId: z.uuid(),
  size: z.string().regex(/^UK(?:[3-9]|1[0-3])(?:\.5)?$/, "Pick a size"),
  quantity: z.coerce.number().int().min(1).max(2),
  // Note: no price, no total, no discount. The server never accepts them.
});

const CartResponse = z.object({ cartCount: z.number().int().nonnegative() });

export type AddToCartState =
  | { status: "idle" }
  | { status: "added"; cartCount: number }
  | { status: "invalid"; fieldErrors: { productId?: string[]; size?: string[]; quantity?: string[] } }
  | { status: "rejected"; message: string };

export async function addToCart(_previous: AddToCartState, formData: FormData): Promise<AddToCartState> {
  // 1. Authenticate.
  const session = await getSession();
  if (!session) return { status: "rejected", message: "Please log in to add items to your bag." };

  // 2. Authorise the caller for this kind of action.
  if (session.viewer.status !== "active") {
    return { status: "rejected", message: "Your account can't buy right now. Contact support." };
  }

  // 3. Validate every field. FormData is attacker-controlled.
  const parsed = AddToCartInput.safeParse({
    productId: formData.get("productId"),
    size: formData.get("size"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  // 4. Business rules live in the Core API: is the Drop live, is there stock,
  //    is the per-customer limit reached? The BFF passes the session; the API decides.
  const response = await coreApi("/me/cart/items", {
    method: "POST",
    sessionToken: session.token,
    body: JSON.stringify(parsed.data),
  });

  if (response.status === 409) return { status: "rejected", message: "Sold out in that size." };
  if (response.status === 403) return { status: "rejected", message: "You've reached the limit for this Drop." };
  if (response.status === 429) return { status: "rejected", message: "Lots of people are shopping. Try again in a moment." };
  if (!response.ok) return { status: "rejected", message: "Something went wrong. Please try again." };

  const { cartCount } = CartResponse.parse(await response.json());
  refresh(); // the cart badge in the layout is uncached; re-render it
  return { status: "added", cartCount };
}
```

**`components/AddToCartForm.tsx`**

```tsx
"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { addToCart, type AddToCartState } from "@/app/actions/cart";

const initialState: AddToCartState = { status: "idle" };

type SizeOption = { value: string; label: string; inStock: boolean };

type AddToCartFormProps = {
  productId: string;
  sizes: readonly SizeOption[];
  /** Where a no-JavaScript submit lands: the product page itself. */
  permalink: string;
};

export function AddToCartForm({ productId, sizes, permalink }: AddToCartFormProps) {
  const [state, formAction, isPending] = useActionState(addToCart, initialState, permalink);
  const sizeError = state.status === "invalid" ? state.fieldErrors.size?.[0] : undefined;

  return (
    <form action={formAction} className="add-to-cart" aria-busy={isPending}>
      <input type="hidden" name="productId" value={productId} />

      <fieldset aria-describedby={sizeError ? "size-error" : undefined}>
        <legend>Size</legend>
        {sizes.map((size) => (
          <label key={size.value} className="size-option">
            <input type="radio" name="size" value={size.value} disabled={!size.inStock} required />
            {size.label}
            {!size.inStock && <span className="visually-hidden"> (sold out)</span>}
          </label>
        ))}
      </fieldset>
      {sizeError && (
        <p id="size-error" role="alert">
          {sizeError}
        </p>
      )}

      <label>
        Quantity
        <select name="quantity" defaultValue="1">
          <option value="1">1</option>
          <option value="2">2</option>
        </select>
      </label>

      <SubmitButton />

      <p role="status" aria-live="polite">
        {state.status === "added" ? `Added. ${state.cartCount} in your bag.` : ""}
      </p>
      {state.status === "rejected" && <p role="alert">{state.message}</p>}
    </form>
  );
}

function SubmitButton() {
  // Reads the status of the parent <form>; must be a child of it.
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? "Adding…" : "Add to bag"}
    </button>
  );
}
```

> **Aha!** Because `formAction` wraps a Server Function, this form works **before** the JavaScript arrives: on Savita's slow connection the browser posts it natively, and the server answers with the updated page. Once hydrated, React takes over: no reload, a pending button and a polite status message. ([Chapter 13](#react-a11y-design-system) covers the accessibility details.)

### 7. Editing a bio with `updateTag` (read-your-writes)

**`app/actions/profile.ts`**

```ts
"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { coreApi } from "@/lib/core-api";

const BioInput = z.object({ bio: z.string().trim().min(1).max(280) });

export type BioState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "invalid"; message: string }
  | { status: "rejected"; message: string };

export async function updateBio(_previous: BioState, formData: FormData): Promise<BioState> {
  const session = await getSession();
  if (!session) return { status: "rejected", message: "Please log in." };
  if (!session.viewer.roles.includes("creator")) {
    return { status: "rejected", message: "Only creators have a public bio." };
  }

  const parsed = BioInput.safeParse({ bio: formData.get("bio") });
  if (!parsed.success) return { status: "invalid", message: "Bios are 1 to 280 characters." };

  // Authorisation by construction: we update "my" profile. There is no creator id
  // in the form for an attacker to change (no insecure direct object reference).
  const response = await coreApi("/me/creator-profile", {
    method: "PATCH",
    sessionToken: session.token,
    body: JSON.stringify({ bio: parsed.data.bio }),
  });
  if (!response.ok) return { status: "rejected", message: "Couldn't save. Please try again." };

  // Expire the cached profile AND read fresh data in this request:
  // Anushka sees her new bio immediately, not after a stale render.
  updateTag(`creator:${session.viewer.handle}`);
  return { status: "saved" };
}
```

### 8. `use()` with a promise from the server, and a hydration-safe countdown

**`components/RecentDrops.tsx`**

```tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import { use } from "react";
import type { DropSummary } from "@/lib/types";
import { DropCountdown } from "./DropCountdown";

type RecentDropsProps = { dropsPromise: Promise<readonly DropSummary[]> };

export function RecentDrops({ dropsPromise }: RecentDropsProps) {
  // Suspends until the server's promise resolves; a rejection goes to the error boundary.
  const drops = use(dropsPromise);

  if (drops.length === 0) return <p>No Drops yet. Follow to hear about the first one.</p>;

  return (
    <ul className="drop-strip">
      {drops.map((drop) => (
        <li key={drop.id} data-status={drop.status}>
          <Link href={`/drops/${drop.id}`}>
            <Image src={drop.coverUrl} alt="" width={240} height={240} />
            <span className="drop-title">{drop.title}</span>
            {drop.status === "upcoming" && <DropCountdown startsAt={drop.startsAt} />}
            {drop.status === "live" && <span className="live-badge">Live now</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

**`components/DropCountdown.tsx`** (no directive needed: it's imported by a client module)

```tsx
import { useSyncExternalStore } from "react";

// A tiny shared clock store: one interval for every countdown on the page.
// `now` starts empty, so Date.now() never runs on the server.
let now: number | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, 1_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

const getSnapshot = (): number | null => (now ??= Date.now()); // stable until the next tick
const getServerSnapshot = (): number | null => null; // server AND hydration render: no clock

// Explicit locale and time zone: the server's defaults differ from the viewer's.
const absolute = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

type DropCountdownProps = { startsAt: string };

export function DropCountdown({ startsAt }: DropCountdownProps) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const start = Date.parse(startsAt);

  if (current === null) {
    // Identical on server and during hydration: no mismatch.
    return <time dateTime={startsAt}>{absolute.format(start)} IST</time>;
  }

  const seconds = Math.max(0, Math.floor((start - current) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  return (
    <time dateTime={startsAt} aria-label={`Starts in ${h} hours ${m} minutes`}>
      {seconds === 0 ? "Starting…" : `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`}
    </time>
  );
}
```

> **Mini-challenge:** Why does `getServerSnapshot` return `null` instead of `Date.now()`?

<details><summary>Answer</summary>

The server renders at one moment, and the browser hydrates seconds later. If both computed a countdown from "now", the text would differ and hydration would mismatch. Returning `null` makes the server render and the hydration render **identical** (the absolute time). Right after hydration, React switches to `getSnapshot` and the live countdown takes over.

</details>

**`components/skeletons.tsx`** (no directive: usable from server and client)

```tsx
export function FollowSkeleton() {
  return <div className="skeleton follow-skeleton" aria-hidden="true" />;
}

export function RecentDropsSkeleton() {
  return (
    <ul className="drop-strip" aria-hidden="true">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="skeleton drop-skeleton" />
      ))}
    </ul>
  );
}

export function ClipGridSkeleton() {
  return (
    <ul className="clip-grid" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="skeleton clip-skeleton" />
      ))}
    </ul>
  );
}
```

### 9. Loading, error and not-found files

**`app/creators/[handle]/loading.tsx`**

```tsx
import { ClipGridSkeleton, RecentDropsSkeleton } from "@/components/skeletons";

export default function CreatorLoading() {
  return (
    <main className="creator-page" aria-busy="true">
      <div className="skeleton header-skeleton" />
      <RecentDropsSkeleton />
      <ClipGridSkeleton />
    </main>
  );
}
```

**`app/creators/[handle]/error.tsx`**

```tsx
"use client";

import { useEffect } from "react";

type CreatorErrorProps = {
  // In production, server errors arrive with a generic message and a digest.
  error: Error & { digest?: string };
  reset: () => void;
};

export default function CreatorError({ error, reset }: CreatorErrorProps) {
  useEffect(() => {
    // Send to client telemetry (Application Insights in Chapter 16). Never show raw messages.
    console.error("creator-page-error", { digest: error.digest });
  }, [error]);

  return (
    <main className="creator-page">
      <div role="alert" className="error-panel">
        <h1>We couldn't load this creator</h1>
        <p>It's not you. Please try again in a moment.</p>
        {error.digest && <p className="error-ref">Reference: {error.digest}</p>}
        <button type="button" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </main>
  );
}
```

**`app/creators/[handle]/not-found.tsx`**

```tsx
import Link from "next/link";

export default function CreatorNotFound() {
  return (
    <main className="creator-page">
      <h1>No creator here</h1>
      <p>This profile doesn't exist or has moved.</p>
      <Link href="/explore">Explore creators</Link>
    </main>
  );
}
```

### 10. Root layout with a dynamic cart badge

**`app/layout.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getSession } from "@/lib/auth";
import { coreApi } from "@/lib/core-api";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.pulsestream.example"),
  title: { default: "PulseStream", template: "%s · PulseStream" },
  description: "Watch creators, join live Drops and shop what they wear.",
};

async function CartBadge() {
  const session = await getSession();
  if (!session) return <Link href="/login">Log in</Link>;

  let count = 0;
  try {
    const response = await coreApi("/me/cart/count", { sessionToken: session.token, timeoutMs: 1_000 });
    if (response.ok) count = ((await response.json()) as { count: number }).count;
  } catch {
    // A slow count must never break the root layout: show the badge without a number.
  }
  return (
    <Link href="/bag" className="cart-badge">
      Bag{count > 0 ? ` (${count})` : ""}
    </Link>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/">PulseStream</Link>
          <Suspense fallback={<span className="cart-badge" aria-hidden="true" />}>
            <CartBadge />
          </Suspense>
        </header>
        {children}
      </body>
    </html>
  );
}
```

> **Mini-challenge:** `CartBadge` sets a 1-second timeout and then catches any error. Why not let a timeout throw, as most data functions in this chapter do?

<details><summary>Answer</summary>

`CartBadge` lives in the **root layout**. The root segment's `error.tsx` doesn't catch errors in its own layout, so a throw would fall through to `global-error.tsx` and replace every page on the site with an error screen because a badge was slow. `AbortSignal.timeout` makes `fetch` reject rather than return a response, so checking `response.ok` alone isn't enough. `ViewerFollowSlot` catches for the same reason: its comment promises the profile works without the button.

</details>

### 11. `proxy.ts`: redirects, an optimistic gate and correlation ids

**`proxy.ts`** (Next.js 16; shape only)

```ts
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "__Host-ps_session"; // the __Host- prefix: Secure, Path=/, no Domain (Ch 15)

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Old SPA URLs (/c/anushka) move permanently to the new routes. Keeps SEO equity.
  if (pathname.startsWith("/c/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(/^\/c\//, "/creators/");
    return NextResponse.redirect(url, 308);
  }

  // 2. Optimistic gate: no session cookie, no point rendering /account.
  //    This is NOT the security check; the page and every action check again.
  if (pathname.startsWith("/account") && !request.cookies.has(SESSION_COOKIE)) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(login);
  }

  // 3. Correlation id for every request, passed to the app and back to the browser.
  const correlationId = request.headers.get("x-correlation-id") ?? crypto.randomUUID();
  const forwarded = new Headers(request.headers);
  forwarded.set("x-correlation-id", correlationId);

  const response = NextResponse.next({ request: { headers: forwarded } });
  response.headers.set("x-correlation-id", correlationId);
  return response;
}

export const config = {
  // Skip static assets and images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|avif)$).*)"],
};
```

### 12. A route handler: signed revalidation webhook

When a creator uploads a clip through the mobile app, the Core API calls this endpoint so the cached clip grid refreshes.

**`app/api/revalidate/route.ts`**

```ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { z } from "zod";

const Event = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("creator-profile"), handle: z.string().regex(/^[a-z0-9_.]{2,30}$/) }),
  z.object({ kind: z.literal("creator-clips"), creatorId: z.uuid() }),
  z.object({ kind: z.literal("creator-drops"), creatorId: z.uuid() }),
]);

function validSignature(body: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(createHmac("sha256", secret).update(body).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.REVALIDATE_WEBHOOK_SECRET; // from Key Vault, Chapter 16
  if (!secret) return new Response(null, { status: 500 });

  const body = await request.text();
  if (!validSignature(body, request.headers.get("x-pulsestream-signature") ?? "", secret)) {
    return new Response(null, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }

  const parsed = Event.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });

  const event = parsed.data;
  const tag =
    event.kind === "creator-profile"
      ? `creator:${event.handle}`
      : event.kind === "creator-clips"
        ? `creator-clips:${event.creatorId}`
        : `creator-drops:${event.creatorId}`;

  // Stale-while-revalidate: visitors keep getting the cached page while it refreshes.
  revalidateTag(tag, "max");
  return Response.json({ revalidated: tag });
}
```

That's the third way the profile's data changes. All three side by side, each with its own tool:

```mermaid
flowchart LR
  subgraph W1["Anushka edits her bio"]
    b1["updateBio<br/>Server Action"] --> b2["updateTag<br/>creator:handle"]
    b2 --> b3["Cache expired, and this request<br/>reads fresh: read-your-writes"]
  end
  subgraph W2["A clip arrives from the mobile app"]
    c1["Core API calls the webhook<br/>signed with HMAC"] --> c2["Route handler checks<br/>signature and payload"]
    c2 --> c3["revalidateTag<br/>creator-clips, max"]
    c3 --> c4["Visitors keep the cached grid<br/>while it refreshes"]
  end
  subgraph W3["Follow or Add to bag"]
    f1["setFollow or addToCart"] --> f2["refresh"]
    f2 --> f3["Uncached follow slot and<br/>cart badge re-render"]
  end
```

### The results (illustrative, field data four weeks after the move)

| Metric, creator profile pages, mobile p75 | SPA | Next.js App Router |
|---|---|---|
| JavaScript downloaded | 2.1 MB (about 640 KB compressed) | about 190 KB |
| LCP | 6.8 s | 1.9 s |
| INP | 240 ms | 110 ms |
| Link previews with name and image | No | Yes |
| Profiles ranking first for the creator's name | Rare | Most |

### Production guardrails

- [ ] **Every Server Function validates, authenticates and authorises** inside the function. Code review rejects any action without a Zod schema and a session check.
- [ ] **No ids for "my" resources in forms or arguments.** Derive the user and their resources from the server-side session.
- [ ] **No prices, totals or roles accepted from the client**, ever.
- [ ] **`import "server-only"`** at the top of every module that touches secrets, sessions or internal APIs.
- [ ] **`"use client"` only on interactive leaves.** A lint or review check flags it in `layout.tsx` and `page.tsx`.
- [ ] **Per-user data never goes into `"use cache"`.** It stays uncached inside Suspense.
- [ ] **Every slow section has its own Suspense boundary**, and every route has `loading.tsx` and `error.tsx`.
- [ ] **Metadata comes from the same cached data function as the page**, and link previews are tested with the real preview tools before launch.
- [ ] **`proxy.ts` is never the only authorisation check.**
- [ ] **Webhooks that revalidate are signed** (HMAC, constant-time comparison) and include a timestamp to stop replays.
- [ ] **React and Next.js are on the latest patch**: at least the patched React baselines (19.0.4, 19.1.5, 19.2.4 or later lines), with dependency alerts, an SBOM, and a "patch within 24 hours" runbook for critical advisories ([Chapter 15](#react-security)).
- [ ] **Hydration warnings fail CI** in end-to-end tests ([Chapter 14](#react-testing)).
- [ ] **The Next.js server is deployed with `output: "standalone"`** on App Service or Container Apps behind Front Door ([Chapter 16](#react-azure-deploy)).

## War stories

> **Production war story:** **The cached "Hello, Kunal".** In the first week, a well-meaning change moved the viewer greeting into the cached creator header, passing `viewerName` in as an argument "so the cache works". It did work: the cache key included the name, so nothing leaked, but the cache filled with one entry per viewer per creator and the hit rate collapsed. A second attempt read the name from a module-level variable, which *would* have leaked one viewer's name to others had review not caught it. The rule since: **personal data lives in uncached, Suspense-wrapped components**, full stop.

> **Production war story:** **The layout that went client** (a well-known public pattern). A team adds `"use client"` to the root layout to use one `useState` for a mobile menu. The whole app silently becomes client code again; bundle size triples and Server Component data fetching stops working in that tree. The fix is always the same: extract the menu into its own small Client Component and keep the layout a Server Component.

> **Production war story:** **React2Shell night.** When CVE-2025-55182 landed in December 2025, PulseStream Web had been on Next.js for months. Parth found that the app's React server packages were in an affected range. Dhruv Sinha's pipeline shipped a patched build within hours, and Gauri added a temporary WAF rule at Front Door while it rolled out. A week later the follow-up advisories meant patching again: new issues in the same code left the first patched versions exposed. The full story, and the runbook it produced, is in [Chapter 15](#react-security).

## Interview corner

**Q: What's the difference between SSR and React Server Components?**
SSR produces HTML for the first load; it applies to Client Components too, which then hydrate. RSC decides which components run only on the server and ship no JavaScript; their output is the RSC payload, used both for the first HTML and for client-side navigations. Next.js uses both together. More in [Tier 3](#react-interview-tier3).

**Q: What does `"use client"` actually mean?**
It marks a module as an entry point into the client bundle: that module and everything it imports become client code. It doesn't mean "browser-only"; Client Components still render on the server for the first HTML. Put it on interactive leaves, not layouts.

**Q: Your Server Action takes a `userId` argument. What's wrong?**
Server Functions are public endpoints; anyone can call them with any arguments. The user must come from the server-side session, and every argument must be validated and authorised. Mention React2Shell as a reminder to keep React's server packages patched. See [Tier 2](#react-interview-tier2).

**Q: How does `useOptimistic` roll back on failure?**
It shows the optimistic value only while the Action is pending. When the Action finishes, it shows the real state again. If the server change failed, the real state never changed, so the UI reverts with no extra code.

**Q: Would you build an internal analytics dashboard with Server Components?**
Usually not. Behind a login, no SEO, live data and heavy interactivity mean a SPA is simpler and cheaper to run; PulseBoard is the example. Practise defending the trade-off in [the live-coding and system design page](#react-interview-practical) and [Tier 1](#react-interview-tier1) for the basics.

## Check your understanding

1. What's the difference between SSR and Server Components, in one sentence each?

<details><summary>Answer</summary>

SSR turns components into HTML for the first load, Client Components included. Server Components are components whose code never ships to the browser; their output travels as the RSC payload.

</details>

2. A countdown renders "14m 20s" on the server and "14m 11s" in the browser. What happens, and what's the fix?

<details><summary>Answer</summary>

A hydration mismatch: React re-renders that part on the client. Render the same absolute time on both sides, and switch to the live countdown after hydration (`useSyncExternalStore` with a server snapshot of `null`).

</details>

3. You add `"use client"` to `app/layout.tsx`. What happens?

<details><summary>Answer</summary>

The layout and everything it imports become client code, the bundle grows and those components can no longer fetch data on the server. Move the interactive bit into a small client leaf.

</details>

4. A Server Action takes `creatorId` and a new bio. What must it do before saving?

<details><summary>Answer</summary>

Validate both with a schema, authenticate from the server-side session, and authorise that this user may edit that creator. Better still, take no id at all for "my profile" and derive it from the session, as `updateBio` does.

</details>

5. `updateTag` or `revalidateTag(tag, "max")` after a creator edits her bio?

<details><summary>Answer</summary>

`updateTag`, inside the Server Action, so her own request reads fresh data. `revalidateTag` suits webhooks and background changes, where visitors can see the old version once while it refreshes.

</details>

6. Should PulseBoard move to Server Components?

<details><summary>Answer</summary>

No. It's behind a login, live and almost entirely interactive, so a static SPA on Static Web Apps is simpler, cheaper and has no React server to patch.

</details>

## Key takeaways

1. **A SPA makes every phone build the page.** Crawlers, link previews and budget phones all lose.
2. **Choose rendering per component**, not per app: cached shells, streamed sections, personal holes.
3. **Hydration needs identical server and client output.** Time, randomness and locale are the usual culprits.
4. **Streaming with Suspense** sends what's ready now and the rest as it arrives, in one response.
5. **Server Components ship no JavaScript.** `"use client"` marks a door into the client bundle; put it on the leaves.
6. **Only serialisable props cross the boundary**, and Server Components can be passed into Client Components as children.
7. **Every Server Function is a public endpoint.** Validate, authenticate and authorise inside each one, and keep React's server packages patched.
8. **`useActionState`, `useFormStatus`, `useOptimistic` and `use()`** remove most hand-written loading, error and rollback code.
9. **Cache Components make caching explicit:** `"use cache"`, `cacheLife`, tags, `updateTag` for read-your-writes, `revalidateTag(tag, profile)` for stale-while-revalidate, `refresh()` for uncached data.
10. **Not everything should be a Server Component.** PulseBoard stays a SPA, and that's the right call.

## Sources

- react.dev, "Server Components": https://react.dev/reference/rsc/server-components
- react.dev, "Server Functions": https://react.dev/reference/rsc/server-functions
- react.dev, "'use client' directive": https://react.dev/reference/rsc/use-client
- react.dev, "'use server' directive": https://react.dev/reference/rsc/use-server
- react.dev, "useActionState": https://react.dev/reference/react/useActionState
- react.dev, "useFormStatus": https://react.dev/reference/react-dom/hooks/useFormStatus
- react.dev, "useOptimistic": https://react.dev/reference/react/useOptimistic
- react.dev, "use": https://react.dev/reference/react/use
- react.dev, "hydrateRoot": https://react.dev/reference/react-dom/client/hydrateRoot
- react.dev, "renderToPipeableStream": https://react.dev/reference/react-dom/server/renderToPipeableStream
- react.dev, "prerender": https://react.dev/reference/react-dom/static/prerender
- react.dev, "useSyncExternalStore": https://react.dev/reference/react/useSyncExternalStore
- react.dev, React DOM APIs including resource preloading: https://react.dev/reference/react-dom
- React blog, "React v19": https://react.dev/blog/2024/12/05/react-19
- React blog, "React 19.2": https://react.dev/blog/2025/10/01/react-19-2
- React blog (security advisories for React Server Components, December 2025): https://react.dev/blog
- NVD, CVE-2025-55182: https://nvd.nist.gov/vuln/detail/CVE-2025-55182
- Next.js blog, "Next.js 16": https://nextjs.org/blog/next-16
- Next.js docs, App Router: https://nextjs.org/docs/app
- Next.js docs, `use cache`: https://nextjs.org/docs/app/api-reference/directives/use-cache
- Next.js docs, `cacheLife`: https://nextjs.org/docs/app/api-reference/functions/cacheLife
- Next.js docs, `updateTag`: https://nextjs.org/docs/app/api-reference/functions/updateTag
- Next.js docs, `revalidateTag`: https://nextjs.org/docs/app/api-reference/functions/revalidateTag
- Next.js docs, `proxy.js`: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Next.js docs, `error.js`: https://nextjs.org/docs/app/api-reference/file-conventions/error
- Next.js docs, `loading.js`: https://nextjs.org/docs/app/api-reference/file-conventions/loading
- Next.js docs, `generateMetadata`: https://nextjs.org/docs/app/api-reference/functions/generate-metadata
- Next.js docs, route handlers: https://nextjs.org/docs/app/api-reference/file-conventions/route
- Next.js blog, "How to Think About Security in Next.js": https://nextjs.org/blog/security-nextjs-server-components-actions
- React Router docs: https://reactrouter.com
- Angular docs, server-side rendering: https://angular.dev/guide/ssr
- Astro docs, islands architecture: https://docs.astro.build/en/concepts/islands/
- TanStack Start: https://tanstack.com/start/latest
- Zod docs: https://zod.dev
- web.dev, "Rendering on the Web": https://web.dev/articles/rendering-on-the-web
- Google Search Central, JavaScript SEO basics: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- The Open Graph protocol: https://ogp.me
- OWASP Input Validation Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
