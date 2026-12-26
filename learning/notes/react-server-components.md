---
title: Chapter 12 · SSR, Server Components and React 19
track: React
date: 2026-12-01
summary: Creator profiles must appear in search and show link previews. But the SPA sends 2.1 MB of JavaScript and an empty page. So PulseStream Web moves to the Next.js 16 App Router. Covers rendering strategies, hydration, streaming, React Server Components, Server Actions with useActionState and useOptimistic, use(), error and loading boundaries and Cache Components.
---

On Monday at 09:30, the CEO holds his phone up to the camera. You see a grey box with one word in it. 30 million people have seen it before you. After this chapter, you can decide which parts of a page the server builds and which parts the phone builds. You can also say when the whole change is not worth it.

## Learning objectives

After reading this page, you'll be able to:

- Compare the main ways to render a page.
- Explain hydration and the usual reasons it fails.
- Decide which components run on the server and which in the browser.
- Protect Server Functions as public endpoints.
- Judge when Server Components are not the right choice.

## In short

A single-page app (SPA) sends an empty HTML page and a big bundle (a file of JavaScript). The phone then builds everything. This is very bad for search engines, link previews and cheap phones.

- **Server-side rendering** sends real HTML first.
- **React Server Components** go further. Components that only *show* data run on the server. They send **no JavaScript at all**. Small **Client Components** handle the parts you tap.
- **Server Functions** let a button call the server directly.
- React 19's `useActionState`, `useOptimistic` and `use()` make this feel fast.

This chapter moves PulseStream Web to the **Next.js 16 App Router**. It also explains when *not* to do this (PulseBoard stays a SPA).

## Words you need

| Word | Simple meaning |
|---|---|
| Bundle | The JavaScript files the browser downloads |
| Render | React works out what to show |
| SSR | The server builds the HTML for each request |
| Hydration | React makes server HTML react to taps |
| Streaming | Sending the page in pieces |
| Server Component | A component whose code stays on the server |
| Client Component | A component whose code also goes to the browser |
| Server Function | A server function you can call from the browser |
| Cache | A saved copy, used again to save time |
| CDN | Servers near users that keep saved copies |
| Prerender | Build the HTML before anyone asks |
| LCP | Time until the biggest thing on screen appears |
| Payload | The data sent in a request or response |
| SEO | Work to show up well in search engines |

## The crisis

Look first at what people see in this meeting. The code comes later.

**Year 3, three weeks after the Mega Drop. Monday, 09:30.**

Twenty people are on the call, with coffee. Some cameras are on. The plan says "Mega Drop retro (review meeting), 10 minutes". It will take longer.

Rajesh (CEO) starts the weekly meeting. He holds his phone up to the camera.

> **Rajesh:** "Priya shared her PulseStream profile link with 30 million people on another app. This is what they saw."

The link preview is a grey box with one word: **PulseStream**. There is no photo, name or bio (short description).

> **Rajesh:** "Her manager sent me this screenshot with three question marks. That was our biggest chance of free advertising this year."

There is more bad news.

- **Search.** A Google search for "priya rathore pulsestream" shows her profile at position 14. The title is "PulseStream" and the description is "Loading…". There are **2 million** creator profiles. Almost none appear for the creator's own name.
- **Raju**, in Pune, shares a creator's link in his college WhatsApp group. The preview is blank. Nobody taps it.
- **Geeta** has a cheap Android phone and weak mobile data. She taps a shared profile link. The server sends a 1 KB HTML file with an empty `div`. Then the phone downloads **2.1 MB of JavaScript** (about 640 KB compressed). It reads and runs it. *Then* it asks the API for the profile, *then* it draws. She sees a white screen for **9.8 seconds** and a loading spinner until **12.4 seconds**.

Suresh (SRE lead) shares data from real users. On creator profile pages, **LCP at the 75th percentile is 6.8 seconds** on mobile (good is 2.5). And **41%** of visitors from shared links leave before anything appears.

> **Ritu (network and edge):** "At Front Door, we could detect crawlers (programs that read web pages) and give them a page built in advance."
>
> **Karan (Web Platform lead):** "Google's own docs call that 'dynamic rendering'. They say it is a temporary trick, not a long-term solution. And it does nothing for Geeta."
>
> **Vivek (full-stack TypeScript):** "The real fix is to send real HTML. I have built a test version of the creator page on Next.js 16 with Server Components. The server renders the header and clips. Only the Follow button reacts to taps. The page sends about 190 KB of JavaScript instead of 2.1 MB."
>
> **Mohan (PulseBoard PM):** "Are we moving PulseBoard too? Please say no. I already have a plan full of work."
>
> **You:** "No. PulseBoard needs a login, so nobody searches for it. Everything on it is interactive and live. It stays a Vite SPA. PulseStream Web is the opposite. It is public, shared, important for search, and mostly read-only. Server Components are made for exactly that."
>
> **Meera (CTO):** "Then this is the plan. Vivek owns the Next.js server side and the Server Actions. Karan moves the pages one route at a time. Ritu, we now need to cache the HTML at the edge (servers near users) for visitors who are not logged in. And nobody releases a Server Action without input checks and a permission check. I read the security warnings too."

> **Aha!** With a SPA, **every visitor's phone** must build the page. Some crawlers will not do it, and weak phones can hardly do it. Server rendering moves this work to **your** computers. It happens once, close to the data.

## How it works in plain English

Two questions go with you from here to the end: who builds this part of the page, and what must the phone still download for it?

> [!IMPORTANT]
> A Server Function can be called from outside your app. Check who the user is and what they send, every time.

### 1. Five ways to render a page

**In plain English:** every web page needs HTML. The questions are: who builds it, and how long can we reuse it? It can be built by the visitor's phone, by your build server, or by your server for each request.

**The everyday analogy:** think of a restaurant.

