---
title: Chapter 17 · Architecture at scale and migrations
track: React
date: 2026-12-01
summary: Seven frontend teams, an app stuck on Create React App and a React 19 upgrade to plan. Covers Conway's law, pnpm workspaces with Turborepo or Nx, feature-sliced boundaries, micro-frontends and when not to use them, and running CRA to Vite, classes to hooks, Pages to App Router, React 18 to 19 and React Compiler migrations as a planned programme, not all at once.
---

One hoodie, three screens, three prices: ₹1,299.50, ₹1,300 and ₹1,299. A creator's manager asks a fair question: "Which one did you charge?" After this chapter, you can organise the code of many teams so that they don't block or surprise each other. You can also move a live app to new tools in small, safe steps.

## Learning objectives

After reading this page, you'll be able to:

- Explain how team structure affects code structure.
- Set up a monorepo with a task graph.
- Enforce boundaries between teams' code with tools.
- Judge when micro-frontends are worth their cost.
- Plan a migration in small steps that you can check.

## In short

By year 4, PulseStream's hardest frontend problem is not React. It is **people**. There are seven teams, five repos and four live versions of the design system. PulseBoard's admin area is stuck on Create React App.

In this chapter you will first shape a codebase that many teams can share:

- a **monorepo** (many projects in one Git repository);
- **boundaries** (rules about who may import what) that tools enforce;
- a **task graph** that rebuilds only what changed;
- micro-frontends only where independence is worth the price.

Then you will **migrate** (move) a live product in small safe steps. You go from CRA to Vite, and from classes to hooks. You go from Pages Router to App Router, and from React 18 to 19. Then you add the React Compiler.

## Words you need

| Word | Simple meaning |
|---|---|
| Monorepo | Many projects in one Git repository |
| Workspace | A monorepo tool's list of local packages |
| Package | A folder of code with its own `package.json` |
| Task graph | A map of which tasks must run before others |
| Cache hit | The result was saved before, so it is not built again |
| CI | A server that builds and tests every change |
| Boundary | A rule about which code may import which code |
| Slice | A folder for one business area, such as "follow" |
| Public API | The only file that others may import from |
| Micro-frontend | A part of one screen that a team deploys on its own |
| Migration | Moving code from an old tool or style to a new one |
| Strangler fig | Replace an old system one piece at a time |
| Codemod | A script that changes code automatically |
| Rollback | Going back to the previous version |

## The crisis

Four surprises before lunch. Each one lands on the desk of somebody who didn't cause it.

**Year 4. Monday, 09:05.**

