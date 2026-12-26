---
title: The PulseStream frontend story
track: React
date: 2026-12-01
summary: The premise, cast, crisis map, reading paths and lab kit of a story-driven masterclass that takes PulseStream's web app and creator dashboard from a 1,800-line prototype to enterprise-grade React 19.3 on Azure.
---

It's 11:59 on a Thursday night, in a small rented office in Pune. Three screens in one room show the same live sale. Each of them tells a different truth, and nobody knows which one is right. After this page, you know the people and the two apps of this course, and you know which chapter you need first.

## Learning objectives

After reading this page, you'll be able to:

- Describe the two PulseStream apps and how their needs differ.
- Explain why the team stays with React, and when React is the wrong choice.
- Find the chapter that covers a problem you have.
- Choose a reading path and set up your tools.

## In short

This section teaches **modern React**. That means React 19.3, written the way a principal (very senior) frontend architect writes it in December 2026.

**PulseStream** is the social-commerce (social media plus shopping) app from the [System Design track](#sd-story). It has just survived launch week. That track followed the servers. This one follows the browser.

You join as PulseStream's **principal frontend architect**. Meera has a prototype (first rough version) of 1,800 lines. You grow it into two apps:

- **PulseStream Web**, the public app for viewers.
- **PulseBoard**, the dashboard for creators.

There are 17 chapters. Each one:

- starts with a production crisis (a serious problem in the live app),
- explains how React solves it inside,
- compares the modern way and the legacy (old) way honestly,
- ends with strictly typed TypeScript.

A [cheat sheet](#react-cheatsheet) and four interview pages complete the set.

## Words you need

| Word | Simple meaning |
|---|---|
| Frontend | The part of an app that runs in the browser |
| Component | A function that describes one piece of the screen |
| State | Data that a component remembers |
| Render | React runs your component to work out the screen |
| DOM | The browser's live tree of page elements |
| Key | A fixed ID that tells React which list item is which |
| Poll | Ask the server again and again for new data |
| SPA | Single-page app: one HTML page that JavaScript changes |
| SSR | Server-side rendering: the server builds the HTML |
| Server state | Data that the server owns and the app keeps a copy of |
| Bundle | The JavaScript files the browser downloads |
| Monorepo | One code repository that holds many apps and packages |
| Drop | A limited sale during a live video |
| Trade-off | What you lose to gain something else |

## Launch week: the night the comments lied

Watch one number while you read: **212**.

**Think of it like this:** a scoreboard that someone updates by hand. If one update is counted twice or missed, the score stays wrong. A board that is redrawn from the real results does not have this problem.

It is 11:46 p.m. on a Thursday in a small rented office in Pune. PulseStream is about to run its first live Drop.

You and **Karan** start work on Monday.

- You are the principal frontend architect.
- Karan is frontend hire #1. He is a senior React developer. He measures in the Performance panel before he gives an opinion.

But **Meera**, co-founder and CTO (chief technology officer), invited you both to watch "the first Drop, just for fun".

Meera has two laptops open:

- One shows the server's CPU graph. What happens to it tonight is part of the [System Design track's](#sd-story) story.
- The other shows the Drop page as viewers see it. It has **Priya**'s live video, a **Buy** button and, on the right, the **live comments panel**.

Meera built the whole web app herself in four months. It is one file, `App.tsx`, and it is 1,800 lines long.

At 11:52, Priya starts painting a pair of sneakers. Many comments arrive quickly.

At 11:55, Karan looks at his phone and frowns. "The header says 212 comments. I can count more than that."

You scroll your copy on a second laptop. "I see the same comment twice. 'Those colours!!' from a viewer in Nagpur."

At 11:56, a spam account posts a link to a fake sneaker shop. Meera deletes it. It disappears on her laptop. It stays on Karan's phone and on yours.

At 11:57, a comment arrives from **Raju**, a viewer in Pune: "my reply keeps disappearing??"

- He was answering Priya's question about shoe sizes.
- Every second, the panel rebuilt itself.
- Every second, his half-typed reply and cursor were deleted.

His complaint appears twice too.

At 11:59, the link reaches a group of sneaker collectors. The CPU hits 100%, and the comments stop. The header stays at 212. No two screens in the room show the same thing.

"Can I see the code for that panel?" Karan asks.

Meera scrolls to line 1,412. Almost every developer has written code like this once:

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

Karan reads it twice. He does not act superior. "Nobody did anything wrong. You shipped a live-shopping app in four months. But this panel is not really React. React is on the page, but this code changes the page by hand."

He counts the problems on his fingers:

1. **Two copies of the truth.** One copy of the comments is on the server. Another is the HTML in the panel. A deleted comment leaves the server, but this code only ever **adds** HTML.
2. **Polls that overlap.** When the server became slow, one request took more than a second. The next one started with the same `lastId`. Both added the same comments.
3. **`innerHTML +=` rebuilds everything.** The browser turns the list back into a string. It adds the new text. Then it reads the string again and makes brand-new elements. So Raju's reply box, text and cursor are lost every second.
4. **A counter that adds instead of counts.** One poll counted twice, or one missed deletion, and the number is wrong for ever.
5. He taps `${c.text}`. "And that goes straight into `innerHTML`. If someone types a script tag as a comment, every viewer runs it."

This is how one slow poll causes duplicate comments, a wrong count and a deleted reply box:

```mermaid
sequenceDiagram
  participant T as setInterval timer
  participant API as Comments API
  participant P as Comments panel
  T->>API: poll A, after lastId
  Note over API: the server is slow, poll A takes over a second
  T->>API: poll B, still after the same lastId
  API-->>P: poll A returns the new comments
  P->>P: innerHTML += rebuilds every row, and Raju's reply box is wiped
  P->>P: the counter adds the number of new comments
  API-->>P: poll B returns the same comments
  P->>P: appends them again and adds them to the counter again
  Note over P: the panel only ever adds, so a deleted comment never leaves
```

Meera's face turns pale. "Can they really?"

"Only once," Karan says. "After that, you must write an incident report." (Years later, a creator's profile text teaches this lesson for real in [Chapter 15](#react-security).)

It is 1:10 a.m. and the server is quiet. **Rajesh**, the CEO, sits on a desk. The Drop sold exactly one pair of sneakers. "So. Do we rewrite everything? Should we even use React?"

"No rewrite," you and Karan say, almost together. "We change one thing at a time, and only when something hurts. Tonight the comments panel hurts, so we fix it first."

This whole section follows that rule. You meet each React idea at the moment PulseStream needs it. You see what it costs and what it fixes.

> **Aha!** Meera's panel did not fail because of a typing mistake. It described **how** to change the screen ("append this, add 3 to that number"). It did not describe **what** the screen should show for the current data. Every bug tonight was a step that ran twice, ran late or never ran. React's big idea is this: you describe the screen for a given state, and React works out the steps. [Chapter 1](#react-how-it-works) explains this idea. It also shows what happens when you then give React the wrong `key`.

Over four years, that panel grows into two products:

- **PulseStream Web**, a server-rendered app that loads on a cheap phone in a small town.
- **PulseBoard**, the dashboard that Priya keeps open through every Drop. Seven teams build it in one monorepo. It deploys to Azure many times a day.

## The premise

One product, two apps. A viewer opens the first one on a cheap phone. A creator leaves the second one open through the whole Drop.

**PulseStream** is a social-commerce app.

- **Creators** post short videos and run live shopping **Drops**: limited releases sold during a live stream.
- **Viewers** follow creators, watch, comment, chat and buy.

The backend is ASP.NET Core on Azure. Amit's team owns it. It grows to 100 million daily users in the [System Design track](#sd-story).

The frontend is two apps. They put very different pressure on React.

**PulseStream Web** is the public app for viewers. It has the feed, short videos, live Drop pages with chat, checkout and creator profiles.

- It is **SEO-critical**. SEO (search engine optimisation) means that search engines and link-preview bots can read the pages.
- It is **mobile-heavy**. Many viewers, like Geeta, use cheap phones and weak mobile data.
- It is **spiky**. An afternoon is quiet, and then millions arrive in the same minute.

It starts as a **Vite + React SPA**. An SPA (single-page app) is one HTML page, and JavaScript changes its content as you move around. In [Chapter 12](#react-server-components) it moves to **Next.js App Router with React Server Components**.

**PulseBoard** is the analytics dashboard for creators. It has big tables, charts, a form with 40 fields and live numbers.

- Users must log in, so Google never reads it.
- It stays a **Vite + React SPA** with TanStack Query and React Router.
- Priya keeps it open through every Drop, and she notices everything.

| | PulseStream Web | PulseBoard |
|---|---|---|
| **Users** | Anyone: Raju, Geeta, millions of viewers | Creators like Priya, and their teams |
| **Devices** | Phones, often cheap, often on mobile data | Laptops and big monitors |
| **Must Google read it?** | Yes: profiles, videos, Drop pages | No, it's behind sign-in |
| **Render mode** | Server Components and streaming on Next.js | Client-rendered SPA |
| **Metric that matters most** | LCP and INP on a budget phone | INP and correct numbers |
| **Worst failure** | An empty page, or chat that freezes in the middle of a Drop | Wrong numbers, or a lost 40-field form |
| **Azure home** | App Service or Container Apps, behind Azure Front Door | Static Web Apps, behind Azure Front Door |

**LCP** (Largest Contentful Paint) is how quickly the main content appears. **INP** (Interaction to Next Paint) is how quickly the page reacts to a tap or key press. For example, Geeta opens a profile and looks at an empty page: that's a bad LCP. Priya types into a filter, and the letters come late: that's a bad INP.

Every feature hides a frontend problem. For example, a "+" button in a cart sounds easy, until three taps add one item. And every problem has a chapter:

| Feature | The frontend problem hiding inside it | Chapter |
|---|---|---|
| Live comments and chat | Lists that change every second, keys, focus, too many re-renders at once | [1](#react-how-it-works), [11](#react-performance) |
| Drop cards and product tiles | Composition (building from small parts) instead of 23 true/false props; styles that stay local | [2](#react-components) |
| Cart, checkout and the ClipKit player | State snapshots and impossible states; refs and libraries you command directly | [3](#react-state), [4](#react-refs) |
| Creator search | Races (replies arriving in the wrong order), cleanup, effects that loop | [5](#react-effects), [6](#react-custom-hooks) |
| User, theme, cart, live counters | Where state lives: Context or a store | [7](#react-context-state) |
| Priya's dashboard and shared links | Server-state caching; the URL as state | [8](#react-server-state), [9](#react-routing) |
| Creating a Drop | A 40-field form, one schema for client and server | [10](#react-forms) |
| Creator profiles in search | SSR, Server Components, Server Actions | [12](#react-server-components) |
| Global launch; rich-text bios | Accessibility and i18n; XSS and CSP | [13](#react-a11y-design-system), [15](#react-security) |
| Seven teams, daily deploys | Testing, Azure hosting, monorepos, migrations | [14](#react-testing), [16](#react-azure-deploy), [17](#react-architecture) |

> **Aha!** "What is the right React architecture?" has no single answer, even inside one company. PulseStream Web and PulseBoard make **opposite** choices about rendering, caching and bundle size. For example, Google must find Priya's profile, but nobody searches for her revenue chart. A principal architect's job is to know **why**.

## Why React for PulseStream

On Monday, Meera repeats Rajesh's question: "Are we right to stay on React?" You promise an honest answer by Friday.

### The case for React

1. **The largest set of tools in frontend.** TanStack Query, React Hook Form, Zod, React Aria, Radix, Testing Library. For almost every PulseStream problem there is a mature library, and usually two.
2. **Hiring.** React has the largest number of frontend developers. PulseStream must grow from three people to seven teams.
3. **Server Components.** React Server Components (RSC) work through Next.js App Router. They let a creator profile render on the server. The parts that do not need JavaScript send **no JavaScript**. That is exactly what SEO and Geeta's phone need.
4. **One language from end to end.** You use TypeScript in the browser and in Next.js server code. Both share the same Zod schemas (rules for the shape of data).
5. **Neutral ownership.** Since 24 February 2026, React belongs to the **React Foundation** under the Linux Foundation. No single company controls it.
6. **Meera already built it in React.** A prototype that runs is better than a rewrite that does not.

"Number 6 sounds like an excuse," says Rajesh. "We keep it because we have it?"

"We keep it because it runs," you say. "A rewrite helps no viewer until the day it's finished."

### What React leaves to you

React is a **UI library**. It turns state into UI and keeps them matching. You choose almost everything else. That gives you freedom, and it also gives you work. QuickCart's team in [the Angular track](#ng-story) gets most of these things included.

"I chose all this alone, at night," says Meera. "Is that bad?"

"Not with three people," says Karan. "But with seven teams, each row of this table needs one answer, not seven."

| Concern | Angular includes | In React, you choose | PulseStream's pick |
|---|---|---|---|
| Routing | Angular Router | React Router, TanStack Router, a framework router | React Router v8 (Board); App Router (Web) |
| Server data | `HttpClient`, RxJS | TanStack Query, RTK Query, Server Components | TanStack Query v5; RSC on Web |
| Forms | Reactive and Signal Forms | React Hook Form, form Actions | RHF v7 + Zod 4 |
| Shared state and DI | Services and injection | Context, Zustand, Redux Toolkit | Decided in [Ch 7](#react-context-state) |
| SSR | Angular SSR | Next.js, React Router framework mode, TanStack Start | Next.js 16 |
| Accessible primitives | CDK and Angular Aria | React Aria, Radix UI, shadcn/ui | Headless primitives under one design system |
| Upgrades | `ng update` | Codemods, each library on its own schedule | A written upgrade playbook |

> **Watch out!** React does not force choices on you. That is how seven teams can end up with seven different sets of tools. For example, one team checks its forms with Zod, and the team next to it writes its own checks for the same form. Every row above needs **one written decision per company**. Karan keeps them as ADRs (architecture decision records: short notes that record a decision and why). [Chapter 17](#react-architecture) shows what happens when teams skip them.

### When React is the wrong choice

- **A content site that almost never changes.** Astro or a static site generator sends much less JavaScript.
- **A team that knows Angular or Vue very well** and has a working app. Switching costs months.
- **A very small widget inside other people's pages.** Preact, Svelte or web components are lighter.
- **A deadline next week and nobody who knows React.** Use what you know.

Start at the top, and stop at the first "yes":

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

Meera reads it twice. "And if we are wrong?" "Then something specific will hurt," you say, "and we will write down what."

## Meet the cast

Read the last column first. It tells you who will disagree with whom.

Meera, Rajesh, Amit, Nisha, Suresh, Ritu, Priya and Raju are **the same people as in the [System Design track](#sd-story)**. They have the same roles. While you fix the frontend, they live the backend story in the same building.

| Character | Role | When they join | What they care about |
|---|---|---|---|
| **Meera** | Co-founder and CTO; wrote the 1,800-line `App.tsx` | Before the story | "What breaks first?" The toughest reviewer you'll have |
| **Rajesh** | Co-founder and CEO | Before the story | Growth. His Drops and campaigns cause many crises |
| **Amit** | Backend engineer #1, later Core Platform lead; owns the APIs that the web app calls | Before the story; [Ch 5](#react-effects), [Ch 8](#react-server-state) | Frontend bugs must not flood the APIs with requests |
| **Nisha** | Database and data engineer; owns PulseBoard's analytics data | On the team; central from [Ch 8](#react-server-state) | Correct numbers, queries that don't run six times |
| **Suresh** | SRE lead | On the team; [Ch 16](#react-azure-deploy) | Alerts, rollbacks, real-user data |
| **Ritu** | Network and edge engineer (Front Door, CDN) | On the team; [Ch 12](#react-server-components), [Ch 16](#react-azure-deploy) | Cache rules and headers at the edge |
| **Priya** | Celebrity creator, eventually 40 million followers; PulseBoard's most demanding user | Launch week | A dashboard that's fast and right mid-Drop |
| **Raju** | A regular viewer in Pune | Launch week | Chat that works, replies that don't vanish |
| **Karan** | Senior React developer, frontend hire #1; later leads Web Platform | Launch week, with you | Measuring before optimising |
| **Simran** | Product designer, design-system lead, champion of accessibility (usable by everyone) | Month 2 ([Ch 2](#react-components)); [Ch 13](#react-a11y-design-system) | One Button, not fourteen; every viewer, including people who use screen readers |
| **Rohan** | Junior React developer | Month 3 ([Ch 3](#react-state)) | Shipping fast. Writes the normal bugs that every React developer writes, and learns the most |
| **Mohan** | Product manager for PulseBoard | Year 2 ([Ch 7](#react-context-state)–[Ch 10](#react-forms)) | What creators need from a dashboard |
| **Vivek** | Full-stack TypeScript developer; owns the Next.js server side, Server Actions and the BFF | Year 3 ([Ch 12](#react-server-components)); [Ch 15](#react-security) | Server code that never trusts the client |
| **Swati** | QA (quality) and test-automation engineer | Year 3–4 ([Ch 14](#react-testing)) | Tests that catch real bugs and do not fail at random |
| **Manoj** | Platform engineer on Suresh's team; frontend CI/CD and Azure deploys | Year 4 ([Ch 16](#react-azure-deploy), [Ch 17](#react-architecture)) | Deploys nobody does by hand |
| **Geeta** | A viewer in a small town with a cheap Android phone and weak mobile data | Year 3 ([Ch 11](#react-performance), [Ch 12](#react-server-components)) | A page that works before she gives up |
| **You** | Principal frontend architect | Launch week | Every frontend decision, and its consequences |

Three names are not people:

- **PayFlex** is PulseStream's payment provider.
- **ClipKit** is a video player that you control with direct commands (an imperative API, [Ch 4](#react-refs)).
- **ChartKit** is a charting library ([Ch 4](#react-refs) and [Ch 11](#react-performance)).

All three are invented. Anyone else appears by role only, for example "an on-call engineer" or "a creator in Madrid".

## The growth timeline and crisis map

Read only the crisis column, from top to bottom. If one line sounds like your last week at work, start with that chapter.

| Stage | Scale | The crisis | Chapter |
|---|---|---|---|
| Launch week | \~2,000 viewers; 3 people on the frontend | Comments stop matching the server. After a rewrite with `key={index}`, deleting one comment moves Raju's reply and a "liked" heart. Typing freezes for 300 ms | [Ch 1 · Thinking in React and how React really works](#react-how-it-works) |
| Month 2 | A few thousand users; Simran joins | 14 copies of "Card", a `ProductCard` with 23 true/false props, global CSS that turns every timer red | [Ch 2 · Components, props, composition and styling](#react-components) |
| Month 3 | \~10K users; Rohan joins | Three taps on "+" add one item. Pushing into the cart array does not update the screen. Checkout shows "loading and error at once" | [Ch 3 · State as a snapshot](#react-state) |
| Month 5 | Video everywhere | ClipKit autoplay on scroll, chat focus, measuring a panel, `forwardRef` everywhere | [Ch 4 · Escaping React: refs and imperative interop](#react-refs) |
| Month 6 | \~100K users | Search shows old results. Chat reconnects on every key press. An effect loop sends 40,000 requests a second to Amit's API | [Ch 5 · Mastering useEffect, and when you don't need it](#react-effects) |
| Month 8 | Hundreds of thousands | The same debounce (wait until typing stops), localStorage and observer code is copied into 11 components. Each copy has its own bug | [Ch 6 · Building reusable custom hooks](#react-custom-hooks) |
| Year 2 | Millions; PulseBoard in build | One `AppContext` re-renders 1,400 components each time the viewer count changes. Props are passed down 10 layers | [Ch 7 · Prop drilling, Context and client state](#react-context-state) |
| Year 2 | PulseBoard launches | 23 requests that wait for each other in a chain, one endpoint fetched 6 times, old numbers, slow likes | [Ch 8 · Server state with TanStack Query](#react-server-state) |
| Year 2 | Dashboard links shared daily | The Back button deletes filters. Protected pages show private data for a moment | [Ch 9 · Routing and the URL as state](#react-routing) |
| Year 2–3 | Drops every hour | A 40-field form re-renders on every key press. Client and server validation do not agree | [Ch 10 · Forms and validation](#react-forms) |
| Mega Drop, year 3 | Millions in one Drop | Chat INP is around 700 ms because 5,000 messages re-render. Filters freeze Geeta's phone | [Ch 11 · Performance and concurrent rendering](#react-performance) |
| Year 3 | 20M+ users; Vivek joins | Profiles must rank in search and show link previews, but the SPA sends 2.1 MB and an empty page | [Ch 12 · SSR, Server Components and React 19](#react-server-components) |
| Year 3 | Spanish, Japanese, Hindi | A dropdown that does not work with the keyboard, prices that change with no announcement, three Button styles | [Ch 13 · Accessibility, design systems and i18n](#react-a11y-design-system) |
| Year 3–4 | Swati joins | Checkout breaks while 1,900 tests pass. End-to-end (E2E) tests fail at random | [Ch 14 · Testing strategy](#react-testing) |
| Year 3–4 | December 2025 (real) | A script in a creator's profile text. An npm package that steals tokens (login keys) from localStorage. The React2Shell emergency patch | [Ch 15 · Frontend security](#react-security) |
| Year 4 | Daily deploys | Next.js on Static Web Apps (preview) hits limits. Errors when the browser loads old code pieces. Environment variables are fixed inside the bundle. No RUM (data from real users) | [Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy) |
| Year 4 | Seven teams | A CRA admin area with class components; a React 18 to 19 upgrade to plan | [Ch 17 · Architecture at scale and migrations](#react-architecture) |

> **Watch out!** The numbers are illustrative. **Measure your own**, with data from real users, before you fix anything. The story uses story time ("month 3", "year 2"). Real events keep their real dates. React releases and the React2Shell advisory of December 2025 reach PulseStream when they really happened. All new code targets **React 19.3**.

> **Aha!** The **team grows with the architecture**. Three people do not need a monorepo with strict boundaries. Seven teams cannot work without one.

## How the architecture evolves

At the start, there are three people and one file. At the end, there are seven teams. In between, somebody always had a bad day first.

> [!IMPORTANT]
> No step in this story is added because it is fashionable. Each one solves a problem that has already happened.

Every arrow is a crisis. No step comes from a conference talk.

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

PulseStream Web renders on the server. So search crawlers, link previews and Geeta's phone get real HTML first. PulseBoard stays a static SPA, because nobody needs Google to index a revenue chart.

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

The backend side of Front Door, API Management and the BFF is in [Gateways, APIs and discovery](#services-gateways). BFF means backend for frontend: a server API made for one frontend. Live comments are in [the chat case study](#sd-case-chat). [Chapter 16](#react-azure-deploy) explains why Next.js avoids Static Web Apps in production.

### Year 4: seven teams, one repository

Both apps stand on the same packages, so nobody has to build a button twice.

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

The seven teams look roughly like this:

- **Web Platform** (Karan)
- **Design System** (Simran)
- **Live and Chat**
- **Drops and Checkout**
- **Discovery** (feed, search, profiles)
- **PulseBoard Insights** (with Mohan)
- **PulseBoard Studio** (Drop creation and the old admin area)

Manoj's pipelines serve all seven.

"Why didn't we build it like this from the first day?" asks Mohan.

"Because three people need a year for this," says Karan. "Then we have a platform, and still no product."

> **Watch out!** This is where you **end**, not where you start. Karan's rule: a real crisis that you have had must justify every box.

## What "modern React" means in December 2026

"Modern React" is not a version number. It is a set of normal choices. You can write 2017-style React in a 19.3 app, and many teams do. For example, a new screen with a class component runs well in 19.3. It's still old React.

| Default or status | In plain English | Since | Chapter |
|---|---|---|---|
| **React 19.3** | Current React: 19.3.0 on 9 September 2026, 19.3.1 on 14 October 2026. No React 20 announced | Sep 2026 | [17](#react-architecture) |
| **React Compiler 1.0** | Adds memoisation (saving a result to reuse it) for you at build time, if code follows the Rules of React | Stable 7 Oct 2025 | [11](#react-performance) |
| **Actions and form hooks** | `<form action={fn}>`, `useActionState`, `useFormStatus`, `useOptimistic` | React 19.0, Dec 2024 | [10](#react-forms), [12](#react-server-components) |
| **`use()`, ref as a prop, `<Context>` as provider** | Read promises and context in render; no `forwardRef`; no `.Provider` | 19.0 | [4](#react-refs), [7](#react-context-state) |
| **Server Components and Server Functions** | Stable at the React level; framework and bundler APIs may change between minors | 19.0 | [12](#react-server-components) |
| **`<Activity>` and `useEffectEvent`** | Hide UI but keep its state; read the latest props in an effect without running it again | 19.2, 1 Oct 2025 | [5](#react-effects), [11](#react-performance) |
| **`<ViewTransition>` and Fragment refs** | Animated transitions; a ref on a Fragment. Both stable | 19.3 | [4](#react-refs), [11](#react-performance) |
| **Vite 8 or a framework** | Create React App was deprecated on 14 Feb 2025. Vite 8 (12 Mar 2026; 8.4 in Nov 2026) bundles with Rolldown | 2025–2026 | [17](#react-architecture) |
| **Next.js 16.4** | Turbopack by default, `proxy.ts` instead of `middleware.ts`, Cache Components on in new projects. 16.5 followed on 2 Dec 2026; use the latest patch | 6 Oct 2026 | [12](#react-server-components), [16](#react-azure-deploy) |
| **React Router v8** | Framework, Data and Declarative modes; imports from `"react-router"`; RSC support still unstable | 8.5.x, Nov 2026 | [9](#react-routing) |
| **TanStack Query v5, Zod 4, RHF v7** | Server-state cache, shared schemas, fast forms | Current | [8](#react-server-state), [10](#react-forms) |
| **Vitest 5 + Testing Library + MSW v2 + Playwright** | The default testing stack; `react-test-renderer` is deprecated | Vitest 5: 3 Sep 2026 | [14](#react-testing) |
| **The React Foundation** | React's home under the Linux Foundation | 24 Feb 2026 | — |

Here are the same milestones in time order:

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

> **Production war story:** On 3 December 2025, React2Shell (CVE-2025-55182, CVSS 10.0) became public. It allowed attackers to run their own code on the server without logging in. The hole was in Server Function endpoints in React's server packages. It also reached frameworks that include them, such as Next.js 15 and 16. The lesson in one line: **your framework ships React's server code, so patch and redeploy in hours, not sprints** ([Chapter 15](#react-security)).

> **Mini-challenge:** Meera's prototype calls `ReactDOM.render`, sets `defaultProps` on a function component and wraps an input in `forwardRef`. You upgrade React from 18 to 19.3. What breaks?

<details><summary>Answer</summary>

Two of the three.

- `ReactDOM.render` was **removed** in React 19. The app will not start until you change to `createRoot`.
- `defaultProps` on function components is **ignored**. So those props arrive as `undefined`. Use parameter defaults.
- `forwardRef` still works. You just do not need it any more.

The safe path: first upgrade to React 18.3 and fix its warnings. Then run the official codemods (scripts that change code for you). Check the React 19 upgrade guide for current commands. [Chapter 17](#react-architecture) goes through it.

</details>

## How every chapter works

Chapters 1 to 17 all start with a problem and follow the same steps. Only 20 minutes in the train? Then read the crisis and the trade-offs, and leave the code for later.

1. **The crisis.** A real PulseStream incident, with times, numbers and dialogue.
2. **How it works in plain English.** How React solves it inside (Fiber, snapshots, closures, render and commit). Examples and diagrams come **before** code.
3. **Trade-offs and anti-patterns.** Why to use it, when to use it, when **not** to, pros, cons and common mistakes. It compares with legacy React and, where useful, Angular, Vue, Svelte or Solid. Each ends with a "how to choose" rule.
4. **The production code.** Complete, strictly typed TypeScript for React 19.3, plus a **production guardrails** (safety rules) checklist.

Then come **war stories**, an **interview corner** and **key takeaways and sources**.

Code rules:

- Function components only.
- Props are typed with `type`.
- No `React.FC`.
- Use discriminated unions (one field says which case it is) instead of many true/false values.
- `ref` is a normal prop.
- Parameter defaults instead of `defaultProps`.
- Named exports.
- A file name above every block.

Code marked **shape only** shows the structure. Check exact names in the docs for your version.

Callouts (highlighted notes): **Aha!**, **Watch out!**, **Legacy vs modern:**, **Try this yourself:**, **Mini-challenge:** (the answer is in a fold) and **Production war story:**.

## Choose your reading path

Pick the path that matches what you know today and how much time you have.

### Path 1: New to React

Read in order, one chapter per sitting, and type the code yourself.

- Week 1: this page and [Ch 1](#react-how-it-works)–[Ch 3](#react-state).
- Week 2: [Ch 4](#react-refs)–[Ch 6](#react-custom-hooks).
- Week 3: [Ch 7](#react-context-state)–[Ch 10](#react-forms). Build a small PulseBoard.
- Week 4: [Ch 11](#react-performance)–[Ch 13](#react-a11y-design-system).
- Week 5: [Ch 14](#react-testing)–[Ch 17](#react-architecture), then [Tier 1](#react-interview-tier1).

### Path 2: Coming from class components or React 16–18

Start with the [cheat sheet's legacy-to-modern table](#react-cheatsheet). Then read [Ch 3](#react-state), [Ch 5](#react-effects), [Ch 8](#react-server-state), [Ch 11](#react-performance), [Ch 12](#react-server-components) and [Ch 17](#react-architecture). Stop these three habits:

1. **Thinking in lifecycle steps.** Do not ask "what runs on mount (first appearance)?" Ask "what outside system must this stay matched with?"
2. **Storing what you can calculate.** If you can work it out during render, it is not state.
3. **Memoising by habit.** With the React Compiler on, you do not need most `useMemo` and `useCallback` calls.

### Path 3: Coming from Angular

You know more than you think. Many ideas only have another name here:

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

One thing really is different. "Where does React check what has changed inside my function?" asks a developer who comes from Angular.

"Nowhere," says Karan. "**React runs your component function again on every render.** The whole function, with a new snapshot."

The [Angular track](#ng-story) tells QuickCart's version of this story, if you want to compare.

### Path 4: Two-week interview prep

| Days | Read | Practise |
|---|---|---|
| 1–3 | [Cheat sheet](#react-cheatsheet); "How it works" in [Ch 1](#react-how-it-works), [Ch 3](#react-state), [Ch 5](#react-effects) | [Tier 1](#react-interview-tier1), five a day, out loud |
| 4–6 | [Ch 7](#react-context-state), [Ch 8](#react-server-state), [Ch 11](#react-performance) | [Tier 2](#react-interview-tier2) |
| 7–9 | [Ch 12](#react-server-components), [Ch 14](#react-testing), [Ch 15](#react-security) | Timed drills in [Live coding](#react-interview-practical) |
| 10–12 | [Ch 16](#react-azure-deploy), [Ch 17](#react-architecture) | [Tier 3](#react-interview-tier3); one design round a day |
| 13–14 | Your three weakest chapters | Two full mock interviews |

### Path 5: The architect track

Read every **Trade-offs** section. Then study these in depth:

- [Ch 1](#react-how-it-works) (Fiber)
- [Ch 7](#react-context-state)–[Ch 8](#react-server-state) (state architecture)
- [Ch 11](#react-performance)–[Ch 12](#react-server-components) (rendering strategy)
- [Ch 15](#react-security) (threat model: who might attack and how)
- [Ch 16](#react-azure-deploy)–[Ch 17](#react-architecture) (hosting, teams, migrations)

Finish with [Tier 3](#react-interview-tier3) and the [design rounds](#react-interview-practical).

## Your lab kit

Two installs, one editor, and PulseBoard runs on your own laptop.

> [!TIP]
> Type the code yourself instead of only reading it. You'll remember much more.

Everything here is free and runs on a laptop. You will not need Azure until [Chapter 16](#react-azure-deploy).

1. **Node.js, a current LTS (long-term support) release.** Vite and Next.js each need a minimum Node.js version (Next.js 16 needs 20.9 or later). Those minimums change, so **check the requirements** on vite.dev and nextjs.org first.
2. **React Developer Tools**, a browser extension. The **Components** tab shows props, state and hooks. The **Profiler** records what rendered and why. React 19.2+ also adds **Performance Tracks** to the Performance panel in Chrome DevTools.
3. **An editor** with TypeScript and ESLint support.

Create PulseBoard now. Create PulseStream Web when you reach [Chapter 12](#react-server-components):

```bash
npm create vite@latest pulseboard -- --template react-ts
cd pulseboard && npm install && npm run dev

npx create-next-app@latest pulsestream-web
```

In `pulseboard/src/main.tsx`, notice `createRoot` and `StrictMode`. They are there from the first line. In the Next.js app, accept TypeScript, ESLint, the App Router and Tailwind CSS. With 16.4, `next.config.ts` has Cache Components on by default.

**Lint rules.** A lint tool reads your code and warns about mistakes. `eslint-plugin-react-hooks` checks the Rules of Hooks. Since v6, its `recommended` preset includes the rules powered by the compiler. So you no longer need the separate `eslint-plugin-react-compiler`. Shape only; check the plugin's README:

```js
// eslint.config.js
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default [...tseslint.configs.recommended, reactHooks.configs.flat.recommended];
```

**The React Compiler** is `reactCompiler: true` in `next.config.ts`. In Vite 8, `@vitejs/plugin-react` v6 removed Babel (a code converter). So the compiler runs through a Babel preset with `@rolldown/plugin-babel`. Follow the React Compiler installation page. You will do it properly in [Chapter 11](#react-performance).

**A mock (fake) API with MSW.** Mock Service Worker catches `fetch` calls in the browser and in tests. So you can build before Amit's endpoints exist:

```bash
npm install -D msw
npx msw init public/ --save
```

```ts
// src/mocks/handlers.ts
import { http, HttpResponse, delay } from "msw";

type Comment = { id: number; author: string; text: string };

const comments: Comment[] = [
  { id: 1, author: "Raju", text: "Is the left shoe a size 9?" },
  { id: 2, author: "A viewer in Nagpur", text: "Those colours!!" },
];

export const handlers = [
  http.get("/api/drops/:dropId/comments", async () => {
    await delay(150);
    return HttpResponse.json(comments);
  }),
];
```

In `src/main.tsx`, start the worker before `createRoot`, and only in development:

- When `import.meta.env.DEV` is true, import `setupWorker` from `"msw/browser"` dynamically (load it only then).
- Call `setupWorker(...handlers).start()` and wait for it. The MSW docs show the full pattern.
- Also change the Vite template's default-exported `App` to `export function App()`, to match this section's rules.

The same handlers run your tests in [Chapter 14](#react-testing).

"Why does the fake server wait 150 milliseconds?" asks Meera. "It could answer at once."

"Then you never see your own loading screen," says Karan. "Real servers are slow sometimes. Ours was, on Thursday."

The component never notices that no real server answered. Follow one request:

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

> **Try this yourself:** Open React DevTools' settings and turn on **Highlight updates when components render**. Type into any input and watch what flashes. Now imagine Meera's comments panel doing that for 2,000 viewers. That is your first performance investigation.

## The master table of contents

New here? Go from top to bottom. In a hurry? Look for your own problem in the middle column.

| Page | The crisis that opens it | What you'll own |
|---|---|---|
| [The PulseStream frontend story](#react-story) | The comments that lied | The cast, the map, the lab (you are here) |
| [Modern React cheat sheet](#react-cheatsheet) | — | Legacy to modern, every API in a line, decision trees, checklists |
| **Part 1 · The React mental model** | | |
| [Ch 1 · Thinking in React and how React really works](#react-how-it-works) | `key={index}` moves Raju's reply | JSX, virtual DOM, Fiber, render vs commit, reconciliation, keys |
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
| [Ch 14 · Testing strategy](#react-testing) | 1,900 tests pass, checkout is broken | Vitest, Testing Library, MSW, Playwright |
| [Ch 15 · Frontend security](#react-security) | A script in a bio; React2Shell | XSS, CSP, the BFF, Server Function safety, supply chain |
| [Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy) | Chunk-load errors after deploys | Static Web Apps, App Service, Container Apps, Front Door, CI/CD |
| [Ch 17 · Architecture at scale and migrations](#react-architecture) | Seven teams, a CRA admin | Monorepos, boundaries, CRA to Vite, React 18 to 19 |
| **Part 6 · Interview bank** | | |
| [Tier 1 · Core React, JSX and hooks](#react-interview-tier1) | | Foundation questions with model answers |
| [Tier 2 · Closures, rendering, state and data](#react-interview-tier2) | | Mid-level to senior questions |
| [Tier 3 · Principal and architect](#react-interview-tier3) | | Fiber, concurrency, RSC, architecture |
| [Live coding and frontend system design](#react-interview-practical) | | Drills, debugging, design rounds |

## Vocabulary

"Render means that the browser draws the screen again, right?" asks Meera.

"No," says Karan. "Render means that React calls our functions. Drawing comes later." They've used the same word for two things all morning.

Come back to this table when that happens to you:

| Term | Plain-English meaning | Ch |
|---|---|---|
| **JSX** | HTML-like syntax that compiles to function calls describing UI | [1](#react-how-it-works) |
| **Component** | A function from props to a description of UI | [1](#react-how-it-works) |
| **Render and commit** | Render: React calls components to work out the UI. Commit: it applies the changes to the DOM | [1](#react-how-it-works) |
| **Virtual DOM** | React's light description of the UI, compared between renders | [1](#react-how-it-works) |
| **Fiber** | React's unit of work. It lets React pause, order by priority and continue rendering | [1](#react-how-it-works) |
| **Reconciliation** | Finding the smallest set of DOM changes between two renders | [1](#react-how-it-works) |
| **Key** | A fixed identity for a list item from one render to the next | [1](#react-how-it-works) |
| **Props** | Read-only inputs from a parent | [2](#react-components) |
| **State** | Data a component remembers; changing it triggers a re-render | [3](#react-state) |
| **Snapshot** | Each render sees state as a photo that does not change | [3](#react-state) |
| **Ref** | A box that React does not watch: it holds a DOM node or a value | [4](#react-refs) |
| **Effect** | Code that keeps a component matched with something outside React | [5](#react-effects) |
| **Strict Mode** | Runs things twice, in development only, to show bugs | [5](#react-effects) |
| **Stale closure** | A function that still sees values from an old render | [5](#react-effects) |
| **Custom hook** | Your own `use…` function that packages logic you can reuse | [6](#react-custom-hooks) |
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
| **BFF** | Backend for Frontend: a server layer that keeps tokens out of the browser | [15](#react-security) |
| **Micro-frontend** | A UI part built and deployed separately, joined together while the app runs | [17](#react-architecture) |

## A promise before you begin

The core of React is small:

- **A component is a function** from props and state to UI.
- **State is a snapshot**; setting it asks for a new one.
- **An effect synchronises** with the world outside React.
- **A key is identity.**

Meera counts the lines. "Four ideas. And for that you need seventeen chapters?"

"The ideas stay small," you say. "The traffic doesn't. And there are real teams, and real deadlines."

So there are four promises:

1. **No hook without a reason.** Every API arrives with the problem it solves.
2. **No speed-up without a measurement.** Karan's rule: if the Profiler did not show it, do not fix it.
3. **No answer without a trade-off.** Bundle size, complexity, consistency or people's time: you will always say what it costs.
4. **No code that you cannot run.** Every production block is complete, typed and written for React 19.3.

Ready? It is Monday morning in launch week. Meera has opened `App.tsx`. Raju's reply has disappeared for the fortieth time, and the counter still says 212. Let's go to [Chapter 1](#react-how-it-works).

## Check your knowledge

**1. What are the two PulseStream apps, and who uses each one?**

<details><summary>Show answer</summary>

PulseStream Web is the public app for viewers. PulseBoard is the dashboard for creators, behind sign-in.

</details>

**2. Why did the comments panel show wrong data on launch night?**

<details><summary>Show answer</summary>

The code changed the page by hand and only ever added to it. Slow requests overlapped, so comments appeared twice and the counter drifted.

</details>

**3. Name one case where React is the wrong choice.**

<details><summary>Show answer</summary>

A content site that almost never changes. Astro or a static site generator sends much less JavaScript.

</details>

## Summary

- The course follows PulseStream as it grows from one large file into two apps.
- PulseStream Web must load fast on cheap phones. PulseBoard must show correct numbers behind sign-in.
- React turns state into UI. You still choose routing, data, forms and more yourself.
- Each chapter starts with a crisis, explains how React works and ends with TypeScript code.
- The team changes one thing at a time, and only when something hurts.

## Next steps

- [Chapter 1 · Thinking in React and how React really works](#react-how-it-works)
- [Modern React cheat sheet](#react-cheatsheet)

## Sources

- react.dev: [Learn React](https://react.dev/learn), including "Thinking in React" and "You Might Not Need an Effect"; [API reference](https://react.dev/reference/react); [Rules of React](https://react.dev/reference/rules)
- react.dev: [React Developer Tools](https://react.dev/learn/react-developer-tools) and [React Compiler](https://react.dev/learn/react-compiler)
- The React blog: [React v19](https://react.dev/blog/2024/12/05/react-19), [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide), [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) and [Sunsetting Create React App](https://react.dev/blog/2025/02/14/sunsetting-create-react-app). Also read the posts on React Compiler 1.0, React2Shell, the React Foundation and React 19.3 at [react.dev/blog](https://react.dev/blog)
- Next.js: [Documentation](https://nextjs.org/docs) and [Next.js 16](https://nextjs.org/blog/next-16)
- [Vite](https://vite.dev), [Vitest](https://vitest.dev), [TanStack Query](https://tanstack.com/query/latest), [React Router](https://reactrouter.com), [React Hook Form](https://react-hook-form.com), [Zod](https://zod.dev), [MSW](https://mswjs.io), [Testing Library](https://testing-library.com/docs/react-testing-library/intro/), [Playwright](https://playwright.dev)
- eslint-plugin-react-hooks: [README](https://github.com/facebook/react/tree/main/packages/eslint-plugin-react-hooks)
- web.dev: [Web Vitals](https://web.dev/articles/vitals) and [INP](https://web.dev/articles/inp)
- Microsoft Learn: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/), [Hybrid Next.js on Static Web Apps (preview)](https://learn.microsoft.com/azure/static-web-apps/deploy-nextjs-hybrid), [App Service](https://learn.microsoft.com/azure/app-service/), [Container Apps](https://learn.microsoft.com/azure/container-apps/), [Azure Front Door](https://learn.microsoft.com/azure/frontdoor/)
