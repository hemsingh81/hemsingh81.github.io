---
title: Chapter 17 · Architecture at scale and migrations
track: React
date: 2026-12-01
summary: Seven frontend teams, an app frozen on Create React App and a React 19 upgrade to plan. Covers Conway's law, pnpm workspaces with Turborepo or Nx, feature-sliced boundaries, micro-frontends and when not to use them, and running CRA to Vite, classes to hooks, Pages to App Router, React 18 to 19 and React Compiler migrations as a programme instead of a big bang.
---

## In short

By year 4, PulseStream's hardest frontend problem isn't React. It's **people**: seven teams, five repos, four live versions of the design system and PulseBoard's admin area frozen on Create React App. You'll shape a codebase many teams can share: a **monorepo** with enforced **boundaries** and a **task graph** that rebuilds only what changed, with micro-frontends only where independence is worth the price. Then you'll **migrate** a living product (CRA to Vite, classes to hooks, Pages Router to App Router, React 18 to 19, the React Compiler) one safe slice at a time.

## The crisis

**Year 4. Monday, 09:05.**

Dhruv Sinha (platform engineer on Nikhil's SRE team, owner of frontend CI/CD) drops a chart into `#web-platform`. It's PulseStream Web's pull-request pipeline:

- Median CI time per PR: **41 minutes**.
- Thursday merge queue: **3 hours 10 minutes**.
- Rollbacks last month: **3**, each caused by a team *other* than the one that shipped.

> **Dhruv:** "Every PR runs all 3,800 tests of the whole app. A one-line copy fix on Discovery's search page waits behind the checkout E2E suite. We build 100% of the code for 3% of the change."

PulseStream now has **58 frontend engineers in seven teams**: Web Platform (led by Tejas Iyengar), Design System (Avni), Live and Chat, Drops and Checkout, Discovery (feed, search, profiles), PulseBoard Insights (with Aarav) and PulseBoard Studio (Drop creation and the old admin area). They're spread across **five repos** that nobody planned.

**09:40.** Aarav Ghosh (PulseBoard's product manager) forwards a screenshot from Anushka Rathore's manager. One hoodie has three prices: **₹1,299.50** on the Drop page, **₹1,300** in PulseBoard's sales table and **₹1,299** on the admin refund screen.

> **Aarav:** "She's asking which one we charged. I genuinely don't know what to tell her."

The cause takes twenty minutes to find. `formatPrice` exists in **six copies** across five repos: one rounds paise, one truncates them and one uses an old locale.

The real price is 129,950 paise. The Drop page shows it exactly, PulseBoard rounds it to ₹1,300 and the admin truncates it to ₹1,299. Nobody wrote a bug. The org chart did.

**10:15.** Avni Chaturvedi (design-system lead) counts the versions of `@pulse/ui` in production. There are four: **3.8.2**, **4.1.0**, **4.4.1** and **5.0.0-beta.3**.

> **Avni:** "I fixed the keyboard focus ring in 4.2. Two apps never picked it up. And the Drop timer is now three slightly different reds."

**11:15.** A security fix for a Markdown library takes **nine days** to reach all five repos. PulseBoard's admin area, where moderators and creators' staff handle payouts, refunds and comment moderation, comes last. It's a separate app, and it's the scary one:

- It's on **Create React App**, which was officially deprecated on 14 February 2025.
- It has **212 class components**, **14 string refs**, **9** `UNSAFE_componentWillReceiveProps` methods and **legacy context** in the moderation queue.
- It boots with `ReactDOM.render`, so React 18 runs it in legacy mode with no concurrent features.
- The cold dev-server start takes **94 seconds**. A production build takes **11 min 20 s**.

**14:00. The architecture review.**

> **Ishaan Kapoor (CEO):** "Creator Console. PulseBoard analytics, the admin tools and Studio in one place, under one login. Live for the Mega Drop anniversary, one quarter from now."
>
> **Avni:** "Design system v6 is built on React 19: `ref` as a prop and `<Context>` as a provider. PulseBoard is on 18.3. The admin app is on 18.2."
>
> **The Drops and Checkout team's tech lead:** "Then let's do micro-frontends! Every team gets its own app and pipeline, and Module Federation stitches them together at runtime. Real independence."
>
> **Tejas:** "Which problem does that solve that we can't solve by *not building everything on every PR*?"
>
> **Ira Deshpande (CTO):** "I once wrote an 1,800-line `App.tsx`. I know what an architecture built for one team does when a second team arrives. Seven is worse."
>
> **You:** "We have seven teams and an architecture that assumes one. Conway's law wins this argument either way. The only question is whether we design *for* it."

You write the plan on the whiteboard:

1. **One monorepo** with pnpm workspaces and a task graph, so a change rebuilds only what it affects.
2. **Boundaries enforced by lint**, not by politeness.
3. **One React, one design system, one `formatPrice`.**
4. **Migrations run as a programme** with metrics, never a big-bang rewrite.
5. **Micro-frontends only where independence is real**: today, just the Drop widget creators embed on their own sites.

> **Aha!** "We need micro-frontends" usually means "CI is slow and teams keep breaking each other". Those are build-graph and boundary problems, and you can fix them without the runtime costs.

## How it works in plain English

### 1. Conway's law: your architecture copies your org chart

**In plain English:** teams build software shaped like the way they talk to each other. Where two teams never talk, the code gets a seam or a gap.

**The everyday analogy:** a big wedding run by three committees: catering, decoration and music. Wherever two committees never meet, you find the stage nobody lit. Where the analogy breaks: committees disband after the wedding; teams and code keep reshaping each other for years.

In 1968, Melvin Conway observed that a system's design tends to mirror the communication structure of the organisation that builds it. Frontends feel this most, because every team ends up **on the same screen**: the Drop page carries Discovery's player and follow button, Live and Chat's chat, and Drops and Checkout's buy button.

*Team Topologies* (Matthew Skelton and Manuel Pais) gives you the vocabulary:

| Team type | What it does | At PulseStream |
|---|---|---|
| **Stream-aligned** | Owns a product slice end to end | Live and Chat, Drops and Checkout, Discovery, PulseBoard Insights, PulseBoard Studio |
| **Platform** | Provides self-service internal products | Web Platform: monorepo, CI, build tooling |
| **Enabling** | Coaches other teams, then steps back | Design System: accessibility, tokens, patterns |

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

The **inverse Conway manoeuvre** turns the law around: decide the architecture you want, then shape ownership to match it. For a frontend, that means:

- teams own **folders**, recorded in `CODEOWNERS`;
- the seams between teams are **explicit public APIs**, such as a package entry point or a slice's `index.ts`;
- platform work is treated as **a product**, and the other six teams are its customers.

> **Aha!** The goal is **low cognitive load per team**. If a Discovery engineer has to read checkout code to ship a search tweak, your boundaries are in the wrong place.

**A real-life worked example: the Drop page's owners.** Three teams put widgets on one screen. Before, each edited the page file, and all three rollbacks started there. After, Drops and Checkout owns `pages/drop` in `CODEOWNERS` and composes the others' widgets through their `index.ts` files. Three teams share the screen; one owns the layout.

> **Boundary check:** Conway's law is a tendency, not physics. The inverse manoeuvre fails if you redraw the org chart without changing who reviews whose code, or reorganise faster than code can follow.

**Edge cases and exceptions:**

- **One team, two apps** (Studio owns Drop creation *and* admin): split its `CODEOWNERS` entries early, even while it's one team.
- **Short-lived squads** leave orphaned folders. Assign every folder to a permanent team on day one.

### 2. Monorepo, not monolith: pnpm workspaces

**In plain English:** many apps in one Git repository, sharing code without publishing it. It says nothing about how they deploy.

**The everyday analogy:** a block of flats: one building (the repo), many flats (apps), each with its own front door (deploy). A monolith is one house with one door. Where the analogy breaks: the flats share plumbing, so a bad shared-package change floods everyone.

A **monorepo** is a *repository* decision (many projects, one Git repo). A **monolith** is a *deployment* decision (everything ships as one unit). PulseStream's target is **a monorepo of a few apps, each one a modular monolith inside**: one Next.js app for PulseStream Web, with team-owned slices behind lint-enforced boundaries.

A **workspace** is a monorepo where every folder with a `package.json` is a package that the others can depend on by name. pnpm's workspaces bring three things that matter at scale:

1. **One lockfile.** A security patch becomes one PR, not five.
2. **The `workspace:*` protocol.** `"@pulse/ui": "workspace:*"` means "use the copy in this repo", with no publish-and-bump dance.
3. **Strict `node_modules`.** A package can import only what it declares, which kills **phantom dependencies** (code that works only because something else happened to install a library).

**Catalogs** (pnpm 9.5+) define a version once in `pnpm-workspace.yaml`, and packages write `"react": "catalog:"`. That keeps exactly one React, while a lagging app pins a named `legacy` catalog.

**A real-life worked example: the Markdown fix, again.** Before: nine days, five PRs. After: one PR bumps the lockfile, the task graph tests every dependent app, and it merges the same afternoon (illustrative). Strict `node_modules` also fails the admin build on day one: it imported `lodash`, which only worked because `react-scripts` happened to install it. One line declares it.

> **Boundary check:** a monorepo can't hide folders from anyone who can clone it. And without boundaries and a task graph, it's just five repos' problems in one place.

**Edge cases and exceptions:**

- **One package, two copies.** pnpm creates a separate copy per set of peer dependencies, so a package used under React 18 and 19 exists twice. Fine across apps, fatal inside one; CI should fail if an app resolves two Reacts.
- **`workspace:*` is rewritten at publish time.** Check the published `package.json` before an outside team installs it.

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

**In plain English:** a task runner knows what depends on what, remembers finished work and skips anything whose inputs haven't changed.

**The everyday analogy:** a prep fridge where every tub is labelled with the recipe and ingredient batches: same label, no need to cook again. Where the analogy breaks: an ingredient missing from the label means yesterday's tub gets served, as the undeclared env var below shows.

Without a task runner, a monorepo still builds and tests everything every time. **Turborepo** and **Nx** fix that in three ways.

**1. They build a task graph.** `"dependsOn": ["^build"]` means "build my dependencies first". The runner orders tasks correctly and runs independent ones in parallel.

**2. They cache by content hash.** Before running a task, the runner hashes everything that could change its result. If it has seen that hash before, it **replays** the stored output instead of running the task:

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

**3. They run only what's affected:** the packages changed since `main` plus their dependents. A change to `apps/creators-site` never runs PulseBoard's tests, and a change to `packages/ui` runs everyone's.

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

The **remote cache** shares task outputs between CI runs and laptops: when Mihir pulls `main`, PulseBoard's build is already cached from the 08:50 merge. Turborepo supports Vercel's hosted cache and self-hosted servers. Nx offers Nx Cloud and self-hosted options. These products change often, so **check each tool's docs** for remote caching, `--affected` flags and pricing.

> **Try this yourself:** Run `pnpm turbo run build` twice: the second run is all cache hits. Change one file in a shared package and only it and its dependents rebuild. Now change an env var the build reads but `turbo.json` doesn't declare. Nothing rebuilds, which is the bug in the next callout.

> **Watch out!** A cache is only as correct as its inputs. If a build reads `VITE_API_BASE_URL` but the task doesn't declare that variable, the hash ignores it, and a staging build can be served from cache to production. Declare every env var a task reads.

**A real-life worked example: Discovery's one-line copy fix.** `--affected` sees only `apps/web`: PulseBoard, admin and the creators' site are skipped, and `ui`, `api-client` and `i18n` are cache hits. But `apps/web` holds five teams' slices, so its whole suite still runs. That got CI to about 20 minutes (illustrative); the rest came from running only tests related to changed files on PRs (Vitest's `--changed`), with the full suite on merge.

> **Boundary check:** "affected" works per **package**, so a big app caches all-or-nothing. And a cache can't speed up the first build after a change to `packages/ui`.

**Edge cases and exceptions:**

- **Untracked inputs** beyond env vars: files outside the package, the date, the Git SHA. Declare them.
- **Cache poisoning.** A fork's PR that can write to the remote cache could plant output under a valid hash. PRs read; only trusted branches write.

> **Mini-challenge:** Using the graph above, someone changes `formatPrice` in `packages/i18n`. Which tasks run?

<details><summary>Answer</summary>

`i18n`, then its dependents: `ui`, and through it `web` and `board`. `api-client`, the config packages and `admin` are skipped. If the admin shows prices, that's a warning sign: it should depend on `i18n`, or it has a seventh `formatPrice`.

</details>

### 4. Shared packages and folder structure

**In plain English:** shared code lives in one owned package; inside an app, folders say what business area code serves and how general it is.

**The everyday analogy:** a city's zoning: utilities underneath for everyone, homes and shops above, and no shop pipes into its neighbour's back room. Where the analogy breaks: code rezones often, as when a feature three pages need moves down a layer.

Six `formatPrice` functions and four design-system versions are fixed by **shared internal packages**, each with **one owning team**:

| Package | Owns | Owner |
|---|---|---|
| `@pulse/ui` | Components, tokens, the Drop timer, focus styles | Design System |
| `@pulse/api-client` (data access) | Typed fetch, query-key factories, Zod schemas shared with the BFF | Web Platform, with Sid's team reviewing |
| `@pulse/i18n` | Messages, ICU plurals, `formatPrice` | Design System |
| `@pulse/eslint-config`, `@pulse/tsconfig` | Lint and compiler presets | Web Platform |

These are **just-in-time packages**: `exports` points at TypeScript source that each app's bundler compiles (Next.js needs `transpilePackages`). Build **compiled packages** with their own `dist/` only if you publish outside the repo.

> **Legacy vs modern:** Polyrepo sharing meant publishing `@pulse/ui` 4.4.1 to a private feed and opening four bump PRs, which is how four versions reached production. With `workspace:*`, a `ui` change and every fix it forces land in **one PR**, tested together.

**Inside an app**, CRA-era code was organised **by file type** (`components/`, `hooks/`, `utils/`): fine at 20 files, a junk drawer at 2,000. **Feature-Sliced Design (FSD)** organises code by *layers* (how general it is) and *slices* (which business domain it serves):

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

The rule: **a layer imports only from layers below it**, and same-layer slices don't import each other (a widget or page above composes them). Each slice's `index.ts` is its public API; everything else is private:

```text
apps/board/src/features/date-range-filter/
+- ui/DateRangeFilter.tsx
+- model/useDateRange.ts
`- index.ts    <- the only file other slices may import
```

A lighter alternative is **domain-based folders** (`src/domains/drops`, `src/shared`): the same public-entry rule without strict layers.

**A real-life worked example: where "Follow" lives.**

| Piece | Layer and slice |
|---|---|
| `Creator` type and avatar | `entities/creator` |
| Follow button and its mutation | `features/follow-creator` |
| Drop header: avatar, Follow, timer | `widgets/drop-header` |
| The Drop route | `pages/drop` |

When search results need Follow too, nothing moves: the search widget imports `features/follow-creator` through its `index.ts`.

> **Boundary check:** FSD pays off with many teams in one app; for two people it's ceremony. Just-in-time packages need a bundler: a plain Node script can't import their TypeScript without a build step.

**Edge cases and exceptions:**

- **Two features need each other.** Lift the composition to a widget, or move the shared part down to an entity.
- **"Feature or widget?"** One rule settles it (is it a user action?); folders are cheap to move.

### 5. Boundaries: public entry points and dependency rules

**In plain English:** a boundary is a rule about who may import what, and it only counts when the build fails on a violation.

**The everyday analogy:** a hotel's staff-only doors. Guests use the front desk (`index.ts`), and a key-card lock, not a polite sign, keeps them out of the kitchen. Where the analogy breaks: an `eslint-disable` comment props the door open, so those need an owner's review.

Folders are suggestions until a machine enforces them:

1. **No deep imports into packages.** The `exports` field in `package.json` lists exactly what may be imported. Node, Vite, Next.js and TypeScript (with `moduleResolution: "Bundler"`) all refuse paths that aren't listed.
2. **No deep imports into slices.** ESLint's core `no-restricted-imports` bans patterns like `@/features/*/model/*`. A plugin such as `eslint-plugin-boundaries` can express the whole layer matrix.
3. **Dependencies point one way.** Apps depend on packages, never the reverse, and `ui` never depends on `api-client`. **Nx** has this built in through project tags and its `enforce-module-boundaries` rule. With Turborepo, use ESLint or dependency-cruiser.

> **Watch out!** A public entry point isn't a licence for a giant **barrel file**. An `index.ts` that does `export *` from two hundred modules slows dev servers and tests and can defeat tree-shaking. Export what other slices need, by name.

**A real-life worked example: the cart badge.** Discovery imports `@/features/checkout/model/cartStore` for a header badge; lint fails. Drops and Checkout adds `useCartCount()` to its public API, reviewed through `CODEOWNERS`. Two days later they reshape the store, and search never notices.

> **Boundary check:** import lint sees static imports only. A string-built `import()`, state shared on `window` or global CSS styling another team's markup needs review and tests instead.

**Edge cases and exceptions:**

- **`import type` from another slice's internals** still couples you to its shape; lint it the same way.
- **`exports` maps block other packages' tests too**, so keep each package's tests inside it.

### 6. Micro-frontends: what they buy and what they cost

**In plain English:** different teams ship parts of one screen separately, assembled in the browser at runtime.

**The everyday analogy:** a food court: each stall has its own kitchen and hours (independent deploys), but trays, tills and seating are shared; two tills for one meal is two Reacts. Where the analogy breaks: diners expect stalls to differ; your users expect one product.

A **micro-frontend** architecture splits one user-facing app into pieces that are **deployed independently** and **composed at runtime**. Usually a "shell" (host) loads "remotes" owned by different teams.

**What you buy:** independent deploys (Drops and Checkout ships at 15:00 without a release train), autonomy over cadence, partial fault isolation and a way to run old and new code on one page during a rewrite.

**What you pay:**

| Cost | What it looks like in production |
|---|---|
| **Duplicate React** | Two Reacts on one page give you "Invalid hook call" errors and contexts that silently don't connect |
| **Version skew** | The shell runs `@pulse/ui` 6.2 and a remote ships 6.0, so the same button looks different on the same screen |
| **Shared state** | Auth, cart, theme and flags must cross bundles through a tiny contract |
| **UX drift** | Teams deploying alone drift apart in spacing, copy and loading patterns |
| **Performance and operations** | More JavaScript, manifests, per-remote rollbacks and cross-remote E2E tests |

**Integration options**, from tightest to loosest coupling:

| Option | How it composes | Good for |
|---|---|---|
| **Build-time packages** | The app imports team packages at build time | Most teams: the modular monolith, with no independent deploys |
| **Module Federation** | A host loads remote modules at runtime and shares singletons | Independent parts of one SPA. MF 2.0 is `@module-federation/enhanced`, with webpack, Rspack and Vite integrations (check module-federation.io) |
| **iframes** | Each piece is a separate document | Hard isolation, at a cost in focus, resizing and accessibility |
| **Web components** | A custom element wraps a React root | Embedding in pages you don't control |
| **Edge or server composition** | The server stitches HTML fragments | Content pages with independent sections |
| **Next.js multi-zones** | Several Next.js apps serve paths of one domain | Splitting a big site by path. Crossing zones is a full page load (check the multi-zones guide) |

**The single-React rule.** Whatever you pick, **one page gets one copy of React and `react-dom`**. React's docs list a duplicate React as a cause of the invalid hook call error, and even without a crash, two copies mean two context systems. In Module Federation, mark `react`, `react-dom` and every context-owning library `singleton: true` with a `requiredVersion`.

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

> **Mini-challenge:** The shell and a remote share `react` and `react-dom` as singletons, so there's exactly one React on the page. Yet `useTheme()` inside the remote always returns the *default* theme, even though the shell wraps everything in `<ThemeProvider>`. What's wrong?

<details><summary>Answer</summary>

`@pulse/ui` isn't shared, so the remote bundled its own copy, and each copy's `createContext` call made a different `ThemeContext` object. The shell provides its object, and the remote reads its own, which has no provider, so it gets the default. Every library that owns a context must also be a singleton.

</details>

**When NOT to use micro-frontends.** For most teams, PulseStream's included, the right first step is **a modular monolith in a monorepo** with good deploy tooling ([Chapter 16](#react-azure-deploy)). Use runtime composition only when all three are true:

1. The piece must deploy on a **different cadence** from its host, for a *business* reason rather than a CI-speed reason.
2. It's a **self-contained region** with a narrow contract (a few props and events).
3. A platform team will **own** the shell, the shared-dependency policy and cross-remote E2E tests.

The Drop widget passes all three. It runs on *creators' own websites*, where PulseStream doesn't control React's version or even whether React exists. So it ships as a web component with its own React. Creator Console fails the test, so it becomes one Vite app in the monorepo with team-owned slices.

**A real-life worked example: the test, scored.**

| Question | Creator Console | Drop widget |
|---|---|---|
| Different cadence, for a business reason? | No: the reason was slow CI | Yes: creators' sites |
| Narrow contract? | No: auth, navigation, filters | Yes: one `drop-id` |
| A shell owner? | Nobody named | Web Platform |

> **Boundary check:** independent deploy isn't independent change: a contract change still needs both sides. And runtime composition turns build errors into production errors.

**Edge cases and exceptions:**

- **A stale manifest** cached at the edge keeps loading yesterday's remote. Give it a short cache lifetime and version entry files.
- **A shared version outside `requiredVersion`** may warn and reuse the host's copy, or load a second one, depending on configuration; check the docs, and test every remote inside the real shell.

### 7. Migrations as a programme: the strangler fig

**In plain English:** move one route at a time to the new app, prove it, and delete the old app when nothing uses it.

**The everyday analogy:** a strangler fig grows around a host tree until the tree isn't needed. Martin Fowler borrowed the image for migrations: **route one slice** to the new system, prove it, move the next, and delete the old system when it serves nothing. The **big-bang rewrite** does the opposite: it freezes the old app while the business moves on, and it piles all the risk onto one day.

Where the analogy breaks: a fig has no plan. A migration needs a deletion date, or "two systems for a while" becomes forever.

For the admin area, the strangler is **path routing at the edge**. Each migrated route moves into PulseBoard itself, which is how Creator Console becomes one Vite app:

```mermaid
flowchart LR
  U["Moderator<br/>browser"] --> FD["Azure Front Door"]
  FD -->|"/admin/moderation and /admin/payouts"| NEW["Static Web Apps<br/>PulseBoard, Vite and React 19"]
  FD -->|"all other /admin paths"| OLD["Static Web Apps<br/>old admin, CRA and React 18"]
  NEW --> API["App Service<br/>ASP.NET Core APIs"]
  OLD --> API
```

Both apps share the origin, cookies and session; crossing the seam is just a full page load.

**A real-life worked example: moderation moves.** In week 2, Dhruv adds one Front Door rule sending `/admin/moderation/*` to PulseBoard; URLs don't change. A bulk-action bug appears that afternoon, and the rollback is deleting the rule: minutes, no code change. The fix ships next morning and the rule returns.

**The five rules of a migration programme:**

1. **Inventory first.** You can't burn down a number you never measured.
2. **Ratchet.** On day one, lint blocks *new* instances of the old pattern, and the allow-list can only shrink.
3. **Automate the boring 80%** with codemods.
4. **Slice by route or feature**, so every slice ships and reverts on its own.
5. **Publish a burn-down** plus guardrail metrics that must not get worse.

| Metric | Start | Target |
|---|---|---|
| Class components in the admin area | 212 | 1 (the error boundary) |
| Admin cold dev-server start / production build | 94 s / 11 min 20 s | under 5 s / under 1 min |
| Median PR CI time | 41 min | under 12 min |
| `@pulse/ui` versions in production / copies of `formatPrice` | 4 / 6 | 1 / 1 |
| Guardrails: JS error rate, INP at p75, checkout conversion | baseline | no regression |

> **Boundary check:** a strangler needs a seam the router can see, usually a path. A page mixing old and new widgets has none, so you strangle it component by component. In-memory state (an unsaved form) is lost at the seam.

**Edge cases and exceptions:**

- **Cookie paths.** A cookie set with `Path=/admin/moderation` is invisible to `/admin/payouts`. Agree names and paths before slice one.
- **One routing list.** Keep "paths that have moved" in one place, so the edge and both apps agree.

> **Mini-challenge:** The admin allow-list holds 212 class files. Mihir's PR converts three and adds one new class in a new folder. What does CI do?

<details><summary>Answer</summary>

It fails: the new file isn't on the allow-list. Once it's a function, the PR passes and the regenerated list drops to 209. The list can shrink in any PR; nothing can add to it.

</details>

### 8. CRA to Vite, step by step

**In plain English:** CRA sealed every build tool in one package; moving to Vite is taking them back, mostly by renaming.

**The everyday analogy:** replacing a sealed all-in-one boiler with parts a plumber can service. Where the analogy breaks: the old boiler did jobs nobody wrote down (env prefixes, SVG imports, a dev proxy), and you find them by their absence.

**Create React App** hid webpack, Babel, Jest and ESLint behind `react-scripts`: lovely in 2017, a trap by year 4, because you can't upgrade one piece of a pinned toolchain. React's docs now recommend a framework, or a build tool such as **Vite**, Parcel or Rsbuild. Vite serves native ES modules in development and bundles with **Rolldown** (Vite 8+). The move is mostly mechanical:

1. **Install** `vite`, `@vitejs/plugin-react`, `vitest` and `jsdom`, and remove `react-scripts`.
2. **Move `public/index.html` to the project root.** Delete every `%PUBLIC_URL%`, and add `<script type="module" src="/src/main.tsx">` to the body.
3. **Rename JSX files** from `.js` to `.jsx` or `.tsx`.
4. **Rename env vars.** `process.env.REACT_APP_X` becomes `import.meta.env.VITE_X`, `process.env.NODE_ENV === "production"` becomes `import.meta.env.PROD`, and `process.env.PUBLIC_URL` becomes `import.meta.env.BASE_URL`. As a temporary bridge, `envPrefix` can also accept `REACT_APP_`. Both tools bake these values in at build time; for runtime config, see [Chapter 16](#react-azure-deploy).
5. **Recreate aliases** with `resolve.alias`, or a tsconfig-paths plugin (newer Vite may support this directly; check the docs).
6. **Port the conveniences:** `"proxy"` becomes `server.proxy`, `homepage` becomes `base`, and SVG-as-component imports need a plugin such as `vite-plugin-svgr`.
7. **Move Jest to Vitest.** Use `environment: "jsdom"` and `globals: true`. `jest.fn`, `jest.mock` and `jest.spyOn` become `vi.fn`, `vi.mock` and `vi.spyOn`, and `jest.requireActual` becomes `await vi.importActual()`. The setup file imports `@testing-library/jest-dom/vitest`.
8. **Update the scripts** to `vite`, `tsc -b && vite build`, `vite preview` and `vitest`, then ship behind the strangler, one route first.

> **Try this yourself:** Size the job first: `grep -rn "process.env.REACT_APP_" src | wc -l` counts env renames and `grep -rn "jest\." src | wc -l` counts test changes. That's the start of your burn-down.

**A real-life worked example: day one** (illustrative counts). The greps find 37 env references and 412 `jest.` calls. `envPrefix` keeps `REACT_APP_` working, so renames wait. A replace turns `jest.` into `vi.`, and 19 tests fail on Jest-only settings and fake-timer details. Cold start drops from 94 seconds to about 3.

> **Boundary check:** Vite's dev server serves unbundled modules but production is bundled, so run `vite preview` in CI. And values are still baked in at build time.

**Edge cases and exceptions:**

- **SVG imports change meaning:** CRA's `ReactComponent` export becomes a URL. Add the SVGR plugin, or logos render as text.
- **CommonJS-only dependencies** may need pre-bundling options or replacing. Find them on day one with a production build.

### 9. Class components to hooks: the lifecycle map

**In plain English:** a class groups code by *when* it runs; hooks group it by *what* it does.

**The everyday analogy:** a timetable arranged by period versus a textbook arranged by subject. Hooks are the textbook: all of "poll the queue" in one chapter. Where the analogy breaks: Strict Mode in development runs each effect's setup, cleanup and setup again, so a chapter that can't be re-read is a bug.

Class components still work in React 19, so nobody is forcing a rewrite. You migrate because hooks **group code by concern** instead of by lifecycle moment, closures remove a whole class of `this` bugs, and new APIs (`use`, Actions, React Compiler memoisation) are built for functions. The mental shift: a class asks "**when** should this run?", and an effect asks "**what** am I keeping in sync, and with which values?"

| Class API | Function component equivalent |
|---|---|
| `constructor`, `this.state` | `useState`, with an initialiser function for expensive values |
| Instance fields (`this.timer`) | `useRef`. Changing it doesn't re-render |
| `componentDidMount` + `componentDidUpdate` + `componentWillUnmount` | **One** `useEffect` with dependencies, plus its cleanup |
| `shouldComponentUpdate`, `PureComponent` | `memo`, or nothing once the React Compiler is on |
| `getDerivedStateFromProps`, `UNSAFE_componentWillReceiveProps` | Compute during render, or reset with a `key` ([Chapter 3](#react-state)) |
| `getSnapshotBeforeUpdate` | No hook. `useLayoutEffect` covers some cases |
| `componentDidCatch`, `getDerivedStateFromError` | **No hook.** Keep one class error boundary, or use `react-error-boundary` |
| `setState(updater, callback)` | Functional `setX(prev => …)`, with the callback's work in the handler |
| `static contextType`, legacy `contextTypes` | `use(MyContext)`. Legacy context is **removed** in 19 |
| `createRef`, string refs | `useRef`. String refs are **removed** in 19 |
| HOCs (`withRouter`, `connect`) | Hooks (`useNavigate`, `useSelector`, `useQuery`) |

> **Watch out!** Don't translate lifecycles one by one. A mount fetch plus an update refetch becomes **one** effect keyed on `creatorId`, or one `useQuery` ([Chapter 8](#react-server-state)). Effects synchronise; they don't run code "at moments" ([Chapter 5](#react-effects)).

**A real-life worked example: the wrong creator's queue.** A moderator clicks creator A, then B half a second later; A's request is slow.

| Time | Class | Hooks |
|---|---|---|
| 0.0 s | Request A starts | Request A starts |
| 0.5 s | Request B starts | New `key`: A is aborted; B starts |
| 0.9 s | B's queue shows | B's queue shows |
| 3.0 s | A **overwrites** it under B's name | Nothing: A was aborted |

> **Boundary check:** convert classes you're changing anyway or that block an upgrade. A stable class nobody touches is cheaper left alone.

**Edge cases and exceptions:**

- **`setState` merges; a hook setter replaces.** `setState({ items })` on object state drops `error`. Use separate values, or a union like the queue's.
- **The `setState` callback** has no hook equivalent: do that work in the handler.

### 10. Pages Router to App Router, one route at a time

**In plain English:** both routers run side by side, so you move one page at a time.

**The everyday analogy:** a shop moving department by department into the building next door; walking between them means going outside, a full page load. Where the analogy breaks: a route can live in only one building.

Discovery's small creator sign-up site (`apps/creators-site`) still uses the Next.js **Pages Router** that PulseStream Web left behind in [Chapter 12](#react-server-components). Both routers can live in one app, so you migrate **route by route**:

| Pages Router | App Router |
|---|---|
| `_app.tsx`, `_document.tsx` | `app/layout.tsx`, which owns `<html>` and `<body>` |
| `getServerSideProps`, `getStaticProps` | An `async` Server Component that fetches directly, plus `"use cache"` where the data allows |
| `getStaticPaths` | `generateStaticParams` |
| `next/head` | The Metadata API (`metadata`, `generateMetadata`) |
| `next/router` | `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`) |
| `pages/api/*` | Route Handlers (`route.ts`), or Server Actions for mutations |

Add the root layout first, then move **leaf pages** with the least shared state. A route lives in one router at a time, and crossing between routers is a hard navigation, so move tightly linked pages together. Push `"use client"` down to interactive leaves.

**A real-life worked example** (route names illustrative): root layout with `_app.tsx`'s providers; then `/faq`; then `/`; last, `/apply` and `/apply/status` together, because the wizard keeps state between them.

> **Boundary check:** semantics change, not just syntax. `getServerSideProps` ran per request; what a Server Component caches depends on your Next.js version's settings. Check before calling a page migrated.

**Edge cases and exceptions:**

- **The same path in `pages/` and `app/`** is a build error: delete the old file in the same PR.
- **`next/navigation` has no `router.events`**, so route-change analytics needs rewriting.

### 11. React 18 to 19: the upgrade path

**In plain English:** React 18.3 warns about every API React 19 deletes, so you clear the warnings, then upgrade.

**The everyday analogy:** a car's service lights: 18.3 lights up every part the next model removes. Where the analogy breaks: some changes have no light, like where render errors are reported.

React 19 removed long-deprecated APIs. The React team published a **React 19 Upgrade Guide** and a React 18.3 release that warns about exactly those APIs:

```mermaid
flowchart LR
  A["Inventory<br/>deps, legacy APIs"] --> B["React 18.3<br/>fix every warning"]
  B --> C["Codemods<br/>React 19 recipe and types"]
  C --> D["Bump react, react-dom<br/>and types"]
  D --> E["Tests, E2E,<br/>canary release"]
  E --> F["Adopt new APIs<br/>ref as prop, Actions"]
  F --> G["React Compiler<br/>lint, opt in, measure"]
```

The headline removals are below. The upgrade guide has the full list, and codemod coverage may have changed since it was written.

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
| `forwardRef` | Still works, but `ref` is now a plain prop | Optional |

The types changed too (`useRef` needs an argument, ref callbacks can't implicitly return, `JSX` moved to `React.JSX`), and `types-react-codemod` has a React 19 preset for them. Plan for one behaviour change: render errors are **no longer re-thrown** to `window.onerror`. Report them through the new root options `onUncaughtError` and `onCaughtError`, or your monitoring goes quiet after the upgrade.

> **Aha!** Ship two PRs: "18.3 with zero warnings", then "19". If the second breaks something, it's React 19 behaviour, not a leftover deprecated API.

**A real-life worked example: the admin's inventory.** `ReactDOM.render` and the 14 string refs: codemods. The 9 `UNSAFE_componentWillReceiveProps`: renamed by codemod, rewritten by hand. Legacy context: no codemod, hand-converted to `ApiContext`. The hand work sets the schedule.

> **Boundary check:** a dependency whose peer range says `react@^18` blocks the bump until it's updated or replaced. Inventory dependencies first, with an owner per blocker.

**Edge cases and exceptions:**

- **Types break before runtime.** `useRef<T>()` with no argument fails `tsc`; run the types codemod in the same PR.
- **`act` moved** from `react-dom/test-utils` to `react`; the lint rule below blocks the old import.

> **Mini-challenge:** The morning after PulseBoard moves to React 19, browser errors in Application Insights drop by 90%. Should Nikhil celebrate?

<details><summary>Answer</summary>

No. React 19 stopped re-throwing render errors to `window.onerror`, where the SDK listened. Wire `onUncaughtError` and `onCaughtError` (see `main.tsx` below) before shipping.

</details>

### 12. Adopting the React Compiler safely

**In plain English:** the compiler writes the `memo` and `useMemo` you would have, but only where it can prove the code follows React's rules.

**The everyday analogy:** a sous-chef who pre-portions every recipe in the house format and quietly skips one that says "use whatever's in the next bowl". Where the analogy breaks: only the lint rules tell you which recipes were skipped.

**React Compiler 1.0** (stable since October 2025) memoises automatically at build time, for code that follows the **Rules of React**: pure render, no mutating props or state, unconditional hooks.

1. **Lint first.** `eslint-plugin-react-hooks` v6 includes the compiler-powered rules in its `recommended` preset. The compiler skips any component it can't prove safe, and lint tells you which ones and why.
2. **Opt in per directory.** Start with well-tested leaf UI. Use your build plugin's include filter, or annotation mode (`"use memo"` in a component) for a hand-picked start. Option names vary by plugin version, so check react.dev's incremental adoption guide.
3. **Measure** the same flows before and after: the React DevTools Profiler, Chrome's Performance Tracks and real-user INP.
4. **Expand, then simplify.** Remove manual `useMemo`/`useCallback` only where profiling agrees, and keep any that stabilise an effect dependency.
5. **Keep an escape hatch.** `"use no memo"` opts one component out. Every use gets a ticket.

**A real-life worked example: phase 1.** Lint flags a revenue-panel component that sorts a prop array in place; Mihir switches to `toSorted()`. With the compiler on, the panel's re-renders per filter change fall from 14 to 3 (illustrative). Phase 2 waits for a week of stable error rates.

> **Boundary check:** the compiler removes wasted re-renders. Slow algorithms, waterfalls and 5,000-row lists still need [Chapter 11](#react-performance).

**Edge cases and exceptions:**

- **A `useMemo` that keeps an effect dependency stable** may still be needed; remove manual memoisation only where profiling agrees.
- **Third-party hooks that break the rules** make their callers un-compilable; lint names them.

> **Legacy vs modern:** Performance reviews used to be arguments about a missing `useCallback`. Now the question is "does this follow the Rules of React?", which is far easier to lint and teach.

## Trade-offs and anti-patterns

### Monorepo with a task graph

| | |
|---|---|
| **Why** | One source of truth for shared code, atomic cross-package changes, one lockfile and affected-only CI |
| **When to use** | Several apps share UI, types or data access, and teams drift or break each other |
| **When NOT to use** | Unrelated products with no shared code, or a security boundary that needs separate repo access |
| **Pros** | No version skew inside the repo, refactors land in one PR, and a remote cache speeds up CI and laptops |
| **Cons** | Tooling to own, heavier Git operations at very large sizes, and a bad shared change touches everyone |

### Turborepo vs Nx

| | Turborepo | Nx |
|---|---|---|
| Model | A fast task runner over your workspaces | Task runner plus project graph, generators and plugins |
| Setup | Small: one `turbo.json` | Larger, with more built in |
| Boundaries | ESLint or dependency-cruiser (newer versions have experimental checks) | Built in: tags plus `enforce-module-boundaries` |
| Pick it when | You want minimal config | You want enforced architecture built in |

> **Legacy vs modern:** Angular's `ng update` schematics are codemods built into its CLI (see [the Angular track](#ng-story)). React teams assemble the same thing from pnpm, a task runner, ESLint and codemods.

### Folder structures

| Structure | Pros | Cons | Use when |
|---|---|---|---|
| By file type | Obvious | Everything imports everything | Prototypes |
| Domain-based | Simple, groups by business area | Domains drift into each other without layers | One or two teams |
| Feature-Sliced Design | Explicit layers and public APIs, lint-friendly | Learning curve, "feature or widget?" debates | Many teams in one app |

### Micro-frontends

The buy-and-pay tables and the three-question test in section 6 are the trade-off analysis. In one line: **pros**, release independence and isolation; **cons**, duplicate dependencies, version skew, cross-bundle state and UX drift; **don't use them** to fix slow CI.

### Migration strategies

| Strategy | Pros | Cons |
|---|---|---|
| Big-bang rewrite | One clean codebase at the end | Feature freeze, moving target, all risk on one day, often abandoned |
| **Strangler, by route** | Each slice ships and can be reverted, and value arrives early | Two systems for a while, with seams at route boundaries |
| In place, with codemods and a ratchet | No second app. Ideal for API-level changes such as React 18 to 19 | Needs good tests, plus a long tail of manual cases |

**Common mistakes:**

- **Choosing micro-frontends to fix CI.** Fix the task graph and the cache first.
- **Undeclared env vars** in cached tasks, and **two copies of React** on a page.
- **Migrating without a ratchet.** The count drops on Monday and rises again on Thursday.
- **One repo-wide codemod PR** that nobody can review. Run codemods per package, with tests in between.
- **Rewriting stable class components** nobody touches. Migrate what you change or what blocks an upgrade.

> **How to choose:** Start with a **modular monolith in a monorepo**. Add **lint boundaries on day one**, a **task graph with a remote cache** as soon as CI hurts, and **runtime micro-frontends only** for regions that must deploy independently *and* talk to the rest through a tiny contract. Run every migration as a **strangler with a ratchet and a burn-down**.

> **Mini-challenge:** An outside agency will build a campaign site for Anushka's anniversary Drop, using `@pulse/ui` and `formatPrice`. Legal says it must not see PulseStream's source. Monorepo or not?

<details><summary>Answer</summary>

Not: a monorepo can't hide folders from anyone who clones it. Publish compiled `@pulse/ui` and `@pulse/i18n` to the private feed and let the agency use its own repo, accepting version skew for one short-lived site.

</details>

## The production code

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

CI runs `turbo run lint typecheck test build --affected`. Older Turborepo versions use `--filter="...[origin/main]"` (changed packages plus dependents). Pin pnpm with the `packageManager` field.

**`packages/ui/package.json`** (a just-in-time package with one public entry point)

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

`peerDependencies` is the single-React rule written down: "use the app's React, don't bring your own". Until its upgrade lands, the admin area keeps the last React 18-compatible `@pulse/ui` from the private feed.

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

`"jsx": "react-jsx"` is the new JSX transform, which React 19 requires. `moduleResolution: "Bundler"` makes TypeScript respect `exports` maps, so deep imports fail at compile time.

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

In the admin area the ratchet runs with a generated allow-list of the 212 legacy class files, which CI only lets shrink.

### Micro-frontends: the two shapes PulseStream considered

**The Module Federation sketch** (the Drops and Checkout lead's proposal). Shape only: option names follow Module Federation 2.0's `@module-federation/enhanced`, so check module-federation.io for your bundler.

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

The shell loads it with `lazy(() => import("analytics/RevenuePanel").then((m) => ({ default: m.RevenuePanel })))` (mapping the named export, since `lazy` needs a default) inside an error boundary and `<Suspense>`, so a broken remote degrades gracefully.

PulseStream didn't ship that. What it *did* ship is the embeddable Drop widget. It bundles its own React and isolates itself in a shadow root, because it runs on pages PulseStream doesn't control.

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

Hidden bugs: a slow response for the *previous* creator can overwrite the current one, and `setState` can run after unmount.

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

Three lifecycles became **one effect**: "poll this creator's queue". Parameter defaults replace `defaultProps`, and `useApi()` replaces legacy context. With PulseBoard's TanStack Query setup, the effect later shrinks to a `useQuery` with `refetchInterval: 15_000`.

Where each piece of the class went:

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

For class-heavy code, the `react-codemod` collection has transforms such as `rename-unsafe-lifecycles` (check its README for current names).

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

The types codemod handles the small stuff: `useRef<HTMLButtonElement>()` gains a `null` argument, implicit-return ref callbacks get a block body, and tests import `act` from `react`.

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

In Next.js 16, `reactCompiler: true` in `next.config.ts` turns it on everywhere (it's stable). For a hand-picked start, an annotation-mode setting lets only components that begin with `"use memo"` compile; check the Next.js docs for the exact option shape.

### Production guardrails

- [ ] One lockfile and one catalog React. CI fails if two React versions resolve into one app.
- [ ] Every shared package has an `exports` map, React as a peer dependency and one owner in `CODEOWNERS`.
- [ ] Lint enforces public entry points, layer direction and the no-new-classes ratchet, with an allow-list that only shrinks.
- [ ] Every env var a task reads is a declared input. Pull requests from forks can't write to the remote cache.
- [ ] Micro-frontends only with a named shell owner, singleton React and context libraries, and cross-remote E2E tests.
- [ ] Every migration has an inventory, a burn-down, guardrail metrics and a rollback per slice.
- [ ] React 18.3 with zero warnings before 19, and `onUncaughtError`/`onCaughtError` wired to monitoring.
- [ ] The React Compiler rolls out lint first, then by directory, with before/after profiles.

## War stories

> **Production war story:** *The two Reacts.* (A well-known public pattern.) A team drops `react` from its federated remote's `shared` config to silence a build error. In production, hooks throw "Invalid hook call" and the shell's theme never reaches the remote. Fix: singleton React and context libraries, and CI that loads each remote inside the real shell.

> **Production war story:** *The cache that shipped staging to production.* In week two on Turborepo, PulseBoard's production deploy calls the **staging** API. `VITE_API_BASE_URL` wasn't a declared input, so production got a cache hit on the staging build's hash. Dhruv declared `VITE_*` and `NEXT_PUBLIC_*` in `turbo.json`, added a post-build check for the expected API host, and moved real config to runtime ([Chapter 16](#react-azure-deploy)).

How the cache served the wrong build, in order:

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

> **Production war story:** *The rewrite that never shipped.* (A well-known public pattern, famously argued in Joel Spolsky's "Things You Should Never Do".) A team freezes a working app to rewrite it, and eighteen months later the new app still lacks features the old one gained meanwhile. PulseStream's admin went the other way: moderation moved behind a Front Door route in week 2 and payouts in week 4. Mihir, now three years in, ran the codemods and reviewed every manual conversion. The CRA app was deleted in week 12.

The admin strangler, week by week:

```mermaid
timeline
  title Strangling the CRA admin app
  Week 2 : Moderation moves behind a Front Door route into PulseBoard
  Week 4 : Payouts follow
  Week 12 : The CRA app is deleted
```

## Interview corner

**Q: A team wants micro-frontends. How do you decide?**
Ask which problem they're solving. Slow CI and teams breaking each other are monorepo problems (task graph, remote cache, boundaries, `CODEOWNERS`). Runtime composition is only for a self-contained region with its own cadence and a tiny contract, always with a single React. More in [Tier 3](#react-interview-tier3).

**Q: How do you stop teams importing each other's internals?**
`exports` maps on packages and an `index.ts` per slice, enforced by lint rules or Nx tags, with `CODEOWNERS` on every public API.

**Q: Walk me through upgrading a large app from React 18 to 19.**
Inventory, then 18.3 with zero warnings. Next, codemods per package, the upgrade itself, tests, E2E and a canary release. Wire up `onUncaughtError`. Only then adopt new APIs and roll out the compiler. Practise it in [the practical bank](#react-interview-practical).

**Q: Which class components can't you convert to hooks?**
Error boundaries: no hook replaces `getDerivedStateFromError` or `componentDidCatch`. Keep one class or use `react-error-boundary`.

## Check your understanding

1. Monorepo versus monolith: what's the difference?

<details><summary>Answer</summary>

Repository decision versus deployment decision. PulseStream has one repo holding several separately deployed apps.

</details>

2. A build reads `VITE_FEATURE_X`, undeclared in `turbo.json`. Only that variable changes. What happens?

<details><summary>Answer</summary>

Same hash, cache hit, old output replayed with the old value.

</details>

3. Why must `@pulse/ui` be a singleton in Module Federation when React already is?

<details><summary>Answer</summary>

It owns contexts; two copies make two context objects, so the shell's provider never reaches the remote.

</details>

4. Which class API has no hook equivalent?

<details><summary>Answer</summary>

Error boundaries. Keep one class, or use `react-error-boundary`.

</details>

5. Teams want micro-frontends because CI takes 41 minutes. What do you offer?

<details><summary>Answer</summary>

A task graph with caching and affected-only runs, plus lint boundaries and `CODEOWNERS`.

</details>

6. Why 18.3 before 19?

<details><summary>Answer</summary>

It warns about everything 19 removes, so breakage in the second PR is genuinely React 19 behaviour.

</details>

## Key takeaways

1. **Conway's law always wins.** Design team ownership and code boundaries together.
2. **A monorepo is not a monolith.** A few apps in one repo, each a modular monolith inside, is the right default.
3. **The task graph is the real CI fix**: content-hash caching, affected-only runs and a remote cache. Declare every input.
4. **Machines enforce boundaries**: `exports` maps, public `index.ts` files, layer lint rules and a ratchet.
5. **Micro-frontends are an organisational tool with a runtime price.** Use them for genuinely independent regions, with one React.
6. **Migrate like a strangler fig**: inventory, ratchet, codemods, slices behind routes, and a public burn-down.
7. **React 18 to 19 takes two steps**: 18.3 with zero warnings, then 19 with codemods and new error-reporting hooks. Adopt the compiler lint first, opt in gradually and measure.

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