Manoj (platform engineer on Suresh's SRE team, owner of frontend CI/CD) posts a chart in `#web-platform`. It shows PulseStream Web's pull-request pipeline:

- Median CI time per PR: **41 minutes**.
- Thursday merge queue: **3 hours 10 minutes**.
- Rollbacks last month: **3**. Each was caused by a different team, *not* the team that released.

> **Manoj:** "Every PR runs all 3,800 tests of the whole app. A one-line text fix on Discovery's search page waits behind the checkout end-to-end tests. We build 100% of the code for 3% of the change."

PulseStream now has **58 frontend engineers in seven teams**:

- Web Platform (led by Karan)
- Design System (Simran)
- Live and Chat
- Drops and Checkout
- Discovery (feed, search, profiles)
- PulseBoard Insights (with Mohan)
- PulseBoard Studio (Drop creation and the old admin area)

Their code is spread across **five repos** that nobody planned.

**09:40.** Mohan (PulseBoard's product manager) forwards a screenshot from Priya's manager. One hoodie has three prices:

- **₹1,299.50** on the Drop page;
- **₹1,300** in PulseBoard's sales table;
- **₹1,299** on the admin refund screen.

> **Mohan:** "She is asking which one we charged. I really do not know what to tell her."

It takes twenty minutes to find the cause. There are **six copies** of `formatPrice` in five repos. One rounds paise, one cuts them off and one uses an old locale (language and region setting).

The real price is 129,950 paise. The Drop page shows it exactly. PulseBoard rounds it to ₹1,300. The admin cuts it to ₹1,299. No single person wrote a bug. The way the teams are organised caused it.

**10:15.** Simran (design-system lead) counts the versions of `@pulse/ui` in production. There are four: **3.8.2**, **4.1.0**, **4.4.1** and **5.0.0-beta.3**.

> **Simran:** "I fixed the keyboard focus ring in 4.2. Two apps never took that version. And the Drop timer now has three slightly different reds."

**11:15.** A security fix for a Markdown library takes **nine days** to reach all five repos. PulseBoard's admin area is last. Moderators and creators' staff use it for payouts, refunds and comment moderation. It is a separate app, and it is the worst one:

- It uses **Create React App**, which was officially deprecated (no longer recommended) on 14 February 2025.
- It has **184 class components**, **14 string refs**, **9** `UNSAFE_componentWillReceiveProps` methods and **legacy context** in the moderation queue.
- It starts with `ReactDOM.render`, so React 18 runs it in legacy (old) mode, with no concurrent features.
- The dev server takes **94 seconds** to start from nothing. A production build takes **11 min 20 s**.

**14:00. The architecture review.**

> **Rajesh (CEO):** "Creator Console. PulseBoard analytics, the admin tools and Studio in one place, with one login. Live for the Mega Drop anniversary, one quarter from now."
>
> **Simran:** "Design system v6 is built on React 19: `ref` as a prop and `<Context>` as a provider. PulseBoard is on 18.3. The admin app is on 18.2."
>
> **The Drops and Checkout team's tech lead:** "Then let us use micro-frontends! Every team gets its own app and pipeline. Module Federation joins them while the app runs. Real independence."
>
> **Karan:** "Which problem does that solve that we cannot solve by *not building everything on every PR*?"
>
> **Meera (CTO):** "I once wrote an `App.tsx` with 1,800 lines. I know what happens to a design made for one team when a second team arrives. Seven is worse."
>
> **You:** "We have seven teams and a design that expects one. Conway's law wins this argument anyway. The only question is whether we design *for* it."

You write the plan on the whiteboard:

1. **One monorepo** with pnpm workspaces and a task graph, so a change rebuilds only what it affects.
2. **Lint rules enforce the boundaries.** We do not depend on people being polite.
3. **One React, one design system, one `formatPrice`.**
4. **Migrations run as a programme** (a planned series of steps) with measures. Never rewrite everything at once.
5. **Micro-frontends only where teams really need to work apart.** Today, that is only the Drop widget that creators add to their own sites.

> **Aha!** "We need micro-frontends" usually means "CI is slow and teams keep breaking each other". Those are problems of the build and of boundaries. You can fix them without the runtime costs.

## How it works in plain English

It starts with people, not with folders. The tools and the migrations come after that.

**Think of it like this:** repairing a busy road. You close one lane at a time, so people can still travel. A safe migration works the same way.

> [!IMPORTANT]
> A boundary rule only works if the build fails when someone breaks it.

### 1. Conway's law: your architecture copies your org chart

**In plain English:** the shape of software copies how teams talk to each other. Where two teams never talk, the code gets a weak join or a gap.

**Everyday example:** a big wedding run by three committees: food, decoration and music. Where two committees never meet, you find a stage that nobody lit. But committees end after the wedding. Teams and code keep changing each other for years.

In 1968, Melvin Conway saw that the design of a system tends to copy how people in the organisation communicate. Frontends feel this most, because every team ends up **on the same screen**. The Drop page has Discovery's player and follow button, Live and Chat's chat, and Drops and Checkout's buy button.

The book *Team Topologies* (Matthew Skelton and Manuel Pais) gives you the words:

| Team type | What it does | At PulseStream |
|---|---|---|
| **Stream-aligned** | Owns one part of the product from start to end | Live and Chat, Drops and Checkout, Discovery, PulseBoard Insights, PulseBoard Studio |
| **Platform** | Provides internal tools that teams use by themselves | Web Platform: monorepo, CI, build tools |
| **Enabling** | Teaches other teams, then steps back | Design System: accessibility, tokens, patterns |

```mermaid
flowchart LR
  subgraph S["Stream-aligned teams"]
    LC["Live and Chat<br/>Drop rooms, chat"]
    DC["Drops and Checkout<br/>cart, checkout, PayFlex"]
    DI["Discovery<br/>feed, search, profiles"]
    PI["PulseBoard Insights<br/>analytics, exports"]
    PS["PulseBoard Studio<br/>Drop creation, admin"]
  end
  WP["Web Platform<br/>monorepo, CI, tooling"]
  DS["Design System<br/>ui package, tokens, a11y"]
  WP -.->|"tooling as a service"| S
  DS -.->|"facilitating"| S
```

"So we need a new team chart?" asks Mohan.

"The chart alone changes nothing," says Karan. "Who reviews a change on the Drop page today? Everybody can. So nobody feels responsible."

The **inverse Conway manoeuvre** uses the law the other way round. First decide the design you want. Then give ownership to teams to match it. For a frontend, this means:

- teams own **folders**, recorded in `CODEOWNERS`;
- the joins between teams are **clear public APIs**, such as a package's entry file or a slice's `index.ts`;
- platform work is treated as **a product**, and the other six teams are its customers.

> **Aha!** The goal is **low cognitive load per team** (each team needs to keep only a little in mind). If a Discovery engineer must read checkout code to make a small search change, your boundaries are in the wrong place.

**A real example: who owns the Drop page.** Three teams put widgets on one screen. Before, each team edited the page file, and all three rollbacks started there. After, Drops and Checkout owns `pages/drop` in `CODEOWNERS` (a file that names the owner of each folder). It puts together the other teams' widgets through their `index.ts` files. Three teams share the screen, and one team owns the layout.

> **Limits:** Conway's law is a tendency, not a law of physics. The reverse method fails if you change the team chart but not who reviews whose code. It also fails if you reorganise faster than the code can change.

**Special cases:**

- **One team, two apps** (Studio owns Drop creation *and* admin): give them separate `CODEOWNERS` entries early, even while it is one team.
- **Short-term teams** leave folders with no owner. Give every folder to a permanent team on day one.

### 2. Monorepo, not monolith: pnpm workspaces

**In plain English:** many apps live in one Git repository. They share code without publishing it. This says nothing about how they are deployed.

**Everyday example:** a block of flats. There is one building (the repo) with many flats (apps), and each flat has its own front door (deploy). A monolith is one house with one door. But the flats share water pipes, so a bad change in a shared package floods everyone.

A **monorepo** is a decision about the *repository* (many projects, one Git repo). A **monolith** is a decision about *deployment* (everything ships as one unit). PulseStream's goal is **a monorepo with a few apps, and each app is a modular monolith inside** (one deploy, with clearly separated parts).

PulseStream Web is one Next.js app. Each team owns its slices, and lint rules enforce the boundaries.

A **workspace** is a monorepo where every folder with a `package.json` is a package. Other packages can depend on it by name. pnpm's workspaces give three things that matter in a large codebase:

1. **One lockfile** (the file that records exact versions). A security patch is one PR, not five.
2. **The `workspace:*` protocol.** `"@pulse/ui": "workspace:*"` means "use the copy in this repo". You do not need to publish it and raise versions first.
3. **Strict `node_modules`.** A package can import only what it lists. This ends **phantom dependencies** (code that works only because something else installed a library).

With **Catalogs** (pnpm 9.5+), you set a version once in `pnpm-workspace.yaml`, and packages write `"react": "catalog:"`. This keeps exactly one React. An app that is behind uses a named `legacy` catalog.

**A real example: the Markdown fix, again.** Before: nine days and five PRs. After: one PR updates the lockfile, the task graph tests every app that uses it, and it merges the same afternoon (illustrative). Strict `node_modules` also breaks the admin build on day one. The admin imported `lodash`, which worked only because `react-scripts` happened to install it. One line adds it to the list.

> **Limits:** a monorepo cannot hide folders from anyone who can clone it. For example, a freelancer who comes for one small page also gets the payout code. Without boundaries and a task graph, it is just the problems of five repos in one place.

**Special cases:**

- **One package, two copies.** pnpm makes a separate copy for each set of peer dependencies. So a package used with React 18 and with React 19 exists twice. This is fine across apps, but very bad inside one app. CI should fail if one app loads two Reacts.
- **`workspace:*` is replaced when you publish.** Check the published `package.json` before an outside team installs it.

```text
pulsestream-frontend/
+- apps/
|  +- web/            Next.js 16 App Router
|  +- board/          Vite SPA (PulseBoard)
|  +- admin/          CRA, being strangled into board
|  +- creators-site/  Pages Router, moving to App Router
|  `- drop-widget/    embeddable web component
+- packages/
|  +- ui/             @pulse/ui: design system, Drop.Timer
|  +- api-client/     data access: fetch, query keys, Zod
|  +- i18n/           messages, formatters: formatPrice once
|  +- analytics/      events, Application Insights wrapper
|  +- eslint-config/  shared lint presets
|  `- tsconfig/       shared compiler presets
+- pnpm-workspace.yaml
`- turbo.json
```

### 3. The task graph: Turborepo and Nx

**In plain English:** a task runner knows what depends on what. It remembers finished work and skips any task whose inputs have not changed.

**Everyday example:** a kitchen fridge where every box has a label with the recipe and the ingredients used. If the label is the same, you do not need to cook again. But if an ingredient is missing from the label, you serve yesterday's food, as the env var problem below shows.

Without a task runner, a monorepo still builds and tests everything every time. **Turborepo** and **Nx** fix this in three ways.

**1. They build a task graph.** `"dependsOn": ["^build"]` means "first build the packages I depend on". The runner puts tasks in the right order and runs unrelated tasks at the same time.

**2. They cache by content hash** (a short code made from the content). Before it runs a task, the runner makes a hash of everything that could change the result. If it has seen that hash before, it **replays** the saved output and does not run the task:

```text
hash(board#build) = hash(
  source files in apps/board,
  hash(ui#build), hash(api-client#build),  <- deps first
  lockfile entries for board's dependencies,
  declared env vars such as VITE_*,
  the task definition in turbo.json
)
cache hit  -> restore dist/ and logs in about a second
cache miss -> run vite build, store dist/ under the hash
```

**3. They run only what is affected:** the packages changed since `main`, plus the packages that depend on them. A change in `apps/creators-site` never runs PulseBoard's tests. A change in `packages/ui` runs everyone's tests.

```mermaid
flowchart TB
  subgraph PK["packages"]
    CFG["tsconfig and eslint-config"]
    I18N["i18n<br/>formatPrice, messages"]
    UI["ui<br/>Button, Drop.Timer, tokens"]
    DA["api-client<br/>typed fetch, query keys"]
  end
  subgraph AP["apps"]
    WEB["web<br/>Next.js 16"]
    BOARD["board<br/>Vite SPA"]
    ADMIN["admin<br/>migrating"]
  end
  CFG --> UI
  CFG --> DA
  I18N --> UI
  UI --> WEB
  UI --> BOARD
  DA --> WEB
  DA --> BOARD
  DA --> ADMIN
```

The **remote cache** shares task results between CI runs and laptops. When Rohan pulls `main`, PulseBoard's build is already cached from the merge at 08:50. Turborepo supports Vercel's hosted cache and servers that you host yourself.

Nx offers Nx Cloud and self-hosted options. These products change often, so **check each tool's docs** for remote caching, `--affected` flags and prices.

> **Try this yourself:** Run `pnpm turbo run build` twice. The second run gets everything from the cache. Change one file in a shared package. Only that package and the ones that depend on it rebuild. Now change an env var that the build reads but `turbo.json` does not list. Nothing rebuilds. The next box explains this bug.

> **Watch out!** A cache is only as correct as its list of inputs. Say a build reads `VITE_API_BASE_URL`, but the task does not list it. The hash then ignores it, and a staging build can be taken from the cache into production. List every env var that a task reads.

**A real example: Discovery's one-line text fix.**

- `--affected` sees only `apps/web`. PulseBoard, admin and the creators' site are skipped. `ui`, `api-client` and `i18n` come from the cache.
- But `apps/web` holds the slices of five teams, so all its tests still run.
- This brought CI down to about 20 minutes (illustrative).
- The rest of the gain came from running, on PRs, only the tests linked to changed files (Vitest's `--changed`). All tests run on merge.

> **Limits:** "affected" works per **package**, so a big app is cached fully or not at all. Also, a cache cannot speed up the first build after a change in `packages/ui`.

**Special cases:**

- **Hidden inputs** other than env vars: files outside the package, the date, the Git SHA. List them.
- **Cache poisoning** (someone puts bad output into the cache). A PR from a fork that can write to the remote cache could put its own output under a correct hash. PRs may only read. Only trusted branches may write.

> **Small challenge:** Use the graph above. Someone changes `formatPrice` in `packages/i18n`. Which tasks run?

<details><summary>Answer</summary>

`i18n` runs, then the packages that depend on it: `ui`, and through `ui`, `web` and `board`. `api-client`, the config packages and `admin` are skipped. If the admin shows prices, this is a warning sign. It should depend on `i18n`, or it has a seventh `formatPrice`.

</details>

### 4. Shared packages and folder structure

**In plain English:** shared code lives in one package with one owner. Inside an app, the folders show which business area the code serves and how general it is.

**Everyday example:** city planning. Water and power are underground for everyone, with homes and shops above. No shop runs a pipe into its neighbour's back room. But code moves more easily than houses. For example, a feature that three pages need moves down a layer.

**Shared internal packages** fix the six `formatPrice` functions and the four design-system versions. Each package has **one owner team**:

| Package | Owns | Owner |
|---|---|---|
| `@pulse/ui` | Components, tokens, the Drop timer, focus styles | Design System |
| `@pulse/api-client` (data access) | Typed fetch, functions that build query keys, Zod schemas shared with the BFF | Web Platform, with Amit's team reviewing |
| `@pulse/i18n` | Messages, ICU plurals, `formatPrice` | Design System |
| `@pulse/eslint-config`, `@pulse/tsconfig` | Lint and compiler presets | Web Platform |

These are **just-in-time packages**: `exports` points to TypeScript source, and each app's bundler compiles it (Next.js needs `transpilePackages`). Make **compiled packages** with their own `dist/` only if you publish outside the repo.

> **Legacy vs modern:** With many repos, sharing meant publishing `@pulse/ui` 4.4.1 to a private feed and opening four PRs to raise versions. That is how four versions reached production. With `workspace:*`, a `ui` change and every fix it needs go in **one PR** and are tested together.

**Inside an app**, CRA-time code was grouped **by file type** (`components/`, `hooks/`, `utils/`). This is fine with 20 files, but a mess with 2,000. **Feature-Sliced Design (FSD)** groups code by *layers* (how general it is) and *slices* (which business area it serves):

```mermaid
flowchart TB
  APP["app<br/>providers, router, global styles"]
  PAGES["pages<br/>one folder per route"]
  WIDGETS["widgets<br/>large self-contained blocks"]
  FEATURES["features<br/>user actions: follow, like, filter"]
  ENTITIES["entities<br/>business things: creator, drop, order"]
  SHARED["shared<br/>ui kit, api client, lib, config"]
  APP --> PAGES --> WIDGETS --> FEATURES --> ENTITIES --> SHARED
```

The rule: **a layer imports only from layers below it**. Slices in the same layer do not import each other (a widget or page above them combines them). Each slice's `index.ts` is its public API. Everything else is private:

```text
apps/board/src/features/date-range-filter/
+- ui/DateRangeFilter.tsx
+- model/useDateRange.ts
`- index.ts    <- the only file other slices may import
```

A simpler option is **folders by business area** (`src/domains/drops`, `src/shared`). It has the same public-entry rule without strict layers.

**A real example: where "Follow" lives.**

| Piece | Layer and slice |
|---|---|
| `Creator` type and avatar | `entities/creator` |
| Follow button and its mutation | `features/follow-creator` |
| Drop header: avatar, Follow, timer | `widgets/drop-header` |
| The Drop route | `pages/drop` |

When search results also need Follow, nothing moves. The search widget imports `features/follow-creator` through its `index.ts`.

> **Limits:** FSD helps when many teams work in one app. For two people it is just extra rules. Just-in-time packages need a bundler. A plain Node script cannot import their TypeScript without a build step.

**Special cases:**

- **Two features need each other.** Combine them in a widget, or move the shared part down to an entity.
- **"Feature or widget?"** One question settles it: is it a user action? Folders are easy to move.

### 5. Boundaries: public entry points and dependency rules

**In plain English:** a boundary is a rule about who may import what. It counts only when the build fails if someone breaks it.

**Everyday example:** the staff-only doors in a hotel. Guests use the front desk (`index.ts`). A card lock, not a polite sign, keeps them out of the kitchen. But an `eslint-disable` comment holds the door open, so an owner must review each one.

"But we have that rule already," says Rohan. "It's on the wiki."

"And how often did we break it last month?" asks Karan.

Nobody knows, and that is the answer. Folder rules are only suggestions until a tool enforces them:

1. **No deep imports into packages** (imports that reach into inner files). The `exports` field in `package.json` lists exactly what may be imported. Node, Vite, Next.js and TypeScript (with `moduleResolution: "Bundler"`) all refuse paths that are not listed.
2. **No deep imports into slices.** ESLint's built-in `no-restricted-imports` rule blocks patterns like `@/features/*/model/*`. A plugin such as `eslint-plugin-boundaries` can describe all the rules between layers.
3. **Dependencies point one way.** Apps depend on packages, never the other way. `ui` never depends on `api-client`. **Nx** has this built in, with project tags and its `enforce-module-boundaries` rule. With Turborepo, use ESLint or dependency-cruiser.

> **Watch out!** A public entry file does not mean a huge **barrel file** (one file that re-exports everything). An `index.ts` with `export *` from two hundred modules slows the dev server and tests. It can also stop tree-shaking (removing unused code). Export by name only what other slices need.

**A real example: the cart badge.** Discovery imports `@/features/checkout/model/cartStore` for a badge in the header, and lint fails. Drops and Checkout adds `useCartCount()` to its public API, with a review through `CODEOWNERS`. Two days later they change the store's shape, and search is not affected.

> **Limits:** import lint sees only fixed imports. An `import()` built from a string, state shared on `window`, or global CSS that styles another team's HTML needs review and tests instead.

**Special cases:**

- **`import type` from the inner files of another slice** still ties you to its shape. Block it with lint in the same way.
- **`exports` maps also block tests in other packages**, so keep each package's tests inside it.

### 6. Micro-frontends: what they buy and what they cost

**In plain English:** different teams release parts of one screen separately. The browser puts the parts together while the app runs.

**Everyday example:** a food court. Each stall has its own kitchen and hours (separate deploys), but trays, payment counters and seats are shared. Two payment counters for one meal is like two Reacts. Diners expect stalls to be different. Your users expect one product.

A **micro-frontend** design splits one app that users see into pieces. The pieces are **deployed separately** and **put together at runtime**. Usually a "shell" (the host app) loads "remotes" owned by different teams.

**What you get:** separate deploys (Drops and Checkout releases at 15:00 without waiting for a shared release). Each team chooses its own pace. One broken part may not break the rest. Old and new code can run on one page during a rewrite.

**What you pay:**

| Cost | What it looks like in production |
|---|---|
| **Duplicate React** | Two Reacts on one page give "Invalid hook call" errors, and contexts that silently do not connect |
| **Version skew** | The shell runs `@pulse/ui` 6.2 and a remote ships 6.0. So the same button looks different on the same screen |
| **Shared state** | Sign-in, cart, theme and flags must pass between bundles through a very small contract |
| **UX drift** | Teams that deploy alone slowly differ in spacing, text and loading style |
| **Performance and operations** | More JavaScript, manifests (lists of files), rollback for each remote and end-to-end tests across remotes |

**Ways to join the pieces**, from the most connected to the least connected:

| Option | How it composes | Good for |
|---|---|---|
| **Build-time packages** | The app imports team packages when it is built | Most teams: the modular monolith, with no separate deploys |
| **Module Federation** | A host loads remote modules at runtime and shares singletons (one copy for all) | Independent parts of one SPA. MF 2.0 is `@module-federation/enhanced`, with webpack, Rspack and Vite integrations (check module-federation.io) |
| **iframes** | Each piece is a separate document | Strong separation, but focus, resizing and accessibility get harder |
| **Web components** | A custom HTML element holds a React root | Adding to pages that you do not control |
| **Edge or server composition** | The server joins HTML pieces | Content pages with independent sections |
| **Next.js multi-zones** | Several Next.js apps serve paths of one domain | Splitting a big site by path. Moving between zones is a full page load (check the multi-zones guide) |

**The single-React rule.** Whatever you choose, **one page gets one copy of React and `react-dom`**. React's docs name a duplicate React as a cause of the invalid hook call error. Even without a crash, two copies mean two context systems.

In Module Federation, mark `react`, `react-dom` and every library that owns a context as `singleton: true` with a `requiredVersion`.

```mermaid
flowchart LR
  subgraph H["Host: Creator Console shell"]
    SHELL["Shell<br/>router, auth, layout"]
    SING["Shared singletons<br/>react, react-dom, ui"]
  end
  subgraph R["Remotes, deployed independently"]
    R1["Analytics remote"]
    R2["Moderation remote"]
  end
  MAN["Manifest on the CDN"]
  SHELL -->|"1 · read manifest"| MAN
  SHELL -->|"2 · load entry"| R1
  SHELL -->|"2 · load entry"| R2
  R1 -.->|"uses"| SING
  R2 -.->|"uses"| SING
```

> **Small challenge:** The shell and a remote share `react` and `react-dom` as singletons, so there is exactly one React on the page. But `useTheme()` inside the remote always returns the *default* theme, even though the shell wraps everything in `<ThemeProvider>`. What is wrong?

<details><summary>Answer</summary>

`@pulse/ui` is not shared, so the remote bundled its own copy. Each copy called `createContext` and made a different `ThemeContext` object. The shell provides its own object. The remote reads another object, which has no provider, so it gets the default. Every library that owns a context must also be a singleton.

</details>

**When NOT to use micro-frontends.** For most teams, including PulseStream, the right first step is **a modular monolith in a monorepo** with good deploy tools ([Chapter 16](#react-azure-deploy)). Join pieces at runtime only when all three are true:

1. The piece must deploy at a **different pace** from its host, for a *business* reason, not to make CI faster.
2. It is a **separate area of the screen** with a small contract (a few props and events).
3. A platform team will **own** the shell, the rules for shared dependencies and the end-to-end tests across remotes.

The Drop widget passes all three. It runs on *creators' own websites*. PulseStream does not control the React version there, or even whether React exists. So it ships as a web component with its own React. Creator Console fails the test. So it becomes one Vite app in the monorepo, with slices owned by teams.

**A real example: the test, with scores.**

| Question | Creator Console | Drop widget |
|---|---|---|
| Different pace, for a business reason? | No: the reason was slow CI | Yes: creators' sites |
| Small contract? | No: sign-in, navigation, filters | Yes: one `drop-id` |
| An owner for the shell? | Nobody named | Web Platform |

> **Limits:** separate deploys do not mean separate changes: a change to the contract still needs both sides. For example, if the widget renames an event, the page that listens to it must change too. Joining at runtime also turns build errors into production errors.

**Special cases:**

- **An old manifest** cached close to users keeps loading yesterday's remote. Give it a short cache time, and put versions on entry files.
- **A shared version outside `requiredVersion`** may warn and reuse the host's copy, or load a second copy. It depends on the configuration. Check the docs, and test every remote inside the real shell.

### 7. Migrations as a programme: the strangler fig

**In plain English:** move one route at a time to the new app. Prove that it works. Delete the old app when nothing uses it.

**Everyday example:** a strangler fig is a plant that grows around a tree until the tree is not needed. Martin Fowler used it as a picture for migrations:

- **Move one part** to the new system.
- Prove that it works, then move the next.
- Delete the old system when it serves nothing.

The **big-bang rewrite** (rewrite everything, then switch in one day) does the opposite. It freezes the old app while the business keeps moving, and it puts all the risk on one day.

But a fig has no plan. A migration needs a date to delete the old system, or "two systems for a while" becomes forever.

For the admin area, the strangler works by **sending each path at the edge** to one app or the other. Each moved route goes into PulseBoard itself. In this way, Creator Console becomes one Vite app:

```mermaid
flowchart LR
  U["Moderator<br/>browser"] --> FD["Azure Front Door"]
  FD -->|"/admin/moderation and /admin/payouts"| NEW["Static Web Apps<br/>PulseBoard, Vite and React 19"]
  FD -->|"all other /admin paths"| OLD["Static Web Apps<br/>old admin, CRA and React 18"]
  NEW --> API["App Service<br/>ASP.NET Core APIs"]
  OLD --> API
```

Both apps use the same domain, cookies and session. Moving from one to the other is just a full page load.

**A real example: moderation moves.** In week 2, Manoj adds one Front Door rule that sends `/admin/moderation/*` to PulseBoard. The URLs do not change. That afternoon, a bug appears in bulk actions. To roll back, he deletes the rule. It takes minutes, with no code change. The fix ships the next morning, and the rule comes back.

**The five rules of a migration programme:**

1. **Count first.** You cannot reduce a number that you never measured.
2. **Ratchet** (move only one way). From day one, lint blocks *new* uses of the old pattern, and the list of allowed old files can only get shorter.
3. **Automate the boring 80%** with codemods.
4. **Split by route or feature**, so each part ships and rolls back on its own.
5. **Publish a burn-down** (a chart of the work left), plus safety measures that must not get worse.

| Metric | Start | Target |
|---|---|---|
| Class components in the admin area | 184 | 1 (the error boundary) |
| Admin dev-server start from nothing / production build | 94 s / 11 min 20 s | under 5 s / under 1 min |
| Median PR CI time | 41 min | under 12 min |
| `@pulse/ui` versions in production / copies of `formatPrice` | 4 / 6 | 1 / 1 |
| Safety measures: JS error rate, INP at p75, checkout conversion (share of visitors who buy) | today's values | no worse |

> **Limits:** a strangler needs a dividing line that the router can see, usually a path. A page that mixes old and new widgets has none, so you replace it component by component. Data kept in memory is lost when you cross the line. For example, a moderator's half-written note is gone after the full page load.

**Special cases:**

- **Cookie paths.** A cookie set with `Path=/admin/moderation` is not visible to `/admin/payouts`. Agree on names and paths before the first part.
- **One routing list.** Keep the "paths that have moved" in one place, so the edge and both apps agree.

> **Small challenge:** The admin allow-list has 184 class files. Rohan's PR converts three and adds one new class in a new folder. What does CI do?

<details><summary>Answer</summary>

CI fails, because the new file is not on the allow-list. After he changes it to a function, the PR passes, and the new list drops to 209. Any PR can make the list shorter. No PR can add to it.

</details>

### 8. CRA to Vite, step by step

**In plain English:** CRA locked all the build tools inside one package. Moving to Vite means you take control of them again, mostly by renaming.

**Everyday example:** you replace a sealed all-in-one water heater with parts that a plumber can repair. But the old heater did jobs that nobody wrote down (env prefixes, SVG imports, a dev proxy). You find them only when they are missing.

**Create React App** hid webpack, Babel, Jest and ESLint behind `react-scripts`. This was nice in 2017, but a trap by year 4: you cannot upgrade one tool when all versions are fixed together. React's docs now recommend a framework, or a build tool such as **Vite**, Parcel or Rsbuild.

In development, Vite serves native ES modules (the browser's own `import`). It bundles with **Rolldown** (Vite 8+). The move is mostly routine work:

1. **Install** `vite`, `@vitejs/plugin-react`, `vitest` and `jsdom`, and remove `react-scripts`.
2. **Move `public/index.html` to the project root.** Delete every `%PUBLIC_URL%`, and add `<script type="module" src="/src/main.tsx">` to the body.
3. **Rename JSX files** from `.js` to `.jsx` or `.tsx`.
4. **Rename env vars.**
   - `process.env.REACT_APP_X` becomes `import.meta.env.VITE_X`.
   - `process.env.NODE_ENV === "production"` becomes `import.meta.env.PROD`.
   - `process.env.PUBLIC_URL` becomes `import.meta.env.BASE_URL`.
   - For a while, `envPrefix` can also accept `REACT_APP_`.
   - Both tools put these values into the code at build time. For runtime config, see [Chapter 16](#react-azure-deploy).
5. **Recreate aliases** with `resolve.alias`, or a tsconfig-paths plugin (newer Vite may support this directly; check the docs).
6. **Move the extra features:** `"proxy"` becomes `server.proxy`, `homepage` becomes `base`, and importing SVG files as components needs a plugin such as `vite-plugin-svgr`.
7. **Move Jest to Vitest.** Use `environment: "jsdom"` and `globals: true`. `jest.fn`, `jest.mock` and `jest.spyOn` become `vi.fn`, `vi.mock` and `vi.spyOn`, and `jest.requireActual` becomes `await vi.importActual()`. The setup file imports `@testing-library/jest-dom/vitest`.
8. **Update the scripts** to `vite`, `tsc -b && vite build`, `vite preview` and `vitest`. Then release behind the strangler, one route first.

> **Try this yourself:** First measure the job. `grep -rn "process.env.REACT_APP_" src | wc -l` counts the env names to change. `grep -rn "jest\." src | wc -l` counts the test changes. This is the start of your burn-down.

**A real example: day one** (illustrative counts).

- The searches find 37 env references and 412 `jest.` calls.
- `envPrefix` keeps `REACT_APP_` working, so renaming can wait.
- A search-and-replace changes `jest.` to `vi.`. Then 19 tests fail on Jest-only settings and fake-timer details.
- The start from nothing drops from 94 seconds to about 3.

> **Limits:** Vite's dev server sends files one by one, but production is bundled. So run `vite preview` in CI. Values are still put into the code at build time.

**Special cases:**

- **SVG imports change meaning:** CRA's `ReactComponent` export becomes a URL. Add the SVGR plugin, or logos appear as text.
- **CommonJS-only dependencies** (old module format) may need pre-bundling options or a replacement. Find them on day one with a production build.

### 9. Class components to hooks: the lifecycle map

**In plain English:** a class groups code by *when* it runs. Hooks group code by *what* it does.

**Everyday example:** a school timetable is arranged by time slot, but a textbook is arranged by subject. Hooks are the textbook: everything about "check the queue" is in one chapter.

A lesson is given only once, though. In development, Strict Mode runs each effect's setup, cleanup and setup again. So an effect that cannot run twice is a bug.

Class components still work in React 19, so nobody forces you to rewrite them. You move to hooks because:

- hooks **group code by topic**, not by moment in the component's life;
- closures (functions that remember values) remove many `this` bugs;
- new features (`use`, Actions, React Compiler memoisation) are made for functions.

The new way of thinking: a class asks "**when** should this run?". An effect asks "**what** am I keeping in step, and with which values?"

| Class API | Function component equivalent |
|---|---|
| `constructor`, `this.state` | `useState`, with an initialiser function for expensive values |
| Instance fields (`this.timer`) | `useRef`. Changing it doesn't re-render |
| `componentDidMount` + `componentDidUpdate` + `componentWillUnmount` | **One** `useEffect` with dependencies, plus its cleanup |
| `shouldComponentUpdate`, `PureComponent` | `memo`, or nothing after the React Compiler is on |
| `getDerivedStateFromProps`, `UNSAFE_componentWillReceiveProps` | Compute during render, or reset with a `key` ([Chapter 3](#react-state)) |
| `getSnapshotBeforeUpdate` | No hook. `useLayoutEffect` covers some cases |
| `componentDidCatch`, `getDerivedStateFromError` | **No hook.** Keep one class error boundary, or use `react-error-boundary` |
| `setState(updater, callback)` | Functional `setX(prev => …)`, with the callback's work in the handler |
| `static contextType`, legacy `contextTypes` | `use(MyContext)`. Legacy context is **removed** in 19 |
| `createRef`, string refs | `useRef`. String refs are **removed** in 19 |
| HOCs (`withRouter`, `connect`) | Hooks (`useNavigate`, `useSelector`, `useQuery`) |

> **Watch out!** Do not translate lifecycle methods one by one. A fetch on mount plus a fetch on update becomes **one** effect that depends on `creatorId`, or one `useQuery` ([Chapter 8](#react-server-state)). Effects keep things in step. They are not for running code "at certain moments" ([Chapter 5](#react-effects)).

**A real example: the wrong creator's queue.** A moderator clicks creator A, then B half a second later. A's request is slow.

| Time | Class | Hooks |
|---|---|---|
| 0.0 s | Request A starts | Request A starts |
| 0.5 s | Request B starts | New `key`: A is cancelled. B starts |
| 0.9 s | B's queue shows | B's queue shows |
| 3.0 s | A **overwrites** it under B's name | Nothing: A was cancelled |

> **Limits:** convert only the classes that you are changing anyway, or that block an upgrade. It is cheaper to leave a stable class that nobody changes. For example, a help page that is still correct can stay a class for years.

**Special cases:**

- **`setState` merges, but a hook setter replaces.** `setState({ items })` on object state would drop `error` with a hook. Use separate values, or one value with fixed shapes like the queue's.
- **The `setState` callback** has no hook version. Do that work in the event handler.

### 10. Pages Router to App Router, one route at a time

**In plain English:** both routers run side by side, so you move one page at a time.

**Everyday example:** a shop moves into the next building one department at a time. To walk between them, you must go outside, which is a full page load. But a route can live in only one building.

Discovery's small creator sign-up site (`apps/creators-site`) still uses the Next.js **Pages Router**. PulseStream Web left it behind in [Chapter 12](#react-server-components). Both routers can live in one app, so you move **route by route**:

| Pages Router | App Router |
|---|---|
| `_app.tsx`, `_document.tsx` | `app/layout.tsx`, which owns `<html>` and `<body>` |
| `getServerSideProps`, `getStaticProps` | An `async` Server Component that fetches directly, plus `"use cache"` where the data allows it |
| `getStaticPaths` | `generateStaticParams` |
| `next/head` | The Metadata API (`metadata`, `generateMetadata`) |
| `next/router` | `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`) |
| `pages/api/*` | Route Handlers (`route.ts`), or Server Actions for mutations |

"Let's start with the application form," says Rohan. "It's the most important page."

"That's why it comes last," says Vivek. "First the root layout. Then an easy page, like the FAQ. If something goes wrong there, no creator loses a form."

Such pages at the end of a path, with little shared state, are called **leaf pages**. A route lives in only one router at a time.

Moving between routers is a full page load, so move closely linked pages together. Put `"use client"` as low as you can, only on interactive parts.

**A real example** (route names illustrative):

1. The root layout with the providers from `_app.tsx`.
2. Then `/faq`.
3. Then `/`.
4. Last, `/apply` and `/apply/status` together, because the step-by-step form keeps state between them.

> **Limits:** the behaviour changes, not only the syntax. `getServerSideProps` ran on every request. What a Server Component caches depends on the settings of your Next.js version. Check this before you say a page is done.

**Special cases:**

- **The same path in `pages/` and `app/`** is a build error. Delete the old file in the same PR.
- **`next/navigation` has no `router.events`**, so you must rewrite analytics for page changes.

### 11. React 18 to 19: the upgrade path

**In plain English:** React 18.3 warns about every API that React 19 removes. So you fix the warnings, then upgrade.

**Everyday example:** warning lights in a car. Version 18.3 lights up every part that the next model removes. But some changes have no light, such as where render errors are reported.

React 19 removed APIs that had been deprecated for a long time. The React team published a **React 19 Upgrade Guide**. They also released React 18.3, which warns about exactly those APIs:

```mermaid
flowchart LR
  A["Inventory<br/>deps, legacy APIs"] --> B["React 18.3<br/>fix every warning"]
  B --> C["Codemods<br/>React 19 recipe and types"]
  C --> D["Bump react, react-dom<br/>and types"]
  D --> E["Tests, E2E,<br/>canary release"]
  E --> F["Adopt new APIs<br/>ref as prop, Actions"]
  F --> G["React Compiler<br/>lint, opt in, measure"]
```

The main removals are below. The upgrade guide has the full list. Codemod support may have changed since it was written.

| Removed or changed in 19 | Replace with | Codemod help |
|---|---|---|
| `ReactDOM.render`, `ReactDOM.hydrate` | `createRoot`, `hydrateRoot` from `react-dom/client` | Yes |
| `unmountComponentAtNode`, `findDOMNode` | `root.unmount()`, and refs | Partly |
| String refs | `useRef`, `createRef` or callback refs | Yes, in classes |
| Legacy context (`contextTypes`, `getChildContext`) | `createContext` and `use` | No |
| `propTypes` checks, and `defaultProps` on functions | TypeScript, and parameter defaults | Partly |
| `act` from `react-dom/test-utils` | `act` from `react` | Yes |
| `react-test-renderer` | Deprecated. Use React Testing Library | No |
| The old JSX transform | The new transform is **required** (`"jsx": "react-jsx"`) | Config |
| `forwardRef` | Still works, but `ref` is now a normal prop | Optional |

The types changed too. `useRef` needs an argument, ref callbacks cannot return a value by accident, and `JSX` moved to `React.JSX`. `types-react-codemod` has a React 19 preset for these.

Plan for one change in behaviour: render errors are **no longer thrown again** to `window.onerror`. Report them with the new root options `onUncaughtError` and `onCaughtError`. If not, your monitoring sees nothing after the upgrade.

> **Aha!** Ship two PRs: first "18.3 with zero warnings", then "19". If the second one breaks something, it is React 19 behaviour, not an old API that was left behind.

**A real example: the admin's list of work.**

- `ReactDOM.render` and the 14 string refs: codemods.
- The 9 `UNSAFE_componentWillReceiveProps`: a codemod renames them, and people rewrite them by hand.
- Legacy context: no codemod. It is changed by hand to `ApiContext`.

The hand work decides how long it takes.

> **Limits:** a dependency that says it needs `react@^18` blocks the upgrade until you update or replace it. List the dependencies first, with an owner for each blocker.

**Special cases:**

- **Types break before the app runs.** `useRef<T>()` with no argument fails `tsc` (the type checker). Run the types codemod in the same PR.
- **`act` moved** from `react-dom/test-utils` to `react`. The lint rule below blocks the old import.

> **Small challenge:** The morning after PulseBoard moves to React 19, browser errors in Application Insights drop by 90%. Should Suresh be happy?

<details><summary>Answer</summary>

No. React 19 stopped throwing render errors again to `window.onerror`, which is where the SDK listened. Connect `onUncaughtError` and `onCaughtError` (see `main.tsx` below) before you ship.

</details>

### 12. Adopting the React Compiler safely

**In plain English:** the compiler writes the `memo` and `useMemo` calls that you would write. It does this only where it can prove that the code follows React's rules.

**Everyday example:** a kitchen helper who prepares portions for every recipe written in the standard way. The helper silently skips a recipe that says "use whatever is in the next bowl". Only the lint rules tell you which recipes were skipped.

**React Compiler 1.0** (stable since October 2025) memoises (saves and reuses results) automatically at build time. The code must follow the **Rules of React**: render is pure, you do not change props or state directly, and hooks are never inside conditions.

1. **Lint first.** `eslint-plugin-react-hooks` v6 has the compiler-based rules in its `recommended` preset. The compiler skips any component that it cannot prove safe. Lint tells you which ones and why.
2. **Turn it on folder by folder.** Start with well-tested small UI parts. Use your build plugin's include filter, or annotation mode (`"use memo"` in a component) to start with a few chosen ones. Option names differ between plugin versions, so check react.dev's guide on step-by-step adoption.
3. **Measure** the same user actions before and after: the React DevTools Profiler, Chrome's Performance Tracks and INP from real users.
4. **Grow, then simplify.** Remove manual `useMemo`/`useCallback` only where profiling agrees. Keep any that keep an effect dependency stable.
5. **Keep a way out.** `"use no memo"` turns the compiler off for one component. Every use gets a ticket.

**A real example: phase 1.** Lint flags a revenue panel that sorts a prop array in place. Rohan changes it to `toSorted()`. With the compiler on, the panel's re-renders for each filter change fall from 14 to 3 (illustrative). Phase 2 waits for a week of stable error rates.

> **Limits:** the compiler removes wasted re-renders. Slow algorithms, waterfalls (requests one after another) and lists with 5,000 rows still need [Chapter 11](#react-performance).

**Special cases:**

- **A `useMemo` that keeps an effect dependency stable** may still be needed. Remove manual memoisation only where profiling agrees.
- **Third-party hooks that break the rules** stop the compiler on the components that call them. Lint names them.

> **Legacy vs modern:** Performance reviews used to be arguments about a missing `useCallback`. Now the question is "does this follow the Rules of React?". This is much easier to check with lint and to teach.

## Trade-offs and anti-patterns

Nothing in these tables is free. For each choice, ask who pays: the developer, the team or the user.

### Monorepo with a task graph

"Everything in one repository," says Mohan. "Isn't that the old monolith again?"

"One building, many front doors," says Manoj. "The sign-up site still releases on its own day. But there is only one `formatPrice` for everybody."
| | |
|---|---|
| **Why** | One true copy of shared code, one change across packages in one step, one lockfile and CI that runs only what changed |
| **When to use** | Several apps share UI, types or data access, and teams drift apart or break each other |
| **When NOT to use** | Unrelated products with no shared code, or a security need for separate access to each repo |
| **Pros** | No version differences inside the repo, big code changes go in one PR, and a remote cache speeds up CI and laptops |
| **Cons** | Tools that you must look after, slower Git when the repo is very large, and a bad shared change affects everyone |

### Turborepo vs Nx

"Which one is better?" asks Rohan.

"What do you want to look after?" asks Karan. "Turborepo is one small file, and we bring our own lint rules. Nx brings the rules with it, and more to set up."
| | Turborepo | Nx |
|---|---|---|
| Model | A fast task runner for your workspaces | Task runner plus a map of projects, code generators and plugins |
| Setup | Small: one `turbo.json` | Larger, with more built in |
| Boundaries | ESLint or dependency-cruiser (newer versions have experimental checks) | Built in: tags plus `enforce-module-boundaries` |
| Pick it when | You want very little configuration | You want the design rules enforced by the tool itself |

> **Legacy vs modern:** Angular's `ng update` schematics are codemods built into its CLI (see [the Angular track](#ng-story)). React teams build the same thing from pnpm, a task runner, ESLint and codemods.

### Folder structures

| Structure | Pros | Cons | Use when |
|---|---|---|---|
| By file type | Obvious | Everything imports everything | Prototypes |
| Domain-based | Simple, groups by business area | Domains drift into each other without layers | One or two teams |
| Feature-Sliced Design | Clear layers and public APIs, easy to check with lint | Takes time to learn, and debates about "feature or widget?" | Many teams in one app |

### Micro-frontends

The cost table and the three-question test in section 6 are the trade-off analysis. In one line:

- **Pros:** separate releases and separation.
- **Cons:** duplicate dependencies, version skew, state shared across bundles and an uneven user experience.
- **Do not use them** to fix slow CI.

### Migration strategies

"We have one quarter," says Rajesh. "Why not build it new and switch on one day?"

"Because until that day, nobody sees anything," says Meera. "And on that day, everybody sees every mistake at once."
| Strategy | Pros | Cons |
|---|---|---|
| Big-bang rewrite | One clean codebase at the end | No new features meanwhile, the target keeps moving, all risk on one day, often given up |
| **Strangler, by route** | Each part ships and can be rolled back, and value arrives early | Two systems for a while, joined at route borders |
| In place, with codemods and a ratchet | No second app. Very good for API changes such as React 18 to 19 | Needs good tests, plus many small manual cases |

**Common mistakes:**

- **Choosing micro-frontends to fix CI.** Fix the task graph and the cache first.
- **Undeclared env vars** in cached tasks, and **two copies of React** on a page.
- **Migrating without a ratchet.** The count goes down on Monday and up again on Thursday.
- **One codemod PR for the whole repo** that nobody can review. Run codemods package by package, with tests in between.
- **Rewriting stable class components** that nobody changes. Move only what you change, or what blocks an upgrade.

> **How to choose:**
>
> - Start with a **modular monolith in a monorepo**.
> - Add **lint boundaries on day one**.
> - Add a **task graph with a remote cache** as soon as CI is painful.
> - Use **runtime micro-frontends only** for areas that must deploy on their own *and* talk to the rest through a very small contract.
> - Run every migration as a **strangler with a ratchet and a burn-down**.

> **Small challenge:** An outside agency will build a campaign site for Priya's anniversary Drop, using `@pulse/ui` and `formatPrice`. The lawyers say the agency must not see PulseStream's source code. Monorepo or not?

<details><summary>Answer</summary>

Not a monorepo: it cannot hide folders from anyone who clones it. Publish compiled `@pulse/ui` and `@pulse/i18n` to the private feed, and let the agency use its own repo. Accept some version difference for one short-lived site.

</details>

## The production code

Here is the plan from the whiteboard as files: one repository, rules that a tool checks, and small steps.

> [!CAUTION]
> List every input of a cached task, including environment values. If you miss one, the cache can return the wrong build.

### The monorepo skeleton

**`pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"

# One version of everything that must never be duplicated (pnpm catalogs, 9.5+).
catalog:
  react: ^19.3.1
  react-dom: ^19.3.1
  "@types/react": ^19.2.0
  "@types/react-dom": ^19.2.0
  "@tanstack/react-query": ^5.0.0
  zod: ^4.6.0
  vite: ^8.0.0
  vitest: ^5.0.0

# A named catalog for the app that hasn't finished its React 19 upgrade.
catalogs:
  legacy:
    react: ^18.3.1
    react-dom: ^18.3.1
```

**`turbo.json`**

```json
{
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["$TURBO_DEFAULT$", ".env.production"],
      "outputs": ["dist/**", "build/**", ".next/**", "!.next/cache/**"],
      "env": ["VITE_*", "NEXT_PUBLIC_*", "REACT_APP_*"]
    },
    "typecheck": { "dependsOn": ["^typecheck"] },
    "lint": {},
    "test": { "outputs": ["coverage/**"] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

CI runs `turbo run lint typecheck test build --affected`. Older Turborepo versions use `--filter="...[origin/main]"` (changed packages plus the ones that depend on them). Fix the pnpm version with the `packageManager` field.

**`packages/ui/package.json`** (a just-in-time package with one public entry file)

```json
{
  "name": "@pulse/ui",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./styles.css": "./src/styles.css"
  },
  "scripts": { "lint": "eslint .", "typecheck": "tsc --noEmit", "test": "vitest run" },
  "peerDependencies": { "react": "^19.0.0", "react-dom": "^19.0.0" },
  "devDependencies": {
    "@pulse/tsconfig": "workspace:*",
    "react": "catalog:",
    "react-dom": "catalog:",
    "vitest": "catalog:"
  }
}
```

`peerDependencies` writes down the single-React rule: "use the app's React, do not bring your own". Until the admin area is upgraded, it keeps the last `@pulse/ui` that works with React 18, from the private feed.

**`packages/tsconfig/react.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  }
}
```

`"jsx": "react-jsx"` is the new JSX transform, which React 19 requires. `moduleResolution: "Bundler"` makes TypeScript follow `exports` maps, so deep imports fail at compile time.

### Boundaries as lint rules

**`apps/board/eslint.config.js`**

```js
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import boundaries from "eslint-plugin-boundaries";

export default defineConfig([
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended, // includes the React Compiler rules (v6+)

  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      // Public entry points only.
      "no-restricted-imports": ["error", {
        paths: [
          { name: "prop-types", message: "Use TypeScript types. React 19 ignores propTypes." },
          { name: "react-dom/test-utils", message: "Import act from 'react'." },
        ],
        patterns: [
          { group: ["@pulse/*/src/*"], message: "Import from the package entry point, e.g. '@pulse/ui'." },
          { group: ["@/features/*/*", "@/entities/*/*", "@/widgets/*/*"],
            message: "Import a slice through its index.ts." },
        ],
      }],
      // The ratchet: no NEW class components.
      "no-restricted-syntax": ["error", {
        selector:
          "ClassDeclaration[superClass.name=/^(Pure)?Component$/], " +
          "ClassDeclaration[superClass.property.name=/^(Pure)?Component$/]",
        message: "Write a function component. The only allowed class is shared/ui/ErrorBoundary.tsx.",
      }],
    },
  },
  { files: ["src/shared/ui/ErrorBoundary.tsx"], rules: { "no-restricted-syntax": "off" } },

  // Layers import downwards only.
  // Shape only: check the eslint-plugin-boundaries docs for your version's rule names.
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": [
        { type: "app", pattern: "src/app" },
        { type: "pages", pattern: "src/pages/*" },
        { type: "widgets", pattern: "src/widgets/*" },
        { type: "features", pattern: "src/features/*" },
        { type: "entities", pattern: "src/entities/*" },
        { type: "shared", pattern: "src/shared" },
      ],
    },
    rules: {
      "boundaries/element-types": ["error", {
        default: "disallow",
        rules: [
          { from: "app", allow: ["pages", "widgets", "features", "entities", "shared"] },
          { from: "pages", allow: ["widgets", "features", "entities", "shared"] },
          { from: "widgets", allow: ["features", "entities", "shared"] },
          { from: "features", allow: ["entities", "shared"] },
          { from: "entities", allow: ["shared"] },
          { from: "shared", allow: ["shared"] },
        ],
      }],
    },
  },
]);
```

In the admin area, the ratchet uses a generated list of the 184 old class files. CI only lets this list get shorter.

### Micro-frontends: the two shapes PulseStream considered

**An outline of Module Federation** (the Drops and Checkout lead's idea). Shape only: the option names follow Module Federation 2.0's `@module-federation/enhanced`, so check module-federation.io for your bundler.

**`apps/analytics-remote/rspack.config.ts`**

```ts
import { defineConfig } from "@rspack/cli";
import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";

export default defineConfig({
  entry: "./src/main.tsx",
  plugins: [
    new ModuleFederationPlugin({
      name: "analytics",
      filename: "remoteEntry.js",
      exposes: { "./RevenuePanel": "./src/widgets/revenue-panel/index.ts" },
      shared: {
        // The single-React rule, enforced at runtime.
        react: { singleton: true, requiredVersion: "^19.3.0" },
        "react-dom": { singleton: true, requiredVersion: "^19.3.0" },
        // Anything that owns a context must be a singleton too.
        "@pulse/ui": { singleton: true, requiredVersion: "^6.0.0" },
        "@tanstack/react-query": { singleton: true, requiredVersion: "^5.0.0" },
      },
    }),
  ],
});
```

The shell loads it with `lazy(() => import("analytics/RevenuePanel").then((m) => ({ default: m.RevenuePanel })))`. This turns the named export into the default that `lazy` needs. It sits inside an error boundary and `<Suspense>`, so a broken remote does not break the whole page.

PulseStream did not ship that. What it *did* ship is the Drop widget that others can add to their sites. It includes its own React and keeps itself separate in a shadow root (a private part of the page). It does this because it runs on pages that PulseStream does not control.

**`apps/drop-widget/src/register.tsx`**

```tsx
import { createRoot, type Root } from "react-dom/client";
import { DropWidget } from "./DropWidget";
import styles from "./widget.css?inline";

// A custom element (not a React class component) that hosts a React root.
class PulseDropElement extends HTMLElement {
  static observedAttributes = ["drop-id"];
  private root: Root | null = null;

  connectedCallback() {
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    if (!shadow.querySelector("style")) {
      const style = document.createElement("style");
      style.textContent = styles;
      shadow.append(style);
    }
    // Render into a child element: React clears a root's existing content, which would drop the style.
    let mount = shadow.querySelector<HTMLDivElement>("div[data-pulse-root]");
    if (!mount) {
      mount = document.createElement("div");
      mount.dataset.pulseRoot = "";
      shadow.append(mount);
    }
    this.root ??= createRoot(mount);
    this.render();
  }

  attributeChangedCallback() {
    this.render();
  }

  disconnectedCallback() {
    this.root?.unmount();
    this.root = null;
  }

  private render() {
    const dropId = this.getAttribute("drop-id");
    if (!this.root || !dropId) return;
    this.root.render(<DropWidget dropId={dropId} />);
  }
}

if (!customElements.get("pulse-drop")) {
  customElements.define("pulse-drop", PulseDropElement);
}
```

A creator's site adds one script tag and a `<pulse-drop drop-id="drop_8f2c">` element.

### CRA to Vite

**`apps/admin/vite.config.ts`**

```ts
/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/admin/", // was "homepage" in package.json under CRA
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  envPrefix: ["VITE_", "REACT_APP_"], // temporary bridge; remove after the rename
  server: {
    port: 3000, // keep CRA's port so OAuth redirect URIs keep working
    proxy: { "/api": { target: "https://localhost:7043", changeOrigin: true, secure: false } },
  },
  build: { outDir: "build", sourcemap: true }, // the pipeline still expects CRA's folder name
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/setupTests.ts"], // contains: import "@testing-library/jest-dom/vitest";
  },
});
```

**`apps/admin/src/vite-env.d.ts`** and **`apps/admin/src/shared/config/env.ts`**

```ts
// vite-env.d.ts
/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_BUILD_SHA: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// env.ts — before (CRA): process.env.REACT_APP_API_BASE_URL, process.env.NODE_ENV === "production"
export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
export const isProd = import.meta.env.PROD;
export const buildSha = import.meta.env.VITE_BUILD_SHA;
```

### Class to hooks: the moderation queue

**Before: `apps/admin/src/moderation/ModerationQueue.jsx`** (CRA, React 18)

```tsx
export class ModerationQueue extends React.Component {
  static contextTypes = { api: PropTypes.object }; // legacy context: removed in 19
  static defaultProps = { pageSize: 25 };
  state = { items: [], error: null };