- **Client-side rendering (CSR)** is a **meal kit**. You get a box of ingredients and a recipe card, and you cook at home. Your plate is empty until you finish. The time depends on *your* kitchen. Geeta's kitchen is small.
- **Static site generation (SSG)** is **sandwiches made early in the morning** and kept in a fridge. They are served at once and are the same for everyone. But they may be a few hours old.
- **Incremental static regeneration (ISR)** is the same fridge with a **"best before 10 minutes"** rule. After 10 minutes, the next customer still gets the old sandwich at once. Meanwhile the kitchen makes a new one for the customer after that. This is **stale-while-revalidate** (show the old copy while you make a new one), as in [the caching chapter](#sd-caching).
- **Server-side rendering (SSR)** is **cooked when you order**. It is fresh and personal. But every customer waits, and the kitchen works for every customer.
- **Partial prerendering (PPR)** is a plate that arrives **at once** with the ready parts (bread, salad from the fridge). It has **marked empty places** for the hot food. The kitchen sends that food as soon as it is ready.

**Hydration** is the waiter bringing the knife and fork. The food looks ready when it arrives. But you cannot eat (click, type) until the knife and fork arrive.

But a restaurant serves one table at a time. A CDN serves the same morning sandwich to a million people at once. That is why cached pages are so cheap. It is also why one mistake in a cached page reaches a million people.

| Strategy | HTML made | First paint | Fresh? | Server cost | SEO and previews | PulseStream example |
|---|---|---|---|---|---|---|
| **CSR** | In the browser, after JS runs | Slow, worst on cheap phones | Yes | Lowest | Poor | PulseBoard (behind login) |
| **SSG** | At build time | Fastest, cached on a CDN | As old as the last build | None per request | Excellent | Help pages, legal pages |
| **ISR** | At build, updated after a time or on demand | Fast | A little old, with a limit | Low | Excellent | Creator profiles (public parts) |
| **SSR** | For each request | Good, but waits for data | Yes | Highest | Excellent | Order history, personal pages |
| **PPR** | Fixed frame at build, changing parts for each request | Frame at once, other parts arrive after | Frame is cached, other parts are fresh | Medium | Excellent | Creator profile: cached header plus the viewer's Follow state |

```mermaid
flowchart TB
  subgraph CSR["CSR: Geeta's phone does everything"]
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

> **Aha!** You no longer choose one method for the whole app. In the Next.js App Router you choose **for each component**. The creator header is cached for hours. The clip grid is cached for minutes. The viewer's Follow state is made fresh for each request. All of this is on one page.

**A real-life worked example: Priya's link, served two ways.** Say 300,000 people tap her profile in the first hour (illustrative: 1% of 30 million).

- With plain SSR, that is 300,000 renders and 300,000 profile reads from the Core API.
- With the header cached for an hour, it is about one render for each cache each hour. The only work for each request is the small Follow part for signed-in viewers.

The page and HTML are the same. But the server does many times less work for the public part.

> **Boundary check:** these names say where the HTML comes from, not how fresh the data is. A cached page frame can be an hour old. An SSR page can be slow for everyone. And HTML that a CDN may cache must never contain personal data.

**Edge cases and exceptions:**

- **You cannot prerender 2 million profiles** during one build. Prerender the top 500 (`generateStaticParams`). Render the others on their first request.
- **Stale-while-revalidate shows one old page on purpose.** This is fine for visitors. It is wrong for the creator who just changed her bio. Section 8's `updateTag` solves this for her.

### 2. Hydration, and why it breaks

**In plain English:** the server sends a picture of the page. Hydration is React bringing that picture to life by connecting to every element. It works only if what React draws matches the picture exactly.

**The everyday analogy:** in a play, the stage is built before the audience arrives. The actors must come in and stand on their marks. If there is a door where the script says window, that scene is built again during the play. React does not stop the whole play, though. It rebuilds only the part that does not match. And then the client does work that you hoped to avoid.

The server sends HTML and the browser shows it at once. But this HTML is "dead": it has no click handlers and no state.

**Hydration** is React in the browser doing three things:

- it walks through the existing HTML;
- it builds its component tree to match;
- it attaches the event handlers.

In code, it is `hydrateRoot(container, <App />)` instead of `createRoot`. Frameworks call it for you.

Hydration expects one thing: **the browser renders exactly what the server rendered.** If they differ, you get a **hydration mismatch**. React 19 reports it as one clear list of differences, not many warnings. It fixes it by rendering that part again on the client. The server's work for that part is lost.

Common causes:

| Cause | Example | Fix |
|---|---|---|
| Time | "Drop starts in 14 minutes" calculated with `Date.now()` | Show a fixed time from the server. Switch to a countdown after hydration. |
| Random values | ids made with `Math.random()` | Use `useId()` for ids |
| Checking where the code runs | `typeof window !== "undefined" ? A : B` during render | Read browser-only values after hydration (`useSyncExternalStore` with a server snapshot, or an effect) |
| Locale and time zone | `toLocaleString()` with the server's settings | Give `Intl` a fixed locale and time zone |
| Wrong HTML nesting | a `<div>` inside a `<p>` | The browser "fixes" the HTML, so the two trees differ. Fix the markup. |
| Browser extensions | Extensions that add attributes to `<body>` | As a last choice, put `suppressHydrationWarning` on that one element |

The production code includes a Drop countdown that is safe for hydration.

> **Watch out!** There is a strange moment with SSR: the page *looks* ready, but taps do not work yet. They work only after the JavaScript for that part has loaded and hydrated. Sending less client JavaScript (section 4) makes this moment shorter. Selective hydration (section 3) handles the part the user is touching first.

**A real-life worked example: a countdown that cannot agree with itself.**

1. The server renders Priya's next Drop at 19:45:40 IST as "starts in 14m 20s".
2. Geeta's phone finishes downloading the JavaScript and hydrates at 19:45:49. It calculates "14m 11s".
3. The text is different. React reports a mismatch and renders that part again on the client.

The fix in the production code shows a fixed time on both sides. It switches to the live countdown only after hydration.

> **Boundary check:** `suppressHydrationWarning` works only one level deep (that element's own text and attributes). It hides the warning but does not fix the difference. A mismatch high in the tree loses the server's work for everything below it.

**Edge cases and exceptions:**

- **Browser translation tools** change text after the page loads. This can confuse React on later updates. Test with them on. Put text that updates live in its own elements.
- **Edge features that change HTML** (tools that shrink it, added scripts) break hydration in ways you never see on your own computer. Turn them off for hydrated pages. Test through the real edge path.

### 3. Streaming SSR with Suspense

**In plain English:** send each piece of the page when it is ready. Do not wait for the slowest one.

**The everyday analogy:** a waiter brings the starters as soon as they are ready. He does not wait for the slow rice dish. But a starter on the table cannot go back to the kitchen: after the first bytes are sent, you cannot change the HTTP status or headers. If you find a 404 (not found) later, you cannot send a real 404.

Old SSR had a problem. The server had to fetch **all** the data before it sent the first byte. One slow query (the clip grid, 900 ms) delayed the whole page.

**Streaming** fixes this. The server sends the HTML it can make now. For each `<Suspense>` boundary (a part that can wait), it sends the **fallback** (loading view). When that part's data is ready, React sends its HTML **in the same HTTP response**. It adds a tiny script that puts it in the right place.

```mermaid
sequenceDiagram
  participant P as Geeta phone
  participant N as Next.js server
  participant A as Core API
  P->>N: GET /creators/priya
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

Two more features come with it:

- **Selective hydration.** Each Suspense boundary hydrates on its own. Geeta may tap Follow while the rest of the page is still hydrating. Then React hydrates that part first.
- **Batched reveals (React 19.2).** During SSR, React waits a very short time so that streamed parts appear together. Content arrives in fewer, bigger steps. (Check react.dev for the details.)

Behind this are React DOM's streaming server APIs: `renderToPipeableStream` for Node.js streams and `renderToReadableStream` for Web Streams. React 19.2 also added **partial prerendering** APIs (`prerender` and `resume`). You build the fixed frame in advance, then render the changing parts for each request. Next.js builds its Cache Components model on these ideas.

> **Watch out!** Search crawlers and link preview bots read the **finished** HTML. Most of them do not run JavaScript. So they cannot see content that the browser fetches later. Content that the server streams inside Suspense is fine, because it is in the response.
>
> Metadata (`<title>`, Open Graph tags used for previews) must be in the `<head>`. Recent Next.js versions can stream metadata to browsers but make known bots wait for it. Check `htmlLimitedBots` in the Next.js docs for your version. Test with the real preview tools.

**A real-life worked example: three sections, three speeds.** Say the cached header takes 40 ms. Recent Drops take 300 ms and the clip grid takes 900 ms (illustrative, except the 900 ms above).

- Old SSR sends nothing for about 900 ms.
- Streaming sends the frame and header after about 40 ms, the Drops at about 300 ms and the clips at about 900 ms.

"So the page isn't faster?" asks Rajesh.

"The end isn't," says Vivek. "The response ends at the same time in both cases. But Priya's name leaves the server after 40 ms, not after 900."

> **Boundary check:** streaming does not make slow data faster. The response still ends with the slowest query. For example, a clip grid that needs 900 ms still needs 900 ms. Also, anything between server and browser that holds the whole response before sending it (some compression or proxy settings) removes the benefit. Test through the real edge path, not only on localhost.

**Edge cases and exceptions:**

- **Status codes after the first byte.** With `loading.tsx`, the frame is sent before the page code runs. So a `notFound()` in the page cannot change the status from 200. Next.js tells the reader in the streamed content instead, for example with a `noindex` tag. Check the docs for your version. Test 404s with a crawler tool.
- **Too many small boundaries.** Twenty tiny boundaries make the page jump twenty times. Put boundaries around sections that make sense. React 19.2's batched reveals help, but you still need good design.

### 4. React Server Components: what runs where

**In plain English:** components that only *show* things can run on the server and send the result, not their code. Only the parts that react to taps need to go to the phone.

This is the main idea. In the App Router, **components are Server Components by default.**

| | Server Component | Client Component |
|---|---|---|
| How you mark it | Nothing (the default) | Its module, or a module that imports it, starts with `"use client"` |
| Where it runs | Only on the server, at build time or per request | On the server for the first HTML, **and** in the browser |
| Can be `async` and `await` data | Yes | No (use `use()` or a data library) |
| Can read secrets, databases, internal APIs | Yes | Never |
| State, effects, event handlers | No | Yes |
| Browser APIs (`window`, `localStorage`) | No | Yes, after hydration |
| Its code is sent to the browser | **No** | Yes |

**The everyday analogy:** some dishes are fully cooked in the kitchen and arrive finished. No recipe card comes with them. These are **Server Components**. Other dishes come with a small burner, because you cook them at your table. These are **Client Components**, and the burner (their JavaScript) must be carried out. And one thing surprises many people: the burner is also lit in the kitchen first, to make the first HTML. So "client" code must also work on the server.

**A real-life worked example: where Vivek's 190 KB comes from.** Say `CreatorHeader` uses a date library (about 70 KB, illustrative) to print "Joined March 2023". As a Server Component, the library runs on the server. Geeta downloads only the words. `FollowButton` is the one small part that is sent. It is a few KB, plus React's client code and the router, which every page needs once. Each Server Component you keep is code that never reaches her phone.

#### The RSC payload

When Server Components render, the result is not HTML. It is the **RSC payload**. This is a short description of the rendered tree, written as data. It contains:

- the HTML-like elements and text that the Server Components made;
- **references** to Client Components (which code file to load) and the **props** to give them;
- empty places for Suspense parts that will arrive later.

```text
CONCEPTUAL SHAPE ONLY. The real wire format is
internal, compact and changes between versions.

<main>
  <header>
    <h1>"Priya"</h1>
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

On the **first visit**, Next.js turns this payload into HTML on the server (this is SSR). It also puts the payload in the page so React can hydrate. On **later page changes**, the router fetches only the payload. React adds the new tree into the page **without losing client state**. A half-typed comment stays.

> **Aha!** **RSC and SSR are different things that work together.** SSR answers "how do we get HTML for the first load?" RSC answers "which component code never needs to go to the browser?" Client Components are still rendered on the server for the first HTML.

> **Boundary check:** the payload is public. Anyone can read it in DevTools. So everything in it, including props for Client Components, must be safe to show ([Chapter 15](#react-security)).

#### `"use client"` marks a door, not a room

"So this line means: only in the browser?" asks Rohan.

"Many people read it like that," says Vivek. "But it only marks a door."

`"use client"` at the top of a module means: **"this module is a door into the client bundle."** That module, and **everything it imports**, becomes client code. It does not mean "this only runs in the browser". Client Components are also rendered on the server for the first HTML.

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

`DropCountdown` has no directive (special marker line) of its own. But a client module imports it, so it is client code. Put `"use client"` on the **small end components** that need interaction, not on layouts or pages. Each `"use client"` high in the tree pulls everything below it into the bundle.

#### Props that cross the boundary must be serialisable

Props from a Server Component to a Client Component travel over the network in the payload. So they must be serialisable (can be turned into data and sent). React can send:

- primitives (simple values: strings, numbers, bigints, booleans, `undefined`, `null`, and symbols made with `Symbol.for`);
- plain objects and arrays of values it can send, plus `Map`, `Set`, typed arrays and `ArrayBuffer`;
- `Date`;
- **Promises** (the client reads them with `use()`);
- JSX, including Server Components rendered as elements;
- **Server Functions** (links to functions marked `"use server"`).

React cannot send normal functions (such as event handlers), class instances, or objects with a custom prototype. For example, a price can travel to the phone. The function that calculates the discount can't. Pass `creator.id`, not the `creator` model object.

#### Server Components inside Client Components: pass them as children

A Client Component **cannot import** a Server Component, because that would pull server code into the client. But it **can render** one that it receives as `children` or as another prop:

```tsx
// ClientTabs is a Client Component (state for the active tab).
// The panels are Server Components, rendered on the server and passed in as finished output.
<ClientTabs
  clips={<ClipGrid creatorId={creator.id} />}
  about={<CreatorAbout creatorId={creator.id} />}
/>
```

This is the "lift content up" pattern from [Chapter 11](#react-performance). Here it works across the server and browser.

#### Fencing off server code with `server-only`

```ts
import "server-only";
```

Put that line at the top of any module that uses secrets, sessions or internal APIs. If client code imports it, even indirectly, **the build fails**. So a mistake that would put your API key in the bundle becomes a build error. (The opposite package, `client-only`, protects modules that work only in the browser.)

React 19.3 also lets Server Components render a `<Context>` provider. Check react.dev for exactly how the values reach Client Components below it.

> **Boundary check:** Server Components cannot hold state or react to a tap. Moving to a dynamic one needs a trip to the server. Moving work to the server makes the bundle smaller. But it adds server work for each request, unless that work is cached.

**Edge cases and exceptions:**

- **Libraries that use hooks but have no `"use client"`** fail when a Server Component imports them. Export them again from a small file of your own that starts with `"use client"`.
- **Big props are sent twice on the first load:** once as HTML and once in the payload inside the page. Pass the 12 fields the UI needs, not a 2 MB array.

> **Mini-challenge:** A junior developer wants a "Copy profile link" button in the header. So they add `"use client"` to `CreatorHeader.tsx`. What happens to the bundle? What happens to `ViewerFollowSlot`, which the page passes in as `children`? What is a better fix?

<details><summary>Answer</summary>

`CreatorHeader` and everything it imports (the JSON-LD code and any formatting helpers) join the client bundle. Its props must now be serialisable.

`ViewerFollowSlot` stays a Server Component. The page renders it and passes in the finished result. This is the children pattern above.

A better fix is a small `CopyLinkButton` component with its own `"use client"`. Then the header stays on the server.

</details>

### 5. Server Functions and Server Actions

**In plain English:** you write a function that runs on the server. You call it from a button as if it were local. React makes the HTTP request for you.

**The everyday analogy:** a button on a restaurant table. You press it and a waiter takes your order to the kitchen. You never go in. But anyone can press any button with any message. Nothing checks the table unless your code does.

The Follow button must change data on the server. Before, you had to write all of this by hand: an API route, a `fetch` call, loading state, error state and cache clearing. Now:

```ts
"use server";

export async function setFollow(input: unknown) {
  // runs ONLY on the server
}
```

- `"use server"` at the top of a file makes **every export** a **Server Function**. You can also put it at the top of an `async` function body, for a function written inside a Server Component.
- The bundler (the build tool) puts a **reference** in the client in place of the function. Calling it sends a POST request with the arguments. The server runs it and sends back the result. In Next.js, the same response can also carry a new RSC payload for the page. So the UI and data update in **one trip**.
- **Names:** React calls them **Server Functions**. You can give one to a form's `action` prop, or call it inside a transition (an update React can do with low priority). Then it is used as a **Server Action**. Next.js docs say "Server Actions". It is the same thing.

**A real-life worked example: Raju taps Follow.**

1. One `POST` carries the action's reference and `{ creatorId, follow: true }`.
2. On the server, `setFollow` checks the input, reads the session (who is logged in), calls the Core API and calls `refresh()`.
3. One response brings back `{ ok: true }` **and** a new render of the Follow part.

On his mobile data this takes about 300 ms. There is no API route, no client fetch code and no cache clearing.

> **Boundary check:** Server Actions are `POST` requests. They are never cached. Next.js sends them from one client one at a time (check the docs). Use them to change data. Read data in Server Components or route handlers.

**Edge cases and exceptions:**

- **A new deploy changes action IDs.** A tab opened before the deploy may call an action the new server does not know. Catch that error and show "Reload to get the latest version".
- **Request size limits.** Next.js limits the size of action requests (1 MB by default at the time of writing; `serverActions.bodySizeLimit`). Upload videos straight to storage, not through an action.

#### Progressive enhancement

`<form action={serverFunction}>` works **before JavaScript loads**. The browser sends the form itself, the server runs the action and returns the new page. After hydration, React handles the submit without a full page reload. This is progressive enhancement (it works simply first, then better). On Geeta's weak connection, "Add to bag" works even while the JavaScript is still downloading. (`useActionState` takes an optional **permalink** argument to support this. See section 6.)

#### Every Server Function is a public endpoint

> **Watch out!** A Server Function looks like a function call. But it is an **HTTP endpoint that anyone on the internet can call with any arguments**. It does not matter that your UI only calls `setFollow` with a real creator id. Inside **every** Server Function:
>
> 1. **Validate** every argument with a schema (Zod, a checking library). Do not trust it.
> 2. **Authenticate**: who is calling? Read the session on the server. Never accept a user id as an argument.
> 3. **Authorise**: may this caller do *this* to *that* thing? For "edit my profile", do not accept a creator id. Get it from the session.
> 4. **Never trust prices, roles or totals sent by the client.** Do not even accept them. For example, the form sends the product and the size, and the server looks up the price.
> 5. **Rate-limit** (limit how often) expensive actions ([resilience](#sd-resilience)). **Return as little data as possible** and general error messages.

Next.js adds extra protection (check its data security guide for your version):

- it compares the `Origin` header with the host, to block POSTs from other sites;
- it does not expose actions your code never uses;
- it encrypts values that inline actions capture.

None of this is authorisation (checking permission). That is your job.

> **Production war story:** **React2Shell, December 2025 (real event).** On 3 December 2025, **CVE-2025-55182** (a public security flaw number) was published. It had a CVSS score of **10.0** (the most serious). It let attackers with no login run their own code on the server, through **Server Function endpoints**.
>
> - It affected React's RSC packages (`react-server-dom-webpack`, `-parcel` and `-turbopack`) in 19.0, 19.1.0–19.1.1 and 19.2.0.
> - It also affected frameworks that include them, such as Next.js 15 and 16.
> - The first fixed versions (19.0.1, 19.1.2, 19.2.1) stopped the remote code attack, but new problems were found in the same code.
> - More warnings on 11 December 2025 covered denial of service (stopping the service: CVE-2025-55184, CVE-2025-67779) and leaking of source code (CVE-2025-55183).
> - Another denial of service problem (CVE-2026-23864) followed on 26 January 2026.
> - The safe minimum versions are **19.0.4, 19.1.5 and 19.2.4** and later.
>
> What PulseStream learned: **your framework includes React's server packages**, so you must watch their versions. **Patch and redeploy fast.** A WAF (web firewall) rule only helps for a short time. Keep an **SBOM** (list of all parts in your software) and dependency alerts. [Chapter 15](#react-security) tells how PulseStream did the urgent patch.

### 6. The React 19 Action hooks

**In plain English:** three small hooks that remember the last result, know when a form is busy, and show the likely answer early.

**The everyday analogy:** a busy café. Your receipt is the last result (`useActionState`). The "we are making your order" light is `useFormStatus`. "It is on its way" before it leaves the kitchen is `useOptimistic`. But the café can be wrong. So every early answer needs a plan for "sorry, we have none".

React 19 has a small set of tools for Actions. Here is what each one does.

#### `useActionState`: the result of the last submit

```tsx
const [state, formAction, isPending] = useActionState(addToCart, initialState, permalink);
```

- You give it an action `(previousState, formData) => newState` (often a Server Function) and a starting state.
- It returns the **current state** (the last result), a **wrapped action** to pass to `<form action>`, and **`isPending`** (is it still running).
- The optional **permalink** is the URL the form goes to if it is submitted before JavaScript loads (progressive enhancement).

It replaces the old way: one `useState` for loading, one for error, one for result, plus `try/catch` in `onSubmit`. [Chapter 10](#react-forms) uses it for small forms such as Invite a teammate. The big Drop form uses React Hook Form.

#### `useFormStatus`: is my parent form submitting?

```tsx
import { useFormStatus } from "react-dom";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? "Adding…" : "Add to bag"}</button>;
}
```

It reads the status of the **nearest parent `<form>`**, a bit like a context. You must call it in a component rendered **inside** the form, not in the component that draws the form. This makes reusable submit buttons very easy.

#### `useOptimistic`: show the answer before the server gives it

When Raju taps Follow, he should not wait 300 ms on mobile data to see "Following".

```tsx
const [optimistic, setOptimistic] = useOptimistic(actualState, (current, next: boolean) => ({ ...current, following: next }));
```

- While an Action is running, `optimistic` shows the temporary value you set.
- When the Action **finishes**, React shows `actualState` again, the real value from the server. If it worked, the new value has arrived, so you see no change. If it failed, the real value never changed, so the UI **goes back by itself**.
- You must call `setOptimistic` inside an Action or transition (a form action, or `startTransition`).

The steps for the Follow button:

```mermaid
sequenceDiagram
  participant K as Raju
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

