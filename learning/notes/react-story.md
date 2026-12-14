---
title: The PulseStream frontend story
track: React
date: 2026-12-01
summary: The premise, cast, crisis map, reading paths and lab kit of a story-driven masterclass that takes PulseStream's web app and creator dashboard from a 1,800-line prototype to enterprise-grade React 19.3 on Azure.
---

## In short

This section teaches **modern React**: React 19.3, written the way a principal frontend architect writes it in December 2026. **PulseStream**, the social-commerce app from the [System Design track](#sd-story), has just survived launch week. That track followed the servers. This one follows the browser.

You join as PulseStream's **principal frontend architect** and grow Ira's 1,800-line prototype into two apps: **PulseStream Web**, the public viewer app, and **PulseBoard**, the creator dashboard. Each of the 17 chapters opens with a production crisis, explains how React solves it under the hood, weighs modern against legacy honestly and ends with strictly typed TypeScript. A [cheat sheet](#react-cheatsheet) and four interview pages complete the set.

## Launch week: the night the comments lied

It's 11:46 p.m. on a Thursday in a small rented office in Pune, and PulseStream is about to run its first live Drop.

You and **Tejas Iyengar** start on Monday: you as principal frontend architect, Tejas as frontend hire #1, a senior React developer who opens the Performance panel before he offers an opinion. But **Ira Deshpande**, co-founder and CTO, invited you both to watch "the first Drop, just for fun".

Ira has two windows open. One is the server's CPU graph; what happens to it tonight is the [System Design track's](#sd-story) story. The other is the Drop page as viewers see it: **Anushka Rathore**'s live video, a **Buy** button and, on the right, the **live comments panel**.

Ira built the whole web app herself in four months. It's one file: `App.tsx`, 1,800 lines long.

At 11:52, Anushka starts painting a pair of sneakers. The comments pour in.

At 11:55, Tejas frowns at his phone. "The header says 212 comments. I can count more than that."

You scroll your copy on a second laptop. "I've got the same comment twice. 'Those colours!!' from a viewer in Nagpur."

At 11:56, a spam account posts a link to a fake sneaker shop. Ira deletes it. On her laptop, it vanishes. On Tejas's phone and on yours, it stays.

At 11:57, a comment arrives from **Kunal**, a viewer in Pune: "my reply keeps disappearing??" He'd been answering Anushka's question about shoe sizes. Every second the panel rebuilt itself, and every second his half-typed reply and cursor were wiped. His complaint shows up twice, too.

At 11:59, the link reaches a sneaker-collectors group, the CPU hits 100%, and the comments stop. The header freezes at 212. No two screens in the room agree.

"Can I see the code for that panel?" Tejas asks.

Ira scrolls to line 1,412. It's the kind of code almost every developer has written once:

```tsx
// App.tsx, lines 1,412–1,428 (launch week)
useEffect(() => {
  let lastId = 0;
  const timer = setInterval(async () => {
    const res = await fetch(`/api/drops/${dropId}/comments?after=${lastId}`);
    const fresh: Comment[] = await res.json();
    const list = document.getElementById("comments")!;
    for (const c of fresh) {
      list.innerHTML += `<li>${c.author}: ${c.text} <button>Reply</button></li>`;
    }
    lastId = fresh.at(-1)?.id ?? lastId;
    const count = document.getElementById("comment-count")!;
    count.textContent = String(Number(count.textContent) + fresh.length);
  }, 1000);
  return () => clearInterval(timer);
}, [dropId]);
```

Tejas reads it twice. He isn't smug. "Nobody did anything wrong. You shipped a live-shopping app in four months. But this panel isn't really React. It's React holding the door open while someone edits the page by hand."

He counts on his fingers:

1. **Two copies of the truth.** Comments live on the server and in whatever HTML is in the panel. A deleted comment leaves the server, but this code only ever **adds** HTML.
2. **Polls that overlap.** When the server slowed, one request took over a second. The next started with the same `lastId`, and both appended the same comments.
3. **`innerHTML +=` rebuilds everything.** The browser turns the list back into a string, appends and re-parses it into brand-new elements. Kunal's reply box, text and cursor die every second.
4. **A counter that adds instead of counts.** One double-counted poll or missed deletion, and it's wrong forever.
5. He taps `${c.text}`. "And that goes straight into `innerHTML`. If someone types a script tag as a comment, every viewer runs it."

Here's how one slow poll turns into duplicate comments, a wrong count and a wiped reply box:

```mermaid
sequenceDiagram
  participant T as setInterval timer
  participant API as Comments API
  participant P as Comments panel
  T->>API: poll A, after lastId
  Note over API: the server is slow, poll A takes over a second
  T->>API: poll B, still after the same lastId
  API-->>P: poll A returns the new comments
  P->>P: innerHTML += rebuilds every row, and Kunal's reply box is wiped
  P->>P: the counter adds the number of new comments
  API-->>P: poll B returns the same comments
  P->>P: appends them again and adds them to the counter again
  Note over P: the panel only ever adds, so a deleted comment never leaves
```

Ira goes pale. "Can they really?"

"Only once," Tejas says. "After that, it's called an incident report." (Years later, a creator bio teaches that lesson for real in [Chapter 15](#react-security).)

At 1:10 a.m., with the server quiet, **Ishaan Kapoor**, the CEO, perches on a desk. The Drop sold exactly one pair of sneakers. "So. Do we rewrite everything? Should we even be on React?"

"No rewrite," you and Tejas say, almost together. "We change one thing at a time, and only when something hurts. Tonight the comments panel hurts, so it goes first."

That's the rule this whole section follows. You'll meet each React idea at the moment PulseStream needs it, and you'll see what it costs as well as what it fixes.

> **Aha!** Ira's panel didn't fail because of a typo. It described **how** to change the screen ("append this, add 3 to that number") instead of **what** the screen should show for the data it has. Every bug tonight was a step that ran twice, ran late or never ran. React's big idea is that you describe the screen for a given state and let React work out the steps. That idea, and what happens when you then hand React the wrong `key`, is [Chapter 1](#react-how-it-works).

Over four years, that panel grows into PulseStream Web, a server-rendered app that loads on a budget phone in a small town, and PulseBoard, the dashboard Anushka keeps open through every Drop, built by seven teams in one monorepo that deploys to Azure many times a day.

## The premise

**PulseStream** is a social-commerce app. **Creators** post short videos and run live shopping **Drops**: limited-edition releases sold during a live stream. **Viewers** follow creators, watch, comment, chat and buy. The backend is ASP.NET Core on Azure, owned by Sid's team, and it grows to 100 million daily users in the [System Design track](#sd-story).

The frontend is two apps that stress React in opposite ways.

**PulseStream Web** is the public viewer app: feed, short videos, live Drop pages with chat, checkout and creator profiles. It's **SEO-critical** (SEO, search engine optimisation, means pages that search engines and link-preview bots can read), **mobile-heavy** (many viewers, like Savita, are on cheap phones and patchy data) and **spiky** (a quiet afternoon, then millions in the same minute). It starts as a **Vite + React SPA** (single-page app: one HTML page whose content JavaScript swaps as you navigate) and moves to **Next.js App Router with React Server Components** in [Chapter 12](#react-server-components).

**PulseBoard** is the creator analytics dashboard: big tables, charts, a 40-field form and live numbers. It's behind a login, so Google never reads it, and it stays a **Vite + React SPA** with TanStack Query and React Router. Anushka keeps it open through every Drop, and she notices everything.

| | PulseStream Web | PulseBoard |
|---|---|---|
| **Users** | Anyone: Kunal, Savita, millions of viewers | Creators like Anushka, and their teams |
| **Devices** | Phones, often cheap, often on mobile data | Laptops and big monitors |
| **Must Google read it?** | Yes: profiles, videos, Drop pages | No, it's behind sign-in |
| **Render mode** | Server Components and streaming on Next.js | Client-rendered SPA |
| **Metric that matters most** | LCP and INP on a budget phone | INP and correct numbers |
| **Worst failure** | An empty page or frozen chat mid-Drop | Wrong numbers, or a lost 40-field form |
| **Azure home** | App Service or Container Apps, behind Azure Front Door | Static Web Apps, behind Azure Front Door |

**LCP** (Largest Contentful Paint) is how quickly the main content appears; **INP** (Interaction to Next Paint) is how quickly the page responds to a tap or keystroke.

Every feature hides a frontend problem, and every problem is a chapter:

| Feature | The frontend problem hiding inside it | Chapter |
|---|---|---|
| Live comments and chat | Lists that change every second, keys, focus, re-render storms | [1](#react-how-it-works), [11](#react-performance) |
| Drop cards and product tiles | Composition instead of 23 boolean props; scoped styles | [2](#react-components) |
| Cart, checkout and the ClipKit player | Snapshots and impossible states; refs and imperative libraries | [3](#react-state), [4](#react-refs) |
| Creator search | Races, cleanup, effects that loop | [5](#react-effects), [6](#react-custom-hooks) |
| User, theme, cart, live counters | Where state lives: Context or a store | [7](#react-context-state) |
| Anushka's dashboard and shared links | Server-state caching; the URL as state | [8](#react-server-state), [9](#react-routing) |
| Creating a Drop | A 40-field form, one schema for client and server | [10](#react-forms) |
| Creator profiles in search | SSR, Server Components, Server Actions | [12](#react-server-components) |
| Global launch; rich-text bios | Accessibility and i18n; XSS and CSP | [13](#react-a11y-design-system), [15](#react-security) |
| Seven teams, daily deploys | Testing, Azure hosting, monorepos, migrations | [14](#react-testing), [16](#react-azure-deploy), [17](#react-architecture) |

> **Aha!** "What's the right React architecture?" has no single answer, even inside one company. PulseStream Web and PulseBoard make **opposite** choices about rendering, caching and bundle size. A principal architect's job is to know **why**.

## Why React for PulseStream

On Monday, Ira repeats Ishaan's question: "Are we right to stay on React?" You promise an honest answer by Friday.

### The case for React

1. **The biggest ecosystem in frontend.** TanStack Query, React Hook Form, Zod, React Aria, Radix, Testing Library: for almost every PulseStream problem there's a mature library, usually two.
2. **Hiring.** React has the largest pool of frontend developers, and PulseStream must grow from three people to seven teams.
3. **Server Components.** React Server Components (RSC), through Next.js App Router, let a creator profile render on the server and ship **no JavaScript** for the parts that don't need it: exactly what SEO and Savita's phone need.
4. **One language end to end.** TypeScript in the browser and in Next.js server code, with Zod schemas shared by both.
5. **Neutral governance.** Since 24 February 2026, React lives in the **React Foundation** under the Linux Foundation.
6. **Ira already built it in React.** A prototype that runs beats a rewrite that doesn't.

### What React leaves to you

React is a **UI library**: it turns state into UI and keeps them in sync. Almost everything else is your choice, which is freedom and a bill. QuickCart's team in [the Angular track](#ng-story) gets most of this in the box.

| Concern | Angular includes | In React, you choose | PulseStream's pick |
|---|---|---|---|
| Routing | Angular Router | React Router, TanStack Router, a framework router | React Router v8 (Board); App Router (Web) |
| Server data | `HttpClient`, RxJS | TanStack Query, RTK Query, Server Components | TanStack Query v5; RSC on Web |
| Forms | Reactive and Signal Forms | React Hook Form, form Actions | RHF v7 + Zod 4 |
| Shared state and DI | Services and injection | Context, Zustand, Redux Toolkit | Decided in [Ch 7](#react-context-state) |
| SSR | Angular SSR | Next.js, React Router framework mode, TanStack Start | Next.js 16 |
| Accessible primitives | CDK and Angular Aria | React Aria, Radix UI, shadcn/ui | Headless primitives under one design system |
| Upgrades | `ng update` | Codemods, each library on its own schedule | A written upgrade playbook |

> **Watch out!** "Unopinionated" is how seven teams end up with seven stacks. Every row above needs **one written decision per company**. Tejas keeps them as ADRs (architecture decision records: short notes recording a decision and why). [Chapter 17](#react-architecture) shows what happens when teams skip them.

### When React is the wrong choice

- **A mostly static content site.** Astro or a static site generator ships far less JavaScript.
- **A team that knows Angular or Vue deeply** and has a working app. Switching costs months.
- **A tiny widget embedded in other people's pages.** Preact, Svelte or web components are lighter.
- **A deadline next week and nobody who knows React.** Use what you know.

The same four checks as one quick decision:

```mermaid
flowchart TB
  q1{"Mostly static content?"}
  q2{"A team deep in Angular or Vue<br/>with a working app?"}
  q3{"A tiny widget inside<br/>other people's pages?"}
  q4{"A deadline next week and<br/>nobody who knows React?"}
  a1["Astro or a static site generator<br/>far less JavaScript"]
  a2["Stay where you are<br/>switching costs months"]
  a3["Preact, Svelte<br/>or web components"]
  a4["Use what you know"]
  fit["React is a fair choice<br/>record each decision in an ADR"]
  q1 -->|"yes"| a1
  q1 -->|"no"| q2
  q2 -->|"yes"| a2
  q2 -->|"no"| q3
  q3 -->|"yes"| a3
  q3 -->|"no"| q4
  q4 -->|"yes"| a4
  q4 -->|"no"| fit
```

Ira reads it twice. "And if we're wrong?" "Then something specific will hurt," you say, "and we'll write down what."

## Meet the cast

Ira, Ishaan, Sid, Tanvi, Nikhil, Gauri, Anushka and Kunal are **the same people as in the [System Design track](#sd-story)**, in the same roles. While you fix the frontend, they're living the backend story in the same building.

| Character | Role | When they join | What they care about |
|---|---|---|---|
| **Ira Deshpande** | Co-founder and CTO; wrote the 1,800-line `App.tsx` | Before the story | "What breaks first?" The toughest reviewer you'll have |
| **Ishaan Kapoor** | Co-founder and CEO | Before the story | Growth. His Drops and campaigns cause many crises |
| **Siddharth Nair** ("Sid") | Backend engineer #1, later Core Platform lead; owns the APIs the web app calls | Before the story; [Ch 5](#react-effects), [Ch 8](#react-server-state) | APIs not hammered by frontend bugs |
| **Tanvi Reddy** | Database and data engineer; owns PulseBoard's analytics data | On the team; central from [Ch 8](#react-server-state) | Correct numbers, queries that don't run six times |
| **Nikhil Bose** | SRE lead | On the team; [Ch 16](#react-azure-deploy) | Alerts, rollbacks, real-user data |
| **Gauri Patil** | Network and edge engineer (Front Door, CDN) | On the team; [Ch 12](#react-server-components), [Ch 16](#react-azure-deploy) | Cache rules and headers at the edge |
| **Anushka Rathore** | Celebrity creator, eventually 40 million followers; PulseBoard's most demanding user | Launch week | A dashboard that's fast and right mid-Drop |
| **Kunal** | A regular viewer in Pune | Launch week | Chat that works, replies that don't vanish |
| **Tejas Iyengar** | Senior React developer, frontend hire #1; later leads Web Platform | Launch week, with you | Measuring before optimising |
| **Avni Chaturvedi** | Product designer, design-system lead, accessibility champion | Month 2 ([Ch 2](#react-components)); [Ch 13](#react-a11y-design-system) | One Button, not fourteen; every viewer, including screen-reader users |
| **Mihir Agarwal** | Junior React developer | Month 3 ([Ch 3](#react-state)) | Shipping fast. Writes the normal bugs every React developer writes, and grows the most |
| **Aarav Ghosh** | Product manager for PulseBoard | Year 2 ([Ch 7](#react-context-state)–[Ch 10](#react-forms)) | What creators need from a dashboard |
| **Parth Desai** | Full-stack TypeScript developer; owns the Next.js server side, Server Actions and the BFF | Year 3 ([Ch 12](#react-server-components)); [Ch 15](#react-security) | Server code that never trusts the client |
| **Kriti Bansal** | QA and test-automation engineer | Year 3–4 ([Ch 14](#react-testing)) | Tests that catch real bugs and don't flake |
| **Dhruv Sinha** | Platform engineer on Nikhil's team; frontend CI/CD and Azure deploys | Year 4 ([Ch 16](#react-azure-deploy), [Ch 17](#react-architecture)) | Deploys nobody does by hand |
| **Savita** | A small-town viewer with a budget Android phone and patchy data | Year 3 ([Ch 11](#react-performance), [Ch 12](#react-server-components)) | A page that works before she gives up |
| **You** | Principal frontend architect | Launch week | Every frontend decision, and its consequences |

Three names aren't people: **PayFlex** (PulseStream's payment provider), **ClipKit** (a video player with an imperative API, [Ch 4](#react-refs)) and **ChartKit** (a charting library, [Ch 4](#react-refs) and [Ch 11](#react-performance)). All three are made up. Anyone else appears by role only: "an on-call engineer", "a creator in Madrid".

## The growth timeline and crisis map

| Stage | Scale | The crisis | Chapter |
|---|---|---|---|
| Launch week | \~2,000 viewers; 3 people on the frontend | Comments drift out of sync; rewritten with `key={index}`, deleting one comment moves Kunal's reply and a "liked" heart; typing freezes for 300 ms | [Ch 1 · Thinking in React and how React really works](#react-how-it-works) |
| Month 2 | A few thousand users; Avni joins | 14 copies of "Card", a `ProductCard` with 23 boolean props, global CSS turning every timer red | [Ch 2 · Components, props, composition and styling](#react-components) |
| Month 3 | \~10K users; Mihir joins | Three taps on "+" add one item; a pushed cart array doesn't update; checkout is "loading and error at once" | [Ch 3 · State as a snapshot](#react-state) |
| Month 5 | Video everywhere | ClipKit autoplay on scroll, chat focus, measuring a panel, `forwardRef` everywhere | [Ch 4 · Escaping React: refs and imperative interop](#react-refs) |
| Month 6 | \~100K users | Search shows stale results; chat reconnects per keystroke; an effect loop sends 40,000 requests a second to Sid's API | [Ch 5 · Mastering useEffect, and when you don't need it](#react-effects) |
| Month 8 | Hundreds of thousands | Debounce, localStorage and observer logic pasted into 11 components, each with its own bug | [Ch 6 · Building reusable custom hooks](#react-custom-hooks) |
| Year 2 | Millions; PulseBoard in build | One `AppContext` re-renders 1,400 components per viewer-count tick; props drilled 10 layers | [Ch 7 · Prop drilling, Context and client state](#react-context-state) |
| Year 2 | PulseBoard launches | 23 requests in waterfalls, one endpoint fetched 6 times, stale numbers, slow likes | [Ch 8 · Server state with TanStack Query](#react-server-state) |
| Year 2 | Dashboard links shared daily | Back wipes filters; protected routes flash private data | [Ch 9 · Routing and the URL as state](#react-routing) |
| Year 2–3 | Drops every hour | A 40-field form re-renders per keystroke; client and server validation disagree | [Ch 10 · Forms and validation](#react-forms) |
| Mega Drop, year 3 | Millions in one Drop | Chat INP around 700 ms as 5,000 messages re-render; filters freeze Savita's phone | [Ch 11 · Performance and concurrent rendering](#react-performance) |
| Year 3 | 20M+ users; Parth joins | Profiles must rank and preview, but the SPA ships 2.1 MB and an empty shell | [Ch 12 · SSR, Server Components and React 19](#react-server-components) |
| Year 3 | Spanish, Japanese, Hindi | A keyboard-dead dropdown, silent price changes, three Button styles | [Ch 13 · Accessibility, design systems and i18n](#react-a11y-design-system) |
| Year 3–4 | Kriti joins | Checkout breaks while 1,900 tests pass; flaky E2E | [Ch 14 · Testing strategy](#react-testing) |
| Year 3–4 | December 2025 (real) | A script in a creator bio; an npm package stealing tokens from localStorage; the React2Shell emergency patch | [Ch 15 · Frontend security](#react-security) |
| Year 4 | Daily deploys | Next.js on Static Web Apps (preview) hits limits; chunk-load errors; env vars baked into the bundle; no RUM | [Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy) |
| Year 4 | Seven teams | A CRA admin area with class components; a React 18 to 19 upgrade to plan | [Ch 17 · Architecture at scale and migrations](#react-architecture) |

> **Watch out!** The numbers are illustrative. **Measure your own**, with real-user data, before you fix anything. And the story runs on story time ("month 3", "year 2"), while real events keep their real dates: React releases and the React2Shell advisory of December 2025 reach PulseStream when they really happened. All new code targets **React 19.3**.

> **Aha!** The **team grows with the architecture**. Three people don't need a monorepo with enforced boundaries; seven teams can't live without one.

## How the architecture evolves

Every arrow is a crisis, never a conference talk.

```mermaid
flowchart TB
  S1["Stage 1 · Launch week<br/>one Vite + React SPA<br/>a 1,800-line App.tsx"]
  S2["Stage 2 · Real foundations<br/>typed components, reducers<br/>custom hooks, strict TypeScript"]
  S3["Stage 3 · Two apps<br/>PulseStream Web SPA<br/>PulseBoard SPA with TanStack Query"]
  S4["Stage 4 · Render where it pays<br/>PulseStream Web on Next.js App Router<br/>PulseBoard stays a Vite SPA"]
  S5["Stage 5 · Seven teams<br/>pnpm monorepo, Turborepo or Nx<br/>one design system"]
  S1 -->|"comments drift, keys break"| S2
  S2 -->|"PulseBoard launches, 23 requests on load"| S3
  S3 -->|"2.1 MB bundle, empty shell for crawlers"| S4
  S4 -->|"seven teams, a CRA admin, React 19 upgrade"| S5
```

### Year 3: two apps, two homes on Azure

PulseStream Web renders on the server, so crawlers, link previews and Savita's phone get real HTML first. PulseBoard stays a static SPA, because nobody needs Google to index a revenue chart.

```mermaid
flowchart LR
  V["Viewers"]
  C["Creators"]
  AFD["Azure Front Door<br/>CDN cache, WAF, routing"]
  subgraph WEB["PulseStream Web"]
    NX["Next.js App Router<br/>on App Service or Container Apps"]
  end
  subgraph BOARD["PulseBoard"]
    SWA["Vite SPA on Static Web Apps<br/>Entra ID sign-in"]
  end
  APIM["API Management<br/>ASP.NET Core APIs"]
  PUB["Web PubSub<br/>live comments and chat"]
  AI["Application Insights<br/>browser and server telemetry"]
  V --> AFD
  C --> AFD
  AFD --> NX
  AFD --> SWA
  AFD -.->|"WebSocket"| PUB
  NX --> APIM
  SWA --> APIM
  NX -.->|"telemetry"| AI
  SWA -.->|"telemetry"| AI
```

Front Door, API Management and the BFF (backend for frontend: a server-side API shaped for one frontend) are covered from the backend side in [Gateways, APIs and discovery](#services-gateways), and live comments in [the chat case study](#sd-case-chat). Why Next.js avoids Static Web Apps in production is [Chapter 16](#react-azure-deploy)'s story.

### Year 4: seven teams, one repository

```mermaid
flowchart TB
  subgraph REPO["One pnpm workspace · Turborepo or Nx"]
    subgraph APPS["apps"]
      WEBAPP["web<br/>Next.js App Router"]
      BOARDAPP["board<br/>Vite SPA"]
    end
    subgraph PKGS["packages"]
      FEAT["feature packages<br/>live, drops, checkout, analytics"]
      UI["ui<br/>design system and tokens"]
      APICL["api-client<br/>typed fetch and Zod schemas"]
    end
  end
  CI["GitHub Actions<br/>affected builds, OIDC to Azure"]
  KV["Key Vault<br/>server secrets only"]
  FLAGS["App Configuration<br/>feature flags"]
  WEBAPP --> FEAT
  BOARDAPP --> FEAT
  FEAT --> UI
  FEAT --> APICL
  REPO --> CI
  WEBAPP -.->|"reads at runtime"| KV
  WEBAPP -.->|"flags"| FLAGS
```

The seven teams look roughly like this: **Web Platform** (Tejas), **Design System** (Avni), **Live and Chat**, **Drops and Checkout**, **Discovery** (feed, search, profiles), **PulseBoard Insights** (with Aarav) and **PulseBoard Studio** (Drop creation and the old admin area). Dhruv's pipelines serve all seven.

> **Watch out!** This is a **destination**, not a starting point. Draw it for three people in launch week and you'll spend a year building a platform instead of a product. Tejas's rule: every box must be paid for by a crisis you've actually had.

## What "modern React" means in December 2026

"Modern React" isn't a version number; it's a set of defaults. You can write 2017-style React in a 19.3 app, and plenty of teams do.

| Default or status | In plain English | Since | Chapter |
|---|---|---|---|
| **React 19.3** | Current React: 19.3.0 on 9 September 2026, 19.3.1 on 14 October 2026. No React 20 announced | Sep 2026 | [17](#react-architecture) |
| **React Compiler 1.0** | Automatic memoisation at build time, if code follows the Rules of React | Stable 7 Oct 2025 | [11](#react-performance) |
| **Actions and form hooks** | `<form action={fn}>`, `useActionState`, `useFormStatus`, `useOptimistic` | React 19.0, Dec 2024 | [10](#react-forms), [12](#react-server-components) |
| **`use()`, ref as a prop, `<Context>` as provider** | Read promises and context in render; no `forwardRef`; no `.Provider` | 19.0 | [4](#react-refs), [7](#react-context-state) |
| **Server Components and Server Functions** | Stable at the React level; framework and bundler APIs may change between minors | 19.0 | [12](#react-server-components) |
| **`<Activity>` and `useEffectEvent`** | Hide UI but keep its state; read latest props in an effect without re-running it | 19.2, 1 Oct 2025 | [5](#react-effects), [11](#react-performance) |
| **`<ViewTransition>` and Fragment refs** | Animated transitions; a ref on a Fragment. Both stable | 19.3 | [4](#react-refs), [11](#react-performance) |
| **Vite 8 or a framework** | Create React App was deprecated on 14 Feb 2025. Vite 8 (12 Mar 2026; 8.4 in Nov 2026) bundles with Rolldown | 2025–2026 | [17](#react-architecture) |
| **Next.js 16.4** | Turbopack by default, `proxy.ts` instead of `middleware.ts`, Cache Components on in new projects; use the latest 16.4.x patch | 6 Oct 2026 | [12](#react-server-components), [16](#react-azure-deploy) |
| **React Router v8** | Framework, Data and Declarative modes; imports from `"react-router"`; RSC support still unstable | 8.5.x, Nov 2026 | [9](#react-routing) |
| **TanStack Query v5, Zod 4, RHF v7** | Server-state cache, shared schemas, fast forms | Current | [8](#react-server-state), [10](#react-forms) |
| **Vitest 5 + Testing Library + MSW v2 + Playwright** | The default testing stack; `react-test-renderer` is deprecated | Vitest 5: 3 Sep 2026 | [14](#react-testing) |
| **The React Foundation** | React's home under the Linux Foundation | 24 Feb 2026 | — |

The same milestones in the order they arrived:

```mermaid
timeline
  title Modern React, milestone by milestone
  Dec 2024 : React 19.0 with Actions, use and ref as a prop
  Feb 2025 : Create React App deprecated
  Oct 2025 : React 19.2 with Activity and useEffectEvent : React Compiler 1.0 stable
  Dec 2025 : React2Shell advisory and emergency patches
  Feb 2026 : React Foundation under the Linux Foundation
  Mar 2026 : Vite 8 bundles with Rolldown
  Sep 2026 : Vitest 5 : React 19.3.0
  Oct 2026 : Next.js 16.4 : React 19.3.1
  Nov 2026 : Vite 8.4 : React Router 8.5.x
```

> **Production war story:** On 3 December 2025, React2Shell (CVE-2025-55182, CVSS 10.0) allowed unauthenticated remote code execution through Server Function endpoints in React's server packages, reaching frameworks that bundle them, Next.js 15 and 16 included. The lesson in one line: **your framework ships React's server code, so patch and redeploy in hours, not sprints** ([Chapter 15](#react-security)).

> **Mini-challenge:** Ira's prototype calls `ReactDOM.render`, sets `defaultProps` on a function component and wraps an input in `forwardRef`. You bump React from 18 to 19.3. What breaks?

<details><summary>Answer</summary>

Two of the three. `ReactDOM.render` was **removed** in React 19, so the app won't start until you switch to `createRoot`. `defaultProps` on function components is **ignored**, so those props arrive as `undefined`; use parameter defaults. `forwardRef` still works; it's just no longer needed. The safe path: upgrade to React 18.3 first, fix its warnings, then run the official codemods (check the React 19 upgrade guide for current commands). [Chapter 17](#react-architecture) walks through it.

</details>

## How every chapter works

Chapters 1 to 17 share one problem-first loop:

1. **The crisis.** A real PulseStream incident, with timestamps, numbers and dialogue.
2. **How it works in plain English.** How React solves it under the hood (Fiber, snapshots, closures, render and commit), with analogies and diagrams **before** code.
3. **Trade-offs and anti-patterns.** Why, when to use it, when **not** to, pros, cons and common mistakes, compared with legacy React and, where useful, Angular, Vue, Svelte or Solid. Each ends with a "how to choose" rule.
4. **The production code.** Complete, strictly typed TypeScript for React 19.3, plus a **production guardrails** checklist.

Then **war stories**, an **interview corner** and **key takeaways and sources**.

Code conventions: function components only; props typed with `type`; no `React.FC`; discriminated unions instead of piles of booleans; `ref` as a prop; parameter defaults instead of `defaultProps`; named exports; a file name above every block. Code marked **shape only** shows the structure; check exact names in the docs for your version.

Callouts: **Aha!**, **Watch out!**, **Legacy vs modern:**, **Try this yourself:**, **Mini-challenge:** (the answer hides in a fold) and **Production war story:**.

## Choose your reading path

### Path 1: New to React

Read in order, one chapter per sitting, and type the code yourself. Week 1: this page and [Ch 1](#react-how-it-works)–[Ch 3](#react-state). Week 2: [Ch 4](#react-refs)–[Ch 6](#react-custom-hooks). Week 3: [Ch 7](#react-context-state)–[Ch 10](#react-forms), building a small PulseBoard. Week 4: [Ch 11](#react-performance)–[Ch 13](#react-a11y-design-system). Week 5: [Ch 14](#react-testing)–[Ch 17](#react-architecture), then [Tier 1](#react-interview-tier1).

### Path 2: Coming from class components or React 16–18

Start with the [cheat sheet's legacy-to-modern table](#react-cheatsheet), then [Ch 3](#react-state), [Ch 5](#react-effects), [Ch 8](#react-server-state), [Ch 11](#react-performance), [Ch 12](#react-server-components) and [Ch 17](#react-architecture). Three habits to unlearn:

1. **Lifecycle thinking.** Don't ask "what runs on mount?" Ask "what external system must this stay in sync with?"
2. **Storing what you can derive.** If you can calculate it during render, it isn't state.
3. **Memoising by reflex.** With the React Compiler on, most `useMemo` and `useCallback` calls are noise.

### Path 3: Coming from Angular

| In Angular | In React | Chapter |
|---|---|---|
| Component class and template | A function that returns JSX | [1](#react-how-it-works) |
| Signals and `computed` | State plus values derived during render | [3](#react-state) |
| Services and DI | Custom hooks, Context, modules | [6](#react-custom-hooks), [7](#react-context-state) |
| RxJS streams | TanStack Query, effects with cleanup, external stores | [5](#react-effects), [8](#react-server-state) |
| Guards and resolvers | Loaders and protected layouts | [9](#react-routing) |
| Reactive or Signal Forms | React Hook Form + Zod, or form Actions | [10](#react-forms) |
| `@defer` | `lazy` + `Suspense` | [11](#react-performance) |
| Angular SSR | Next.js App Router with Server Components | [12](#react-server-components) |

The biggest surprise: **React re-runs your component function on every render**. Nothing is "checked"; the function runs again with a new snapshot. The [Angular track](#ng-story) tells QuickCart's version of this story, if you want to compare.

### Path 4: Two-week interview prep

| Days | Read | Practise |
|---|---|---|
| 1–3 | [Cheat sheet](#react-cheatsheet); "How it works" in [Ch 1](#react-how-it-works), [Ch 3](#react-state), [Ch 5](#react-effects) | [Tier 1](#react-interview-tier1), five a day, out loud |
| 4–6 | [Ch 7](#react-context-state), [Ch 8](#react-server-state), [Ch 11](#react-performance) | [Tier 2](#react-interview-tier2) |
| 7–9 | [Ch 12](#react-server-components), [Ch 14](#react-testing), [Ch 15](#react-security) | Timed drills in [Live coding](#react-interview-practical) |
| 10–12 | [Ch 16](#react-azure-deploy), [Ch 17](#react-architecture) | [Tier 3](#react-interview-tier3); one design round a day |
| 13–14 | Your three weakest chapters | Two full mock interviews |

### Path 5: The architect track

Read every **Trade-offs** section, then go deep on [Ch 1](#react-how-it-works) (Fiber), [Ch 7](#react-context-state)–[Ch 8](#react-server-state) (state architecture), [Ch 11](#react-performance)–[Ch 12](#react-server-components) (rendering strategy), [Ch 15](#react-security) (threat model) and [Ch 16](#react-azure-deploy)–[Ch 17](#react-architecture) (hosting, teams, migrations). Finish with [Tier 3](#react-interview-tier3) and the [design rounds](#react-interview-practical).

## Your lab kit

Everything here is free and runs on a laptop. You won't need Azure until [Chapter 16](#react-azure-deploy).

1. **Node.js, a current LTS release.** Vite and Next.js each set a minimum Node.js version (Next.js 16 needs 20.9 or later), and those minimums move, so **check the requirements** on vite.dev and nextjs.org first.
2. **React Developer Tools**, the browser extension: the **Components** tab shows props, state and hooks; the **Profiler** records what rendered and why. React 19.2+ also adds **Performance Tracks** to Chrome DevTools' Performance panel.
3. **An editor** with TypeScript and ESLint support.

Create PulseBoard now, and PulseStream Web when you reach [Chapter 12](#react-server-components):

```bash
npm create vite@latest pulseboard -- --template react-ts
cd pulseboard && npm install && npm run dev

npx create-next-app@latest pulsestream-web
```

In `pulseboard/src/main.tsx`, notice `createRoot` and `StrictMode`, there from the first line. In the Next.js app, accept TypeScript, ESLint, the App Router and Tailwind CSS; with 16.4, `next.config.ts` has Cache Components on by default.

**Lint rules.** `eslint-plugin-react-hooks` enforces the Rules of Hooks, and since v6 its `recommended` preset includes the compiler-powered rules (the separate `eslint-plugin-react-compiler` is no longer needed). Shape only; check the plugin's README:

```js
// eslint.config.js
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default [...tseslint.configs.recommended, reactHooks.configs.flat.recommended];
```

**The React Compiler** is `reactCompiler: true` in `next.config.ts`. In Vite 8, `@vitejs/plugin-react` v6 dropped Babel, so the compiler runs through a Babel preset via `@rolldown/plugin-babel`; follow the React Compiler installation page. You'll do it properly in [Chapter 11](#react-performance).

**A mock API with MSW.** Mock Service Worker intercepts `fetch` in the browser and in tests, so you can build before Sid's endpoints exist:

```bash
npm install -D msw
npx msw init public/ --save
```

```ts
// src/mocks/handlers.ts
import { http, HttpResponse, delay } from "msw";

type Comment = { id: number; author: string; text: string };

const comments: Comment[] = [
  { id: 1, author: "Kunal", text: "Is the left shoe a size 9?" },
  { id: 2, author: "A viewer in Nagpur", text: "Those colours!!" },
];

export const handlers = [
  http.get("/api/drops/:dropId/comments", async () => {
    await delay(150);
    return HttpResponse.json(comments);
  }),
];
```

In `src/main.tsx`, before `createRoot`, start the worker only in development: when `import.meta.env.DEV` is true, dynamically import `setupWorker` from `"msw/browser"`, call `setupWorker(...handlers).start()` and wait for it (the MSW docs show the full pattern). Also change the Vite template's default-exported `App` to `export function App()` to match this section's conventions. The same handlers power your tests in [Chapter 14](#react-testing).

Here's what happens to one request once the worker is running:

```mermaid
sequenceDiagram
  participant C as PulseBoard component
  participant W as MSW service worker
  participant H as handlers.ts
  participant API as The real API
  C->>W: fetch a Drop's comments
  W->>H: does a handler match this request?
  H->>H: wait 150 ms
  H-->>W: HttpResponse.json with the mock comments
  W-->>C: the response, as if a server had sent it
  opt no handler matches
    W->>API: the request goes to the network unchanged
  end
```

> **Try this yourself:** In React DevTools' settings, turn on **Highlight updates when components render**. Type into any input and watch what flashes. Now imagine Ira's comments panel doing that for 2,000 viewers. That's your first performance investigation.

## The master table of contents

| Page | The crisis that opens it | What you'll own |
|---|---|---|
| [The PulseStream frontend story](#react-story) | The comments that lied | The cast, the map, the lab (you are here) |
| [Modern React cheat sheet](#react-cheatsheet) | — | Legacy to modern, every API in a line, decision trees, checklists |
| **Part 1 · The React mental model** | | |
| [Ch 1 · Thinking in React and how React really works](#react-how-it-works) | `key={index}` moves Kunal's reply | JSX, virtual DOM, Fiber, render vs commit, reconciliation, keys |
| [Ch 2 · Components, props, composition and styling](#react-components) | 23 boolean props | Composition, compound components, typed props, Tailwind v4 |
| [Ch 3 · State as a snapshot](#react-state) | Three taps add one item | Snapshots, batching, immutability, reducer state machines |
| **Part 2 · Effects, refs and hooks** | | |
| [Ch 4 · Escaping React: refs and imperative interop](#react-refs) | ClipKit, focus, measuring | Refs, ref as a prop, `useImperativeHandle`, Fragment refs, portals |
| [Ch 5 · Mastering useEffect, and when you don't need it](#react-effects) | 40,000 requests a second | Effect lifecycle, cleanup, Strict Mode, `useEffectEvent` |
| [Ch 6 · Building reusable custom hooks](#react-custom-hooks) | 11 copies of one bug | Hook design, the rules of hooks, testing hooks |
| **Part 3 · State, data and routing** | | |
| [Ch 7 · Prop drilling, Context and client state](#react-context-state) | 1,400 re-renders per tick | Context done right, Zustand vs Redux Toolkit |
| [Ch 8 · Server state with TanStack Query](#react-server-state) | 23 requests on load | Query keys, invalidation, mutations, optimistic updates |
| [Ch 9 · Routing and the URL as state](#react-routing) | Back wipes the filters | React Router v8, TanStack Router, loaders, search params |
| [Ch 10 · Forms and validation](#react-forms) | A 40-field form that lags | React Hook Form + Zod, form Actions, accessible errors |
| **Part 4 · Performance and React 19+** | | |
| [Ch 11 · Performance and concurrent rendering](#react-performance) | INP of 700 ms | Profiling, the React Compiler, transitions, virtualisation |
| [Ch 12 · SSR, Server Components and React 19](#react-server-components) | A 2.1 MB empty shell | Rendering modes, Next.js 16, Server Functions, streaming |
| [Ch 13 · Accessibility, design systems and i18n](#react-a11y-design-system) | A keyboard-dead dropdown | ARIA, focus, headless components, tokens, i18n |
| **Part 5 · Shipping at scale** | | |
| [Ch 14 · Testing strategy](#react-testing) | 1,900 green tests, broken checkout | Vitest, Testing Library, MSW, Playwright |
| [Ch 15 · Frontend security](#react-security) | A script in a bio; React2Shell | XSS, CSP, the BFF, Server Function safety, supply chain |
| [Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy) | Chunk-load errors after deploys | Static Web Apps, App Service, Container Apps, Front Door, CI/CD |
| [Ch 17 · Architecture at scale and migrations](#react-architecture) | Seven teams, a CRA admin | Monorepos, boundaries, CRA to Vite, React 18 to 19 |
| **Part 6 · Interview bank** | | |
| [Tier 1 · Core React, JSX and hooks](#react-interview-tier1) | | Foundation questions with model answers |
| [Tier 2 · Closures, rendering, state and data](#react-interview-tier2) | | Mid-level to senior questions |
| [Tier 3 · Principal and architect](#react-interview-tier3) | | Fiber, concurrency, RSC, architecture |
| [Live coding and frontend system design](#react-interview-practical) | | Drills, debugging, design rounds |

## Vocabulary

| Term | Plain-English meaning | Ch |
|---|---|---|
| **JSX** | HTML-like syntax that compiles to function calls describing UI | [1](#react-how-it-works) |
| **Component** | A function from props to a description of UI | [1](#react-how-it-works) |
| **Render and commit** | Render: React calls components to work out the UI. Commit: it applies changes to the DOM | [1](#react-how-it-works) |
| **Virtual DOM** | React's lightweight description of the UI, compared between renders | [1](#react-how-it-works) |
| **Fiber** | React's unit of work, which lets it pause, prioritise and resume rendering | [1](#react-how-it-works) |
| **Reconciliation** | Finding the smallest set of DOM changes between two renders | [1](#react-how-it-works) |
| **Key** | A stable identity for a list item across renders | [1](#react-how-it-works) |
| **Props** | Read-only inputs from a parent | [2](#react-components) |
| **State** | Data a component remembers; changing it triggers a re-render | [3](#react-state) |
| **Snapshot** | Each render sees state as a fixed photo | [3](#react-state) |
| **Ref** | A box React doesn't watch: a DOM node or a value | [4](#react-refs) |
| **Effect** | Code that syncs a component with something outside React | [5](#react-effects) |
| **Strict Mode** | Development-only double-running that exposes bugs | [5](#react-effects) |
| **Stale closure** | A function still seeing values from an old render | [5](#react-effects) |
| **Custom hook** | Your own `use…` function packaging reusable logic | [6](#react-custom-hooks) |
| **Context** | Passing a value deep into the tree without props | [7](#react-context-state) |
| **External store** | State outside React (Zustand, Redux) that components subscribe to | [7](#react-context-state) |
| **Server state** | Server-owned data the UI caches; it can go stale | [8](#react-server-state) |
| **Optimistic update** | Showing a result before the server confirms it | [8](#react-server-state) |
| **URL state** | Filters and tabs kept in the address bar | [9](#react-routing) |
| **Action** | An async function run in a transition, with built-in pending state | [10](#react-forms) |
| **React Compiler** | A build tool that adds memoisation for you | [11](#react-performance) |
| **Transition** | A non-urgent update React can interrupt | [11](#react-performance) |
| **Core Web Vitals** | LCP (loading), INP (responsiveness), CLS (layout stability) | [11](#react-performance) |
| **Virtualisation** | Rendering only the visible rows of a long list | [11](#react-performance) |
| **Suspense** | A boundary showing a fallback while children load | [11](#react-performance) |
| **Hydration** | Making server-rendered HTML interactive | [12](#react-server-components) |
| **Server Component** | Runs only on the server and ships no JS; `"use client"` marks the browser side | [12](#react-server-components) |
| **Server Function** | A server function the browser can call (`"use server"`) | [12](#react-server-components) |
| **Cache Components** | Next.js 16 caching built on `"use cache"` | [12](#react-server-components) |
| **ARIA** | Attributes telling assistive tech what a widget is | [13](#react-a11y-design-system) |
| **CSP** | Content Security Policy: a header limiting which scripts run | [15](#react-security) |
| **BFF** | Backend for Frontend: a server layer that keeps tokens off the browser | [15](#react-security) |
| **Micro-frontend** | A UI part built and deployed separately, composed at runtime | [17](#react-architecture) |

## A promise before you begin

React's core is small:

- **A component is a function** from props and state to UI.
- **State is a snapshot**; setting it asks for a new one.
- **An effect synchronises** with the world outside React.
- **A key is identity.**

Almost everything else here is those four ideas meeting real traffic, real teams and real deadlines. So, four promises:

1. **No hook without a reason.** Every API arrives with the problem it solves.
2. **No optimisation without a measurement.** Tejas's rule: if the Profiler didn't show it, don't fix it.
3. **No answer without a trade-off.** Bundle size, complexity, consistency or people's time: you'll always say what it costs.
4. **No code you can't run.** Every production block is complete, typed and written for React 19.3.

Ready? It's Monday morning in launch week. Ira has opened `App.tsx`, Kunal's reply has vanished for the fortieth time, and the counter still says 212. Let's go to [Chapter 1](#react-how-it-works).

## Sources

- react.dev: [Learn React](https://react.dev/learn), including "Thinking in React" and "You Might Not Need an Effect"; [API reference](https://react.dev/reference/react); [Rules of React](https://react.dev/reference/rules)
- react.dev: [React Developer Tools](https://react.dev/learn/react-developer-tools) and [React Compiler](https://react.dev/learn/react-compiler)
- The React blog: [React v19](https://react.dev/blog/2024/12/05/react-19), [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide), [React 19.2](https://react.dev/blog/2025/10/01/react-19-2), [Sunsetting Create React App](https://react.dev/blog/2025/02/14/sunsetting-create-react-app), and the posts on React Compiler 1.0, React2Shell, the React Foundation and React 19.3 at [react.dev/blog](https://react.dev/blog)
- Next.js: [Documentation](https://nextjs.org/docs) and [Next.js 16](https://nextjs.org/blog/next-16)
- [Vite](https://vite.dev), [Vitest](https://vitest.dev), [TanStack Query](https://tanstack.com/query/latest), [React Router](https://reactrouter.com), [React Hook Form](https://react-hook-form.com), [Zod](https://zod.dev), [MSW](https://mswjs.io), [Testing Library](https://testing-library.com/docs/react-testing-library/intro/), [Playwright](https://playwright.dev)
- eslint-plugin-react-hooks: [README](https://github.com/facebook/react/tree/main/packages/eslint-plugin-react-hooks)
- web.dev: [Web Vitals](https://web.dev/articles/vitals) and [INP](https://web.dev/articles/inp)
- Microsoft Learn: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/), [Hybrid Next.js on Static Web Apps (preview)](https://learn.microsoft.com/azure/static-web-apps/deploy-nextjs-hybrid), [App Service](https://learn.microsoft.com/azure/app-service/), [Container Apps](https://learn.microsoft.com/azure/container-apps/), [Azure Front Door](https://learn.microsoft.com/azure/frontdoor/)