  componentDidMount() {
    this.load();
    this.timer = setInterval(() => this.load(), 15000);
    this.refs.filter.focus(); // string ref: removed in 19
  }
  componentDidUpdate(prevProps) {
    if (prevProps.creatorId !== this.props.creatorId) this.load();
  }
  componentWillUnmount() {
    clearInterval(this.timer);
  }
  load() {
    this.context.api
      .get(`/moderation?creator=${this.props.creatorId}&size=${this.props.pageSize}`)
      .then((items) => this.setState({ items })) // races, and can fire after unmount
      .catch((error) => this.setState({ error }));
  }
  render() { /* <input ref="filter" /> and the list */ }
}
```

Hidden bugs: a slow response for the *previous* creator can replace the current one. Also, `setState` can run after the component is removed.

**After: `apps/admin/src/shared/api/ApiContext.ts`**

```ts
import { createContext, use } from "react";

export type ApiClient = {
  get<T>(path: string, init?: { signal?: AbortSignal }): Promise<T>;
};

export const ApiContext = createContext<ApiClient | null>(null);

// Replaces legacy context. The app root renders <ApiContext value={client}>.
export function useApi(): ApiClient {
  const api = use(ApiContext);
  if (!api) throw new Error("useApi must be used inside an ApiContext provider");
  return api;
}
```

**After: `apps/admin/src/features/moderation-queue/ui/ModerationQueue.tsx`** (React 19)

```tsx
import { useEffect, useRef, useState } from "react";
import { useApi } from "@/shared/api/ApiContext";