**A real-life worked example: a Follow that fails.** Raju taps Follow during a busy Drop.

1. At 0 ms the button says "Following".
2. At about 300 ms the action returns `{ ok: false }` because the API answered 429 (too many requests).
3. The transition ends and `optimistic` goes back to the real state.
4. The button says "Follow" again, and "Slow down a little and try again." appears.

Nobody wrote code to undo the change.

> **Boundary check:** use optimistic UI (showing success early) only for actions that can be undone and almost always work. For example, "Following" may be wrong for a moment. "Paid" may not. Also, `useActionState` puts submissions in a queue and runs them in order. So a double tap waits its turn and does not race. But the state lives in the component and is lost if it unmounts.

**Edge cases and exceptions:**

- **Old error messages.** Clear the last error message before you try again. So `toggle` calls `setError(null)` first.
- **The follower count may not seem to change.** `Intl` short number format in `en-IN` shows Priya's 29.8 million followers as "3 Cr" (3 crore). So one more follower is not visible. The button text gives the feedback.

> **Mini-challenge:** Why does `FollowButton` ignore a tap while `isPending` is true? What would happen with a quick double tap without this check?

<details><summary>Answer</summary>

The second tap would calculate `next` from the optimistic value, which is now `true`. So it would send `follow: false`. Raju wanted to follow once.

