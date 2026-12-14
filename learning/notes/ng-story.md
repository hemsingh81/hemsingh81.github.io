---
title: The QuickCart frontend story
track: Angular
date: 2026-12-01
summary: The premise, cast, crisis map, reading paths and lab kit of a story-driven masterclass that takes QuickCart's Storefront and Admin from a broken tutorial prototype to enterprise-grade Angular 22 on Azure.
---

## In short

This section teaches **modern Angular**: Angular 22, written the way a principal engineer would write it in December 2026. It does it through one story. You join **QuickCart**, the same online retailer as in the [Messaging track](#messaging-story), as its **principal frontend architect** in launch month. On your first day, the storefront is a prototype that Tarun built from an old tutorial, and it has just fallen over in front of the CFO.

Over four years you'll grow two apps out of that prototype: the public **Storefront** and the internal **Admin**. Each of the 17 chapters opens with a real production crisis, explains how Angular solves it under the hood in plain English, weighs modern against legacy approaches honestly, and ends with complete, strictly typed Angular 22 code. Four interview pages and a [cheat sheet](#ng-cheatsheet) complete the set.

## Launch month: the demo that fell over

It's 4:02 p.m. on a Thursday, eleven days before QuickCart's storefront is due to go live, and the small meeting room smells of filter coffee and whiteboard markers.

Tarun Bhatia has his laptop plugged into the TV on the wall. Tarun is engineer number one. He's a .NET developer who wrote most of QuickCart's checkout API in ASP.NET Core, and three weeks ago, because nobody else was going to, he also built the storefront. He followed an Angular tutorial he found online. It was a good tutorial. It was also written several major versions ago.

Around the table:

- **Naina Oberoi**, co-founder and CTO, who asks "what happens at 3 a.m.?" about every system QuickCart owns.
- **Hema Wadhwa**, the CFO, with a printout of the launch marketing budget.
- **Pallavi Shah**, the payments lead, who has come to see PayGate's card form inside a real page for the first time.

"Okay," Tarun says. "Home page."

He presses Enter. The TV shows a white screen.

At 4:02:09, a spinner appears in the middle of the white. At 4:02:15, the home page arrives all at once: a banner, eight categories and forty product tiles. Six seconds, on office Wi-Fi, on a laptop with sixteen gigabytes of memory.

"It's faster on my machine," Tarun says. That's true, and it's also not the point.

Hema leans forward. "Why does that one say NaN?"

Three tiles in the second row show a price of **NaN**. Tarun frowns. "Some products don't have a price yet in the test data. It should just hide those."

"That one says NaN too," Pallavi says, "and it definitely has a price. I set it up in PayGate yesterday."

Tarun clicks into **TVs**. The category has 340 products. The page draws them in one long scroll, and the laptop fan starts to whine. He clicks **Add to cart** on a 55-inch TV. Every tile on the screen flickers, and the page jumps back to the top.

"Is it supposed to do that?"

"No."

Hema has her phone out. "I'll send the link to our launch partner," she says, and pastes the product URL into the team chat. The link preview shows a grey box, no image and one word as the title: **App**.

"That's the default title," Tarun says quietly. "From the tutorial."

At 4:09, Naina asks to see checkout. Tarun adds a second item and opens the cart. The browser console, still docked at the bottom of the screen, fills with red: an `ExpressionChangedAfterItHasBeenCheckedError`, then a `NullInjectorError`. At 4:10, the tab freezes, and Chrome shows the dialog every frontend developer dreads: **Page Unresponsive**.

Nobody says anything for a while.

Then Naina asks her two questions.

"Tarun, honestly. If this goes live in eleven days and breaks at 3 a.m., who fixes it?"

"Me," Tarun says. "With the tutorial open in another tab."

"And Hema: what does it cost us if a page takes six seconds?"

Hema looks at her printout. "Marketing is paying for about forty thousand visits in launch week. I don't know how many of them wait six seconds. Does anyone?"

Nobody does. Nobody is measuring.

Naina closes the laptop lid, gently. "Tarun, this isn't a failure. You built a storefront in three weeks, in a framework you'd never used, while also writing the checkout API. That's heroic. But we sell online. The storefront *is* the shop. We need people who do this for a living."

She already has one name. **Riya Malhotra** interviewed last week for a senior Angular role and spent half of her interview asking about QuickCart's customers instead of reciting decorators. Naina calls her from the meeting room. Riya starts on Monday.

The second hire is you.

## Monday morning

You and Riya arrive on the same morning. QuickCart's engineering team still fits around one long desk, and the backend half of it is already deep in its own crisis (that's the [Messaging story](#messaging-story), happening at the same time, in the same building).

Riya clones the repository, opens `app.module.ts`, scrolls, and keeps scrolling. Then she opens `shared.module.ts`.

"A hundred and forty declarations," she says. She isn't angry. She sounds almost fond. "Nobody did anything wrong here. The tutorial did exactly what Angular asked for six or seven major versions ago. Angular just asks for very different things now."

"How different?" Naina asks, pulling up a chair.

You pick up the whiteboard marker. "Different enough that the code we write this week won't look like that tutorial at all. Components that list their own dependencies, with no modules in between. Strict types, so a missing price is a compile error instead of a NaN on Hema's TV. Signals, so the screen updates exactly the thing that changed and nothing else. Builds in seconds, not minutes. Server rendering, so a link preview shows a product, not the word *App*."

"So we rewrite it?"

"No," you and Riya say at the same moment.

Riya explains. "We change one thing at a time, and only when something hurts. Every change has to earn its place."

That's the rule the whole section follows. You'll meet each Angular idea at the exact moment QuickCart needs it, never before, and you'll see what it costs as well as what it fixes.

Here's what ends up on the whiteboard that morning: each thing that hurts in launch month, and the modern default that removes it.

```mermaid
flowchart LR
  subgraph HURTS["What hurts in launch month"]
    h1["140 declarations<br/>in shared.module.ts"]
    h2["NaN prices<br/>on Hema's TV"]
    h3["Every tile flickers<br/>on Add to cart"]
    h4["4-minute builds"]
    h5["The link preview<br/>says App"]
  end
  subgraph BOARD["On the whiteboard"]
    f1["Standalone components<br/>list their own dependencies · Ch 1"]
    f2["Strict types<br/>a missing price fails the build · Ch 1"]
    f3["Signals<br/>update only what changed · Ch 5"]
    f4["esbuild and Vite<br/>builds in seconds · Ch 1"]
    f5["Server rendering<br/>crawlers see the product · Ch 12"]
  end
  h1 --> f1
  h2 --> f2
  h3 --> f3
  h4 --> f4
  h5 --> f5
```

Naina nods slowly. Then she asks the question you've been expecting. "Before we go any further: are we even right to stay on Angular? Half the internet says React."

"Fair question," you say. "Give me until Friday. I'll bring an honest answer, including the parts that don't favour Angular."

> **Aha!** Tarun's prototype wasn't bad code. It was **old** code: it followed rules that Angular itself has since replaced. That's the most common state of Angular apps in the real world, and it's why every chapter shows the legacy way next to the modern one. You'll inherit the old way far more often than you'll start from scratch.

Over the next four years, that prototype grows into a server-rendered Storefront that loads fast on a budget phone in three continents, an Admin app that operations staff keep open for ten-hour shifts, a design system shared by nine teams, and an Nx monorepo deployed to Azure many times a day. You'll learn every lesson the way real teams do: at the worst possible moment, with someone important watching.

## The premise

QuickCart sells electronics and home goods. It starts in one city, then expands into the EU, the US and APAC. Its biggest day of the year is **Black Friday**. The backend is ASP.NET Core on Azure, owned by Tarun's team and, later, by **Vivek Chauhan**, who builds the APIs your frontend calls.

The frontend is two apps. They share a framework, a design system and eventually a monorepo, but they stress Angular in almost opposite ways.

**QuickCart Storefront** is the public shop. Anyone can open it, on any device, from any search result or shared link. It is:

- **SEO-critical.** SEO (search engine optimisation) means making pages that search engines and link-preview bots can read. If a crawler sees an empty page, the product doesn't exist as far as Google is concerned.
- **Mobile-heavy.** Most visits come from phones, many of them cheap ones on patchy networks. Every kilobyte of JavaScript costs real customers real seconds.
- **Spiky.** A normal Tuesday is calm; Black Friday is about twelve times busier.

**QuickCart Admin** is the internal app. Operations staff, marketplace sellers and the support team use it all day. It is:

- **Data-dense.** Tables with thousands of rows, forms with sixty fields, dashboards that update live.
- **Long-lived.** **Gopal**, an operations manager in a fulfilment centre, keeps it open ten hours a day on a shared warehouse PC. A tiny memory leak becomes a crash by mid-afternoon.
- **High-stakes.** A double-click on **Refund** is real money. A lost form is forty minutes of someone's work.

Here's where the chapters come from. Each feature hides a frontend problem, and each problem is a chapter.

| App | Feature | The frontend problem hiding inside it | Chapter |
|---|---|---|---|
| Storefront | Category pages with thousands of products | Rendering long lists without re-creating every row; stable identity with `track` | [Ch 2](#ng-templates) |
| Storefront | Seller-written product descriptions | Safe DOM work, sanitisation, and never trusting HTML from outside | [Ch 3](#ng-directives-pipes), [Ch 9](#ng-http) |
| Storefront | A cart badge, a mini-cart and a cart page | One source of truth; dependency injection scope; state architecture | [Ch 4](#ng-di), [Ch 10](#ng-state) |
| Storefront | Search as you type | Race conditions, cancellation and debouncing with RxJS | [Ch 6](#ng-rxjs) |
| Storefront | Product pages shared on social media | Server-side rendering, hydration and link previews | [Ch 12](#ng-ssr) |
| Storefront | Black Friday countdowns and live stock | Change detection that refreshes one number, not the whole page | [Ch 11](#ng-change-detection) |
| Storefront | Asha's budget phone on patchy data | Bundle size, `@defer`, image optimisation, retries and Core Web Vitals | [Ch 7](#ng-routing), [Ch 9](#ng-http), [Ch 12](#ng-ssr) |
| Storefront | German, French and Japanese launches | Internationalisation, locale formats and accessibility | [Ch 13](#ng-a11y-i18n) |
| Admin | Gopal's live order dashboard | Fine-grained reactivity with signals; leak-free subscriptions | [Ch 5](#ng-signals), [Ch 6](#ng-rxjs) |
| Admin | The **Refund** button | Double-submit protection; idempotent requests | [Ch 6](#ng-rxjs) |
| Admin | Role-based screens for ops, sellers and support | Guards, lazy loading, and remembering that the UI is not the security boundary | [Ch 7](#ng-routing) |
| Admin | Seller onboarding with 60 fields | Typed reactive forms, Signal Forms, async validation, custom controls | [Ch 8](#ng-forms) |
| Admin | Cookie-based sign-in | CSRF protection, the BFF pattern, token refresh | [Ch 9](#ng-http) |
| Both | Nine teams shipping into two apps | Testing strategy, monorepos, module boundaries, micro-frontends | [Ch 14](#ng-testing), [Ch 15](#ng-micro-frontends) |
| Both | Releases several times a week, in several regions | Azure hosting, runtime config, real-user monitoring, rollback | [Ch 16](#ng-azure-deploy) |
| Admin | NorthStar's old warehouse portal | Upgrading an Angular 8 app one major at a time and strangling it in | [Ch 17](#ng-migration) |

And here's how differently the two apps pull on the same framework:

| | Storefront | Admin |
|---|---|---|
| **Who uses it** | Anyone: Ishita, Manoj, Harish, later Asha | Staff: Gopal, Radhika's ops team, sellers, support |
| **Device and network** | Phones, often cheap, often on mobile data | Desktop PCs on office or warehouse networks |
| **Session length** | Minutes | Hours, sometimes a whole shift |
| **Does Google need to read it?** | Yes, every product page | No, it's behind sign-in |
| **Best render mode** | Server-rendered or prerendered, then hydrated | Client-rendered single-page app |
| **The metric that matters most** | LCP: how fast the main content appears | INP and memory: how fast it responds, hour after hour |
| **Worst failure** | A slow or empty page, so the shopper leaves | Lost work, a leak, or a double refund |
| **Where it runs on Azure** | Node SSR on App Service or Container Apps, behind Front Door | Static Web Apps, behind Front Door |

> **Aha!** "Which is the right Angular architecture?" has no single answer, even inside one company. The Storefront and the Admin make **opposite** trade-offs on rendering, caching and bundle size. A principal architect's job is to know *why* each app makes the choice it does.

Three promises run through every page:

1. **Problem first, always.** Nobody introduces `exhaustMap` until Pallavi has seen a refund go out twice. Nobody explains hydration until a crawler has indexed an empty page.
2. **Plain English before jargon.** Every term is explained the first time it appears, usually with an everyday analogy, and collected in the [vocabulary](#h-vocabulary) below.
3. **Honest trade-offs.** Every modern API has a cost and a case where you shouldn't use it. You'll see both.

## Why Angular for QuickCart

On Friday, you bring Naina one page. It has no benchmarks on it, because benchmarks of "hello world" apps say almost nothing about a retailer with nine teams and a Black Friday. It has a table instead.

| | Angular | React | Vue | Svelte |
|---|---|---|---|---|
| **What it is** | A complete framework: components, router, forms, HTTP, dependency injection, SSR, i18n, test setup and a CLI | A UI library; meta-frameworks such as Next.js or React Router add routing and SSR | A progressive framework with an official router and store; Nuxt adds SSR | A compiler-first framework; SvelteKit adds routing and SSR |
| **Reactivity model** | Signals for state, RxJS for streams of events | Components re-run when state changes; hooks; an optional compiler automates memoisation | Fine-grained reactive refs built on proxies | Runes that compile to fine-grained signals |
| **Language** | TypeScript first, strict by default in new projects | JavaScript or TypeScript with JSX | JavaScript or TypeScript in single-file components | JavaScript or TypeScript in `.svelte` files |
| **How opinionated** | Very: one router, one DI system, an official style guide | Barely: every team assembles its own stack | Moderately | Moderately, through SvelteKit's conventions |
| **Upgrades** | `ng update` runs automated code migrations; yearly majors with published support windows | Codemods for some changes; each library in your stack upgrades on its own schedule | Migration guides and tooling for big jumps | Migration scripts for major versions |
| **Hiring pool** | Large, especially in enterprise | The largest | Strong in some regions | Smaller |
| **Shines at** | Large teams, data- and form-heavy apps, long-lived products | Huge ecosystem, React Native, maximum flexibility | Gentle learning curve, incremental adoption | Tiny bundles, content sites, small widgets |
| **Struggles with** | A steeper first week; more concepts to learn up front | Decision fatigue; nine teams can build nine different stacks | Fewer built-in conventions for very large teams | Smaller ecosystem and fewer experienced hires |

> **Watch out!** Framework details move fast. Treat the React, Vue and Svelte columns as the broad shape of each project, and check their own docs for current versions and features before you quote them in a design review.

### What "batteries included" actually means

People say Angular is "batteries included" as if that were only about convenience. For QuickCart, it means something more specific: **the questions every team would otherwise argue about have already been answered.**

- **Routing, forms and HTTP** come from the same team, release together and are tested together. There's no compatibility matrix of six libraries to maintain.
- **Dependency injection** (DI) is built in. A component *asks* for a `CartStore` and Angular *gives* it one. That's exactly how ASP.NET Core works, which matters to a company whose backend engineers will one day review frontend code.
- **The CLI** (command-line interface) creates projects, generates files with the right names, builds, tests, serves and, crucially, **upgrades**: `ng update` rewrites your code for you when APIs change.
- **SSR and hydration** are first-party, so the Storefront doesn't have to adopt a separate meta-framework.
- **i18n, accessibility primitives (the CDK and Angular Aria) and a component library (Angular Material)** are official, so the EU launch doesn't start with a library hunt.
- **An official style guide** means code from nine teams looks like one team wrote it.

The price is real: more concepts to learn before you're productive, and less freedom to swap pieces out. For a solo developer building a weekend project, that price often isn't worth it. For nine teams and a decade-long product, it usually is.

### When Angular is the wrong choice

Your Friday page has a section that surprises Naina: when you **wouldn't** pick Angular.

- **A mostly static content site** (a blog, docs, a marketing landing page). A static site generator or an islands framework such as Astro ships less JavaScript with less effort.
- **A team that already knows React deeply** and has a working React stack. Switching frameworks costs months of productivity; the gain rarely pays that back.
- **You need to share code with a React Native mobile app.** That's React's home ground.
- **A tiny widget embedded in other people's pages**, where every kilobyte counts. Svelte, Preact or plain web components are lighter. (Angular Elements can do it, as [Chapter 15](#ng-micro-frontends) shows, but it's not the lightest option.)
- **A hackathon prototype** built by someone who knows a different framework well. Use what you know.

The same section of your Friday page, as a decision tree:

```mermaid
flowchart TB
  q1{"Mostly static content?<br/>a blog, docs, a landing page"}
  q1 -->|"yes"| a1["A static site generator<br/>or an islands framework such as Astro"]
  q1 -->|"no"| q2{"Does the team already know React<br/>deeply, with a working stack?"}
  q2 -->|"yes"| a2["Stay with React"]
  q2 -->|"no"| q3{"Must it share code with<br/>a React Native app?"}
  q3 -->|"yes"| a2
  q3 -->|"no"| q4{"A tiny widget embedded<br/>in other people's pages?"}
  q4 -->|"yes"| a4["Svelte, Preact<br/>or plain web components"]
  q4 -->|"no"| q5{"A hackathon prototype?"}
  q5 -->|"yes"| a5["Use what you know"]
  q5 -->|"no"| ng["Angular fits<br/>large teams, forms and tables,<br/>a long-lived product"]
```

### QuickCart's decision

You recommend staying on Angular, for five reasons that are specific to QuickCart:

1. **The Admin app is forms, tables and dashboards.** That's Angular's strongest ground: typed forms, Signal Forms, the CDK's virtual scrolling and Material's data table.
2. **QuickCart will have many teams.** Strong conventions and automated upgrades matter more at nine teams than raw flexibility does at one.
3. **The backend is .NET.** TypeScript classes, dependency injection and strict typing feel familiar to Tarun's and Vivek's teams, so they can review and fix frontend code.
4. **The Storefront needs SSR.** Angular's built-in SSR with incremental hydration (on by default in v22) covers it without a second framework.
5. **There's already a prototype.** Riya can modernise it step by step instead of starting over.

Naina reads the page twice. "And if we're wrong?"

"Then we'll know because something specific hurts," you say, "and we'll write down what it is."

Three years later, QuickCart buys NorthStar Logistics and discovers that NorthStar's warehouse portal is an Angular 8 app. Riya laughs for a full minute. That story is [Chapter 17](#ng-migration).

## Meet the cast

Naina, Tarun, Pallavi, Chetan, Jayant, Hema, Ishita, Manoj and Harish are **the same people as in the [Messaging track](#messaging-story)**. While you're fixing the frontend, they're living through the backend story in parallel, and each person keeps the same role in both tracks.

| Character | Role | When they join | What they care about |
|---|---|---|---|
| **Naina Oberoi** | Co-founder and CTO | Before the story starts; she hires you | Keeping the shop up and the company alive. Asks "what does it cost?" and "what happens at 3 a.m.?" |
| **Tarun Bhatia** | Engineer #1, a .NET developer; later leads Checkout | Before the story starts; his prototype opens [Ch 1](#ng-mental-model) | Shipping. He built the first storefront from an old tutorial and learns modern Angular alongside you |
| **Pallavi Shah** | Payments lead | Launch month; central in [Ch 6](#ng-rxjs) | Never charging or refunding a customer twice. Has strong opinions about double-clicks |
| **Chetan Mehta** | SRE lead | Year 3, when failures can't be traced ([Ch 9](#ng-http)) | Alerts, runbooks and dashboards someone actually reads |
| **Hema Wadhwa** | CFO | Launch month demo | What a slow page, a hosting bill or a lost sale costs |
| **Jayant Verma** | NorthStar Logistics' last platform engineer | Year 3, with the acquisition; central in [Ch 17](#ng-migration) | The old warehouse portal he knows better than anyone, and not breaking the warehouses while it moves |
| **Riya Malhotra** | Senior Angular developer, frontend hire #1; later leads the Storefront team | Launch month, the same day as you | Calm, pragmatic and allergic to over-engineering. "What problem does this solve?" |
| **Yash Saxena** | Junior Angular developer | Month 3 ([Ch 2](#ng-templates)) | Shipping fast and learning faster. Writes many of the bugs that teach lessons, and grows more than anyone by the end |
| **Shreya Bhat** | UX designer and accessibility champion | Month 5 ([Ch 3](#ng-directives-pipes)); central again in [Ch 13](#ng-a11y-i18n) | Every shopper, including those using a keyboard or a screen reader |
| **Radhika Pandey** | Product manager for QuickCart Admin | Year 2, when Admin starts | Requirements that ops staff actually need. Loses 40 minutes of work in [Ch 7](#ng-routing) and never forgets it |
| **Vivek Chauhan** | .NET API developer on Tarun's Checkout team; owns the APIs and the BFF | Year 2; central in [Ch 9](#ng-http) | Clean contracts between the frontend and the API, and being able to trace a request end to end |
| **Gopal** | Operations manager in a QuickCart fulfilment centre | Year 2, when Admin launches ([Ch 5](#ng-signals), [Ch 6](#ng-rxjs)) | An Admin tab that stays fast and stable through a ten-hour shift on a shared PC |
| **Asha** | A shopper with a budget Android phone and patchy mobile data | Year 3, when QuickCart expands into APAC ([Ch 11](#ng-change-detection), [Ch 12](#ng-ssr)) | A page that shows the product before she gives up. She is the Core Web Vitals persona |
| **Aditi Menon** | QA and test automation engineer | Year 3–4 ([Ch 14](#ng-testing)) | Tests that catch real bugs, run fast and don't flake |
| **Manav Sethi** | Platform engineer on Chetan's team; owns frontend builds, CI/CD and deploys | Year 4 ([Ch 15](#ng-micro-frontends), [Ch 16](#ng-azure-deploy)) | Builds that take minutes, deploys nobody does by hand, and rollbacks that take seconds |
| **Ishita** | A loyal customer | Launch year | Her order **QC-20417**, which turns up in more incidents than she'd like |
| **Manoj** and **Harish** | Customers | Launch year | Ordinary shoppers in examples: browsing, comparing, buying |
| **You** | QuickCart's principal frontend architect | Launch month | Every decision about how QuickCart's frontends are built, and owning the consequences |

Here's when each of them enters the story, as the cast grows with the apps:

```mermaid
timeline
  title When each person enters the frontend story
  Before the story : Naina, co-founder and CTO : Tarun, engineer number one
  Launch month : You and Riya, the first frontend hires : Pallavi and Hema, at the demo
  Month 3 : Yash, junior Angular developer
  Month 5 : Shreya, UX and accessibility
  Year 2 : Radhika, Admin product manager : Vivek, the APIs and the BFF : Gopal, fulfilment centre operations
  Year 3 : Chetan, SRE lead : Jayant, with the NorthStar acquisition : Asha, the budget-phone shopper
  Year 3 to 4 : Aditi, QA and test automation
  Year 4 : Manav, frontend builds and deploys
```

A few recurring names that aren't people:

- **PayGate** is QuickCart's payment provider (made up). Its card form lives inside the Storefront's checkout.
- **NorthStar Logistics** is the warehouse company QuickCart acquires in year 3 (made up). Its warehouse portal is an Angular 8 app with NgModules, Karma, Protractor and TSLint.
- **CarouselKit** is a third-party carousel library (made up). It stops updating after an upgrade in [Chapter 11](#ng-change-detection), and teaches everyone what "default change detection" really meant.

Anyone else in the story is described by role only: "an on-call engineer", "a seller in Lyon", "a support agent".

## The growth timeline and crisis map

Each stage of QuickCart's growth breaks something new in the frontend. Here's the whole map.

| Stage | Scale | The crisis | Chapter |
|---|---|---|---|
| Launch month | One SPA, about 3,000 products, three people touching the frontend | One giant `AppModule`, a `SharedModule` with 140 declarations, "NaN" on 300 prices, 4-minute builds | [Ch 1 · The modern Angular mental model](#ng-mental-model) |
| Month 3 | 2,000 products on one category page | Every "Add to cart" re-creates every row; images flicker and the scroll jumps; Yash's quantity stepper drifts out of sync | [Ch 2 · Templates, control flow and component communication](#ng-templates) |
| Month 5 | The first marketplace sellers write their own descriptions | A zoom directive that leaks listeners, a pipe that runs \~40,000 times a minute, and a script hidden in a product description | [Ch 3 · Directives, pipes and safe DOM work](#ng-directives-pipes) |
| Year 2 | EU and US launches on the roadmap | The header badge says 0 while the cart page shows 3 items; services `new` their own dependencies; each region needs different config | [Ch 4 · Dependency injection in depth](#ng-di) |
| Year 2 | QuickCart Admin launches; Gopal's dashboard has 300 widgets | Every mouse move checks the whole tree; INP is about 600 ms; totals in getters re-run thousands of times | [Ch 5 · Signals, the new reactive core](#ng-signals) |
| Year 2 | A live order feed, open for whole shifts | Search shows results for "head" after you've typed "headphones"; Gopal's tab crashes after 6 hours; one double-click sends two refunds | [Ch 6 · RxJS mastery and signal interop](#ng-rxjs) |
| Year 2–3 | Storefront and Admin still ship as one 4.8 MB app | A curious shopper reaches `/admin/refunds` by URL; Radhika loses 40 minutes of edits to an accidental Back | [Ch 7 · Routing, guards and lazy loading](#ng-routing) |
| Year 3 | EU marketplace sellers sign up | A 60-field onboarding form with VAT numbers and bank details; untyped forms send the price as the string "1,299.00" | [Ch 8 · Enterprise forms](#ng-forms) |
| Year 3 | Patchy networks, cookie-based Admin sign-in | 14 parallel requests each try to refresh an expired token; no correlation IDs; an XSS attempt; CSRF exposure | [Ch 9 · HTTP, interceptors and security](#ng-http) |
| Year 3 | Dozens of components read the cart | The badge says 2, the cart page 3 and the mini-cart 1; a "god service" with 40 `BehaviorSubject`s; props drilled 6 levels deep | [Ch 10 · State management architecture](#ng-state) |
| Black Friday, year 3 | About 12 times a normal Tuesday | A countdown refreshes the whole storefront every second; CarouselKit stops updating after the v22 upgrade; a zoneless trial breaks code waiting on `NgZone.onStable` | [Ch 11 · Change detection internals and zoneless Angular](#ng-change-detection) |
| Year 3, EU and US launch | New markets; Asha on a budget phone | Crawlers and link previews see an empty shell; LCP is 5.8 s on Asha's phone; images shift the layout; NG0500-family hydration errors | [Ch 12 · SSR, hydration and Core Web Vitals](#ng-ssr) |
| Year 3 | German, French and Japanese launches | The custom dropdown can't be used with a keyboard; cart updates are silent to screen readers; three teams built three different buttons | [Ch 13 · Accessibility, internationalisation and design systems](#ng-a11y-i18n) |
| Year 3–4 | 2,400 unit tests, one E2E suite | A release breaks the coupon field while every unit test passes; the E2E suite takes 70 minutes and flakes | [Ch 14 · Testing strategy](#ng-testing) |
| Year 4 | Nine frontend teams in one repo | 28-minute builds; merge conflicts in `app.routes.ts`; Checkout wants daily releases, Catalog weekly | [Ch 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends) |
| Year 4 | Several environments and regions | Manav deploys by hand; old tabs hit chunk-load errors; API URLs are baked into the bundle; no real-user monitoring | [Ch 16 · Deploying Angular to Azure](#ng-azure-deploy) |
| Year 4 | NorthStar's warehouse portal must join Admin | An Angular 8 app with NgModules, Karma, Protractor, TSLint and RxJS 6, which only Jayant fully understands | [Ch 17 · Migrating a legacy Angular app](#ng-migration) |

> **Watch out!** The numbers in this story are illustrative. They're realistic for a retailer of QuickCart's size, but your app will differ. **Measure your own**, with real-user data, before you fix anything.

> **Watch out!** The story runs on story time, not calendar time. All new code in this section targets **Angular 22**. When a chapter says "after the v22 upgrade", read it as "when the app moved onto today's defaults". The mechanics are real either way, and they're exactly what happens to real apps during real upgrades.

> **Aha!** Notice that the **team grows with the architecture**. Three people don't need a monorepo with module boundaries; nine teams can't live without one. The best frontend architecture for QuickCart in launch month would be a terrible one in year 4, and the other way round.

## How the architecture evolves

Here's the journey in one picture. Each step is forced by a crisis, never by a conference talk.

```mermaid
flowchart TB
  S1["Stage 1 · Launch month<br/>Tarun's tutorial prototype<br/>one AppModule, one SPA"]
  S2["Stage 2 · Modern foundations<br/>standalone components, strict mode<br/>esbuild builds, signals"]
  S3["Stage 3 · Two apps<br/>Storefront and Admin split<br/>lazy routes and guards"]
  S4["Stage 4 · Going global<br/>SSR with incremental hydration<br/>i18n and a design system"]
  S5["Stage 5 · Nine teams<br/>Nx monorepo, library boundaries<br/>affected builds and caching"]
  S6["Stage 6 · Many teams, one product<br/>micro-frontends only where they pay<br/>NorthStar portal strangled in"]
  S1 -->|"NaN prices and 4-minute builds"| S2
  S2 -->|"Admin launches, 4.8 MB bundle"| S3
  S3 -->|"crawlers see an empty shell"| S4
  S4 -->|"28-minute builds, merge conflicts"| S5
  S5 -->|"different release cadences, an acquisition"| S6
```

### Year 2 to 3: Storefront SSR and Admin SPA

By the EU and US launch, the two apps have split and found their natural homes on Azure. The Storefront renders on the server so that crawlers, link previews and Asha's phone get real HTML first. The Admin stays a single-page app (SPA: one HTML page whose content JavaScript swaps as you navigate), because nobody needs Google to index a refund screen.

```mermaid
flowchart LR
  SH["Shoppers"]
  ST["Users<br/>ops, sellers, support"]
  AFD["Azure Front Door<br/>global cache, compression, WAF"]
  subgraph SF["QuickCart Storefront"]
    SSR["Angular SSR on App Service<br/>Linux, Node"]
  end
  subgraph AD["QuickCart Admin"]
    SWA["Admin SPA on Static Web Apps<br/>Entra ID sign-in"]
  end
  APIM["API Management<br/>auth, rate limits"]
  API["ASP.NET Core APIs and BFF<br/>on Container Apps"]
  AI["Application Insights<br/>browser and server telemetry"]
  SH --> AFD
  ST --> AFD
  AFD --> SSR
  AFD --> SWA
  SSR --> APIM
  SWA --> APIM
  APIM --> API
  SSR -.->|"telemetry"| AI
  SWA -.->|"telemetry"| AI
```

Front Door, API Management and the BFF (backend for frontend: a small server-side API shaped for one frontend) are covered from the backend side in [Gateways, APIs and discovery](#services-gateways). This section covers what the Angular apps need from them.

### Year 4: the destination

By the end of the story, QuickCart's frontend looks like this. Don't worry if half the boxes mean nothing yet; each chapter adds one.

```mermaid
flowchart TB
  subgraph BUILD["Build: one Nx monorepo"]
    NX["Nx workspace<br/>apps and tagged libraries"]
    CI["GitHub Actions<br/>affected builds, remote cache"]
  end
  AFD["Azure Front Door<br/>cache rules, WAF, routing"]
  subgraph STORE["Storefront"]
    SSR["Storefront SSR<br/>App Service or Container Apps"]
  end
  subgraph ADMIN["Admin"]
    SHELL["Admin shell<br/>Static Web Apps"]
    WH["Warehouse remote<br/>Native Federation, ex-NorthStar"]
  end
  subgraph PLATFORM["Shared platform"]
    API["BFF and APIs<br/>Container Apps"]
    CFG["App Configuration<br/>feature flags, runtime config"]
    KV["Key Vault<br/>server-side secrets only"]
    AI["Application Insights<br/>real-user monitoring"]
  end
  NX --> CI
  CI -->|"deploy"| SSR
  CI -->|"deploy"| SHELL
  CI -->|"deploy"| WH
  AFD --> SSR
  AFD --> SHELL
  SHELL -.->|"loads at runtime"| WH
  SSR --> API
  SHELL --> API
  API --> KV
  SSR -.->|"flags"| CFG
  SSR -.->|"telemetry"| AI
```

Notice what *isn't* in that picture: a micro-frontend for every team. The Storefront is still one server-rendered app, built from libraries that different teams own. Exactly where QuickCart draws the micro-frontend line, and why it draws it so sparingly, is [Chapter 15](#ng-micro-frontends)'s story. Deploying all of it is [Chapter 16](#ng-azure-deploy).

> **Watch out!** This diagram is a **destination**, not a starting point. Draw it for a three-person team in launch month and you'll spend a year building platform instead of a shop. Riya's rule: every box must be paid for by a crisis you've actually had.

## What "modern Angular" means in December 2026

"Modern Angular" isn't a version number. It's a set of defaults. You can write 2019-style code in an Angular 22 app, and plenty of teams do. Here's what a new Angular 22 project gives you out of the box, and what each default replaced.

| Default in Angular 22 | In plain English | Since | Replaces | Chapter |
|---|---|---|---|---|
| **Standalone components** | Each component lists what it uses in its own `imports`. No `standalone: true` needed | Default since v19 | `NgModule` declarations and the giant `SharedModule` | [Ch 1](#ng-mental-model) |
| **`bootstrapApplication` and `provide*()` functions** | The app starts from one root component plus a list of providers | The standalone APIs | `AppModule`, `forRoot()` | [Ch 1](#ng-mental-model) |
| **esbuild and Vite build** | The application builder compiles in seconds and serves with fast reloads | Default for new projects since v17 | The webpack-based browser builder | [Ch 1](#ng-mental-model) |
| **Shorter file names** | The CLI generates `product-card.ts`, not `product-card.component.ts` | The v20 style guide | Type suffixes on every file | [Ch 1](#ng-mental-model) |
| **Built-in control flow** | `@if`, `@for` with `track`, `@switch` and `@let` in templates | v17; `*ngIf`, `*ngFor` and `*ngSwitch` deprecated since v20 | Structural directives | [Ch 2](#ng-templates) |
| **Signal inputs, outputs and queries** | `input()`, `output()`, `model()`, `viewChild()` and friends | Stable since v19 | `@Input`, `@Output`, `EventEmitter`, `@ViewChild` | [Ch 2](#ng-templates) |
| **`inject()`** | Ask for a dependency from a function instead of a constructor parameter | Preferred by the official style guide | Constructor injection | [Ch 4](#ng-di) |
| **Signals** | `signal`, `computed`, `effect` and `linkedSignal`: values that know who reads them | Introduced in v16; core APIs stable by v20 | Getters, `BehaviorSubject` state, manual `markForCheck` | [Ch 5](#ng-signals) |
| **Async signals** | `resource`, `httpResource` and `rxResource`: async data as signals with loading and error states | Stable in v22 | Hand-written loading flags and `subscribe` | [Ch 6](#ng-rxjs) |
| **Signal Forms** | A form is a signal model plus a schema of rules | Stable in v22 (needs v21 or later) | Boilerplate-heavy reactive forms for new work | [Ch 8](#ng-forms) |
| **Fetch backend** | `HttpClient` uses the browser's `fetch` underneath | Default in v22; `withFetch()` is deprecated | The XHR backend | [Ch 9](#ng-http) |
| **OnPush by default** | A component re-checks only when an input, a signal it reads or one of its events changes. The old behaviour is opt-in as `ChangeDetectionStrategy.Eager` | v22 | `ChangeDetectionStrategy.Default` | [Ch 11](#ng-change-detection) |
| **Zoneless change detection** | No Zone.js. Angular refreshes when signals, template listeners or `markForCheck` say something changed | Default for new apps since v21 | Zone.js patching every browser API | [Ch 11](#ng-change-detection) |
| **Incremental hydration** | Server-rendered HTML becomes interactive piece by piece, and clicks made before that are replayed | Default in v22 | Destructive re-rendering, then full hydration | [Ch 12](#ng-ssr) |
| **Angular Aria** | Headless, accessible UI patterns you style yourself | Stable in v22 | Hand-rolled ARIA and keyboard handling | [Ch 13](#ng-a11y-i18n) |
| **Vitest** | The default unit-test runner for new projects, using jsdom by default | Since v21 | Karma and Jasmine | [Ch 14](#ng-testing) |

The same defaults, sorted by the version that brought them:

```mermaid
timeline
  title How today's defaults arrived
  v16 : Signals introduced
  v17 : Built-in control flow : esbuild and Vite build for new projects
  v19 : Standalone by default : Signal inputs, outputs and queries stable
  v20 : Shorter file names in the style guide : ngIf, ngFor and ngSwitch deprecated : Core signal APIs stable
  v21 : Zoneless for new apps : Vitest for new projects
  v22 : OnPush by default : Async signals and Signal Forms stable : Fetch backend and incremental hydration by default : Angular Aria stable
```

### Release cadence and support

Angular changed its rhythm with v22. It used to ship a major version every six months; from v22, it ships **one major every twelve months**, with four to six minor releases in between.

| Version | Status in December 2026 | Key dates |
|---|---|---|
| **v22** | Current, in active support | v22.0.0 shipped 3 June 2026; v22.3.0 shipped 18 November 2026. Active support to June 2027, then LTS (long-term support: security and critical fixes only) to June 2028 |
| **v21** | LTS | LTS ends June 2027 |
| **v20** | **Out of support** | Left LTS on 28 November 2026 |
| **v23** | Planned | Expected around June 2027 |

From v22, every major gets 12 months of active support plus 12 months of LTS (v20 and v21 came from the older six-month cycle). Minimum Node.js and TypeScript versions change between releases, so **check the version compatibility table on angular.dev** rather than trusting any number in a blog post (v22 works with TypeScript 6).

> **Mini-challenge:** Tarun's prototype never sets `changeDetection` on any component, and it loads Zone.js in its polyfills. Riya runs `ng update` to move it to v22. Does the app suddenly start behaving differently?

<details><summary>Answer</summary>

Mostly, no, and that's deliberate. `ng update` adds `ChangeDetectionStrategy.Eager` to existing components that don't set a strategy, so they keep the old check-always behaviour even though OnPush is now the default. Zoneless is the default for **new** apps, so an existing app keeps Zone.js unless you deliberately migrate (check the update guide for exactly what your version's migration does). The trap is code the migration can't touch: **compiled third-party libraries**. A library component that relied on the old default can stop updating, and that's precisely what happens to CarouselKit in [Chapter 11](#ng-change-detection).

</details>

## How every chapter works

Every chapter from 1 to 17 follows the same problem-first loop. Once you know it, you can find anything in seconds.

1. **The crisis.** A real incident at QuickCart, with timestamps, numbers and the people involved. This is the "why should I care?" part.
2. **How it works in plain English.** How Angular solves the problem under the hood, with everyday analogies, step-by-step explanations and diagrams, *before* the code.
3. **Modern vs legacy, and the trade-offs.** For each concept: why, when to use it, when **not** to use it, pros and cons. Comparisons with legacy Angular (NgModules, Zone.js, `*ngIf`, decorators, constructor injection) and, where it helps, with React, Vue, Svelte or Solid. Each ends with a "how to choose" rule.
4. **The production code.** Complete, runnable, strictly typed Angular 22 code, then a **production guardrails** checklist.

Then three extras: **war stories** (more short incidents and their lessons), an **interview corner** (quick questions that link into the interview bank) and **key takeaways and sources**.

The code always follows the official style guide:

- `inject()` instead of constructor injection;
- signal-based `input()`, `output()` and `model()`;
- the `host` property instead of `@HostBinding` and `@HostListener`;
- `protected` for members only the template uses, `readonly` for inputs, outputs and queries;
- built-in control flow;
- standalone components, with no `standalone: true` (it's the default since v19);
- the CLI's v20+ file names, such as `product-card.ts`, `product-card.html` and `cart-store.ts`. Older projects use `product-card.component.ts`; both work.

Each code block has its file name above it. Code marked **shape only** shows the right structure, but you should check exact names against the docs for your version.

Look out for these callouts:

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that has caught real teams.

> **Legacy vs modern:** How the old way and the new way differ, side by side.

> **Try this yourself:** Something to run, not just read.

> **Mini-challenge:** A question to answer before you peek. The answer hides in a fold you open.

> **Production war story:** A short incident worth remembering.

## Choose your reading path

Not everyone needs every page in order. Pick the path that matches where you are.

If you're not sure which one that is, start here:

```mermaid
flowchart TB
  q1{"Have you built anything<br/>in Angular before?"}
  q1 -->|"no"| p1["Path 1 · New to Angular<br/>read in order, over five weeks"]
  q1 -->|"yes"| q2{"Is an interview<br/>two weeks away?"}
  q2 -->|"yes"| p3["Path 3 · Interview in two weeks"]
  q2 -->|"no"| q3{"Is your app still on NgModules,<br/>Zone.js and decorator inputs?"}
  q3 -->|"yes"| p2["Path 2 · Upgrading from legacy Angular<br/>about a week of evenings"]
  q3 -->|"no"| p4["Path 4 · The architect track<br/>decisions for a whole frontend estate"]
```

### Path 1: New to Angular

Read in order. Do the lab kit below first, and build each chapter's code yourself rather than copying it.

| Week | Read | Build |
|---|---|---|
| 1 | This page, [Ch 1](#ng-mental-model), [Ch 2](#ng-templates), [Ch 3](#ng-directives-pipes) | The product list, product card and quantity stepper |
| 2 | [Ch 4](#ng-di), [Ch 5](#ng-signals), [Ch 6](#ng-rxjs) | A cart service with signals; search as you type |
| 3 | [Ch 7](#ng-routing), [Ch 8](#ng-forms), [Ch 9](#ng-http), [Ch 10](#ng-state) | Lazy routes, a guarded admin area, a typed form, an interceptor |
| 4 | [Ch 11](#ng-change-detection) to [Ch 14](#ng-testing) | SSR for the product page; tests for the cart |
| 5 | [Ch 15](#ng-micro-frontends) to [Ch 17](#ng-migration), then the [cheat sheet](#ng-cheatsheet) | Deploy the storefront to Azure |

> **Watch out!** Don't skip Chapter 5 because "signals look simple". They are simple to *use*. Knowing when **not** to use `effect` is what separates a working app from one that leaks and loops.

### Path 2: Upgrading from legacy Angular

You know NgModules, Zone.js and `@Input` well. You want to know what changed and how to move a real app.

1. The [cheat sheet](#ng-cheatsheet)'s legacy-to-modern table, to see the whole gap at once.
2. [Ch 1](#ng-mental-model) (standalone), [Ch 2](#ng-templates) (control flow and signal inputs), [Ch 4](#ng-di) (`inject()`).
3. [Ch 5](#ng-signals) and [Ch 11](#ng-change-detection): signals, OnPush by default and zoneless. This is where upgrades actually break.
4. [Ch 8](#ng-forms) (Signal Forms and the compat layer) and [Ch 14](#ng-testing) (Karma to Vitest).
5. [Ch 17](#ng-migration), the full playbook, with Jayant's Angular 8 portal as the worked example.

Allow about a week of evenings, and run each migration on a branch of your own app as you read.

### Path 3: Interview in two weeks

| Days | Read | Practise |
|---|---|---|
| 1–3 | [Ch 1](#ng-mental-model), [Ch 2](#ng-templates), [Ch 4](#ng-di), [Ch 5](#ng-signals) | [Tier 1](#ng-interview-tier1) questions out loud, ten a day |
| 4–6 | [Ch 6](#ng-rxjs), [Ch 8](#ng-forms), [Ch 11](#ng-change-detection) | [Tier 2](#ng-interview-tier2): signals vs RxJS, flattening operators, change detection |
| 7–9 | [Ch 7](#ng-routing), [Ch 9](#ng-http), [Ch 10](#ng-state), [Ch 12](#ng-ssr) | Explain the 401 storm and hydration aloud in two minutes each |
| 10–12 | [Ch 14](#ng-testing), [Ch 15](#ng-micro-frontends), [Ch 16](#ng-azure-deploy) | [Tier 3](#ng-interview-tier3) principal questions |
| 13–14 | The [cheat sheet](#ng-cheatsheet) and your weakest chapter | [Live coding and frontend system design](#ng-interview-practical): two timed mocks |

> **Try this yourself:** For every interview answer, practise saying the trade-off, not just the feature. "I'd use `exhaustMap` for the Refund button" is fine. "I'd use `exhaustMap`, because a second click while the first refund is in flight must be ignored, not queued or cancelled" is what gets you hired.

### Path 4: The architect track

You already write good Angular. You want the decisions that shape a whole frontend estate.

1. This page's [architecture evolution](#h-how-the-architecture-evolves) and the [cheat sheet](#ng-cheatsheet)'s decision trees.
2. [Ch 10](#ng-state): state architecture across teams.
3. [Ch 11](#ng-change-detection) and [Ch 12](#ng-ssr): rendering strategy and Core Web Vitals.
4. [Ch 13](#ng-a11y-i18n): design systems and i18n at scale.
5. [Ch 15](#ng-micro-frontends): monorepos, boundaries and when micro-frontends are worth it.
6. [Ch 16](#ng-azure-deploy) and [Ch 17](#ng-migration): delivery and migration.
7. [Tier 3](#ng-interview-tier3) and the system design half of the [practical bank](#ng-interview-practical).

Read the "Modern vs legacy, and the trade-offs" section of each chapter first; that's where the architecture lives.

## Your lab kit

Everything here is free and runs on a laptop. You don't need an Azure subscription until [Chapter 16](#ng-azure-deploy).

### Install the tools

1. **Node.js, an active LTS release.** Angular supports specific Node.js ranges for each version, so **check the version compatibility table on angular.dev** before you install.
2. **The Angular CLI**, globally:

```bash
npm install -g @angular/cli
ng version
```

3. **Angular DevTools**, the browser extension for Chrome and Firefox. It shows the component tree, the injector tree and a profiler that records every change detection cycle. You'll lean on it heavily in [Ch 5](#ng-signals) and [Ch 11](#ng-change-detection).
4. **VS Code with the Angular Language Service extension.** It gives you type checking, autocomplete and go-to-definition *inside templates*, which is where most Angular bugs hide.

### Create the storefront

```bash
ng new quickcart-storefront --ssr --style=scss
cd quickcart-storefront
ng serve
```

Open `http://localhost:4200`. A brand-new Angular 22 project already has every default from the table above: standalone components, zoneless change detection, OnPush by default, strict TypeScript, the esbuild and Vite build, and Vitest. Look in `angular.json` and notice that there's no `zone.js` in the polyfills.

The Admin app arrives in year 2. When you reach [Chapter 5](#ng-signals), create it as a plain SPA:

```bash
ng new quickcart-admin --no-ssr --style=scss
```

### Connect the Angular CLI's MCP server

The Angular CLI includes an **MCP server** (Model Context Protocol: a standard way for AI coding assistants to call tools). It lets your assistant search the official docs, fetch Angular's current best practices, list the projects in your workspace and help with OnPush and zoneless migrations, instead of guessing from old blog posts. Its tools include `get_best_practices`, `search_documentation`, `onpush_zoneless_migration` and `list_projects`.

Many MCP clients accept this shape in their configuration file:

```json
{
  "mcpServers": {
    "angular-cli": {
      "command": "npx",
      "args": ["-y", "@angular/cli", "mcp"]
    }
  }
}
```

The file name and top-level key differ between editors (VS Code, for example, reads `.vscode/mcp.json` with a `servers` key), so check your editor's MCP docs and the Angular CLI MCP guide on angular.dev.

> **Watch out!** An AI assistant with Angular's best practices is far better than one without them, but it's still not a reviewer. Read every line it writes as if Yash wrote it on his first day: probably fine, occasionally confidently wrong.

### A free mock API

Until Vivek's real APIs exist, you need something that answers `GET /api/products`. Two free options:

**Option A: json-server** (fastest). Create `mock/db.json`:

```json
{
  "products": [
    { "id": "hp-100", "name": "Noise-cancelling headphones", "price": 129.99, "category": "audio", "stock": 42 },
    { "id": "tv-55", "name": "55-inch 4K TV", "price": 549, "category": "tv", "stock": 7 },
    { "id": "kt-02", "name": "Electric kettle", "price": 34.5, "category": "kitchen", "stock": 0 }
  ],
  "orders": [
    { "id": "QC-20417", "customer": "Ishita", "status": "shipped", "total": 129.99 }
  ]
}
```

```bash
npx json-server mock/db.json --port 3000
```

json-server's flags and features differ between its major versions, so check its README if a flag isn't recognised.

**Option B: ASP.NET Core** (closest to production). If you'd rather mock the API the way Vivek's team builds the real one:

```bash
dotnet new webapi -n QuickCart.MockApi
cd QuickCart.MockApi
dotnet run
```

Replace the template's sample endpoint with a `/products` endpoint returning the same JSON, and note the port it prints.

Either way, let Angular's dev server proxy `/api` to the mock, so your code calls `/api/products` exactly as it will in production. Create `proxy.conf.json` in the project root (set `target` to your mock's port):

```json
{
  "/api": {
    "target": "http://localhost:3000",
    "secure": false,
    "pathRewrite": { "^/api": "" }
  }
}
```

```bash
ng serve --proxy-config proxy.conf.json
```

Check the "Proxying to a backend server" section of the CLI docs on angular.dev if your version handles the options differently.

Here's what happens to one request while you develop:

```mermaid
sequenceDiagram
  participant C as Your Angular code
  participant D as ng serve on port 4200
  participant M as The mock API on its port
  C->>D: GET /api/products
  Note over D: proxy.conf.json matches /api, and pathRewrite removes it
  D->>M: GET /products
  M-->>D: the products JSON
  D-->>C: the same JSON
  Note over C,M: In production the same /api path reaches the real API, so your code never changes
```

### Five first experiments

These take about twenty minutes and teach more than an hour of reading.

1. **Profile a click.** Open Angular DevTools, start the profiler, and click around the starter app. See how few components re-render under OnPush and zoneless.
2. **Break strict mode on purpose.** Add a property typed as `number | undefined` to the root component and use it in arithmetic in the template. Watch the compiler refuse. That's the "NaN" bug from launch month, caught at build time ([Ch 1](#ng-mental-model)).
3. **Read your bundle.** Run `ng build` and read the size table it prints. Then run `ng build --stats-json` and drop the generated `stats.json` into the esbuild bundle analyser ([Ch 7](#ng-routing), [Ch 12](#ng-ssr)).
4. **See the server's HTML.** Run the SSR build, open a page, and use **View Source**. Real HTML, not an empty shell: that's what crawlers and Asha's phone see first ([Ch 12](#ng-ssr)).
5. **Run the tests.** Run `ng test` and watch Vitest run the starter spec. Change the component's title and watch it fail ([Ch 14](#ng-testing)).

## The master table of contents

| Page | The crisis | What you'll own afterwards |
|---|---|---|
| [The QuickCart frontend story](#ng-story) | (this page) | The premise, the cast, the map and a lab kit |
| [Modern Angular cheat sheet](#ng-cheatsheet) | (reference) | Legacy-to-modern mappings, decision trees, checklists and CLI commands on one page |
| [Ch 1 · The modern Angular mental model](#ng-mental-model) | A 140-declaration `SharedModule`, NaN prices, 4-minute builds | Standalone components, `bootstrapApplication`, strict mode, the modern CLI and a sane project structure |
| [Ch 2 · Templates, control flow and component communication](#ng-templates) | 2,000 flickering rows and a drifting quantity stepper | `@if`, `@for` with `track`, `@switch`, `@let`, `input()`, `output()`, `model()`, content projection and queries |
| [Ch 3 · Directives, pipes and safe DOM work](#ng-directives-pipes) | A leaky directive, a 40,000-calls-a-minute pipe, a script in a description | Attribute and structural directives, `host`, `Renderer2`, pure pipes, `afterNextRender` and SSR-safe DOM work |
| [Ch 4 · Dependency injection in depth](#ng-di) | A badge that says 0 while the cart says 3 | `inject()`, hierarchical injectors, `InjectionToken`, factory and multi providers, route-level injectors |
| [Ch 5 · Signals, the new reactive core](#ng-signals) | A 300-widget dashboard with 600 ms INP | `signal`, `computed`, `effect`, `linkedSignal`, `untracked` and fine-grained reactivity |
| [Ch 6 · RxJS mastery and signal interop](#ng-rxjs) | A search race, a 6-hour memory leak and a double refund | The four flattening operators, `takeUntilDestroyed`, `toSignal`, `resource`, `httpResource` and `rxResource` |
| [Ch 7 · Routing, guards and lazy loading](#ng-routing) | A 4.8 MB bundle, an exposed admin route, 40 minutes of lost edits | Lazy routes, functional guards, resolvers, component input binding, preloading, `@defer` and view transitions |
| [Ch 8 · Enterprise forms](#ng-forms) | A 60-field form that sends prices as strings | Typed reactive forms, `FormArray`, async validators, a money input, dynamic forms and Signal Forms |
| [Ch 9 · HTTP, interceptors and security](#ng-http) | A 401 storm, untraceable failures, an XSS attempt | Functional interceptors, queued token refresh, retries, caching, XSRF, sanitisation, CSP and the BFF pattern |
| [Ch 10 · State management architecture](#ng-state) | Three cart counts that disagree | Local state, services with signals, NgRx SignalStore, when to use classic NgRx, server vs client state |
| [Ch 11 · Change detection internals and zoneless Angular](#ng-change-detection) | A Black Friday countdown that refreshes everything; a frozen carousel | How change detection really works, OnPush rules, `Eager`, the zoneless scheduler and profiling |
| [Ch 12 · SSR, hydration and Core Web Vitals](#ng-ssr) | Empty pages for crawlers and a 5.8 s LCP | CSR vs SSR vs SSG, per-route render modes, incremental hydration, event replay and `NgOptimizedImage` |
| [Ch 13 · Accessibility, internationalisation and design systems](#ng-a11y-i18n) | A keyboard trap and a silent cart before the EU launch | ARIA, Angular Aria, the CDK, design tokens, a shared library, build-time vs runtime i18n |
| [Ch 14 · Testing strategy](#ng-testing) | 2,400 green tests and a broken coupon field | Vitest, zoneless TestBed, Testing Library, harnesses, `HttpTestingController`, Playwright and CI |
| [Ch 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends) | Nine teams and 28-minute builds | Nx, library boundaries, affected builds, Native Federation, Angular Elements and when not to split |
| [Ch 16 · Deploying Angular to Azure](#ng-azure-deploy) | Hand deploys, chunk-load errors, baked-in URLs | Static Web Apps, App Service, Container Apps, Front Door, runtime config, pipelines, RUM and feature flags |
| [Ch 17 · Migrating a legacy Angular app](#ng-migration) | NorthStar's Angular 8 portal must join Admin | `ng update` one major at a time, the schematic migrations, Karma to Vitest, Protractor to Playwright, strangling |
| [Interview bank · Tier 1](#ng-interview-tier1) | | Core Angular and TypeScript questions with model answers |
| [Interview bank · Tier 2](#ng-interview-tier2) | | Signals, RxJS, forms and performance questions |
| [Interview bank · Tier 3](#ng-interview-tier3) | | Principal and architect questions |
| [Interview bank · Live coding](#ng-interview-practical) | | Live coding, debugging exercises and frontend system design |

## Vocabulary

You need about thirty words. Here are honest definitions, with the chapter that teaches each one properly.

| Term | What it really means | Chapter |
|---|---|---|
| **Component** | A class plus a template that owns one piece of the screen | [1](#ng-mental-model) |
| **Standalone component** | A component that lists its own dependencies in `imports`, with no NgModule. The default since v19 | [1](#ng-mental-model) |
| **NgModule** | The legacy way to group components and providers. Still supported; rarely needed in new code | [1](#ng-mental-model), [17](#ng-migration) |
| **Template** | The HTML-like markup a component renders, with bindings and control flow | [2](#ng-templates) |
| **Control flow** | The `@if`, `@for` and `@switch` blocks that decide what a template shows | [2](#ng-templates) |
| **Content projection** | Letting a parent pass markup into a child's `ng-content` slot | [2](#ng-templates) |
| **Directive** | A class that adds behaviour to an existing element, such as zoom on hover | [3](#ng-directives-pipes) |
| **Pipe** | A small transform used in templates, such as formatting a price. Pure pipes re-run only when their input changes | [3](#ng-directives-pipes) |
| **Dependency injection (DI)** | Asking for what you need instead of creating it. Angular decides which instance you get | [4](#ng-di) |
| **Injector** | The thing that hands out instances. Injectors form a tree, which is why scope matters | [4](#ng-di) |
| **Provider** | A rule that tells an injector how to create something | [4](#ng-di) |
| **Injection context** | The places where `inject()` is allowed: constructors, field initialisers and a few factory functions | [4](#ng-di) |
| **Signal** | A value that tracks who reads it and notifies them when it changes | [5](#ng-signals) |
| **`computed`** | A read-only signal derived from other signals, recalculated only when they change | [5](#ng-signals) |
| **`effect`** | Code that runs when signals it reads change. For syncing to non-signal APIs, not for passing state around | [5](#ng-signals) |
| **`linkedSignal`** | A derived value that the user can also overwrite, and that resets when its source changes | [5](#ng-signals) |
| **Observable** | A stream of values over time, from RxJS. Best for events, cancellation and combining streams | [6](#ng-rxjs) |
| **Flattening operator** | `switchMap`, `mergeMap`, `concatMap` or `exhaustMap`: what to do when a new request starts before the old one finishes | [6](#ng-rxjs) |
| **Resource** | An async value exposed as signals, with loading, error and value states (`resource`, `httpResource`) | [6](#ng-rxjs) |
| **Lazy loading** | Downloading a route's code only when someone navigates to it | [7](#ng-routing) |
| **Guard** | A function that decides whether navigation may proceed. A UX feature, not a security boundary | [7](#ng-routing) |
| **`@defer`** | A template block whose code is downloaded and rendered only when a trigger fires | [7](#ng-routing), [12](#ng-ssr) |
| **Signal Forms** | Angular's newest forms API: a signal model plus a schema of validation rules. Stable in v22 | [8](#ng-forms) |
| **ControlValueAccessor** | The interface that lets a custom component act as a reactive form control | [8](#ng-forms) |
| **Interceptor** | A function every HTTP request passes through, for auth, logging or retries | [9](#ng-http) |
| **BFF** | Backend for frontend: a server-side API shaped for one app, which keeps tokens off the browser | [9](#ng-http) |
| **Server state vs client state** | Data the API owns (products, orders) versus data only the UI owns (an open panel). Different tools for each | [10](#ng-state) |
| **SignalStore** | NgRx's signal-based store for feature state | [10](#ng-state) |
| **Change detection** | Angular's process of updating the DOM to match your data | [11](#ng-change-detection) |
| **OnPush** | Check this component only when its inputs, signals or events change. The default in v22 | [11](#ng-change-detection) |
| **Zoneless** | Change detection without Zone.js, driven by signals and events. The default for new apps since v21 | [11](#ng-change-detection) |
| **SSR, SSG and CSR** | Rendering on the server per request, prerendering at build time, or rendering only in the browser | [12](#ng-ssr) |
| **Hydration** | Making server-rendered HTML interactive without rebuilding it. **Incremental hydration** does it piece by piece | [12](#ng-ssr) |
| **Core Web Vitals** | Google's user-experience metrics: LCP (loading), INP (responsiveness) and CLS (layout stability) | [12](#ng-ssr) |
| **Micro-frontend** | Part of an app built and deployed separately, then composed at runtime | [15](#ng-micro-frontends) |
| **Runtime config** | Settings such as API URLs, loaded when the app starts rather than baked in at build time | [16](#ng-azure-deploy) |

## A promise before you begin

Angular has a reputation for being big. It is big, in the way a well-stocked kitchen is big: most of the drawers you won't open on day one, and you'll be glad they're there on the day you need them.

The core is small. A component is a class with a template. A signal is a value that knows who reads it. Dependency injection is asking instead of building. Change detection is keeping the screen in step with the data. Almost everything else in this section is those four ideas, meeting real traffic, real teams and real deadlines.

That's why this is a story. You'll watch each idea fail before you see it work, and that's what makes it stick. By the end, you'll be able to:

- build Angular 22 components, services, forms and routes the way the official style guide intends,
- explain how signals, change detection and hydration work underneath, well enough to debug them,
- choose between signals and RxJS, between state approaches and between render modes, and defend what you gave up,
- run nine teams' frontends on Azure without anyone deploying by hand, and
- answer the questions that separate a mid-level Angular developer from a principal in an interview.

Ready? It's Monday morning in launch month. Riya has just found the 140th declaration in `shared.module.ts`, and 300 products still say NaN. Let's go to [Chapter 1](#ng-mental-model).

## Sources

- angular.dev: [Overview and guides](https://angular.dev/overview)
- angular.dev: [Signals guide](https://angular.dev/guide/signals)
- angular.dev: [Zoneless guide](https://angular.dev/guide/zoneless)
- angular.dev: [Server-side and hybrid rendering guide](https://angular.dev/guide/ssr) and [Incremental hydration guide](https://angular.dev/guide/incremental-hydration)
- angular.dev: [Forms guide](https://angular.dev/guide/forms), including Signal Forms
- angular.dev: [Angular coding style guide](https://angular.dev/style-guide)
- angular.dev: [Release schedule and support policy](https://angular.dev/reference/releases) and [Version compatibility](https://angular.dev/reference/versions)
- angular.dev: [Update guide](https://angular.dev/update-guide)
- angular.dev: [Angular DevTools](https://angular.dev/tools/devtools) and [Language service](https://angular.dev/tools/language-service)
- angular.dev: [Angular CLI MCP server setup](https://angular.dev/ai/mcp)
- angular.dev: [Angular CLI](https://angular.dev/tools/cli), including "Proxying to a backend server"
- The Angular blog: [blog.angular.dev](https://blog.angular.dev), release announcements for v21 and v22
- web.dev: [Web Vitals](https://web.dev/articles/vitals)
- React docs: [react.dev](https://react.dev); Vue docs: [vuejs.org](https://vuejs.org); Svelte docs: [svelte.dev](https://svelte.dev)
- json-server: [README on GitHub](https://github.com/typicode/json-server)
- Microsoft Learn: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/) and [Azure Front Door](https://learn.microsoft.com/azure/frontdoor/)