type ModerationItem = { id: string; author: string; text: string; reportCount: number };

type QueueState =
  | { status: "loading"; items: ModerationItem[] }
  | { status: "ready"; items: ModerationItem[] }
  | { status: "error"; items: ModerationItem[]; message: string };

type ModerationQueueProps = { creatorId: string; pageSize?: number };

// The parent renders <ModerationQueue key={creatorId} ... /> so switching creator starts fresh.
export function ModerationQueue({ creatorId, pageSize = 25 }: ModerationQueueProps) {
  const api = useApi();
  const filterRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<QueueState>({ status: "loading", items: [] });

  useEffect(() => {
    filterRef.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const path = `/moderation?creator=${encodeURIComponent(creatorId)}&size=${pageSize}`;

    async function load() {
      try {
        const items = await api.get<ModerationItem[]>(path, { signal: controller.signal });
        setState({ status: "ready", items });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          status: "error",
          items: prev.items,
          message: error instanceof Error ? error.message : "Could not load the queue",
        }));
      }
    }

    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [api, creatorId, pageSize]);

  return (
    <section aria-busy={state.status === "loading"}>
      <input ref={filterRef} aria-label="Filter comments" placeholder="Filter comments" />
      {state.status === "error" && <p role="alert">{state.message}</p>}
      <ul>
        {state.items.map((item) => (
          <li key={item.id}>
            <strong>{item.author}</strong>: {item.text} ({item.reportCount} reports)
          </li>
        ))}
      </ul>
    </section>
  );
}
```

Three lifecycle methods became **one effect**: "check this creator's queue again and again". Parameter defaults replace `defaultProps`, and `useApi()` replaces legacy context. With PulseBoard's TanStack Query setup, the effect later becomes a `useQuery` with `refetchInterval: 15_000`.

Where each part of the class went:

```mermaid
flowchart LR
  subgraph BEFORE["Class: grouped by moment"]
    m["componentDidMount<br/>load, start the timer, focus the string ref"]
    u["componentDidUpdate<br/>load again if creatorId changed"]
    w["componentWillUnmount<br/>clear the timer"]
    lc["contextTypes<br/>legacy context for the api"]
  end
  subgraph AFTER["Function: grouped by concern"]
    e["useEffect on api, creatorId and pageSize<br/>load, poll, and a cleanup that aborts and clears"]
    f["useEffect once<br/>focus through useRef"]
    ua["useApi<br/>reads ApiContext with use"]
  end
  m --> e
  m --> f
  u --> e
  w --> e
  lc --> ua