But double taps are common on phones, so he would end up not following, and the button would flicker twice. The check allows only one request at a time, which matches what he wanted.

</details>

#### `use()`: read a promise (or a context)

`use(promise)` reads the value of a promise during render.

- If the value is not ready, the component **suspends** (waits), and the nearest `<Suspense>` shows its loading view.
- If the promise fails, the nearest **error boundary** catches the error.
- Unlike hooks, you **can call `use` inside a condition**.
- It can also read context: `use(ThemeContext)`.

The most useful pattern works like this. A Server Component **starts** a fetch but does not wait for it. It passes the **promise** to a Client Component. The server is not blocked. The promise is streamed to the browser, and the Client Component reads it with `use()`.

```tsx
// Server Component
const dropsPromise = getRecentDrops(creator.id); // not awaited
return <RecentDrops dropsPromise={dropsPromise} />;

// Client Component
const drops = use(dropsPromise);
```

> **Watch out!** Do not create a promise **during render in a Client Component** and give it to `use()`. Each render makes a new promise, which suspends again, without end. Promises for `use()` should come from a Server Component, a framework or a cache (such as TanStack Query, [Chapter 8](#react-server-state)).

### 7. Suspense, error boundaries, `loading.tsx` and `error.tsx`

**In plain English:** wrap each slow or risky part of the page. Then waiting or failing in one part does not empty the whole screen.

**The everyday analogy:** a ship has closed rooms with walls. A leak fills one room, not the whole ship. But rooms exist only where you built walls. A leak in the layout fills everything below it.

**Suspense** means "while this part is not ready, show this fallback". It works for lazy code ([Chapter 11](#react-performance)), data read with `use()` or framework data, and streaming.

**Error boundaries** mean "if this part throws an error, show this instead of a blank page". React supports them only as **class components** (there is no hook). So most apps use the small `react-error-boundary` library, or the version from their framework.

Next.js gives you both as **files**:

- **`loading.tsx`** in a route folder puts that route's page inside a Suspense boundary. When you navigate, the layout still works and the loading view shows at once.
- **`error.tsx`** puts that part of the route inside an error boundary. It must be a **Client Component**. It gets the `error` and a `reset` function to try again. In production, server error messages are replaced by a general message and a `digest` (a code) that you can search for in your logs. (Check the Next.js docs for the exact props in your version.)
- **`not-found.tsx`** shows when you call `notFound()`.
- **`global-error.tsx`** catches errors in the root layout itself.

In simple terms, Next.js places them inside each other like this, for each part of the route:

```tsx
<Layout>
  <ErrorBoundary fallback={<Error />}>
    <Suspense fallback={<Loading />}>
      <Page />
    </Suspense>
  </ErrorBoundary>
</Layout>
```

So an error in the page is caught *inside* the layout. The navigation bar stays, and only the page area shows the error.

**A real-life worked example: the clips API returns 500 (server error).** The creator page has a Suspense boundary for each section. But it has only one error boundary, for the whole route (`error.tsx`). So when `getClips` throws, the whole page, with header and Drops, becomes "We couldn't load this creator".

Now wrap `ClipGrid` in its own error boundary. Then only the clips area shows "Clips are taking a break". The name, bio and Follow button stay. Put error boundaries where the page can still be useful after a failure.

> **Boundary check:** error boundaries catch errors during rendering. They do not catch errors in event handlers, in `setTimeout` callbacks or inside a Server Action. For those, return a result, as `setFollow` does.

**Edge cases and exceptions:**

- **`error.tsx` does not catch errors from the layout in its own folder.** An error in `layout.tsx` goes to the parent folder's boundary. An error in the root layout goes to `global-error.tsx`.
- **`reset()` renders again only on the client.** The failure may have come from server data. Then refresh the route too (check the Next.js error handling docs for the current method).

### 8. Next.js 16 App Router essentials

**In plain English:** folders are routes, special file names have special jobs, and you switch on caching for each function.

**The everyday analogy:** a building with standard room names. You put a file called `loading.tsx` in a folder, and the building knows this is the waiting room. But the names change between major versions (`middleware.ts` became `proxy.ts`). So last year's building plan may be wrong.

PulseStream runs on Next.js **16.4.x**. The newest line is **16.5** (since 2 December 2026), so start a new project there and use the latest patch. PulseStream uses these parts:

- **File-system routes.** `app/creators/[handle]/page.tsx` is the page for `/creators/priya`. `layout.tsx` wraps pages and **stays when you move between pages** (it does not re-render or lose state).
- **Default exports.** Pages, layouts, `loading.tsx`, `error.tsx` and `not-found.tsx` must use **default exports**. This is the framework's rule. It is the only exception to our named-exports rule.
- **Async `params`.** Since Next.js 15, `params` and `searchParams` are **Promises**. You `await params` in the page.
- **Route handlers** (`route.ts`) export `GET`, `POST` and other functions. They take a web `Request` and return a `Response`. Use them for webhooks (calls from other services), the RUM (real user monitoring) endpoint from Chapter 11, and the mobile app. For changes made by your own UI, use Server Actions.
- **Metadata API.** Export a `metadata` object or a `generateMetadata` function from a page or layout: title, description, canonical URL (the main address), Open Graph and Twitter cards. There is also an `opengraph-image.tsx` file that makes preview images (check the docs).
- **`proxy.ts` replaces `middleware.ts`** (Next.js 16). Export a `proxy` function. It runs on **Node.js** before a request reaches your routes. Use it for redirects, rewrites, headers and early permission checks. `middleware.ts` is deprecated but still kept for the Edge runtime.
- **Turbopack** is the default build tool for development and builds since 16.0. You need Node.js 20.9 or newer.

> **Watch out!** `proxy.ts` is like a **guard at the front door only, not a guard in every room**. A real 2025 Next.js security warning (CVE-2025-29927) showed that checks done only in middleware could be passed with a specially made header. Use the proxy for cheap redirects. **Always** check permission again in the page, the data function and the Server Action.

#### Cache Components: `"use cache"`, `cacheLife` and tags

With **`cacheComponents: true`** the rule is simple: **nothing is cached unless you ask for it.** It is on by default for new `create-next-app` projects since 16.4. Next.js has said version 17 will make it the default everywhere, so check the release notes.

- **`"use cache"`** at the top of a file, component or async function saves its output. The cache key (the name of the saved copy) includes its arguments (which must be serialisable) and the outside values it uses.
- **`cacheLife("hours")`** inside the cached code sets how long it stays fresh. There are ready settings such as `"seconds"`, `"minutes"`, `"hours"`, `"days"`, `"weeks"` and `"max"`, and you can make your own. (Check the docs for the exact stale, revalidate and expire times.)
- **`cacheTag("creator:priya")`** puts a label on the saved copy, so you can clear it later.
- **`updateTag(tag)`** (Server Actions only) expires the tag **and** makes the current request read new data. This is **read-your-writes** (you see your own change). Priya edits her bio and sees the new one at once.
- **`revalidateTag(tag, "max")`** marks the tag as old, using **stale-while-revalidate**: the next visitors get the saved copy while a new one is made in the background. The form with one argument is deprecated. Pass a setting.
- **`refresh()`** (Server Actions only) updates the **not cached** parts of the page for the browser. It does not touch the cache.
- You cannot read request data (`cookies()`, `headers()`, `searchParams`) inside a `"use cache"` part. Read it outside and pass in simple values, or keep that part **not cached, inside a Suspense boundary**.

This is how **partial prerendering** works in Next.js 16:

- At build time, everything fixed or cached becomes the **static shell** (the fixed frame).
- Parts that are not cached and differ per request become **holes** inside Suspense boundaries. They are streamed for each request.
- If you read request data outside a Suspense boundary, the build tells you.

(Check the Cache Components docs for the exact rules in your version.)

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

> **Aha!** You now decide about caching **for each component and each function**, next to the code that gets the data. Ritu can cache the fixed frame at Front Door for visitors who are not logged in ([networking and CDN](#sd-networking)). The personal parts are still made fresh.

**A real-life worked example: Priya edits her bio, two ways.**

- With `revalidateTag("creator:priya", "max")`, the tag becomes old. But her next page load still shows the saved header while a new one is made. She sees her old bio, presses Save again, and writes to support.
- With `updateTag`, the same request reads new data. She sees the new bio at once.

Visitors still get the cheap stale-while-revalidate behaviour from the clip webhook. Choose the tool based on who is looking. (To learn why clearing caches is hard, see [System Design · Caching](#sd-caching/h-5-invalidation-the-hard-part).)

> **Boundary check:** when you host the app yourself, the default `"use cache"` store is in each server's memory (check the self-hosting docs). With four copies of the app behind Front Door, each has its own saved data. A tag cleared on one is not cleared on the others, unless you set up a shared cache handler.

**Edge cases and exceptions:**

- **The arguments are the cache key.** If you pass an object with a time or a request id, every call misses the cache. For example, 19:45:40 and 19:45:41 make two different copies of the same page. Pass ids and simple values.
- **`params` is a Promise.** If you forget the `await`, a URL ends up with `[object Promise]` in it. Typed props catch this at build time.

> **Mini-challenge:** Ritu runs four copies of PulseStream Web with the default cache. Priya's bio edit goes to copy 2, which calls `updateTag`. Who still sees the old bio, and for how long?

<details><summary>Answer</summary>

Anyone served by copies 1, 3 or 4 sees it until their own `cacheLife("hours")` saved data expires. So does anyone who gets HTML that Front Door saved. Priya sees the new bio only while her requests go to copy 2.

The fix is a shared cache handler, so tags expire everywhere. Also clear the edge cache, or keep profile HTML there for only a short time.

</details>

### 9. React 19 document metadata and resource preloading

**In plain English:** any component can now say "put this in the page's head" or "start this download early". React puts things in the right order.

**The everyday analogy:** wedding guests pass notes to the host, who reads them in the right order, so people do not all shout at once. But in Next.js the Metadata API is already the host. Two hosts would talk over each other.

Outside Next.js (for example in PulseBoard, a Vite SPA), React 19 manages the `<head>` for you:

- **Document metadata.** Write `<title>`, `<meta>` and `<link>` **anywhere** in your components. React **moves them up** into `<head>`. You no longer need `react-helmet`.
- **Stylesheet order.** `<link rel="stylesheet" href="..." precedence="default">` lets React add stylesheets in the right order. React waits for them before it shows content that needs them.
- **Loading files early.** `preload`, `preinit`, `preconnect` and `prefetchDNS` from `react-dom` tell the browser about files early. Call them during render. React removes repeats and, during SSR, puts them early in the stream.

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

In Next.js, use the **Metadata API** for `<head>` tags. It understands layouts, merging and streaming.

**A real-life worked example: a PulseBoard campaign page.** `preconnect` lets the browser connect to the media server while React is still rendering. `preload` gets the main image with high priority. On a laptop on office Wi-Fi this might save 100 ms (illustrative). On Geeta's weak data, setting up a connection can take much longer. The `title` also updates the tab and browser history when Priya's team switches campaigns.

> **Boundary check:** a `title` set by a client-side SPA helps browser tabs, history and screen readers. It does not help crawlers that do not run JavaScript. For search engines you still need HTML from the server.

**Edge cases and exceptions:**

- **Early downloads you never use** waste the visitor's data, and the browser shows warnings. Preload only what the first screen needs.
- **A preload with the wrong `as` value** can download the file twice. Make `as` match how the file is really used.

### 10. When NOT to use Server Components, and how others do it

**In plain English:** Server Components are very good for public pages that people mostly read. A private, live dashboard where everything is interactive gains little. It would pay for a server it did not need.

**The everyday analogy:** you do not build a restaurant kitchen to run a vending machine. PulseBoard still has servers behind it (Amit's API), of course. It just does not need React to render on one.

**PulseBoard stays a Vite SPA.** This is what you told Mohan:

- It is **behind a login**: no search engines, no link previews.
- Almost **every part is interactive**: filters, tables you can edit, charts you drag to zoom.
- Its numbers are **live** over WebSockets. HTML from the server would be old after one second.
- Much **client state** (filters in the URL, TanStack Query caches, undo history) lives in the browser anyway.
- RSC would add a **Node.js server** to run, scale and patch, for very little gain. A static SPA on **Static Web Apps** is cheaper and simpler ([Chapter 16](#react-azure-deploy)).

"What do we lose?" asks Mohan.

"Previews with a photo," you say. "But who shares a link that ends at a login?"

Here is the same reasoning as a map, with the examples from the table in section 1. The positions are opinions, not measurements:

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
| **Next.js App Router** | Server Components by default, Client Components as small interactive parts, Server Actions, Cache Components | Client Components only | Public React apps with much content that need SEO |
| **React Router v8, Framework mode** | Route `loader` and `action` functions run on the server. Route components render on the server and hydrate (its RSC support is still marked unstable). | Every route component | Data-driven apps that want standard web forms and loaders (shape only, check the React Router v8 docs) |
| **Angular SSR with hydration** | Server rendering, hydration and incremental (step by step) hydration with `@defer` triggers (see the Angular track) | The whole component tree, hydrated when needed | Angular teams. Check the Angular docs for current features. |
| **Astro islands** | Static HTML by default. Single "islands" (React, Vue or Svelte components) hydrate with settings such as `client:visible`. | Islands only | Content sites, docs, marketing pages |
| **TanStack Start** | Full-stack React on TanStack Router with server functions (check its current stability notes) | Route components | Teams that already use TanStack Router a lot |
| **Vite SPA** | Everything renders in the browser | Everything | Dashboards behind a login, like PulseBoard |

**A real-life worked example: the morning React2Shell was announced.** PulseStream Web and the onboarding microsite (a small separate site) needed work fast. They needed urgent patches, new deploys and a temporary WAF rule. PulseBoard is static files on Static Web Apps with no Server Components. It needed nothing ([Chapter 15](#react-security)). If you do not run a server, you do not need to patch it at 09:05.

> **Boundary check:** "SPA" does not mean you may never render on a server. PulseBoard's public sign-up page could be a fixed HTML page. You decide for each route, not for the whole company.

> **Legacy vs modern:** In the Next.js **Pages Router**, data loading was in `getServerSideProps`, `getStaticProps` and `getInitialProps`. **Every** page component was sent to the browser.
>
> In the **App Router**, the component itself loads the data (`async` Server Components), and only Client Components are sent. API routes for your own changes become Server Actions. `react-helmet` becomes React 19 metadata or the Metadata API. `ReactDOM.hydrate` (removed in React 19) becomes `hydrateRoot`. In Next.js 16, `middleware.ts` becomes `proxy.ts`.

## Trade-offs and anti-patterns

Server rendering adds work as well as speed. The phone does less, so somebody else does more.

### Each concept at a glance

"Which column is for me?" asks Suresh.

"The last one," says Vivek. "It says who must run and patch the server."

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **SSR / streaming** | Real HTML fast, close to the data | Public pages, SEO, slow devices | Dashboards behind login with live data | Fast first paint, crawlers can read it | Server cost, a wait before taps work |
| **SSG / ISR / Cache Components** | Do the work once, use it many times | Content that is the same for many visitors | Data per user or changing every second | Fast from a CDN, cheap | Old data; you must design cache clearing |
| **Server Components** | No client JS for display-only UI | UI with much data, mostly read | Very interactive parts | Smaller bundles, direct data access | A new way of thinking; a server to run and patch |
| **Client Components** | Interaction | Inputs, state, effects, browser APIs | Display-only content | All of React | Send JS, must hydrate |
| **Server Actions** | Change data without writing APIs by hand | Forms and buttons in a Next.js app | Public APIs for other clients (use route handlers or your API) | One trip, progressive enhancement | Public endpoints: you must check input and permission |
| **`useOptimistic`** | Instant feedback | Likes, follows, toggles, chat messages | Payments, stock holds, anything that must not be wrong | Feels instant, goes back by itself | You must design the failure message |
| **`use()` with passed promises** | Do not block the server on slow data | Less important sections | Data needed for metadata or the first screen | Streams naturally | Needs Suspense and error boundaries |

### Common mistakes

1. **`"use client"` at the top of a layout or page.** Everything below becomes client code. You have built the SPA again, with more steps. Move the line down to the small interactive parts.
2. **Importing a server module from a Client Component.** Without `server-only`, secrets can end up in the bundle.
3. **Passing props that cannot be sent** (class instances, event handlers) from Server to Client Components.
4. **`await`s one after another in a Server Component.** `await a(); await b(); await c();` is a waterfall (each waits for the one before) on the server. Start them together with `Promise.all`, or split them into side-by-side components with their own Suspense boundaries.
5. **No Suspense boundaries.** One slow query blocks the whole page.
6. **Trusting Server Action input.** An attacker controls ids, amounts, roles and prices sent by the client.
7. **Checking permission only in `proxy.ts`.** It is a first filter, not your whole security.
8. **Caching personal data in a shared cache.** Reading the session inside `"use cache"` does not work. If you pass a user id in to "make it work", a shared cache fills with personal data. Keep personal parts not cached, inside Suspense.
9. **`useFormStatus` in the component that draws the form.** It reads the *parent* form, so put it in a child.
10. **Creating promises during client render for `use()`.**
11. **Hydration mismatches from time, random values and locale.** And hiding them everywhere with `suppressHydrationWarning` instead of fixing them.
12. **Optimistic UI for things that must not be wrong.** "Added to bag" before stock is held is fine. "Payment successful" before PayFlex (the payment company) confirms is not.
13. **Not patching React's server packages** because "we don't use Server Actions much". Your framework still includes them.

### How to choose

> **The rule:** Render on the server what is **public, shared and mostly read**. Cache it as near the user as its freshness allows. Send JavaScript only for **interactive** parts, as small Client Components. Keep **personal** data not cached and inside Suspense. Keep apps that are **private, live and interactive** fully as SPAs.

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

> **Mini-challenge:** Rajesh wants a public **live Drop page**. It must be shareable, with a preview image, a product card, a chat that updates every second, and a "people watching" count. Where does each part go?

<details><summary>Answer</summary>

- **Metadata and product card:** Server Components, cached for a short time and tagged by Drop. So previews and crawlers get real HTML.
- **Chat and watcher count:** small Client Components fed by a WebSocket. Data that changes every second is old before a server render ends.
- **The viewer's Add to bag state:** a part that is not cached, inside Suspense.

This is a server frame with client islands, like the top-right square of the map above.

</details>

## The production code

This is the page that Rajesh held up to the camera, built again. Number 4 is the profile. Numbers 5 and 6 are the parts that you tap.

> [!CAUTION]
> Be careful when you cache a component. Keep personal data out of cached parts, so one user never sees another's.

PulseStream Web runs on **Next.js 16.4.x** (use the latest patch) with **React 19.3** and TypeScript `strict`. All Next.js code below is **shape only — check the Next.js 16 docs for your version**. File rules and cache APIs have changed quickly between releases.

As in every chapter, we write prop types on the parameter and do not use `React.FC`. It adds nothing since React 18 removed its automatic `children`. It also makes generic types and default values harder.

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

> **Aha!** Look at what is **not** cached: anything about the viewer, and the follower count. For Priya, the count changes thousands of times a minute. If you cached it, the count on the Follow button would jump backwards after an optimistic update. So it is read fresh for each request, from Amit's counter (stored in Redis, a fast data store), inside a Suspense boundary.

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

> **Try this yourself:** In DevTools, slow the network to "Slow 4G" and make `setFollow` return `{ ok: false }`. Tap Follow. It changes to "Following" at once. When the action finishes, it changes back and shows the error. You wrote no code to undo it.

### 6. Add to bag: Zod validation, auth checks and `useActionState`

This is one tap on "Add to bag", from the form to the Core API and back. The action checks everything before it calls anything. The API makes the business decision:

```mermaid
sequenceDiagram
  participant S as Geeta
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

> **Aha!** `formAction` wraps a Server Function, so this form works **before** the JavaScript arrives. On Geeta's slow connection, the browser sends the form itself, and the server answers with the new page. After hydration, React takes over: no reload, a "please wait" button and a gentle status message. ([Chapter 13](#react-a11y-design-system) explains the accessibility details.)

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
  // Priya sees her new bio immediately, not after a stale render.
  updateTag(`creator:${session.viewer.handle}`);
  return { status: "saved" };
}
```

### 8. `use()` with a promise from the server, and a hydration-safe countdown

"The server says 14m 20s, and the phone says 14m 11s," says Rohan. "Which one is right?"

"Both," says Karan. "So first we show something that can't change."

Look for that fixed time in the countdown below.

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

> **Mini-challenge:** Why does `getServerSnapshot` return `null` and not `Date.now()`?

<details><summary>Answer</summary>

The server renders at one moment. The browser hydrates a few seconds later. If both calculated a countdown from "now", the text would be different and hydration would fail to match.

When it returns `null`, the server render and the hydration render are **the same** (the fixed time). Just after hydration, React switches to `getSnapshot` and the live countdown starts.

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

"The number on the bag is different for each person," says Ritu. "So we can't cache any of this?"

"We can," says Vivek. "The badge gets its own Suspense boundary. Everything around it is the same for everybody."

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

> **Mini-challenge:** `CartBadge` sets a 1-second time limit and then catches any error. Most data functions in this chapter let a timeout throw. Why not here?

<details><summary>Answer</summary>

`CartBadge` is in the **root layout**. The root `error.tsx` does not catch errors from its own layout. So a thrown error would go to `global-error.tsx`. Then every page on the site would show an error screen, only because a badge was slow.

`AbortSignal.timeout` makes `fetch` fail with an error instead of returning a response. So checking `response.ok` is not enough. `ViewerFollowSlot` catches for the same reason: its comment promises that the profile works without the button.

</details>

### 11. `proxy.ts`: redirects, an optimistic gate and correlation ids

**`proxy.ts`** (Next.js 16; shape only)

```ts
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "__Host-ps_session"; // the __Host- prefix: Secure, Path=/, no Domain (Ch 15)

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Old SPA URLs (/c/priya) move permanently to the new routes. Keeps SEO equity.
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

A creator may upload a clip through the mobile app. Then the Core API calls this endpoint (server address), so the cached clip grid is refreshed.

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

This is the third way that profile data changes. Here are all three together, each with its own tool:

```mermaid
flowchart LR
  subgraph W1["Priya edits her bio"]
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

| Numbers for creator profile pages, mobile p75 | SPA | Next.js App Router |
|---|---|---|
| JavaScript downloaded | 2.1 MB (about 640 KB compressed) | about 190 KB |
| LCP | 6.8 s | 1.9 s |
| INP (delay after a tap) | 240 ms | 110 ms |
| Link previews with name and image | No | Yes |
| Profiles that rank first for the creator's name | Few | Most |

### Production guardrails

"Which of these can my pipeline check?" asks Manoj.

"Start with the hydration warnings," says Karan. "They fail the CI."

- [ ] **Every Server Function checks input, identity and permission** inside the function. Code review rejects any action without a Zod schema and a session check.
- [ ] **No ids for "my" data in forms or arguments.** Find the user and their data from the session on the server.
- [ ] **Never accept prices, totals or roles from the client.**
- [ ] **`import "server-only"`** at the top of every module that uses secrets, sessions or internal APIs.
- [ ] **`"use client"` only on small interactive components.** A lint or review check reports it in `layout.tsx` and `page.tsx`.
- [ ] **Data for one user never goes into `"use cache"`.** It stays not cached, inside Suspense.
- [ ] **Every slow section has its own Suspense boundary**, and every route has `loading.tsx` and `error.tsx`.
- [ ] **Metadata comes from the same cached data function as the page.** Test link previews with the real preview tools before launch.
- [ ] **`proxy.ts` is never the only permission check.**
- [ ] **Webhooks that refresh the cache are signed** (HMAC, a secret-key signature, compared in constant time). They include a time, to stop replays (the same message sent again).
- [ ] **React and Next.js are on the latest patch**: at least the fixed React versions (19.0.4, 19.1.5, 19.2.4 or later lines). Also have dependency alerts, an SBOM, and a written "patch within 24 hours" plan for critical warnings ([Chapter 15](#react-security)).
- [ ] **Hydration warnings fail the CI** (automatic build checks) in end-to-end tests ([Chapter 14](#react-testing)).
- [ ] **The Next.js server is deployed with `output: "standalone"`** on App Service or Container Apps behind Front Door ([Chapter 16](#react-azure-deploy)).

## War stories

In the first story, everything works, and that hides the problem. In the second, nobody notices for a while. The third begins with a public warning.

> **Production war story:** **The cached "Hello, Raju".** In the first week, someone moved the viewer greeting into the cached creator header. They passed `viewerName` as an argument "so the cache works". It did work: the name was part of the cache key, so no data leaked. But the cache filled with one copy for each viewer and creator, and cache hits (answers served from the cache) fell very low.
>
> A second try read the name from a module-level variable. That *would* have shown one viewer's name to others, but code review caught it. The rule since then: **personal data is only in not-cached components inside Suspense**.

> **Production war story:** **The layout that became client code** (a well-known public pattern). A team adds `"use client"` to the root layout to use one `useState` for a mobile menu. The whole app becomes client code again, and nobody notices. The bundle becomes three times bigger, and Server Component data loading stops working there. The fix is always the same: move the menu into its own small Client Component. Keep the layout a Server Component.

> **Production war story:** **React2Shell night.** When CVE-2025-55182 was published in December 2025, PulseStream Web had used Next.js for months. Vivek found that the app's React server packages had an affected version. Manoj's pipeline released a patched build within hours. Ritu added a temporary WAF rule at Front Door while the release spread. A week later, new warnings meant patching again. New problems in the same code meant the first patched versions were still not safe. The full story, and the plan it produced, is in [Chapter 15](#react-security).

## Interview corner

Draw two boxes first: the server and the browser. Then say for each answer in which box the code runs.

**Q: What is the difference between SSR and React Server Components?**
SSR makes HTML for the first load. It works for Client Components too, which then hydrate. RSC decides which components run only on the server and send no JavaScript. Their output is the RSC payload. It is used for the first HTML and for later page changes in the browser. Next.js uses both together. More in [Tier 3](#react-interview-tier3).

**Q: What does `"use client"` actually mean?**
It marks a module as a door into the client bundle. That module and everything it imports become client code. It does not mean "browser only": Client Components are still rendered on the server for the first HTML. Put it on small interactive components, not layouts.

**Q: Your Server Action takes a `userId` argument. What's wrong?**
Server Functions are public endpoints. Anyone can call them with any arguments. The user must come from the session on the server. Check every argument and the permission. Mention React2Shell to show why React's server packages must stay patched. See [Tier 2](#react-interview-tier2).

**Q: How does `useOptimistic` undo the change on failure?**
It shows the optimistic value only while the Action is running. When the Action finishes, it shows the real state again. If the server change failed, the real state never changed. So the UI goes back with no extra code.

**Q: Would you build an internal analytics dashboard with Server Components?**
Usually not. It is behind a login, has no SEO need, shows live data and is very interactive. So a SPA is simpler and cheaper to run. PulseBoard is the example. Practise defending this choice in [the live-coding and system design page](#react-interview-practical). See [Tier 1](#react-interview-tier1) for the basics.

## Check your understanding

1. What is the difference between SSR and Server Components? Use one sentence for each.

<details><summary>Answer</summary>

SSR turns components, including Client Components, into HTML for the first load. Server Components are components whose code never goes to the browser; their output travels as the RSC payload.

</details>

2. A countdown shows "14m 20s" on the server and "14m 11s" in the browser. What happens, and how do you fix it?

<details><summary>Answer</summary>

This is a hydration mismatch. React renders that part again on the client. Show the same fixed time on both sides. Switch to the live countdown after hydration (`useSyncExternalStore` with a server snapshot of `null`).

</details>

3. You add `"use client"` to `app/layout.tsx`. What happens?

<details><summary>Answer</summary>

The layout and everything it imports become client code. The bundle grows, and those components can no longer load data on the server. Move the interactive part into a small client component.

</details>

4. A Server Action takes `creatorId` and a new bio. What must it do before it saves?

<details><summary>Answer</summary>

Check both values with a schema. Find who the user is from the session on the server. Check that this user may edit that creator. It is even better to take no id for "my profile" and get it from the session, as `updateBio` does.

</details>

5. A creator edits her bio. Do you use `updateTag` or `revalidateTag(tag, "max")`?

<details><summary>Answer</summary>

Use `updateTag` inside the Server Action, so her own request reads new data. `revalidateTag` fits webhooks and background changes, where visitors may see the old version once while it refreshes.

</details>

6. Should PulseBoard move to Server Components?

<details><summary>Answer</summary>

No. It is behind a login, live and almost all interactive. So a static SPA on Static Web Apps is simpler and cheaper, with no React server to patch.

</details>

## Key takeaways

1. **A SPA makes every phone build the page.** This is bad for crawlers, link previews and cheap phones.
2. **Choose how to render for each component**, not for the whole app: cached frames, streamed sections, personal holes.
3. **Hydration needs the same output on server and client.** Time, random values and locale are the usual causes.
4. **Streaming with Suspense** sends what is ready now, and the rest when it arrives, in one response.
5. **Server Components send no JavaScript.** `"use client"` is a door into the client bundle. Put it on the small end components.
6. **Only serialisable props can go from server to client.** Server Components can be passed into Client Components as children.
7. **Every Server Function is a public endpoint.** Check input, identity and permission inside each one. Keep React's server packages patched.
8. **`useActionState`, `useFormStatus`, `useOptimistic` and `use()`** remove most hand-written loading, error and undo code.
9. **Cache Components make caching clear:** `"use cache"`, `cacheLife`, tags, `updateTag` to see your own change, `revalidateTag(tag, profile)` to serve old while refreshing, and `refresh()` for not-cached data.
10. **Not everything should be a Server Component.** PulseBoard stays a SPA, and that is the right choice.

## Next steps

- [Chapter 13 · Accessibility, design systems and i18n](#react-a11y-design-system)
- [Chapter 16 · Deploying React and Next.js to Azure](#react-azure-deploy)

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
