---
title: The QuickCart frontend story
track: Angular
date: 2026-12-01
summary: The story, the people, the list of crises, reading paths and practice setup for a full course told as a story. It takes QuickCart's Storefront and Admin from a broken tutorial prototype to large-company Angular 22 on Azure.
---

The TV on the wall is white. One second, two seconds, six seconds. Then the new shop appears, and the price of one product is "NaN". After this page, you know the shop, its two apps and its people, and you know which chapter you need first.

## Learning objectives

After reading this page, you'll be able to:

- Explain the two QuickCart apps and what each one needs from Angular
- Explain why QuickCart stays with Angular, and when it is the wrong choice
- Choose a reading path that fits your goal
- Set up your practice kit on a laptop

## In short

You learn **modern Angular** here. That means Angular 22, written the way a principal engineer (very senior engineer) would write it in December 2026.

It teaches through one story. You join **QuickCart**, the same online shop as in the [Messaging track](#messaging-story). You are its **principal frontend architect** (lead designer of the browser side) in launch month.

On your first day, the storefront (the public shop website) is a prototype (first rough version). Amit built it from an old tutorial. It has just crashed in front of the CFO (head of money).

Over four years, you will grow that prototype into two apps: the public **Storefront** and the internal **Admin**.

Each of the 17 chapters works like this:

- It opens with a real production (live system) crisis.
- It explains in plain English how Angular solves it inside.
- It compares the modern way and the legacy (old) way honestly.
- It ends with complete Angular 22 code with strict types.

Four interview pages and a [cheat sheet](#ng-cheatsheet) complete the set.

## Words you need

| Word | Simple meaning |
|---|---|
| Frontend | The part of the system that runs in the browser |
| Backend | The part that runs on the server |
| Framework | A ready-made base that your app is built on |
| Component | One piece of the screen, with its own class and HTML |
| Signal | A value that knows who reads it |
| NgModule | The old Angular way to group components |
| Standalone | A component that lists what it needs by itself |
| SSR (server-side rendering) | The server builds the HTML before sending it |
| Hydration | Making server-built HTML respond to clicks |
| Zoneless | Angular updating the screen without the Zone.js library |
| Bundle | The JavaScript files that the browser downloads |
| Migration | Moving code from an old way to a new way |

## Launch month: the demo that fell over

Watch the TV, not the code.

It is 4:02 p.m. on a Thursday. QuickCart's storefront should go live in eleven days. The team is in a small meeting room.

Amit has connected his laptop to the TV on the wall.

- Amit is engineer number one.
- He is a .NET developer. He wrote most of QuickCart's checkout API in ASP.NET Core.
- Three weeks ago, he also built the storefront, because nobody else would.
- He followed an Angular tutorial from the internet. It was a good tutorial. But it was written several major versions ago.

Also at the table:

- **Meera**, co-founder and CTO (head of technology). About every system, she asks "what happens at 3 a.m.?"
- **Seema**, the CFO. She has a printed copy of the launch marketing budget.
- **Anjali**, the payments lead. She wants to see PayGate's card form inside a real page for the first time.

"Okay," Amit says. "Home page."

He presses Enter. The TV shows a white screen.

At 4:02:09, a loading spinner appears in the middle of the white screen. At 4:02:15, the whole home page appears at once: a banner, eight categories and forty product tiles. It took six seconds, on office Wi-Fi, on a laptop with sixteen gigabytes of memory.

"It's faster on my machine," Amit says. That is true. It also does not matter.

Seema leans forward. "Why does that one say NaN?" (NaN means "not a number".)

Three tiles in the second row show a price of **NaN**. Amit frowns. "Some products don't have a price yet in the test data. It should just hide those."

"That one says NaN too," Anjali says, "and it does have a price. I set it up in PayGate yesterday."

Amit clicks into **TVs**. The category has 340 products. The page draws all of them in one long list, and the laptop fan gets loud. He clicks **Add to cart** on a 55-inch TV. Every tile on the screen flickers. Then the page jumps back to the top.

"Is it supposed to do that?"

"No."

Seema takes out her phone. "I'll send the link to our launch partner," she says. She pastes the product URL into the team chat. The link preview shows a grey box, no image, and one word as the title: **App**.

"That's the default title," Amit says quietly. "From the tutorial."

At 4:09, Meera asks to see checkout. Amit adds a second item and opens the cart. The browser console at the bottom of the screen fills with red errors. First an `ExpressionChangedAfterItHasBeenCheckedError`, then a `NullInjectorError`. At 4:10, the tab freezes. Chrome shows a message that frontend developers hate: **Page Unresponsive**.

Nobody says anything for a while.

Then Meera asks her two questions.

"Amit, please be honest. If this goes live in eleven days and breaks at 3 a.m., who fixes it?"

"Me," Amit says. "With the tutorial open in another tab."

"And Seema: what does it cost us if a page takes six seconds?"

Seema looks at her paper. "Marketing is paying for about forty thousand visits in launch week. I don't know how many of those people will wait six seconds. Does anyone?"

Nobody knows. Nobody is measuring it.

Meera closes the laptop gently. "Amit, you did not fail. In three weeks, you built a storefront in a framework you had never used. At the same time, you wrote the checkout API. That is amazing. But we sell online. The storefront *is* the shop. We need people who do this as their job."

She already has one name. **Pooja** had an interview last week for a senior Angular role. She spent half of it asking about QuickCart's customers. She did not just repeat technical terms. Meera calls her from the meeting room. Pooja starts on Monday.

You are the second new hire.

## Monday morning

You and Pooja start on the same morning. The whole engineering team still sits at one long desk. The backend people are already busy with their own crisis. That is the [Messaging story](#messaging-story), at the same time, in the same building.

Pooja clones (copies) the code repository. She opens `app.module.ts` and scrolls for a long time. Then she opens `shared.module.ts`.

"A hundred and forty declarations," she says. She is not angry. She sounds almost kind. "Nobody did anything wrong here. The tutorial did exactly what Angular asked for six or seven major versions ago. Angular now asks for very different things."

"How different?" Meera asks. She pulls up a chair.

You take the whiteboard marker. "So different that this week's code will look nothing like that tutorial:

- Components list what they need themselves. There are no modules in between.
- Types are strict. A missing price stops the build, so no NaN shows on Seema's TV.
- With signals, the screen updates only the thing that changed.
- Builds take seconds, not minutes.
- The server builds the pages, so a link preview shows a product, not the word *App*."

"So we rewrite it?"

"No," you and Pooja say at the same moment.

Pooja explains. "We change one thing at a time, and only when something causes a real problem. Every change must be worth it."

The whole section follows this rule. You meet each Angular idea when QuickCart needs it, and not before. You also see what it costs, not only what it fixes.

Soon the whiteboard is full. Pick one problem on the left and follow its arrow. On the right stands the modern default that removes it.

```mermaid
flowchart LR
  subgraph HURTS["What hurts in launch month"]
    h1["140 declarations<br/>in shared.module.ts"]
    h2["NaN prices<br/>on Seema's TV"]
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

Meera nods slowly. Then she asks the question you expected. "Before we continue: should we even stay with Angular? Half the internet says React."

"That's a fair question," you say. "Give me until Friday. I will bring an honest answer, including the points against Angular."

> **Aha!** Amit's prototype was not bad code. It was **old** code. It followed rules that Angular itself has now replaced. Most real Angular apps are like this. That is why every chapter shows the legacy way next to the modern way. You will take over old code much more often than you will start from zero.

Over the next four years, that prototype grows into:

- a server-rendered Storefront that loads fast on a cheap phone in three continents;
- an Admin app that operations staff keep open for ten-hour shifts;
- a design system (shared UI parts and rules) used by nine teams;
- an Nx monorepo (one code repository for many projects), deployed to Azure many times a day.

You learn each lesson the way real teams do: at the worst time, while someone important is watching.

## The premise

**Think of it like this:** a shop window and a stock room belong to one shop. But you design them for different people.

QuickCart sells electronics and home goods. It starts in one city. Then it expands into the EU, the US and APAC (Asia and the Pacific). Its busiest day of the year is **Black Friday**.

The backend is ASP.NET Core on Azure. Amit's team owns it. Later, **Vivek** builds the APIs that your frontend calls.

The frontend is two apps. They share a framework, a design system and later one monorepo. But they ask almost opposite things from Angular.

**QuickCart Storefront** is the public shop. Anyone can open it, on any device, from any search result or shared link. It is:

- **SEO-critical.** SEO (search engine optimisation) means making pages that search engines and link-preview bots can read. A crawler (bot that reads websites) may see an empty page. Then Google treats the product as if it does not exist.
- **Mostly mobile.** Most visits come from phones. Many are cheap phones on weak networks. Every kilobyte of JavaScript costs real customers real seconds.
- **Uneven traffic.** A normal Tuesday is calm. Black Friday is about twelve times busier.

**QuickCart Admin** is the internal app. Operations staff, marketplace sellers (other shops that sell on QuickCart) and the support team use it all day. It is:

- **Full of data.** Tables with thousands of rows, forms with sixty fields, and dashboards that update live.
- **Open for a long time.** **Pankaj** is an operations manager in a fulfilment centre (warehouse that ships orders). He keeps the app open ten hours a day on a shared PC. A small memory leak (memory that is never freed) becomes a crash by mid-afternoon.
- **High risk.** A double-click on **Refund** costs real money. A lost form is forty minutes of someone's work.

"A cart badge?" asks Seema. "That's one small number."

"Three places on the screen show that number," says Pooja. "Which one is right when they disagree?"

Every feature hides a question like this, and every question gets a chapter.

| App | Feature | The frontend problem hiding inside it | Chapter |
|---|---|---|---|
| Storefront | Category pages with thousands of products | Showing long lists without building every row again. Each row keeps its identity with `track` | [Ch 2](#ng-templates) |
| Storefront | Product descriptions written by sellers | Safe DOM work (changing the page), sanitisation (cleaning input), and never trusting HTML from outside | [Ch 3](#ng-directives-pipes), [Ch 9](#ng-http) |
| Storefront | A cart badge, a mini-cart and a cart page | One source of truth (one place that holds the data). Dependency injection scope. State architecture | [Ch 4](#ng-di), [Ch 10](#ng-state) |
| Storefront | Search as you type | Race conditions (answers arriving in the wrong order). Cancelling and debouncing (waiting for typing to pause) with RxJS | [Ch 6](#ng-rxjs) |
| Storefront | Product pages shared on social media | Server-side rendering, hydration and link previews | [Ch 12](#ng-ssr) |
| Storefront | Black Friday countdowns and live stock | Change detection (screen updating) that refreshes one number, not the whole page | [Ch 11](#ng-change-detection) |
| Storefront | Radha's budget phone on patchy data | Bundle size, `@defer`, image optimisation, retries and Core Web Vitals | [Ch 7](#ng-routing), [Ch 9](#ng-http), [Ch 12](#ng-ssr) |
| Storefront | German, French and Japanese launches | Internationalisation, locale formats and accessibility | [Ch 13](#ng-a11y-i18n) |
| Admin | Pankaj's live order dashboard | Fine-grained reactivity (update only what changed) with signals. Subscriptions that do not leak | [Ch 5](#ng-signals), [Ch 6](#ng-rxjs) |
| Admin | The **Refund** button | Stopping double submits. Idempotent (safe to repeat) requests | [Ch 6](#ng-rxjs) |
| Admin | Different screens for ops, sellers and support | Guards, lazy loading, and remembering that the UI does not provide security | [Ch 7](#ng-routing) |
| Admin | Seller onboarding with 60 fields | Typed reactive forms, Signal Forms, async validation, custom controls | [Ch 8](#ng-forms) |
| Admin | Cookie-based sign-in | CSRF protection, the BFF pattern, token refresh | [Ch 9](#ng-http) |
| Both | Nine teams shipping into two apps | Testing strategy, monorepos, module boundaries, micro-frontends | [Ch 14](#ng-testing), [Ch 15](#ng-micro-frontends) |
| Both | Releases several times a week, in several regions | Azure hosting, runtime config, real-user monitoring, rollback | [Ch 16](#ng-azure-deploy) |
| Admin | NorthStar's old warehouse portal | Upgrading an Angular 8 app one major version at a time and moving it in step by step | [Ch 17](#ng-migration) |

The two apps use the same framework in very different ways. Read the row **Worst failure** first. It explains most of the others:

| | Storefront | Admin |
|---|---|---|
| **Who uses it** | Anyone: Geeta, Raju, Sonu, later Radha | Staff: Pankaj, Divya's ops team, sellers, support |
| **Device and network** | Phones, often cheap, often on mobile data | Desktop PCs on office or warehouse networks |
| **Session length** | Minutes | Hours, sometimes a whole shift |
| **Does Google need to read it?** | Yes, every product page | No, it's behind sign-in |
| **Best render mode** | Server-rendered or prerendered, then hydrated | Client-rendered single-page app |
| **The metric that matters most** | LCP: how fast the main content appears | INP and memory: how fast it responds, hour after hour |
| **Worst failure** | A slow or empty page, so the shopper leaves | Lost work, a leak, or a double refund |
| **Where it runs on Azure** | Node SSR on App Service or Container Apps, behind Front Door | Static Web Apps, behind Front Door |

> **Aha!** "Which is the right Angular architecture?" has no single answer, even inside one company. The Storefront and the Admin make **opposite** choices on rendering, caching and bundle size. For example, Google must find a TV in the shop, but nobody searches for a refund screen. A principal architect must know *why* each app chooses what it does.

Every page keeps three promises:

1. **Problem first, always.** Nobody brings in `exhaustMap` until Anjali has seen a refund go out twice. Nobody explains hydration until a crawler has saved an empty page.
2. **Plain English before jargon.** Every term is explained the first time, usually with an everyday example. All terms are also in the [vocabulary](#h-vocabulary) below.
3. **Honest trade-offs.** Every modern API has a cost, and a case where you should not use it. You see both.

## Why Angular for QuickCart

> [!TIP]
> When you defend a framework choice, give reasons about your own project. Speed tests of tiny apps tell you very little.

On Friday, you give Meera one page.

"Where are the benchmarks?" she asks. (Benchmarks are speed tests.)

"I left them out," you say. "They test tiny apps. A tiny app has no Black Friday."

The page has a table instead. Start with the last two rows.

| | Angular | React | Vue | Svelte |
|---|---|---|---|---|
| **What it is** | A complete framework. It has components, router, forms, HTTP, dependency injection, SSR, i18n (many languages), test setup and a CLI | A UI library. Meta-frameworks (frameworks built on top) such as Next.js or React Router add routing and SSR | A progressive framework (adopt it bit by bit) with an official router and store. Nuxt adds SSR | A compiler-first framework (most work happens at build time). SvelteKit adds routing and SSR |
| **Reactivity model** | Signals for state, RxJS for streams of events | Components run again when state changes. Hooks. An optional compiler does memoisation (reusing old results) for you | Fine-grained reactive refs (tracked values) built on proxies | Runes that compile into fine-grained signals |
| **Language** | TypeScript first, strict by default in new projects | JavaScript or TypeScript with JSX | JavaScript or TypeScript in single-file components | JavaScript or TypeScript in `.svelte` files |
| **How opinionated** (how many choices are already made) | Very: one router, one DI system, an official style guide | Barely: every team picks its own set of tools | Moderately | Moderately, through SvelteKit's conventions |
| **Upgrades** | `ng update` changes your code automatically. A major version every year, with published support periods | Codemods (scripts that change code) for some changes. Each library upgrades on its own schedule | Migration guides and tools for big jumps | Migration scripts for major versions |
| **Hiring pool** | Large, especially in enterprise | The largest | Strong in some regions | Smaller |
| **Best at** | Large teams, apps with many forms and much data, long-life products | A very large set of libraries, React Native, maximum freedom | Easy to learn, can be added step by step | Very small bundles, content sites, small widgets |
| **Weak at** | A harder first week. More ideas to learn at the start | Too many choices. Nine teams can build nine different setups | Fewer built-in rules for very large teams | Fewer libraries and fewer experienced people to hire |

"React has the largest hiring pool," says Meera. "Isn't that the safe choice?"

"It's easier to find people, yes," says Pooja. "Then each team picks its own tools, and nobody can help the team next door."

Amit points at the last row. "And Angular has a harder first week. I can confirm that."

> **Watch out!** Framework details change fast. Read the React, Vue and Svelte columns as a general picture only. Check their own docs for current versions and features before you quote them in a design review.

### What "batteries included" actually means

People say Angular is "batteries included" (the parts you need come with it). It sounds like it is only about comfort. For QuickCart, it means something more exact: **the questions that teams would argue about are already answered.** For example, nobody at QuickCart needs a meeting about which router to use.

- **Routing, forms and HTTP** come from the same team. They are released and tested together. You do not need to check that six libraries work with each other.
- **Dependency injection** (DI) is built in. A component *asks* for a `CartStore` and Angular *gives* it one. ASP.NET Core works the same way. This matters because backend engineers will one day review frontend code.
- **The CLI** (command-line interface) creates projects and files with the right names. It builds, tests and runs the app. Most importantly, it **upgrades**: `ng update` rewrites your code when APIs change.
- **SSR and hydration** come from the Angular team. The Storefront does not need a separate meta-framework.
- **i18n, accessibility building blocks (the CDK and Angular Aria) and a component library (Angular Material)** are official. The EU launch does not start with a search for libraries.
- **An official style guide** means code from nine teams looks like one team wrote it.

The cost is real. You must learn more before you are useful, and you have less freedom to swap parts. For one developer with a weekend project, this cost is often not worth it. For nine teams and a ten-year product, it usually is.

### When Angular is the wrong choice

Your Friday page has a section that surprises Meera: when you **would not** choose Angular.

"You want Angular, and you write down when it's wrong?" she asks.

"If I show you only the good side, you can't trust the page," you say.

- **A mostly static content site** (content that rarely changes: a blog, docs, a marketing page). A static site generator or an islands framework such as Astro sends less JavaScript with less work. (Islands: only small parts of the page run JavaScript.)
- **A team that already knows React well** and has a working React setup. Changing frameworks costs months of slow work. The gain rarely pays for that.
- **You need to share code with a React Native mobile app.** React is strong there.
- **A tiny widget inside other people's pages**, where every kilobyte matters. Svelte, Preact or plain web components are lighter. (Angular Elements can do it, as [Chapter 15](#ng-micro-frontends) shows, but it is not the lightest choice.)
- **A hackathon prototype** (a quick build over a day or two) by someone who knows another framework well. Use what you know.

Now try it with your own project. Start at the top, and stop at the first "yes":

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

You recommend staying with Angular, for five reasons that are about QuickCart:

1. **The Admin app is forms, tables and dashboards.** Angular is strongest here. It has typed forms, Signal Forms, and virtual scrolling from the CDK (it draws only visible rows). It also has Material's data table.
2. **QuickCart will have many teams.** With nine teams, strong rules and automatic upgrades matter more than freedom.
3. **The backend is .NET.** TypeScript classes, dependency injection and strict typing feel familiar to Amit's and Vivek's teams. So they can review and fix frontend code.
4. **The Storefront needs SSR.** Angular has SSR built in, with incremental hydration (piece by piece), on by default in v22. No second framework is needed.
5. **A prototype already exists.** Pooja can update it step by step. She does not have to start again.

Meera reads the page twice. "And if we're wrong?"

"Then something specific will cause a problem, and we will know," you say. "And we will write down what it is."

Three years later, QuickCart buys NorthStar Logistics. It finds that NorthStar's warehouse portal is an Angular 8 app. Pooja laughs for a full minute. That story is in [Chapter 17](#ng-migration).

## Meet the cast

Don't learn the names now. Look at what each person cares about. For example, Seema asks what a slow page costs, and Pankaj wants a tab that survives a ten-hour shift.

Meera, Amit, Anjali, Suresh, Arjun, Seema, Geeta, Raju and Sonu are **the same people as in the [Messaging track](#messaging-story)**. While you fix the frontend, they live through the backend story at the same time. Each person has the same role in both tracks.

| Character | Role | When they join | What they care about |
|---|---|---|---|
| **Meera** | Co-founder and CTO | Before the story starts. She hires you | Keeping the shop running and the company alive. Asks "what does it cost?" and "what happens at 3 a.m.?" |
| **Amit** | Engineer #1, a .NET developer. Later leads Checkout | Before the story starts. His prototype opens [Ch 1](#ng-mental-model) | Delivering. He built the first storefront from an old tutorial. He learns modern Angular with you |
| **Anjali** | Payments lead | Launch month. Important in [Ch 6](#ng-rxjs) | Never charging or refunding a customer twice. Has strong views about double-clicks |
| **Suresh** | SRE lead (keeps systems running) | Year 2, when Admin gets slow ([Ch 5](#ng-signals)). Important in [Ch 9](#ng-http) | Alerts, runbooks (fix-it guides) and dashboards that people really read |
| **Seema** | CFO | Launch month demo | What a slow page, a hosting bill or a lost sale costs |
| **Arjun** | NorthStar Logistics' last platform engineer | Year 3, when NorthStar is bought. Important in [Ch 17](#ng-migration) | The old warehouse portal, which he knows best. The warehouses must keep working while it moves |
| **Pooja** | Senior Angular developer, first frontend hire. Later leads the Storefront team | Launch month, the same day as you | Calm and practical. Dislikes over-engineering (making things too complex). "What problem does this solve?" |
| **Rohan** | Junior Angular developer | Month 3 ([Ch 2](#ng-templates)) | Delivering fast and learning faster. Writes many bugs that teach lessons. By the end, he has grown the most |
| **Simran** | UX (user experience) designer. Speaks up for accessibility | Month 5 ([Ch 3](#ng-directives-pipes)). Important again in [Ch 13](#ng-a11y-i18n) | Every shopper, including people who use a keyboard or a screen reader |
| **Divya** | Product manager for QuickCart Admin | Year 2, when Admin starts | Features that ops staff really need. Loses 40 minutes of work in [Ch 7](#ng-routing) and never forgets it |
| **Vivek** | .NET API developer on Amit's Checkout team. Owns the APIs and the BFF | Year 2. Important in [Ch 9](#ng-http) | Clear contracts between frontend and API. Being able to follow one request from start to end |
| **Pankaj** | Operations manager in a QuickCart fulfilment centre | Year 2, when Admin launches ([Ch 5](#ng-signals), [Ch 6](#ng-rxjs)) | An Admin tab that stays fast and stable through a ten-hour shift on a shared PC |
| **Radha** | A shopper with a cheap Android phone and weak mobile data | Year 3, when QuickCart expands into APAC ([Ch 11](#ng-change-detection), [Ch 12](#ng-ssr)) | Seeing the product before she gives up. She stands for the Core Web Vitals user |
| **Swati** | QA (quality testing) and test automation engineer | Year 3–4 ([Ch 14](#ng-testing)) | Tests that catch real bugs, run fast and are not flaky (random failures) |
| **Manoj** | Platform engineer on Suresh's team. Owns frontend builds, CI/CD (automatic build and release) and deploys | Year 3 ([Ch 14](#ng-testing)). Important in [Ch 15](#ng-micro-frontends) and [Ch 16](#ng-azure-deploy) | Builds that take minutes, no deploys by hand, and rollbacks (going back) that take seconds |
| **Geeta** | A loyal customer | Launch year | Her order **QC-20417**, which turns up in more incidents than she'd like |
| **Raju** and **Sonu** | Customers | Launch year | Ordinary shoppers in examples: browsing, comparing, buying |
| **You** | QuickCart's principal frontend architect | Launch month | Every decision about how QuickCart's frontends are built, and owning the consequences |

In launch month, everybody fits around one table. By year 4, they don't:

```mermaid
timeline
  title When each person enters the frontend story
  Before the story : Meera, co-founder and CTO : Amit, engineer number one
  Launch month : You and Pooja, the first frontend hires : Anjali and Seema, at the demo
  Month 3 : Rohan, junior Angular developer
  Month 5 : Simran, UX and accessibility
  Year 2 : Divya, Admin product manager : Vivek, the APIs and the BFF : Pankaj, fulfilment centre operations : Suresh, SRE lead
  Year 3 : Arjun, with the NorthStar acquisition : Radha, the budget-phone shopper
  Year 3 to 4 : Swati, QA and test automation : Manoj, frontend builds and deploys
```

Some other names that come back often are not people:

- **PayGate** is QuickCart's payment provider (made up). Its card form lives inside the Storefront's checkout.
- **NorthStar Logistics** is the warehouse company QuickCart acquires in year 3 (made up). Its warehouse portal is an Angular 8 app with NgModules, Karma, Protractor and TSLint.
- **CarouselKit** is an outside carousel (sliding pictures) library (made up). It stops updating after an upgrade in [Chapter 11](#ng-change-detection). It teaches everyone what "default change detection" really meant.

Everyone else is called only by role: "an on-call engineer", "a seller in Lyon", "a support agent".

## The growth timeline and crisis map

Each stage of QuickCart's growth breaks something new in the frontend. For example, nobody notices when Angular builds 40 rows again. With 2,000 rows, everybody sees it. If one of these crises is yours today, start with its chapter.

| Stage | Scale | The crisis | Chapter |
|---|---|---|---|
| Launch month | One SPA (single-page app), about 1,100 products, three people working on the frontend | One huge `AppModule`, a `SharedModule` with 140 declarations, "NaN" on 300 prices, 4-minute builds | [Ch 1 · The modern Angular mental model](#ng-mental-model) |
| Month 3 | 2,000 products on one category page | Every "Add to cart" builds every row again. Images flicker and the scroll jumps. Rohan's quantity buttons show a different number from the cart | [Ch 2 · Templates, control flow and component communication](#ng-templates) |
| Month 5 | The first marketplace sellers write their own descriptions | A zoom directive that leaks listeners, a pipe that runs \~40,000 times a minute, and a script hidden in a product description | [Ch 3 · Directives, pipes and safe DOM work](#ng-directives-pipes) |
| Year 2 | EU and US launches are planned | The header badge says 1 but the cart page shows 4 items. Services create their own dependencies with `new`. Each region needs different config (settings) | [Ch 4 · Dependency injection in depth](#ng-di) |
| Year 2 | QuickCart Admin launches. Pankaj's dashboard has 300 widgets | Every mouse move checks the whole component tree. INP (delay after a click) is about 600 ms. Totals in getters are calculated thousands of times | [Ch 5 · Signals, the new reactive core](#ng-signals) |
| Year 2 | A live order feed, open for whole shifts | Search shows results for "head" after you typed "headphones". Pankaj's tab crashes after 6 hours. One double-click sends two refunds | [Ch 6 · RxJS mastery and signal interop](#ng-rxjs) |
| Year 2–3 | Storefront and Admin still ship as one 4.8 MB app | A curious shopper opens `/admin/refunds` by typing the URL. Divya loses 40 minutes of edits by pressing Back by mistake | [Ch 7 · Routing, guards and lazy loading](#ng-routing) |
| Year 3 | EU marketplace sellers sign up | A sign-up form with 60 fields, VAT (tax) numbers and bank details. Untyped forms send the price as the string "1,299.00" | [Ch 8 · Enterprise forms](#ng-forms) |
| Year 3 | Weak networks, cookie-based Admin sign-in | 14 parallel requests each try to refresh an expired token. No correlation IDs (one ID to follow a request). An XSS attack attempt. A CSRF risk | [Ch 9 · HTTP, interceptors and security](#ng-http) |
| Year 3 | Dozens of components read the cart | The badge says 2, the cart page 3 and the mini-cart 1. One "god service" (does everything) with 40 `BehaviorSubject`s. Data passed down 6 levels of components | [Ch 10 · State management architecture](#ng-state) |
| Black Friday, year 3 | About 12 times a normal Tuesday | A countdown refreshes the whole storefront every second. CarouselKit stops updating after the v22 upgrade. A zoneless trial breaks code that waits for `NgZone.onStable` | [Ch 11 · Change detection internals and zoneless Angular](#ng-change-detection) |
| Year 3, EU and US launch | New markets. Radha has a cheap phone | Crawlers and link previews see an empty page. LCP (time to show the main content) is 5.8 s on Radha's phone. Images move the layout. NG0500-type hydration errors | [Ch 12 · SSR, hydration and Core Web Vitals](#ng-ssr) |
| Year 3 | German, French and Japanese launches | The custom dropdown does not work with a keyboard. Screen readers say nothing when the cart changes. Three teams built three different buttons | [Ch 13 · Accessibility, internationalisation and design systems](#ng-a11y-i18n) |
| Year 3–4 | 2,400 unit tests, one E2E (end-to-end) suite | A release breaks the coupon field while every unit test passes. The E2E suite takes 70 minutes and is flaky | [Ch 14 · Testing strategy](#ng-testing) |
| Year 4 | Nine frontend teams in one repo | 28-minute builds. Merge conflicts in `app.routes.ts`. Checkout wants to release daily, Catalog weekly | [Ch 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends) |
| Year 4 | Several environments and regions | Manoj deploys by hand. Old tabs get chunk-load errors (a code file is missing). API URLs are fixed inside the bundle. No real-user monitoring | [Ch 16 · Deploying Angular to Azure](#ng-azure-deploy) |
| Year 4 | NorthStar's warehouse portal must join Admin | An Angular 8 app with NgModules, Karma, Protractor, TSLint and RxJS 6. Only Arjun fully understands it | [Ch 17 · Migrating a legacy Angular app](#ng-migration) |

> **Watch out!** The numbers in this story are illustrative. They are realistic for a shop of QuickCart's size, but your app will be different. **Measure your own** numbers, with real-user data, before you fix anything.

> **Watch out!** The story uses story time, not calendar time. All new code in this section is for **Angular 22**. When a chapter says "after the v22 upgrade", read it as "when the app moved to today's defaults". The technical behaviour is real in both cases. Real apps see exactly this during real upgrades.

> **Aha!** The **team grows with the architecture**. Three people do not need a monorepo with module boundaries. Nine teams cannot work without one. The best architecture for launch month would be very bad in year 4, and the reverse is also true.

## How the architecture evolves

Read the words on the arrows first. Each arrow is a crisis. None of them is a conference talk.

```mermaid
flowchart TB
  S1["Stage 1 · Launch month<br/>Amit's tutorial prototype<br/>one AppModule, one SPA"]
  S2["Stage 2 · Modern foundations<br/>standalone components, strict mode<br/>esbuild builds, signals"]
  S3["Stage 3 · Two apps<br/>Storefront and Admin split<br/>lazy routes and guards"]
  S4["Stage 4 · Going global<br/>SSR with incremental hydration<br/>i18n and a design system"]
  S5["Stage 5 · Nine teams<br/>Nx monorepo, library boundaries<br/>affected builds and caching"]
  S6["Stage 6 · Many teams, one product<br/>micro-frontends only where they pay<br/>NorthStar portal moved in step by step"]
  S1 -->|"NaN prices and 4-minute builds"| S2
  S2 -->|"Admin launches, 4.8 MB bundle"| S3
  S3 -->|"crawlers see an empty shell"| S4
  S4 -->|"28-minute builds, merge conflicts"| S5
  S5 -->|"different release cadences, an acquisition"| S6
```

### Year 2 to 3: Storefront SSR and Admin SPA

By the EU and US launch, there are two separate apps, and each has the right home on Azure.

- The Storefront renders on the server. So crawlers, link previews and Radha's phone get real HTML first.
- The Admin stays a single-page app (SPA: one HTML page, and JavaScript changes the content as you move around). Nobody needs Google to read a refund screen.

"So the Admin shows an empty page while it loads?" asks Divya.

"For a moment, yes," you say. "Pankaj opens it once and works in it for ten hours. A shopper doesn't wait like that."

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

The backend side of Front Door, API Management and the BFF is in [Gateways, APIs and discovery](#services-gateways). (BFF, backend for frontend, is a small server API made for one frontend.) This section covers only what the Angular apps need from them.

### Year 4: the destination

At the end of the story, QuickCart's frontend looks like this. Do not worry if half the boxes mean nothing yet. Each chapter adds one.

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

"Nine teams, and only one warehouse remote?" asks Manoj. "Where are the other micro-frontends?"

"There are none," you say. "The Storefront is still one server-rendered app. It's built from libraries that different teams own."

[Chapter 15](#ng-micro-frontends) explains where QuickCart uses micro-frontends, and why it uses so few. [Chapter 16](#ng-azure-deploy) explains how to deploy it all.

> **Watch out!** You **end** with this diagram. You don't start with it. If three people build it in launch month, they spend a year building a platform instead of a shop. Pooja's rule: add a box only for a crisis you have really had.

## What "modern Angular" means in December 2026

"Modern Angular" is not a version number. It is a set of defaults (what you get without choosing). You can write 2019-style code in an Angular 22 app, and many teams do. For example, a new component with `@Input` runs in Angular 22, but it's still old Angular. Look for a word that you know in the column **Replaces**. Its row tells you what a new project gives you today.

| Default in Angular 22 | In plain English | Since | Replaces | Chapter |
|---|---|---|---|---|
| **Standalone components** | Each component lists what it uses in its own `imports`. You do not need `standalone: true` | Default since v19 | `NgModule` declarations and the giant `SharedModule` | [Ch 1](#ng-mental-model) |
| **`bootstrapApplication` and `provide*()` functions** | The app starts from one root component plus a list of providers | The standalone APIs | `AppModule`, `forRoot()` | [Ch 1](#ng-mental-model) |
| **esbuild and Vite build** | The application builder compiles in seconds and reloads fast | Default for new projects since v17 | The webpack-based browser builder | [Ch 1](#ng-mental-model) |
| **Shorter file names** | The CLI generates `product-card.ts`, not `product-card.component.ts` | The v20 style guide | Type suffixes on every file | [Ch 1](#ng-mental-model) |
| **Built-in control flow** | `@if`, `@for` with `track`, `@switch` and `@let` in templates | v17; `*ngIf`, `*ngFor` and `*ngSwitch` deprecated since v20 | Structural directives | [Ch 2](#ng-templates) |
| **Signal inputs, outputs and queries** | `input()`, `output()`, `model()`, `viewChild()` and friends | Stable since v19 | `@Input`, `@Output`, `EventEmitter`, `@ViewChild` | [Ch 2](#ng-templates) |
| **`inject()`** | Ask for a dependency from a function instead of a constructor parameter | Preferred by the official style guide | Constructor injection | [Ch 4](#ng-di) |
| **Signals** | `signal`, `computed`, `effect` and `linkedSignal`: values that know who reads them | Added in v16. Core APIs stable by v20 | Getters, state in `BehaviorSubject`, calling `markForCheck` by hand | [Ch 5](#ng-signals) |
| **Async signals** | `resource`, `httpResource` and `rxResource`: async data as signals, with loading and error states | Stable in v22 | Loading flags and `subscribe` written by hand | [Ch 6](#ng-rxjs) |
| **Signal Forms** | A form is a signal model plus a set of rules (schema) | Stable in v22 (needs v21 or later) | Reactive forms with much repeated code, for new work | [Ch 8](#ng-forms) |
| **Fetch backend** | `HttpClient` uses the browser's `fetch` underneath | Default in v22; `withFetch()` is deprecated | The XHR backend | [Ch 9](#ng-http) |
| **OnPush by default** | A component is checked again only when something changes: an input, a signal it reads or one of its events. You can choose the old behaviour with `ChangeDetectionStrategy.Eager` | v22 | `ChangeDetectionStrategy.Default` | [Ch 11](#ng-change-detection) |
| **Zoneless change detection** | No Zone.js. Angular updates the screen when signals, template listeners or `markForCheck` say something changed | Default for new apps since v21 | Zone.js changing every browser API to watch it | [Ch 11](#ng-change-detection) |
| **Incremental hydration** | Server-built HTML becomes clickable piece by piece. Clicks made earlier are replayed | Default in v22 | Throwing the HTML away and drawing again, then full hydration | [Ch 12](#ng-ssr) |
| **Angular Aria** | Accessible UI patterns with no styling. You add your own style | Stable in v22 | ARIA and keyboard handling written by hand | [Ch 13](#ng-a11y-i18n) |
| **Vitest** | The default unit-test runner for new projects, using jsdom by default | Since v21 | Karma and Jasmine | [Ch 14](#ng-testing) |

Here are the same defaults, in order of the version that brought them:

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

Angular changed its release schedule with v22. Before, it released a major version every six months. From v22, it releases **one major every twelve months**, with four to six minor releases in between.

| Version | Status in December 2026 | Key dates |
|---|---|---|
| **v22** | Current, in active support | v22.0.0 was released 3 June 2026. v22.3.0 was released 18 November 2026. Active support to June 2027, then LTS (long-term support: only security and serious fixes) to June 2028 |
| **v21** | LTS | LTS ends June 2027 |
| **v20** | **Out of support** | Left LTS on 28 November 2026 |
| **v23** | Planned | Expected around June 2027 |

"So we have to upgrade every year?" asks Meera.

"From v22, every major version gets 12 months of active support and then 12 months of LTS," says Pooja. "You can wait. But then two upgrades wait for you."

(v20 and v21 came from the older six-month cycle.) The lowest allowed Node.js and TypeScript versions change between releases.

So **check the version compatibility table on angular.dev**. Do not trust a number from a blog post. (v22 works with TypeScript 6.)

> **Mini-challenge:** Amit's prototype never sets `changeDetection` on any component. It loads Zone.js in its polyfills (extra startup scripts). Pooja runs `ng update` to move it to v22. Does the app suddenly behave differently?

<details><summary>Answer</summary>

Mostly no, and this is on purpose.

- `ng update` adds `ChangeDetectionStrategy.Eager` to old components that do not set a strategy. So they are still checked every time, although OnPush is now the default.
- Zoneless is the default for **new** apps. An old app keeps Zone.js until you choose to migrate. (Check the update guide for exactly what your version's migration does.)

The danger is code that the migration cannot change: **compiled third-party libraries**. A library component that needed the old default can stop updating. That is exactly what happens to CarouselKit in [Chapter 11](#ng-change-detection).

</details>

## How every chapter works

Chapters 1 to 17 all follow the same steps, problem first. For example, you see Anjali's double refund before you see the code that stops it.

1. **The crisis.** A real incident at QuickCart, with times, numbers and people. This shows why you should care.
2. **How it works in plain English.** How Angular solves the problem inside, with everyday examples, steps and diagrams. This comes *before* the code.
3. **Modern vs legacy, and the trade-offs.** For each idea: why, when to use it, when **not** to use it, good points and bad points. It compares with legacy Angular (NgModules, Zone.js, `*ngIf`, decorators, constructor injection). Where useful, it also compares with React, Vue, Svelte or Solid. Each ends with a "how to choose" rule.
4. **The production code.** Complete, runnable Angular 22 code with strict types. Then a checklist of **production guardrails** (safety rules).

Then come three extras:

- **war stories** (more short incidents and their lessons);
- an **interview corner** (quick questions that link into the interview bank);
- **key takeaways and sources**.

The code always follows the official style guide:

- `inject()` instead of constructor injection;
- signal-based `input()`, `output()` and `model()`;
- the `host` property instead of `@HostBinding` and `@HostListener`;
- `protected` for class members that only the template uses, `readonly` for inputs, outputs and queries;
- built-in control flow;
- standalone components, with no `standalone: true` (it's the default since v19);
- the CLI's v20+ file names, such as `product-card.ts`, `product-card.html` and `cart-store.ts`. Older projects use `product-card.component.ts`; both work.

Each code block has its file name above it. Code marked **shape only** shows the right structure. Check the exact names in the docs for your version.

Watch for these boxes:

> **Aha!** The moment when an idea becomes clear.

> **Watch out!** A mistake that real teams have made.

> **Legacy vs modern:** How the old way and the new way differ, side by side.

> **Try this yourself:** Something to run, not only read.

> **Mini-challenge:** A question to answer before you look. The answer is inside a section you open.

> **Production war story:** A short incident worth remembering.

## Choose your reading path

You do not need to read every page in order. Pick the path that fits you now.

If you are not sure which path, start here:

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

Read in order. First set up the lab kit below. Write each chapter's code yourself. Do not copy it.

| Week | Read | Build |
|---|---|---|
| 1 | This page, [Ch 1](#ng-mental-model), [Ch 2](#ng-templates), [Ch 3](#ng-directives-pipes) | The product list, product card and quantity stepper |
| 2 | [Ch 4](#ng-di), [Ch 5](#ng-signals), [Ch 6](#ng-rxjs) | A cart service with signals; search as you type |
| 3 | [Ch 7](#ng-routing), [Ch 8](#ng-forms), [Ch 9](#ng-http), [Ch 10](#ng-state) | Lazy routes, a guarded admin area, a typed form, an interceptor |
| 4 | [Ch 11](#ng-change-detection) to [Ch 14](#ng-testing) | SSR for the product page; tests for the cart |
| 5 | [Ch 15](#ng-micro-frontends) to [Ch 17](#ng-migration), then the [cheat sheet](#ng-cheatsheet) | Deploy the storefront to Azure |

> **Watch out!** Do not skip Chapter 5 because "signals look simple". They are simple to *use*. But you must know when **not** to use `effect`. That knowledge separates a working app from one with leaks and endless loops.

### Path 2: Upgrading from legacy Angular

You know NgModules, Zone.js and `@Input` well. You want to know what changed and how to move a real app.

1. The legacy-to-modern table in the [cheat sheet](#ng-cheatsheet), to see all the differences at once.
2. [Ch 1](#ng-mental-model) (standalone), [Ch 2](#ng-templates) (control flow and signal inputs), [Ch 4](#ng-di) (`inject()`).
3. [Ch 5](#ng-signals) and [Ch 11](#ng-change-detection): signals, OnPush by default and zoneless. Upgrades really break here.
4. [Ch 8](#ng-forms) (Signal Forms and the compat layer) and [Ch 14](#ng-testing) (Karma to Vitest).
5. [Ch 17](#ng-migration), the full step-by-step plan, using Arjun's Angular 8 portal as the example.

Plan about a week of evenings. As you read, run each migration on a separate branch of your own app. If something breaks there, no customer sees it.

### Path 3: Interview in two weeks

| Days | Read | Practise |
|---|---|---|
| 1–3 | [Ch 1](#ng-mental-model), [Ch 2](#ng-templates), [Ch 4](#ng-di), [Ch 5](#ng-signals) | [Tier 1](#ng-interview-tier1) questions out loud, ten a day |
| 4–6 | [Ch 6](#ng-rxjs), [Ch 8](#ng-forms), [Ch 11](#ng-change-detection) | [Tier 2](#ng-interview-tier2): signals vs RxJS, flattening operators, change detection |
| 7–9 | [Ch 7](#ng-routing), [Ch 9](#ng-http), [Ch 10](#ng-state), [Ch 12](#ng-ssr) | Explain the 401 storm and hydration aloud in two minutes each |
| 10–12 | [Ch 14](#ng-testing), [Ch 15](#ng-micro-frontends), [Ch 16](#ng-azure-deploy) | [Tier 3](#ng-interview-tier3) principal questions |
| 13–14 | The [cheat sheet](#ng-cheatsheet) and your weakest chapter | [Live coding and frontend system design](#ng-interview-practical): two timed mocks |

> **Try this yourself:** In every interview answer, say the trade-off, not only the feature. "I'd use `exhaustMap` for the Refund button" is fine. A stronger answer gets you hired: "I'd use `exhaustMap`. While the first refund is running, a second click must be ignored. It must not wait in a queue or cancel the first one."

### Path 4: The architect track

You already write good Angular. You want the decisions that shape all the frontend apps of a company.

1. This page's [architecture evolution](#h-how-the-architecture-evolves) and the [cheat sheet](#ng-cheatsheet)'s decision trees.
2. [Ch 10](#ng-state): state architecture across teams.
3. [Ch 11](#ng-change-detection) and [Ch 12](#ng-ssr): rendering strategy and Core Web Vitals.
4. [Ch 13](#ng-a11y-i18n): design systems and i18n at scale.
5. [Ch 15](#ng-micro-frontends): monorepos, boundaries and when micro-frontends are worth it.
6. [Ch 16](#ng-azure-deploy) and [Ch 17](#ng-migration): delivery and migration.
7. [Tier 3](#ng-interview-tier3) and the system design half of the [practical bank](#ng-interview-practical).

In each chapter, first read the "Modern vs legacy, and the trade-offs" section. The architecture is explained there.

## Your lab kit

> [!IMPORTANT]
> Each Angular version supports certain Node.js versions. Check the compatibility table on angular.dev before you install.

Everything here is free and runs on a laptop. You need no Azure subscription until [Chapter 16](#ng-azure-deploy).

### Install the tools

1. **Node.js, an active LTS release.** Each Angular version supports certain Node.js versions. So **check the version compatibility table on angular.dev** before you install.
2. **The Angular CLI**, installed globally (for the whole machine):

```bash
npm install -g @angular/cli
ng version
```

3. **Angular DevTools**, the browser extension for Chrome and Firefox. It shows the component tree and the injector tree. It also has a profiler (speed measuring tool) that records every change detection cycle. You will use it a lot in [Ch 5](#ng-signals) and [Ch 11](#ng-change-detection).
4. **VS Code with the Angular Language Service extension.** It gives type checking, autocomplete and go-to-definition *inside templates*. Most Angular bugs hide there.

### Create the storefront

```bash
ng new quickcart-storefront --ssr --style=scss
cd quickcart-storefront
ng serve
```

Open `http://localhost:4200`. A new Angular 22 project already has every default from the table above:

- standalone components;
- zoneless change detection;
- OnPush by default;
- strict TypeScript;
- the esbuild and Vite build;
- Vitest.

Look in `angular.json`. There is no `zone.js` in the polyfills.

The Admin app comes in year 2. When you reach [Chapter 5](#ng-signals), create it as a plain SPA:

```bash
ng new quickcart-admin --no-ssr --style=scss
```

### Connect the Angular CLI's MCP server

The Angular CLI includes an **MCP server**. MCP (Model Context Protocol) is a standard way for AI coding assistants to call tools. With it, your assistant can:

- search the official docs;
- get Angular's current best practices;
- list the projects in your workspace;
- help with OnPush and zoneless migrations.

So it does not have to guess from old blog posts. For example, ask it for a product list. You want to see `@for` in its answer, not the old `*ngFor`. Its tools include `get_best_practices`, `search_documentation`, `onpush_zoneless_migration` and `list_projects`.

Many MCP clients accept this format in their configuration file:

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

The file name and the top key are different between editors. For example, VS Code reads `.vscode/mcp.json` with a `servers` key. So check your editor's MCP docs and the Angular CLI MCP guide on angular.dev.

> **Watch out!** An AI assistant that knows Angular's best practices is much better than one that does not. But it does not replace a review. Read every line it writes, as you do with a colleague's code. It is probably fine, but sometimes it's wrong and very sure of itself.

### A free mock API

Vivek's real APIs do not exist yet. You need something that answers `GET /api/products`. There are two free options:

**Option A: json-server** (the fastest). Create `mock/db.json`:

```json
{
  "products": [
    { "id": "hp-100", "name": "Noise-cancelling headphones", "price": 129.99, "category": "audio", "stock": 42 },
    { "id": "tv-55", "name": "55-inch 4K TV", "price": 549, "category": "tv", "stock": 7 },
    { "id": "kt-02", "name": "Electric kettle", "price": 34.5, "category": "kitchen", "stock": 0 }
  ],
  "orders": [
    { "id": "QC-20417", "customer": "Geeta", "status": "shipped", "total": 129.99 }
  ]
}
```

```bash
npx json-server mock/db.json --port 3000
```

json-server's options and features are different between its major versions. If an option is not recognised, check its README.

**Option B: ASP.NET Core** (closest to production). Use this to mock (imitate) the API the way Vivek's team builds the real one:

```bash
dotnet new webapi -n QuickCart.MockApi
cd QuickCart.MockApi
dotnet run
```

Replace the template's sample endpoint with a `/products` endpoint that returns the same JSON. Note the port that it prints.

With both options, let Angular's dev server proxy (forward) `/api` to the mock. Then your code calls `/api/products`, the same as in production. Create `proxy.conf.json` in the project root (main folder). Set `target` to your mock's port:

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

Your version may handle these options differently. If so, check "Proxying to a backend server" in the CLI docs on angular.dev.

This is what happens to one request while you develop:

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

These take about twenty minutes. They teach more than an hour of reading.

1. **Profile a click.** Open Angular DevTools, start the profiler, and click around the starter app. See how few components render again with OnPush and zoneless.
2. **Break strict mode on purpose.** Add a property of type `number | undefined` to the root component. Use it in a calculation in the template. The compiler refuses. This is the launch month "NaN" bug, caught at build time ([Ch 1](#ng-mental-model)).
3. **Read your bundle.** Run `ng build` and read the size table it prints. Then run `ng build --stats-json`. Put the new `stats.json` file into the esbuild bundle analyser ([Ch 7](#ng-routing), [Ch 12](#ng-ssr)).
4. **See the server's HTML.** Run the SSR build, open a page, and use **View Source**. You see real HTML, not an empty page. Crawlers and Radha's phone see this first ([Ch 12](#ng-ssr)).
5. **Run the tests.** Run `ng test` and watch Vitest run the first test file. Change the component's title and watch the test fail ([Ch 14](#ng-testing)).

## The master table of contents

Perhaps your own last bad week is in the middle column. Then start there. If not, go from top to bottom.

| Page | The crisis | What you'll own afterwards |
|---|---|---|
| [The QuickCart frontend story](#ng-story) | (this page) | The premise, the cast, the map and a lab kit |
| [Modern Angular cheat sheet](#ng-cheatsheet) | (reference) | Legacy-to-modern table, decision trees, checklists and CLI commands on one page |
| [Ch 1 · The modern Angular mental model](#ng-mental-model) | A 140-declaration `SharedModule`, NaN prices, 4-minute builds | Standalone components, `bootstrapApplication`, strict mode, the modern CLI and a sane project structure |
| [Ch 2 · Templates, control flow and component communication](#ng-templates) | 2,000 flickering rows and a drifting quantity stepper | `@if`, `@for` with `track`, `@switch`, `@let`, `input()`, `output()`, `model()`, content projection and queries |
| [Ch 3 · Directives, pipes and safe DOM work](#ng-directives-pipes) | A directive that leaks, a pipe with 40,000 calls a minute, a script in a description | Attribute and structural directives, `host`, `Renderer2`, pure pipes, `afterNextRender` and SSR-safe DOM work |
| [Ch 4 · Dependency injection in depth](#ng-di) | A badge that says 1 while the cart says 4 | `inject()`, hierarchical injectors, `InjectionToken`, factory and multi providers, route-level injectors |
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

"Hydration?" asks Seema. "Is that something with water?"

"Almost," says Pooja. "The page comes from the server dry. You can read it, but the buttons don't work yet. Hydration makes them work."

You need about thirty words like this one. Come back here when one of them is new to you.

| Term | What it really means | Chapter |
|---|---|---|
| **Component** | A class plus a template that owns one piece of the screen | [1](#ng-mental-model) |
| **Standalone component** | A component that lists what it needs in `imports`, with no NgModule. The default since v19 | [1](#ng-mental-model) |
| **NgModule** | The legacy way to group components and providers. Still supported. Rarely needed in new code | [1](#ng-mental-model), [17](#ng-migration) |
| **Template** | The HTML-like code that a component shows, with bindings (links to data) and control flow | [2](#ng-templates) |
| **Control flow** | The `@if`, `@for` and `@switch` blocks that decide what a template shows | [2](#ng-templates) |
| **Content projection** | A parent passes HTML into a child's `ng-content` slot (space) | [2](#ng-templates) |
| **Directive** | A class that adds behaviour to an existing element, such as zoom on hover | [3](#ng-directives-pipes) |
| **Pipe** | A small change to a value in a template, such as formatting a price. Pure pipes run again only when their input changes | [3](#ng-directives-pipes) |
| **Dependency injection (DI)** | Asking for what you need instead of creating it. Angular decides which instance you get | [4](#ng-di) |
| **Injector** | The object that gives out instances. Injectors form a tree, so scope (where it is shared) matters | [4](#ng-di) |
| **Provider** | A rule that tells an injector how to create something | [4](#ng-di) |
| **Injection context** | The places where `inject()` is allowed: constructors, class field start values and a few factory functions | [4](#ng-di) |
| **Signal** | A value that remembers who reads it, and tells them when it changes | [5](#ng-signals) |
| **`computed`** | A read-only signal made from other signals. It is calculated again only when they change | [5](#ng-signals) |
| **`effect`** | Code that runs when the signals it reads change. Use it to update things that are not signals, not to pass state around | [5](#ng-signals) |
| **`linkedSignal`** | A calculated value that the user can also change. It resets when its source changes | [5](#ng-signals) |
| **Observable** | A stream of values over time, from RxJS. Best for events, cancelling and joining streams | [6](#ng-rxjs) |
| **Flattening operator** | `switchMap`, `mergeMap`, `concatMap` or `exhaustMap`. It decides what to do when a new request starts before the old one ends | [6](#ng-rxjs) |
| **Resource** | An async value shown as signals, with loading, error and value states (`resource`, `httpResource`) | [6](#ng-rxjs) |
| **Lazy loading** | Downloading a route's code only when someone navigates to it | [7](#ng-routing) |
| **Guard** | A function that decides if the user may move to a page. It helps the user experience. It is not security | [7](#ng-routing) |
| **`@defer`** | A template block whose code is downloaded and shown only when a trigger (event or condition) happens | [7](#ng-routing), [12](#ng-ssr) |
| **Signal Forms** | Angular's newest forms API: a signal model plus a schema of validation rules. Stable in v22 | [8](#ng-forms) |
| **ControlValueAccessor** | The interface that lets your own component work as a reactive form field | [8](#ng-forms) |
| **Interceptor** | A function every HTTP request passes through, for auth, logging or retries | [9](#ng-http) |
| **BFF** | Backend for frontend: a server API made for one app. It keeps tokens (sign-in keys) out of the browser | [9](#ng-http) |
| **Server state vs client state** | Data the API owns (products, orders) and data only the screen owns (an open panel). Each needs a different tool | [10](#ng-state) |
| **SignalStore** | NgRx's signal-based store for feature state | [10](#ng-state) |
| **Change detection** | Angular's way of updating the page to match your data | [11](#ng-change-detection) |
| **OnPush** | Check this component only when its inputs, signals or events change. The default in v22 | [11](#ng-change-detection) |
| **Zoneless** | Change detection without Zone.js, driven by signals and events. The default for new apps since v21 | [11](#ng-change-detection) |
| **SSR, SSG and CSR** | Building the HTML on the server for each request, building it at build time, or building it only in the browser | [12](#ng-ssr) |
| **Hydration** | Making server-built HTML respond to the user without building it again. **Incremental hydration** does it piece by piece | [12](#ng-ssr) |
| **Core Web Vitals** | Google's user experience measures: LCP (loading), INP (response to clicks) and CLS (content not jumping) | [12](#ng-ssr) |
| **Micro-frontend** | A part of an app that is built and deployed on its own, then joined while the app runs | [15](#ng-micro-frontends) |
| **Runtime config** | Settings such as API URLs, loaded when the app starts, not fixed at build time | [16](#ng-azure-deploy) |

## A promise before you begin

People say Angular is big. It is, like a kitchen with many drawers. You will not open most of them on the first day. You will be happy they exist on the day you need them.

The core is small:

- A component is a class with a template.
- A signal is a value that knows who reads it.
- Dependency injection means asking for a thing instead of building it.
- Change detection keeps the screen the same as the data.

"Four ideas?" asks Amit. "Then why was my tutorial so long?"

"It opened every drawer," says Pooja. "We open one when we need it."

Almost everything else here is these four ideas, under real traffic, with real teams and real deadlines.

That is why this is a story. You see each idea fail before you see it work. This helps you remember it. At the end, you can:

- build Angular 22 components, services, forms and routes the way the official style guide wants,
- explain how signals, change detection and hydration work inside, well enough to debug them,
- choose between signals and RxJS, between ways to manage state and between render modes, and say what you gave up,
- run nine teams' frontends on Azure with no deploys by hand, and
- answer the interview questions that separate a mid-level Angular developer from a principal.

Ready? It is Monday morning in launch month. Pooja has just found the 140th declaration in `shared.module.ts`, and 300 products still say NaN. Go to [Chapter 1](#ng-mental-model).

## Check your knowledge

**1. What are QuickCart's two frontend apps?**

<details><summary>Show answer</summary>

The Storefront is the public shop. The Admin app is for forms, tables and dashboards. They ask almost opposite things from Angular.

</details>

**2. Name one case where the page says not to choose Angular.**

<details><summary>Show answer</summary>

A mostly static content site, such as a blog or docs. A static site generator or an islands framework sends less JavaScript with less work.

</details>

**3. What does a chapter show you before it shows the code?**

<details><summary>Show answer</summary>

It shows a real crisis, then how it works in plain English, then modern versus legacy and the trade-offs.

</details>

## Summary

- The course follows one story: QuickCart's Storefront and Admin apps, built with Angular 22.
- The two apps need different things, so they make different design choices.
- Angular fits QuickCart, but it is not the right choice for every project.
- Chapters 1 to 17 share the same steps, starting with the problem.
- Pick a reading path: new to Angular, upgrading, interview, or architect.

## Next steps

- [Chapter 1 · The modern Angular mental model](#ng-mental-model)
- [Modern Angular cheat sheet](#ng-cheatsheet)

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