```

**The one class that stays: `apps/admin/src/shared/ui/ErrorBoundary.tsx`**

```tsx
import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
  fallback: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
};

type ErrorBoundaryState = { error: Error | null };

// No hook can catch render errors (react-error-boundary wraps this same idea).
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, this.reset);
    return this.props.children;
  }
}
```

### React 18 to 19: the diffs

**The upgrade commands** (codemod names as published in the React 19 upgrade guide; check the guide for the current recipe)

```bash
# 1. Land on 18.3 first and fix every new deprecation warning.
pnpm --filter @pulse/board add react@18.3.1 react-dom@18.3.1

# 2. Run the React 19 codemod recipe and the TypeScript types preset, one app at a time.
cd apps/board
npx codemod@latest react/19/migration-recipe
npx types-react-codemod@latest preset-19 ./src

# 3. Switch to the catalog versions ("react": "catalog:", same for react-dom and @types/*),
#    then run everything for this app.
pnpm install
pnpm turbo run lint typecheck test build --filter=@pulse/board
```

For code with many classes, the `react-codemod` collection has scripts such as `rename-unsafe-lifecycles` (check its README for the current names).

**`apps/admin/src/main.tsx`**

```tsx
// Before (removed in React 19):
// import ReactDOM from "react-dom";
// ReactDOM.render(<App />, document.getElementById("root"));

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { trackError } from "@pulse/analytics";
import { App } from "./app/App";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

createRoot(container, {
  // React 19 no longer re-throws render errors to window.onerror. Report them here.
  onUncaughtError: (error, info) => trackError(error, { componentStack: info.componentStack, handled: false }),
  onCaughtError: (error, info) => trackError(error, { componentStack: info.componentStack, handled: true }),
}).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

**`packages/ui/src/text-field/TextField.tsx`** (`forwardRef` and `defaultProps` become ref-as-prop and parameter defaults)

```tsx
// Before:
// export const TextField = forwardRef<HTMLInputElement, TextFieldProps>((props, ref) => ...);
// TextField.defaultProps = { size: "md" };

import { useId, type ComponentPropsWithRef } from "react";

// Omit the native numeric "size" attribute so the design-system size can replace it.
type TextFieldProps = Omit<ComponentPropsWithRef<"input">, "size"> & {
  label: string;
  size?: "sm" | "md" | "lg";
};

export function TextField({ label, size = "md", ref, id, ...inputProps }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={`tf tf-${size}`}>
      <label htmlFor={inputId}>{label}</label>
      <input ref={ref} id={inputId} {...inputProps} />
    </div>
  );
}
```

The types codemod does the small changes: `useRef<HTMLButtonElement>()` gets a `null` argument, ref callbacks that returned a value get a block body, and tests import `act` from `react`.

### React Compiler rollout

**`apps/board/vite.config.ts`** (shape only. Vite 8 with `@vitejs/plugin-react` v6 no longer uses Babel, so the compiler runs through its preset with `@rolldown/plugin-babel`. Check the plugin-react README for exact option names.)

```ts
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

export default defineConfig({
  plugins: [
    react(),
    babel({
      // Phase 1: two directories. Widen the filter as each phase passes its metrics.
      include: ["src/features/date-range-filter/**", "src/widgets/revenue-panel/**"],
      presets: [reactCompilerPreset()],
    }),
  ],
});
```

In Next.js 16, `reactCompiler: true` in `next.config.ts` turns it on everywhere (it is stable). To start with a few chosen components, an annotation-mode setting compiles only components that begin with `"use memo"`. Check the Next.js docs for the exact option shape.

### Production guardrails

Test the guardrails, too. For example, Swati adds a second React version to a test branch and waits for CI to say no. A check that has never said no is only a hope.
- [ ] One lockfile and one catalog React. CI fails if one app gets two React versions.
- [ ] Every shared package has an `exports` map, React as a peer dependency and one owner in `CODEOWNERS`.
- [ ] Lint enforces public entry points, the direction of layers and no new classes, with an allow-list that only gets shorter.
- [ ] Every env var that a task reads is a listed input. Pull requests from forks cannot write to the remote cache.
- [ ] Micro-frontends only with a named shell owner, one copy of React and of context libraries, and end-to-end tests across remotes.
- [ ] Every migration has a list of work, a burn-down, safety measures and a rollback for each part.
- [ ] React 18.3 with zero warnings before 19, and `onUncaughtError`/`onCaughtError` connected to monitoring.
- [ ] The React Compiler is rolled out lint first, then folder by folder, with profiles before and after.

## War stories

A line that is missing, a cache that is too helpful, and a new app that never opens. Two of them also have a happy version at PulseStream.

> **Production war story:** *The two Reacts.* (A well-known public pattern.) A team removes `react` from its federated remote's `shared` config to stop a build error. In production, hooks throw "Invalid hook call", and the shell's theme never reaches the remote. Fix: one copy of React and of context libraries, and a CI step that loads each remote inside the real shell.

> **Production war story:** *The cache that sent staging to production.* In the second week on Turborepo, PulseBoard's production deploy calls the **staging** API. `VITE_API_BASE_URL` was not a listed input. So production got a cache hit on the hash of the staging build. Manoj listed `VITE_*` and `NEXT_PUBLIC_*` in `turbo.json`, added a check after the build for the expected API address, and moved the real config to runtime ([Chapter 16](#react-azure-deploy)).

How the cache served the wrong build, step by step:

```mermaid
sequenceDiagram
  participant S as Staging deploy
  participant T as Turborepo
  participant C as Remote cache
  participant P as Production deploy
  S->>T: build board with the staging API URL
  T->>T: hash sources, dependencies and declared env vars only
  T->>C: store dist under that hash
  P->>T: build board with the production API URL
  T->>T: the URL isn't a declared input, so the hash is the same
  T->>C: look up the hash
  C-->>T: cache hit
  T-->>P: the staging dist, replayed
  Note over P: production now calls the staging API
```

> **Production war story:** *The rewrite that was never released.* (A well-known public pattern, famously discussed in Joel Spolsky's "Things You Should Never Do".) A team stops work on a working app to rewrite it. Eighteen months later, the new app still lacks features that the old one got in that time. PulseStream's admin did the opposite. Moderation moved behind a Front Door route in week 2, and payouts in week 4. Rohan, now in his third year, ran the codemods and reviewed every manual change. The CRA app was deleted in week 12.

The admin strangler, week by week:

```mermaid
timeline
  title Strangling the CRA admin app
  Week 2 : Moderation moves behind a Front Door route into PulseBoard
  Week 4 : Payouts follow
  Week 12 : The CRA app is deleted
```

## Interview corner

"It depends" is only half an answer. "It depends on whether the team needs its own release day" is a whole one. In lead and architect interviews, always say the trade-off.

**Q: A team wants micro-frontends. How do you decide?**
A: Ask which problem they want to solve. Slow CI and teams that break each other are monorepo problems (task graph, remote cache, boundaries, `CODEOWNERS`). Joining at runtime is only for a separate area of the screen with its own release pace and a very small contract, and always with one React. More in [Tier 3](#react-interview-tier3).

**Q: How do you stop teams importing each other's internals?**
A: Use `exports` maps on packages and one `index.ts` for each slice. Enforce them with lint rules or Nx tags, and name an owner in `CODEOWNERS` for every public API.

**Q: Walk me through upgrading a large app from React 18 to 19.**
A:

1. List the work.
2. Move to 18.3 with zero warnings.
3. Run codemods package by package.
4. Upgrade, then run tests, end-to-end tests and a canary release.
5. Connect `onUncaughtError`.
6. Only then use new APIs and roll out the compiler.

Practise it in [the practical bank](#react-interview-practical).

**Q: Which class components can't you convert to hooks?**
A: Error boundaries. No hook replaces `getDerivedStateFromError` or `componentDidCatch`. Keep one class, or use `react-error-boundary`.

## Check your understanding

1. Monorepo versus monolith: what's the difference?

<details><summary>Answer</summary>

One is a decision about the repository, the other about deployment. PulseStream has one repo with several apps that are deployed separately.

</details>

2. A build reads `VITE_FEATURE_X`, which is not listed in `turbo.json`. Only that variable changes. What happens?

<details><summary>Answer</summary>

The hash is the same, so the cache is hit. The old output with the old value is used again.

</details>

3. Why must `@pulse/ui` be a singleton in Module Federation when React already is?

<details><summary>Answer</summary>

It owns contexts. Two copies make two context objects, so the shell's provider never reaches the remote.

</details>

4. Which class API has no hook equivalent?

<details><summary>Answer</summary>

Error boundaries. Keep one class, or use `react-error-boundary`.

</details>

5. Teams want micro-frontends because CI takes 41 minutes. What do you offer?

<details><summary>Answer</summary>

A task graph with caching that runs only what is affected, plus lint boundaries and `CODEOWNERS`.

</details>

6. Why 18.3 before 19?

<details><summary>Answer</summary>

It warns about everything that 19 removes. So anything that breaks in the second PR is really React 19 behaviour.

</details>

## Key takeaways

1. **Conway's law always wins.** Design who owns what and where the code boundaries are together.
2. **A monorepo is not a monolith.** A few apps in one repo, each a modular monolith inside, is the right default.
3. **The task graph is the real CI fix**: caching by content hash, running only what is affected and a remote cache. List every input.
4. **Tools must enforce boundaries**: `exports` maps, public `index.ts` files, lint rules for layers and a ratchet.
5. **Micro-frontends help the organisation, but cost you at runtime.** Use them for really independent areas, with one React.
6. **Migrate like a strangler fig**: count the work, ratchet, codemods, parts behind routes, and a public burn-down.
7. **React 18 to 19 takes two steps**: 18.3 with zero warnings, then 19 with codemods and the new error-reporting hooks. For the compiler: lint first, turn it on step by step, and measure.

## Next steps

- [Interview bank · Tier 3, principal and architect](#react-interview-tier3)
- [Chapter 16 · Deploying React and Next.js to Azure](#react-azure-deploy)

## Sources

- react.dev blog, "React 19 Upgrade Guide": https://react.dev/blog/2024/04/25/react-19-upgrade-guide
- react.dev blog, "React v19": https://react.dev/blog/2024/12/05/react-19
- react.dev blog, "Sunsetting Create React App": https://react.dev/blog/2025/02/14/sunsetting-create-react-app
- react.dev blog, "React Compiler v1.0": https://react.dev/blog/2025/10/07/react-compiler-1
- react.dev, "React Compiler" (introduction and incremental adoption): https://react.dev/learn/react-compiler
- react.dev, "Component" reference (class components and error boundaries): https://react.dev/reference/react/Component
- react.dev, "Invalid Hook Call Warning": https://react.dev/warnings/invalid-hook-call-warning
- react.dev, "Rules of React": https://react.dev/reference/rules
- Vite guide, "Getting Started" and "Env Variables and Modes": https://vite.dev/guide/ and https://vite.dev/guide/env-and-mode
- Vitest, "Migrating from Jest": https://vitest.dev/guide/migration
- pnpm, "Workspace" and "Catalogs": https://pnpm.io/workspaces and https://pnpm.io/catalogs
- Turborepo documentation: https://turborepo.com/docs
- Nx documentation: https://nx.dev
- Module Federation documentation: https://module-federation.io
- Next.js docs, "Migrating from Pages to the App Router" and "Multi-zones": https://nextjs.org/docs
- Feature-Sliced Design: https://feature-sliced.design
- eslint-plugin-boundaries: https://github.com/javierbrea/eslint-plugin-boundaries
- ESLint, `no-restricted-imports`: https://eslint.org/docs/latest/rules/no-restricted-imports
- Node.js, package `exports`: https://nodejs.org/api/packages.html
- Melvin E. Conway, "How Do Committees Invent?", *Datamation* (1968).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Martin Fowler, "Strangler Fig Application": https://martinfowler.com/bliki/StranglerFigApplication.html
- Cam Jackson, "Micro Frontends", martinfowler.com (2019): https://martinfowler.com/articles/micro-frontends.html
- Joel Spolsky, "Things You Should Never Do, Part I", Joel on Software (2000).
