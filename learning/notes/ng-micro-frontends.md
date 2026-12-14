---
title: Chapter 15 · Monorepos, micro-frontends and many teams
track: Angular
date: 2026-12-01
summary: How QuickCart went from nine teams fighting over one repo and 28-minute builds to an Nx workspace with enforced boundaries and cached affected builds, and then, only where it paid off, a shell with Checkout and Catalog micro-frontends.
---

## In short

Nine teams in one Angular app is an **organisation problem wearing a build-tool costume**. In this chapter you'll fix **boundaries** first (an Nx workspace, library types, tags and the module-boundary lint rule), then **speed** (affected commands and computation caching), and only then ask whether you need **micro-frontends**. For QuickCart the answer turns out to be "two of them": a shell plus Checkout and Catalog remotes loaded with Native Federation. For most teams, the honest answer is "not yet".

## The crisis

**Year 4, week 11. Monday, 09:12.**

QuickCart now has **nine frontend teams**, about 60 engineers, one Git repository and one Angular workspace that still has the bones of Tarun's launch-month prototype. Manav Sethi, the platform engineer on Chetan's team who owns frontend builds and deploys, opens the CI dashboard.

His coffee has gone cold beside a progress bar that has sat at 71% for six minutes. In the build channel, a developer from the Catalog team has posted a single emoji: a skeleton. Nobody laughs, because everyone has been that skeleton this week.

| Number | Value |
|---|---|
| Median pull-request pipeline | **28 minutes** |
| What every PR runs | lint, tests and builds for **everything**: Storefront, Admin, 2,600 spec files |
| Open pull requests | 47, with 11 in the merge queue |

**09:20.** `app.routes.ts` is 640 lines long. 23 PRs touched it last week; 9 hit a merge conflict. On Friday at 18:05, someone resolved one by keeping "their" side and quietly deleted the `returns` route. For **3 hours and 10 minutes**, customers who clicked "Return an item" in their order emails got "Page not found". Ishita, trying to return the headphones from order **QC-20417**, gave up and emailed support.

**09:41.** The release channel:

> **Tarun:** PayGate changed their 3-D Secure redirect. About 4% of card payments now fail at the challenge step. The fix is four lines and tested. When can it ship?
>
> **Manav:** Thursday's release train. Main has Catalog's half-finished filter panel, and QA hasn't signed it off. If I release main today, that goes too.
>
> **Pallavi:** Please, not another hand-built hotfix branch at midnight. Last time it missed a commit and the order summary showed the wrong total for an hour.

**10:05.** Admin's seller-commission export breaks. Yash had fixed a storefront rounding bug in `shared/utils/price.ts`. His IDE updated every call site and all 2,600 tests passed. Nobody told him Admin's export relied on the old four-decimal output, because nobody *knew*: the `shared/` folder has 412 files and no owner. Yash broke no rules. There were no rules.

**11:00.** War room: Naina, Riya, Tarun, Manav, Chetan, the Catalog team lead and you.

> **Catalog lead:** Everyone does micro-frontends now. Give each team its own app and its own deploy.
>
> **Riya:** Nine apps, nine copies of Angular, nine almost-identical headers. Asha downloads all of it on patchy mobile data. I've seen that film.
>
> **Naina:** What does it cost? And what happens at 3 a.m. when one of those apps doesn't load?
>
> **Chetan:** And who gets paged?

You draw three boxes on the whiteboard:
1. **Builds are slow.** A build problem.
2. **Anyone can import anything.** A boundaries problem.
3. **Checkout must ship daily, Catalog weekly, and everybody waits for everybody.** A deployment-coupling problem.

"Only the third box *might* need micro-frontends," you say. "We fix the first two this month, measure, then decide the third with numbers."

Here's the whiteboard as a plan, with each problem matched to its cheapest fix:

```mermaid
flowchart LR
  p1["Builds are slow<br/>28-minute pipelines"] --> f1["Nx affected<br/>and computation caching"]
  p2["Anyone can import anything<br/>412 ownerless shared files"] --> f2["Library types, scope tags<br/>and the boundary rule"]
  p3["Everybody waits for everybody<br/>Checkout daily, Catalog weekly"] --> q3{"Still coupled after<br/>the first two fixes?"}
  q3 -->|"yes, for one domain"| f3["Promote that domain<br/>to a micro-frontend"]
  q3 -->|"no"| f4["Stay a modular monolith"]
```

> **Aha!** "Micro-frontends" is often the answer to a question nobody asked precisely. Write each problem down separately. Most have a far cheaper fix than turning your frontend into a distributed system.

> **Mini-challenge:** The Catalog lead says micro-frontends would have prevented both Friday's missing `returns` route and Yash's rounding bug. Would they?

<details><summary>Answer</summary>

Only one, and not in the way he means. The deleted route came from nine teams editing one hot file; one routes file per domain fixes that, with or without separate deploys. Yash's bug came from an ownerless shared helper with two consumers who didn't know about each other. Split into remotes, each would still use `price.ts`, or worse, each would carry its own copy and quietly disagree. Boundaries and ownership fix that, not runtime composition.

</details>

## How it works in plain English

### Conway's law: the codebase copies the org chart

In 1968, Melvin Conway observed that organisations tend to design systems that mirror their own communication structures. That's **Conway's law**. QuickCart has nine teams but one tangled codebase, so the code doesn't match the org and every team steps on the others' toes.

Picture a restaurant kitchen:
- **Today:** nine chefs, one counter, one unlabelled fridge. Someone uses the pastry chef's butter for garlic bread.
- **A brigade kitchen (a modular monolith):** each chef owns a **station**, the shared pantry has **labelled shelves** with rules, and every plate still leaves through **one pass**.
- **Micro-frontends:** nine **food trucks** side by side. Great for the cooks; the customer queues nine times and gets nine different napkins.

The fix has a name: the **inverse Conway manoeuvre**. Choose team boundaries on purpose, draw code boundaries along the same lines, and let a tool enforce them.

Where the kitchen analogy breaks: chefs stay at their stations for years, but teams reorganise. Name boundaries after **business domains** (checkout, catalog), not after today's team names, so a reorganisation moves ownership lines in CODEOWNERS rather than moving code.

**A worked example.** QuickCart's nine teams don't get nine tags. They get one `scope:` per business domain: `checkout`, `catalog`, `storefront` for the shell and the libraries it hosts, `admin`, and `shared` for the few things everyone needs. Several Admin teams share `scope:admin` because they ship together and sit together; that's Conway's law working *for* you.

> **Boundary check:** Conway's law is a strong tendency, not a physical law. It tells you the code will drift towards the org chart; it doesn't tell you the org chart is right. If two teams constantly need each other's changes, fix the team boundary before you encode it in tooling ([Services: Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart)).

### Monorepo, polyrepo and the "monolith" confusion

- **Monorepo:** many projects in **one Git repository**.
- **Polyrepo:** each project in **its own repository**.
- **Monolith:** the app is **one deployable unit**.

Repo layout and deploy layout are **separate** choices. A monorepo is not a monolith, and eight repos that must release together are a monolith with extra steps.

**The everyday analogy:** one big central library versus a dozen branch libraries. In the central one, a new edition replaces the old on every shelf at once. With branches, each one updates when it gets round to it, and a reader can find three editions of the same book across town.

| | Monorepo | Polyrepo |
|---|---|---|
| **Atomic changes** | One PR changes a library and all its consumers | A release, then N upgrade PRs |
| **Version drift** | Everyone on one version by construction | Every repo drifts at its own pace |
| **Tooling** | **Needs** a smart build tool or CI time explodes | Plain CLI per repo is fine |
| **Access control** | Coarser; use CODEOWNERS and boundary rules | Natural per-repo permissions |
| **Failure mode** | Slow, tangled builds without boundaries | Stale copies and diamond-dependency pain |

QuickCart's pain wasn't the monorepo. It was a monorepo **with no boundaries and a dumb build**.

**Edge cases and exceptions:**

- **Code you must share outside the company.** A library that partners install from npm, or open-source code, still needs a published package, a changelog and semantic versions. Keep it in the monorepo if you like, but release it like a polyrepo.
- **Very large repositories.** At hundreds of thousands of files, plain `git clone` and `git status` slow down. Sparse checkout and partial clone help; QuickCart is nowhere near that size.
- **Access you can't share.** If a contractor may see Admin but not Checkout's payment code, one repository makes that hard. Split that code out, or accept the coarser model knowingly.

### An Nx workspace: apps, libs and the project graph

**Nx** is an open-source build system and monorepo toolkit with deep Angular support. Three ideas do most of the work.

**1. Apps are thin, libraries are thick.** An **app** is something you deploy: bootstrap, top-level routes, config. Everything else lives in **libraries** with a clear purpose and a public API.

```plaintext
quickcart/
├─ apps/
│  ├─ storefront-shell/      bootstrap, layout, top-level routes
│  ├─ checkout-remote/       Checkout micro-frontend (later)
│  ├─ catalog-remote/        Catalog micro-frontend (later)
│  └─ admin/
├─ libs/
│  ├─ checkout/  feature-cart, feature-payment, data-access, ui
│  ├─ catalog/   feature-listing, feature-product, data-access
│  └─ shared/    ui-design-system, util-money, contracts
├─ nx.json
└─ eslint.config.mjs
```

**2. Every project has a `project.json`** with its name, type and **tags**. Modern Nx workspaces often **infer** tasks like `build`, `test` and `lint` from config files, so the file can be tiny.

**3. Nx builds a project graph** from every `import` and every project config. `nx graph` draws it. The first time QuickCart ran it, the room went quiet: `shared` was connected to everything, in both directions.

**In plain English:** Nx reads your code, works out which project uses which, and uses that map to decide what to lint, test, build and cache.

```mermaid
flowchart TB
  subgraph Apps["Apps you deploy"]
    SHELL["storefront-shell"]
    ADMIN["admin"]
  end
  subgraph Checkout["scope checkout"]
    FCART["feature-cart"]
    FPAY["feature-payment"]
    CDA["data-access"]
    CUI["ui"]
  end
  subgraph Shared["scope shared"]
    DS["ui-design-system"]
    MONEY["util-money"]
  end
  SHELL --> FCART
  SHELL --> FPAY
  FCART --> CDA
  FCART --> CUI
  FPAY --> CDA
  CUI --> DS
  CDA --> MONEY
  ADMIN --> MONEY
```

Now Yash's bug is visible **before** it happens: `util-money` has consumers in two scopes, so changing it affects both Storefront and Admin.

> **Boundary check:** the graph is built from what Nx can *see*: static imports, project configuration and declared dependencies. A dynamic `import()` built from a variable, a JSON file read at runtime or a URL fetched over HTTP doesn't appear in it.

> **Try this yourself:** In any Angular CLI workspace, run `npx nx@latest init` (it adds Nx without moving files), then `npx nx graph`. Count the arrows pointing into your biggest shared folder. That's your blast radius.

### Four library types, and who may depend on whom

| Type | What's inside | May depend on | Example |
|---|---|---|---|
| **feature** | Smart, routed components for one use case | feature, ui, data-access, util | `checkout/feature-cart` |
| **ui** | Presentational components: inputs in, outputs out, no HTTP | ui, util | `checkout/ui` |
| **data-access** | HTTP, `httpResource` wrappers, signal stores, DTOs | data-access, util | `checkout/data-access` |
| **util** | Pure functions and types | util | `shared/util-money` |

Think **Lego**: util libraries are bricks, ui and data-access are small builds, features are finished models, apps are the display shelf. A brick never depends on a finished model.

Every library also gets a **scope**: the team or domain that owns it (`scope:checkout`, `scope:admin`, `scope:shared`). **Type** keeps layers clean; **scope** keeps teams out of each other's kitchens. You may depend on your own scope and on `shared`, nothing else.

**A worked example: sorting Checkout's code.** `CartPage` reads the store and handles routing: **feature**. `CartLineRow` takes a line as an input and emits "remove": **ui**. `CartStore` calls the cart API and holds signals: **data-access**. `toMinorUnits(amount)` is a pure function: **util**, and since Admin needs it too, it lives in `shared/util-money`.

**Edge cases and exceptions:**

- **A ui component that wants data.** The moment `CartLineRow` calls `inject(CartStore)`, it has become a feature component. Either move it, or keep it presentational and pass the data in.
- **Too many tiny libraries.** One library per component makes navigation miserable and the graph unreadable. Start with one library per type per domain and split when a library gets two clear purposes.

> **Mini-challenge:** Checkout's new `DeliveryEstimate` component shows "Arrives Thursday" on the cart page. It calls a delivery API and formats the date. Which library type, and is there a better split?

<details><summary>Answer</summary>

As written it's a **feature** component, because it fetches data. A cleaner split: the HTTP call goes into `checkout/data-access`, the date formatting into a **util** function, and the component becomes **ui**, taking the estimate as an input. Then Admin can reuse the formatter without touching Checkout's API.

</details>

### Public APIs: `index.ts` is the shop counter

Each library exports what others may use from one file, `src/index.ts`. Customers buy at the **counter**; they don't walk into the **stockroom**, so the shop can reorganise the stockroom freely.

```ts
// libs/checkout/data-access/src/index.ts
export { CartStore } from './lib/cart-store';
export type { CartLine } from './lib/cart-models';
// Not exported: DTOs, the HTTP mapper, the retry helper. They're stockroom.
```

The path alias `@quickcart/checkout/data-access` points at that one file, so a deep import into `src/lib/...` doesn't even resolve.

> **Watch out!** Keep barrels **small**. An `index.ts` re-exporting 200 files invites circular imports, slows test runs and hides what the library is for. A huge public API usually means two libraries.

**Edge cases and exceptions:**

- **`export *` leaks the stockroom.** A wildcard export from a file that later grows a helper publishes that helper too. Name what you export.
- **Relative deep imports.** A path alias can't stop `../../checkout/data-access/src/lib/dto`. The boundary rule below catches relative imports that cross a project boundary.

### Tags and the module-boundary rule

Tags are just labels until the ESLint rule **`@nx/enforce-module-boundaries`** (from `@nx/eslint-plugin`) enforces them. On every import it looks up the source and target projects in the graph, reads their tags and checks your `depConstraints`.

When Yash, working in an Admin feature, imports from `@quickcart/checkout/ui`, lint fails with a message along the lines of *"A project tagged with scope:admin can only depend on libs tagged with scope:admin, scope:shared"*. The PR goes red before a reviewer opens it. The rule also flags **circular dependencies** between projects, **relative imports** that cross a project boundary, and **banned external packages** per tag (for example, no `@angular/common/http` in `type:util`).

```mermaid
flowchart LR
  F["type feature"] --> U["type ui"]
  F --> D["type data-access"]
  F --> UT["type util"]
  U --> UT
  D --> UT
  U -.->|"lint error"| D
  UT -.->|"lint error"| F
```

> **Aha!** Boundaries turn a **code review opinion** ("please don't import that from there") into a **build fact**. Reviewers stop being border guards.

**Edge cases and exceptions:**

- **Constraints combine.** A project tagged `scope:checkout` and `type:feature` must satisfy **every** constraint that matches one of its tags, so a feature in Checkout can import only libraries that are both an allowed type and an allowed scope.
- **Exceptions creep.** The `allow` list exists for genuine one-offs. Treat each entry like a database migration: reviewed by the platform team, with a reason in the pull request and a date to remove it.
- **Untagged projects.** A new library without tags may be rejected or ignored depending on your configuration. Make the generator add tags, and fail CI on untagged projects.

> **Boundary check:** the rule sees **imports**. It can't see a runtime federation load, a copied file, an HTTP call to another team's API, or a CSS selector that reaches into another team's markup. Those need contracts, CODEOWNERS and review.

### Affected: only check what your change can break

`nx affected` finds the **base** commit (where your branch left `main`) and the **head** commit, lists the changed files, maps them to projects, then walks the graph **upwards** to every dependent project. Only those get linted, tested and built.

```mermaid
flowchart LR
  CH["Changed file in<br/>checkout data-access"] --> DA["checkout-data-access"]
  DA --> FC["checkout-feature-cart"]
  DA --> FP["checkout-feature-payment"]
  FC --> CR["checkout-remote"]
  FP --> CR
  subgraph Skipped["Not affected, skipped"]
    CAT["catalog-remote"]
    ADM["admin"]
    DSYS["shared-ui-design-system"]
  end
```

A Checkout-only change now touches 4 projects instead of 31. A change to `util-money` still lights up half the graph, which is right: that change *is* risky, and now everyone can see it.

**The everyday analogy:** after a plumber changes one pipe, the building inspector checks that pipe and every flat downstream of it, not the whole tower block. Where the analogy breaks: change the water main itself (the lockfile, `tsconfig.base.json`, `nx.json`) and every flat is downstream.

**Edge cases and exceptions:**

- **Workspace-wide files.** Editing `nx.json` or the root TypeScript config marks everything affected. That's correct, not a bug; batch those changes.
- **A dependency bump.** Changing one package in `package.json` affects the projects that use it; recent Nx versions work this out from the graph rather than rebuilding everything (check your version's behaviour).
- **The wrong base on `main`.** If the base is "the previous commit" and the previous pipeline failed, its changes are never re-checked. `nx-set-shas` uses the last **successful** run as the base for exactly this reason.

> **Watch out!** `affected` is only as smart as your graph. If a project reads a JSON file at runtime or depends on something Nx can't see through an import, declare an **implicit dependency** or a task **input**, or Nx will skip a project your change actually breaks.

### Computation caching: never build the same thing twice

Before running a task, Nx **hashes** everything that could change its result: the project's sources and its dependencies' sources, relevant config and the lockfile, declared environment variables, and the command itself. If it has seen that hash before, it **restores the outputs** and **replays the logs** instead of running anything. It's a teacher who recognises the exact same homework and hands back the marked copy.

**A worked example: the re-run that mostly didn't run.** A Checkout pull request fails one flaky test. Tarun's team fixes the test and pushes. Spec files aren't build inputs, so all four builds hash to values the remote cache already holds and restore in seconds; only lint and tests for the one changed project actually run. The six-minute pipeline drops to about two (illustrative), most of it installing dependencies.

```mermaid
sequenceDiagram
  participant D as Developer or CI
  participant N as Nx
  participant L as Local cache
  participant R as Remote cache
  D->>N: nx build checkout-remote
  N->>N: hash sources, deps, config, env and command
  N->>L: look up the hash
  L-->>N: miss
  N->>R: look up the hash
  R-->>N: hit, outputs and logs
  N-->>D: restore dist and replay logs in seconds
```

The **local cache** helps when you switch branches. The **remote cache** is shared by every CI agent and, optionally, every laptop. Nx's hosted product, **Nx Cloud**, offers remote caching and distributed task execution; Nx also documents self-hosted options. Packaging and licensing have changed over time, so check the Nx remote-cache docs for what's current.

**Edge cases and exceptions:**

- **An undeclared environment variable.** If the build reads `API_BASE_URL` but the task inputs don't list it, a staging build and a production build hash the same. The cache can hand production the staging artefact. Declare every variable a task reads.
- **Non-deterministic outputs.** A build that stamps the current time into a file never produces the same output twice, which confuses anyone comparing artefacts. Stamp versions from the commit, not the clock.
- **Cache misses that should be hits.** If the hash includes the absolute path or an untracked generated file, every agent misses. `nx show project <name>` and the task's hash details show what went in.

> **Watch out!** A remote cache is a **supply-chain surface**: whoever can write to it can ship code. Let only trusted CI write, give developers read-only access, and read Nx's guidance on cache security first.

### Where the 28 minutes went

Here's a typical single-team pull request before and after. The numbers are illustrative but realistic for a workspace this size.

| Step | Before (everything, no cache) | After (affected + cache) |
|---|---|---|
| Install dependencies | 3 min | 1 min |
| Lint | 6 min, all projects | under 1 min, 4 projects |
| Unit tests | 11 min, 2,600 spec files | 2 min, 180 spec files, many cached |
| Production builds | 8 min, both apps | 2 min, one app, libraries cached |
| **Total median** | **28 min** | **about 6 min** |

Same tests, same safety. CI just stopped redoing work whose answer it already knew.

The `app.routes.ts` conflicts vanished for a different reason. The shell's route file shrank from 640 lines to 31: **one line per domain**, each lazy-loading that domain's own routes file, owned by that team in CODEOWNERS. Nine teams stopped sharing one hot file.

> **Boundary check:** affected plus caching shrinks the work per pull request; it doesn't shrink the work per **release**. Release pipelines still build every deployable from scratch or from a trusted cache, and a change to `util-money` still costs most of the original time, because most of the graph really is affected.

### What a micro-frontend really is

Six weeks later, builds are fast and boundaries are enforced. But Tarun's 4-line fix would *still* wait for Thursday, because the storefront is still **one deployable**.

A **micro-frontend** is a piece of UI that is **built, tested and deployed independently** by the team that owns it, then **composed** with other pieces into what feels like one app. The key word is *deployed*: if two pieces always ship together, they aren't micro-frontends.

Vocabulary:
- **Shell** (or **host**): the app the user loads. It owns layout, navigation, auth and top-level routes.
- **Remote:** an independently deployed piece the shell loads, such as Checkout.
- **Exposed module:** what a remote offers, typically its route list.
- **Shared dependencies:** packages loaded **once** and used by everyone (Angular, RxJS, the design system).

Here's Tarun's PayGate fix from 09:41, before and after Checkout became a remote:

| Step | One deployable | Checkout as a remote |
|---|---|---|
| Fix ready and tested | Monday 09:41 | Monday 09:41 |
| Waits for | Thursday's train and Catalog's QA sign-off | Checkout's own pipeline |
| Reaches customers | Thursday's release | Monday, within two hours |
| Payments failing at the challenge step meanwhile | About 4%, for three more days | About 4%, for under two more hours |

**Good reasons** to pay for them: **independent deploys** (Checkout's hotfix shouldn't wait for Catalog's QA), **team autonomy** for a domain owned end to end including on-call, **incremental migration** of a legacy app ([Chapter 17](#ng-migration)), and **embedding** in hosts you don't control.

**Fake reasons:** "builds are slow" (use affected and caching), "the code is a mess" (use boundaries; a distributed mess is worse), "teams break each other" (boundaries, CODEOWNERS, contract tests) and "we want three frameworks on one page" (Asha downloads all three).

> **Mini-challenge:** Two of QuickCart's hypothetical remotes, Reviews and Product Details, have been deployed together in every release for six months because Product Details reads Reviews' internal store. What are they, really?

<details><summary>Answer</summary>

One micro-frontend split across two pipelines: a distributed monolith in miniature. Either merge them into one remote or library, or give them a real contract (an API or a versioned event) so they can genuinely ship apart. Separate pipelines alone don't make independent deploys.

</details>

### The bill: what micro-frontends cost

| Cost | What it looks like |
|---|---|
| **Version skew** | Shell on Angular 22.2, Checkout on 22.3, Catalog still on 21. Shared singletons can't satisfy everyone. |
| **Duplicate framework bytes** | A misconfigured remote ships its own Angular; Asha downloads it twice. |
| **UX drift** | Three slightly different buttons, two date formats, focus styles that change between routes. |
| **Runtime integration failures** | Everything built and tested fine, but in production a remote's metadata returns 404 and the page is blank. |
| **Harder debugging** | One stack trace, two builds, two source maps, two pipelines. "Which Checkout was this user on?" |
| **Duplicated cross-cutting work** | Auth, analytics, i18n, error handling and flags must behave the same everywhere. |
| **Testing the composition** | Each remote's tests pass; nobody tests shell plus remotes together until production does. |

**A worked example: the cost that hides in the network tab.** Say a remote's federation config forgets to share `@angular/core`. Everything works. But Asha's phone now downloads, parses and runs a second copy of the framework before Checkout appears, on mobile data, and the composition also has two injector worlds. No test fails; the only signal is a slower checkout in real-user metrics. That's why the guardrails ask someone to *look* at the network tab.

> **Boundary check:** most of these costs don't show up on day one. They grow with every remote, every release and every year the remotes drift apart, which is why "it worked in the spike" proves very little.

### Run-time integration with Native Federation

There are five ways to stitch frontends together (build-time packages, run-time federation, web components, iframes, and server or edge composition; compared in the trade-offs section). Run-time federation is the one QuickCart needed.

**Native Federation** (`@angular-architects/native-federation`) is a community library from the Angular Architects team. It brings the Module Federation *mental model* to Angular's **esbuild-based application builder**, using web standards: **ES modules** and **import maps**. An import map is a JSON object the browser understands natively: "when code imports `@angular/core`, fetch it from *this* URL". If everyone resolves through the same entry, Angular loads **once**.

**The everyday analogy:** a hotel concierge with one printed list of addresses. Every guest who asks for "the station" gets sent to the same station, so nobody wanders off to a different one. Where the analogy breaks: if two guests insist on different stations (incompatible versions), the concierge must either refuse one (`strictVersion`) or quietly send them to two places (a second copy).

1. **Build.** Each project has a `federation.config.js` listing what it **exposes** (a remote's routes) and what it **shares**. The build emits normal bundles plus `remoteEntry.json`, describing exposed modules and shared package versions.
2. **Startup.** The shell's `main.ts` calls `initFederation('federation.manifest.json')` **before** bootstrapping Angular. The manifest maps remote names to `remoteEntry.json` URLs.
3. **Negotiation.** Native Federation reads the remotes' metadata and builds an import map. Compatible shared packages resolve to a **single** copy.
4. **Navigation.** On `/checkout`, `loadChildren` calls `loadRemoteModule('checkout', './routes')` and the remote's routes render inside the shell's `<router-outlet>`.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Shell
  participant M as Manifest
  participant R as Checkout remoteEntry.json
  participant C as Checkout chunks
  B->>S: load index.html and main.js
  S->>M: fetch federation.manifest.json
  M-->>S: URLs for checkout and catalog
  S->>R: fetch remote metadata
  R-->>S: exposed modules and shared versions
  S->>S: build import map, bootstrap the shell
  B->>S: user clicks Checkout
  S->>C: import the exposed routes
  C-->>S: CHECKOUT_ROUTES
  S-->>B: render checkout inside the shell layout
```

Three settings matter:
- **`shareAll` vs `share`.** `shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' })` shares every dependency in `package.json`; `share({...})` lists packages one by one. Start with `shareAll` plus a `skip` list.
- **`singleton: true`**: exactly one runtime copy. Essential for `@angular/*`, `rxjs` and your shared contracts library. Two copies of Angular mean two DI worlds and `inject()` errors that make no sense.
- **`strictVersion: true`**: on a mismatch, fail **loudly** instead of quietly loading a second copy.

The **manifest** is plain JSON, so each environment gets its own without a rebuild. Deploying Checkout means uploading new files under `/remotes/checkout/` with `remoteEntry.json` served **uncached**. The shell doesn't change: that's Tarun's independent deploy. ([Chapter 16](#ng-azure-deploy) covers hosting and caching on Azure.)

> **Try this yourself:** Point one manifest entry at a URL that returns 404 and reload the shell. Depending on the version and settings, that remote is either skipped with a console error or breaks startup. Find out **which** in staging, before 3 a.m. finds out for you.

**Edge cases and exceptions:**

- **A cached `remoteEntry.json`.** If a CDN caches the metadata, the shell keeps loading last week's Checkout after a deploy, or worse, metadata pointing at chunks that no longer exist. Serve metadata `no-cache` and keep old hashed chunks for a while after each deploy.
- **Packages that shouldn't be shared.** `shareAll` also tries to share Node-only or test-only packages. Put them in `skip`, and check the build's shared list once per upgrade.
- **Content Security Policy.** The shell injects an import map at runtime, so a strict CSP must allow it (a nonce or hash, depending on how your version injects it; check the README). Test the composed app under the production CSP, not a relaxed staging one.

### Module Federation, Angular Elements, iframes and edge composition

**Module Federation** is the original idea from webpack 5: a host loads remote bundles at runtime and negotiates shared dependencies. It also runs on **Rspack**, a fast webpack-compatible bundler. Angular's default builder is esbuild, so for Angular you get Module Federation **through Nx**, which provides host and remote generators, a dev server that serves them together, and webpack- or Rspack-based builds (check the Nx docs for current generator names). Choose it if you already live in webpack or Rspack, or have React remotes using Module Federation. Choose Native Federation to stay on the CLI's default builder.

**Angular Elements** (`@angular/elements`) wraps a component as a **custom element**, a real browser tag like `<qc-mini-cart>`. Inputs become properties and dash-case attributes (`itemCount` becomes `item-count`); outputs become DOM `CustomEvent`s with the value in `event.detail`. It's ideal when the **host isn't Angular**: marketing's CMS pages want the live mini-cart, and [Chapter 17](#ng-migration) drops Angular 22 widgets into NorthStar's old portal. As a main Angular-in-Angular strategy it's weak: each element bundle usually ships **its own Angular runtime**, attributes are strings, and the host owns the URL. Signal inputs and outputs work with Elements in current versions; check the Elements guide if you're on an older release.

Think of an Angular Element as a vending machine placed in someone else's lobby: self-contained, with its own power supply (its own Angular runtime), and the building only has to provide a plug. Where the analogy breaks: every extra machine brings its own power supply, so three Angular widgets on one CMS page can mean three runtimes, unless they're bundled into one element build.

**Iframes** give the strongest isolation: separate document, JavaScript, CSS, even origin. Perfect for **untrusted or third-party** UI such as PayGate's hosted card fields, where QuickCart must never touch the card number. Painful for your own UI: unknown content height, hand-synced deep links and Back button, harder focus and screen-reader flow, and `postMessage` with origin checks on every message.

**Server or edge composition** splits the site **by URL** before JavaScript runs: a CDN sends `/checkout/*` to one app and everything else to another. There's no runtime integration at all, which makes it the simplest option. The price is a full page load between sections and duplicated header and footer.

> **Boundary check:** iframes isolate code, not consequences. A slow or broken iframe still makes the page feel broken, and an iframe can't show a dialog over the host page. Edge composition shares cookies across paths on one hostname, so a session cookie set by one app is visible to the other; scope cookies by path or keep both apps equally trusted.

### Routing across remotes

Think of a shopping mall. The **mall** (shell) owns entrances, corridors and the directory board. Each **shop** (remote) owns its floor plan. The directory says "Checkout: second floor", not where every shelf is.

- The **shell** owns `provideRouter(...)` and top-level paths: `catalog`, `checkout`, `account`.
- Each **remote** exposes a `Routes` array (`CHECKOUT_ROUTES`) and never calls `provideRouter` when mounted; only its standalone dev bootstrap does.
- Cross-remote links use **absolute** URLs (`routerLink="/checkout"`).
- Route-level `providers` give a remote its own **environment injector** ([Chapter 4](#ng-di)). Services shared with the shell come from a shared **singleton** library.

When `loadChildren` returns fallback routes (as QuickCart's loader does when a remote fails), the router **caches** that result for the session. If Checkout was down on the first click, the shopper keeps seeing the fallback until a full reload, so the fallback page's "Try again" button should reload the page.

**Edge cases and exceptions:**

- **A loader that throws** instead of returning fallback routes leaves the router free to try again on the next navigation, but the browser may remember the failed module download, and the shopper sees a navigation error in the meantime. Catching and returning a fallback, then reloading, is the predictable path.
- **Relative links inside a remote.** `routerLink="payment"` inside Checkout resolves against Checkout's own mount point, which is what you want. A remote should never hard-code the shell's prefix (`/checkout/payment`) for its own pages, or remounting it at `/basket` breaks every link.
- **Guards live in the shell** for anything that protects a whole area (signed-in only). A remote can add guards for its own steps, but it must never be the only line of defence; the API is.

### Talking across remotes: share contracts, not state

The shell, Checkout and Catalog share a few facts: cart count, signed-in user, locale, currency. Three good channels, in order:

1. **The URL.** Filters, selected product, flow step. Shareable, survives reloads, needs no shared code.
2. **DOM custom events.** Checkout dispatches `qc:cart-changed` on `window`; the shell's header badge listens. Version the payload.
3. **A tiny shared singleton library** (`@quickcart/shared/contracts`): event names, typed payloads and **read-only** signals the shell provides.

Avoid **shared mutable state**: a global store the shell and three remotes all write to. It becomes [Chapter 10](#ng-state)'s god service, except the writers now deploy on **different days**. Catalog changes the store's shape on Tuesday; Checkout, on last week's build, writes the old shape on Wednesday. That bug exists only in production, only between two specific deploys.

**The everyday analogy:** a noticeboard versus a shared diary. Anyone can pin a notice in an agreed format, and readers decide what to do with it. A shared diary that everyone writes in ends up with three people's handwriting on one line, and nobody can tell which entry is current.

Here's the race the first bullet below describes, and the fix: one long-lived listener that remembers.

```mermaid
sequenceDiagram
  participant CO as Checkout remote
  participant W as window
  participant SC as Shell cart summary
  participant MD as Mini-cart drawer
  Note over SC: created at shell startup, loads the count, then listens
  CO->>W: dispatch qc:cart-changed, 3 items
  W-->>SC: count is now 3
  Note over MD: drawer is lazy, created later, missed the event
  MD->>SC: read the count signal
  SC-->>MD: 3, the latest value
```

**Edge cases and exceptions:**

- **Events aren't remembered.** A DOM event reaches only listeners that exist **at that moment**. A component created later, such as a lazily loaded mini-cart drawer, misses everything before it. Use events for "something happened", and let one long-lived shell service listen from startup and hold "what's true now" in a read-only signal.
- **Changing a payload.** Adding a field to `CartChangedDetail` is safe. Renaming `itemCount` breaks every listener on an older build. Ship `version: 2` alongside version 1 for one release cycle, then retire the old one.
- **Events on the server.** During SSR there's no `window`, which is why `dispatchQuickCartEvent` checks for it and does nothing.

> **Aha!** **Share contracts, not state.** A versioned event can be tested. A shared mutable object can only be argued about.

### Dependency and version policy

QuickCart's policy fits on one card:
- **One Angular major** across shell and remotes, upgraded in **lockstep** within one release window; the shell releases last.
- Shared singletons match in production; `strictVersion` makes mismatches fail in staging.
- The contracts library changes **additively** only. Removing a field takes two releases.
- Dependency bots group all `@angular/*` packages into one update.
- Each remote publishes its build version, and the shell logs it with every error.

**The everyday analogy:** an orchestra tunes to one note before the concert. Each player can practise alone all week, but on the night everyone plays at the same pitch, and the leader tunes last.

Angular's annual major cadence (one major every 12 months since v22) makes lockstep upgrades far less painful.

> **Mini-challenge:** Angular 23 ships. Checkout's team wants to upgrade straight away to use a new forms feature; the shell team can't start for three weeks. With `singleton` and `strictVersion` on, what happens if Checkout deploys first?

<details><summary>Answer</summary>

The versions no longer match, so `strictVersion` makes the mismatch fail loudly instead of loading a second Angular. Depending on version and settings, that means a startup error or Checkout falling back to its "unavailable" route, in production. That's why the policy says the shell releases **last** and everyone upgrades within one window: Checkout waits, or the upgrade is done together.

</details>

### Micro-frontends and SSR

The storefront is server-rendered ([Chapter 12](#ng-ssr)), and SSR plus run-time federation is one of the sharpest edges here: the server must load remote code too, and hydration must find identical markup. Native Federation documents SSR and hydration support, but the mechanics have changed between versions, so treat the README for your version as the source of truth and **spike it**. QuickCart spiked one Catalog route for two weeks, measured LCP on Asha's phone profile, and kept a fallback: Catalog only ships weekly, so it can be compiled back into the shell if needed.

> **Boundary check:** a successful spike proves one route on one version. Re-run the measurement after every Angular or Native Federation upgrade, because SSR plus federation is exactly where versions change behaviour.

### QuickCart's final shape

- **One Nx monorepo**; nine teams as tagged libraries.
- **A storefront shell** owned by Riya's Storefront Core team: layout, header, auth, home, search and accounts, compiled in.
- **Two remotes** via Native Federation: **Checkout** (Tarun's team) deploys **daily** with its own pipeline and on-call; **Catalog** deploys **weekly** with merchandising sign-off and no longer blocks anyone.
- **Seven teams stay as libraries.** No remote, no extra pipeline, no runtime risk.
- **One Angular element**, `qc-mini-cart`, for marketing's CMS pages.

```mermaid
flowchart TB
  USERS["Shoppers"] --> SHELL["Storefront shell<br/>layout, header, auth, routes"]
  subgraph ShellDeploy["Shell deploy, Storefront Core"]
    SHELL --> LIBS["Home, Search, Accounts<br/>compiled-in libraries"]
  end
  SHELL -.->|"loadRemoteModule"| CO["Checkout remote<br/>deploys daily"]
  SHELL -.->|"loadRemoteModule"| CA["Catalog remote<br/>deploys weekly"]
  subgraph Singletons["Shared singletons"]
    NG["Angular and RxJS"]
    DSYS["Design system"]
    CON["Shared contracts"]
  end
  SHELL --> Singletons
  CO --> Singletons
  CA --> Singletons
  CMS["Marketing CMS pages"] --> MINI["qc-mini-cart element"]
```

| Metric | Week 11 | Week 23 |
|---|---|---|
| Median PR pipeline | 28 min | about 6 min |
| Merge conflicts in `app.routes.ts` per week | 9 | 0 |
| Teams releasing on their own schedule | 0 of 9 | 2 of 9, by choice |
| Tested Checkout fix to customers | up to 4 days | under 2 hours |
| Copies of Angular per page | 1 | still 1 |

Naina's 3 a.m. question now has a written answer: if Checkout's remote fails, the shell shows "Checkout is temporarily unavailable, your cart is saved", logs the remote's version, and pages **Checkout's** on-call, not the shell team's.

> **Mini-challenge:** Catalog wants a "recently viewed" strip inside Checkout's confirmation page, and proposes that Checkout import Catalog's remote module at runtime. What's wrong with that, and what would you do instead?

<details><summary>Answer</summary>

A remote-to-remote runtime import creates a **hidden deploy dependency**: Checkout's confirmation page breaks whenever Catalog is down or changes its exposed API, and neither team's tests cover the combination.

Better, in order:
1. Make it a **build-time** library (for example `catalog/ui-recently-viewed`, with a reviewed boundary exception) that Checkout compiles in and upgrades when it chooses.
2. If it must update independently, let the **shell** own that slot around the confirmation route, so Checkout never knows Catalog exists.
3. Either way, data flows through a contract (an API or the contracts library), never through Catalog's internal store.

</details>

## Modern vs legacy, and the trade-offs

### Nx monorepo, boundaries and caching vs a plain workspace

| | Nx workspace with boundaries | Affected plus caching |
|---|---|---|
| **Why** | Ownership, layers and public APIs become enforced facts | CI time grows with the size of the change, not the repo |
| **When to use** | Two or more teams, or several apps sharing code | Any monorepo with more than a handful of projects |
| **When NOT to use** | One team, one app, fast builds: the Angular CLI alone is simpler (add Nx later with `nx init`) | Never skip a full build of a deployable at release time (it'll mostly hit the cache anyway) |
| **Pros** | Lint-time errors instead of review fights; safe refactors behind `index.ts`; generators keep structure consistent | Minutes instead of half-hours; local reuse of CI results |
| **Cons** | Another tool to learn and upgrade; boundary exceptions need governance; too many tiny libraries hurt navigation | Depends on honest inputs; a remote cache needs a trust model |

> **Legacy vs modern:** Older Angular monorepos used a CLI workspace with **ng-packagr** libraries published to a private registry ("publish, then bump the version in N apps"), and a `SharedModule` declaring 140 things that everything imported ([Chapter 1](#ng-mental-model)). Nx libraries are consumed **from source**, so a change and all its consumers move in one PR, and standalone imports pull exactly one symbol from one public API. Turborepo, Bazel, Rush and npm workspaces are alternatives; Nx has the deepest Angular integration.

### Micro-frontends vs a modular monolith

| | |
|---|---|
| **Why** | Independent deploys and team autonomy for domains with genuinely different release needs |
| **When to use** | Several teams; at least one domain needs its own cadence; a platform team owns the shell, shared dependencies and manifest |
| **When NOT to use** | One or two teams; problems that are really slow builds or missing boundaries; SEO-critical pages without a proven SSR spike; nobody to own the platform |
| **Pros** | Ship on your own schedule; smaller blast radius per deploy; incremental migrations |
| **Cons** | Version skew, duplicate bytes, UX drift, runtime failures, harder debugging, more pipelines |

### Integration options compared

| | Native Federation | Module Federation via Nx | Angular Elements | Iframes | Edge composition |
|---|---|---|---|---|---|
| **Builder** | CLI esbuild builder | webpack or Rspack | Any | Any | Any |
| **One copy of Angular** | Yes, import maps | Yes, federation runtime | Not by default | No | No |
| **Isolation** | Low | Low | Medium (Shadow DOM) | High | High |
| **Routing** | Shell mounts remote routes | Shell mounts remote routes | Host owns the URL | Manual sync | Separate pages |
| **Best for** | Angular shell, Angular remotes | webpack or Rspack estates | Non-Angular hosts | Untrusted UI | Whole-path splits |
| **Main risk** | Shared-version skew | Same, plus bundler config | Bundle size, string attributes | UX and a11y | Full page loads |

The same options on two axes, with plain build-time libraries added for comparison. The placements are judgement calls:

```mermaid
quadrantChart
  title Isolation against how seamless the result feels
  x-axis Low isolation --> High isolation
  y-axis Seams the shopper notices --> Feels like one app
  quadrant-1 Hard to get
  quadrant-2 Same framework composition
  quadrant-3 Worst of both
  quadrant-4 Strong walls and visible joins
  Libraries compiled in: [0.05, 0.95]
  Native Federation: [0.15, 0.85]
  Module Federation via Nx: [0.22, 0.78]
  Angular Elements: [0.45, 0.6]
  Iframes: [0.9, 0.25]
  Edge composition: [0.82, 0.12]
```

> **Legacy vs modern:** Before the esbuild builder became the default in Angular 17, Angular micro-frontends meant webpack Module Federation and remotes exposing NgModules. Today a remote exposes a plain `Routes` array of standalone components, and Native Federation keeps you on the default builder. The **costs** are about distribution, not tooling, so they haven't changed.

**Other frameworks:** React teams commonly use Module Federation (webpack or Rspack) or the framework-agnostic orchestrator single-spa; the trade-offs are identical. Vue has `defineCustomElement`. Svelte and Solid compile to tiny runtimes, so their web components are cheap to embed, while Angular Elements carry Angular's runtime and are heavier per widget.

### When NOT to use micro-frontends: the decision table

| Your situation | Recommendation |
|---|---|
| One or two teams | Modular monolith |
| CI is slow | Nx affected plus caching |
| Teams break each other's code | Library types, tags, the boundary rule, CODEOWNERS |
| Merge conflicts in shared route files | One routes file per domain; one line per domain in the shell |
| Everyone can share one train if unfinished work hides behind flags | Trunk-based development and feature flags (see [zero-downtime deployments](#services-deployments)) |
| One domain truly needs its own cadence, owner and on-call | Promote **that one domain** to a remote |
| Migrating a legacy app route by route | Federation or Elements, temporarily, with an end date |
| A non-Angular host needs one widget | Angular Elements |
| Untrusted or third-party UI | Iframe |
| SEO-critical pages, no proven SSR-with-federation spike | Keep them in the shell |

> **Mini-challenge:** Admin's sellers team asks for its own remote "so we can move faster". They ship with the rest of Admin every week, have no separate on-call, and their real complaint is a 20-minute Admin pipeline. What do you recommend?

<details><summary>Answer</summary>

Stay a library. Every row of the decision table points that way: the pain is CI time (affected plus caching), there's no different cadence and no end-to-end owner for an extra runtime. Revisit if they later need to ship daily while the rest of Admin can't.

</details>

> **How to choose:** Start with a **modular monolith in Nx**. Promote a domain to a **remote** only when it has a different release cadence **and** an end-to-end owner **and** someone owns the shell and shared dependencies. Use **Native Federation** on the esbuild builder, **Module Federation via Nx** if you live in webpack or Rspack, **Elements** for non-Angular hosts, **iframes** for untrusted UI and **edge composition** for whole-path splits. Every year, ask whether each remote still earns its keep.

## The production code

All code targets Angular 22 and uses the CLI's v20+ file naming (`cart-page.ts`, not `cart-page.component.ts`; older projects use `.component.ts`). Nx and Native Federation config is marked **shape only** where options vary between versions; generate the real files with the official generators, then compare.

### 1. Workspace config: `nx.json`

**nx.json** (shape only; check the Nx docs for your version)

```json
{
  "$schema": "./node_modules/nx/schemas/nx-schema.json",
  "defaultBase": "main",
  "namedInputs": {
    "default": ["{projectRoot}/**/*", "sharedGlobals"],
    "production": [
      "default",
      "!{projectRoot}/**/*.spec.ts",
      "!{projectRoot}/tsconfig.spec.json",
      "!{projectRoot}/eslint.config.mjs"
    ],
    "sharedGlobals": ["{workspaceRoot}/.github/workflows/ci.yml"]
  },
  "targetDefaults": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["production", "^production"],
      "cache": true
    },
    "test": {
      "inputs": ["default", "^production"],
      "cache": true
    },
    "lint": {
      "inputs": ["default", "{workspaceRoot}/eslint.config.mjs"],
      "cache": true
    }
  },
  "parallel": 4
}
```

`production` inputs exclude spec files, so editing a test doesn't invalidate the **build** cache; `^production` means "my dependencies' production inputs". Remote caching is configured separately, with its token in a CI secret, never in this file.

### 2. Project tags: `project.json`

**libs/checkout/data-access/project.json**

```json
{
  "name": "checkout-data-access",
  "$schema": "../../../node_modules/nx/schemas/project-schema.json",
  "sourceRoot": "libs/checkout/data-access/src",
  "projectType": "library",
  "prefix": "qc",
  "tags": ["scope:checkout", "type:data-access"]
}
```

**apps/checkout-remote/project.json** (shape only; the Native Federation setup schematic rewires the build target for you)

```json
{
  "name": "checkout-remote",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "application",
  "sourceRoot": "apps/checkout-remote/src",
  "prefix": "qc",
  "tags": ["scope:checkout", "type:app"],
  "targets": {
    "build": {
      "executor": "@angular-architects/native-federation:build",
      "options": {},
      "configurations": {
        "production": { "target": "checkout-remote:esbuild:production" },
        "development": { "target": "checkout-remote:esbuild:development", "dev": true }
      },
      "defaultConfiguration": "production"
    }
  }
}
```

Native Federation's builder **wraps** the normal esbuild application build (here a target called `esbuild`) and adds the federation metadata. Generate libraries with `nx g @nx/angular:library` and pass `--tags`; flags differ between Nx versions, so use `--dry-run` first.

### 3. The boundary rule: `eslint.config.mjs`

**eslint.config.mjs** (flat config; shape only, check the Nx docs for the exact preset names)

```ts
import nx from '@nx/eslint-plugin';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  { ignores: ['**/dist', '**/out-tsc'] },
  {
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [],
          depConstraints: [
            // Layers: what kind of thing may depend on what
            { sourceTag: 'type:app', onlyDependOnLibsWithTags: ['type:feature', 'type:ui', 'type:data-access', 'type:util'] },
            { sourceTag: 'type:feature', onlyDependOnLibsWithTags: ['type:feature', 'type:ui', 'type:data-access', 'type:util'] },
            { sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui', 'type:util'] },
            { sourceTag: 'type:data-access', onlyDependOnLibsWithTags: ['type:data-access', 'type:util'] },
            {
              sourceTag: 'type:util',
              onlyDependOnLibsWithTags: ['type:util'],
              bannedExternalImports: ['@angular/common/http', '@ngrx/*'],
            },

            // Ownership: who may depend on whom
            { sourceTag: 'scope:checkout', onlyDependOnLibsWithTags: ['scope:checkout', 'scope:shared'] },
            { sourceTag: 'scope:catalog', onlyDependOnLibsWithTags: ['scope:catalog', 'scope:shared'] },
            { sourceTag: 'scope:admin', onlyDependOnLibsWithTags: ['scope:admin', 'scope:shared'] },
            { sourceTag: 'scope:storefront', onlyDependOnLibsWithTags: ['scope:storefront', 'scope:shared'] },
            { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
          ],
        },
      ],
    },
  },
];
```

Notice there's no rule letting `scope:storefront` import `scope:checkout`. The shell reaches Checkout only through **federation at runtime**, never through an `import`. That's what keeps Checkout independently deployable: if the shell could import Checkout's code, Checkout changes would be baked into shell builds again.

### 4. Ownership: CODEOWNERS

**.github/CODEOWNERS**

```plaintext
/apps/storefront-shell/                 @quickcart/storefront-core
/apps/checkout-remote/                  @quickcart/checkout
/apps/catalog-remote/                   @quickcart/catalog
/libs/checkout/                         @quickcart/checkout
/libs/catalog/                          @quickcart/catalog
/libs/shared/util-money/                @quickcart/storefront-core @quickcart/admin-sellers
/libs/shared/contracts/                 @quickcart/storefront-core @quickcart/checkout @quickcart/catalog
/eslint.config.mjs                      @quickcart/platform
/nx.json                                @quickcart/platform
```

`util-money` now has two owning teams, one per consumer scope. Yash's rounding fix would have pulled in an Admin reviewer automatically.

### 5. CI: affected tasks with caching

**.github/workflows/ci.yml**

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  affected:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0            # affected needs history to find the base commit

      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm

      - run: npm ci

      # Sets NX_BASE and NX_HEAD to the right commits for PRs and main
      - uses: nrwl/nx-set-shas@v4   # check for the latest major

      - run: npx nx affected -t lint test build --parallel=4
        env:
          # Only if you use Nx Cloud: a CI-only token stored as a secret
          NX_CLOUD_ACCESS_TOKEN: ${{ secrets.NX_CLOUD_ACCESS_TOKEN }}
```

### 6. The shared contracts library

This is the **only** thing that every remote and the shell agree on at runtime. It's tagged `scope:shared, type:util`, and it's shared as a **singleton** through federation. That matters: an `InjectionToken` is matched by **object identity**, so if two copies of this library load, the shell's provider and the remote's `inject()` won't find each other.

**libs/shared/contracts/src/lib/events.ts**

```ts
import { Currency } from './session-context';

/** Versioned, additive-only event payloads shared by the shell and all remotes. */
export interface CartChangedDetail {
  readonly version: 1;
  readonly itemCount: number;
  /** Total in minor units (cents), to avoid floating-point money. */
  readonly totalMinor: number;
  readonly currency: Currency;
}

export interface RemoteFailedDetail {
  readonly version: 1;
  readonly remote: string;
  readonly reason: string;
}

export interface QuickCartEventMap {
  'qc:cart-changed': CartChangedDetail;
  'qc:remote-failed': RemoteFailedDetail;
}

export type QuickCartEventName = keyof QuickCartEventMap;

declare global {
  interface WindowEventMap {
    'qc:cart-changed': CustomEvent<CartChangedDetail>;
    'qc:remote-failed': CustomEvent<RemoteFailedDetail>;
  }
}
```

**libs/shared/contracts/src/lib/event-bus.ts**

```ts
import { DestroyRef, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { QuickCartEventMap, QuickCartEventName } from './events';

/** Dispatch a typed QuickCart event on window. No-op on the server. */
export function dispatchQuickCartEvent<K extends QuickCartEventName>(
  name: K,
  detail: QuickCartEventMap[K],
): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** Listen for the lifetime of the current injection context; cleans up on destroy. */
export function listenToQuickCartEvent<K extends QuickCartEventName>(
  name: K,
  handler: (detail: QuickCartEventMap[K]) => void,
): void {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) {
    return;
  }
  const destroyRef = inject(DestroyRef);
  const listener = (event: Event): void => {
    handler((event as CustomEvent<QuickCartEventMap[K]>).detail);
  };
  window.addEventListener(name, listener);
  destroyRef.onDestroy(() => window.removeEventListener(name, listener));
}
```

**libs/shared/contracts/src/lib/session-context.ts**

```ts
import { InjectionToken, Signal } from '@angular/core';

export type Currency = 'EUR' | 'USD' | 'GBP' | 'JPY' | 'INR';

/** Read-only view of the session. Only the shell provides it, so only the shell can write it. */
export interface SessionContext {
  readonly locale: Signal<string>;
  readonly currency: Signal<Currency>;
  readonly isSignedIn: Signal<boolean>;
  readonly customerId: Signal<string | null>;
}

export const SESSION_CONTEXT = new InjectionToken<SessionContext>('SESSION_CONTEXT');
```

**libs/shared/contracts/src/index.ts**

```ts
export * from './lib/events';
export * from './lib/event-bus';
export * from './lib/session-context';
```

Remotes get **read-only** signals. There's no `set` method to call, because the shell keeps the writable signals private.

**apps/storefront-shell/src/app/session/shell-session.ts**

```ts
import { Injectable, computed, signal } from '@angular/core';
import { Currency, SessionContext } from '@quickcart/shared/contracts';

@Injectable({ providedIn: 'root' })
export class ShellSession implements SessionContext {
  readonly #locale = signal('en-GB');
  readonly #currency = signal<Currency>('GBP');
  readonly #customerId = signal<string | null>(null);

  readonly locale = this.#locale.asReadonly();
  readonly currency = this.#currency.asReadonly();
  readonly customerId = this.#customerId.asReadonly();
  readonly isSignedIn = computed(() => this.#customerId() !== null);

  /** Called only by the shell's auth flow. */
  signIn(customerId: string): void {
    this.#customerId.set(customerId);
  }

  changeRegion(locale: string, currency: Currency): void {
    this.#locale.set(locale);
    this.#currency.set(currency);
  }
}
```

> **Mini-challenge:** A developer "simplifies" the shell's config to `{ provide: SESSION_CONTEXT, useClass: ShellSession }`. Everything compiles. After signing in, the header shows the shopper's name, but Checkout still thinks nobody is signed in. Why?

<details><summary>Answer</summary>

`useClass` creates a **new** `ShellSession` for the token, separate from the root `ShellSession` that the shell's auth flow calls `signIn` on. The shell writes to one instance; remotes read the other, which never changes. `useExisting` makes the token an alias for the same instance, so there's exactly one session.

</details>

### 7. Federation config (shape only)

**apps/checkout-remote/federation.config.js** (shape only; check the Native Federation README for your version)

```ts
const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'checkout',

  // What this remote offers to the shell
  exposes: {
    './routes': './apps/checkout-remote/src/app/checkout.routes.ts',
  },

  // One copy of each at runtime; fail loudly on version mismatch
  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },

  // Entry points nobody uses; skipping them keeps startup lean
  skip: ['rxjs/ajax', 'rxjs/fetch', 'rxjs/testing', 'rxjs/webSocket'],
});
```

The shell's `federation.config.js` is the same minus `name` and `exposes`: it consumes remotes and shares the same packages with the same settings. Monorepo libraries like `@quickcart/shared/contracts` come from TypeScript path mappings; Native Federation can share those too (check the README on shared mappings).

### 8. The manifest, per environment

**apps/storefront-shell/public/federation.manifest.json** (production)

```json
{
  "checkout": "https://www.quickcart.example/remotes/checkout/remoteEntry.json",
  "catalog": "https://www.quickcart.example/remotes/catalog/remoteEntry.json"
}
```

The pipeline writes a different manifest per environment (staging points at staging remotes) **without rebuilding** the shell. It must be served with `Cache-Control: no-cache`, like `index.html`.

### 9. The shell: startup and routes

**apps/storefront-shell/src/main.ts**

```ts
import { initFederation } from '@angular-architects/native-federation';

// Read the manifest and build the import map BEFORE Angular starts
initFederation('federation.manifest.json')
  .catch((error: unknown) => console.error('Federation init failed', error))
  .then(() => import('./bootstrap'))
  .catch((error: unknown) => console.error('Shell bootstrap failed', error));
```

`bootstrap.ts` is the usual `bootstrapApplication(App, appConfig)`. Keeping it in a separate file lets federation finish before Angular's code is even imported.

**apps/storefront-shell/src/app/app.config.ts**

```ts
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { SESSION_CONTEXT } from '@quickcart/shared/contracts';
import { ShellSession } from './session/shell-session';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    // Remotes inject SESSION_CONTEXT and only ever see read-only signals
    { provide: SESSION_CONTEXT, useExisting: ShellSession },
  ],
};
```

**apps/storefront-shell/src/app/load-remote-routes.ts**

```ts
import { Routes } from '@angular/router';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { dispatchQuickCartEvent } from '@quickcart/shared/contracts';

export type RemoteName = 'checkout' | 'catalog';

/**
 * Load a remote's exposed routes. If the remote is down or broken,
 * return a fallback route instead of a blank page.
 */
export async function loadRemoteRoutes(remote: RemoteName, exportName: string): Promise<Routes> {
  try {
    const remoteModule = (await loadRemoteModule(remote, './routes')) as Record<string, unknown>;
    const routes = remoteModule[exportName];
    if (!Array.isArray(routes)) {
      throw new Error(`Remote "${remote}" did not export "${exportName}"`);
    }
    return routes as Routes;
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Remote "${remote}" failed to load`, error);
    dispatchQuickCartEvent('qc:remote-failed', { version: 1, remote, reason });
    return [
      {
        path: '**',
        loadComponent: () => import('./remote-unavailable').then((m) => m.RemoteUnavailable),
        data: { remote },
      },
    ];
  }
}
```

**apps/storefront-shell/src/app/app.routes.ts**: the file that used to be 640 lines

```ts
import { Routes } from '@angular/router';
import { loadRemoteRoutes } from './load-remote-routes';

export const routes: Routes = [
  { path: '', loadComponent: () => import('@quickcart/storefront/feature-home').then((m) => m.Home) },

  // Micro-frontends: deployed independently, loaded at runtime
  { path: 'catalog', loadChildren: () => loadRemoteRoutes('catalog', 'CATALOG_ROUTES') },
  { path: 'checkout', loadChildren: () => loadRemoteRoutes('checkout', 'CHECKOUT_ROUTES') },

  // Libraries: compiled into the shell, each team owns its own routes file
  { path: 'search', loadChildren: () => import('@quickcart/search/feature-search').then((m) => m.SEARCH_ROUTES) },
  { path: 'account', loadChildren: () => import('@quickcart/accounts/feature-account').then((m) => m.ACCOUNT_ROUTES) },

  { path: '**', loadComponent: () => import('@quickcart/storefront/feature-not-found').then((m) => m.NotFound) },
];
```

**apps/storefront-shell/src/app/remote-unavailable.ts**

```ts
import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'qc-remote-unavailable',
  template: `
    <section class="unavailable" role="alert">
      <h1>{{ title() }}</h1>
      <p>Your cart and details are saved. Please try again in a moment.</p>
      <button type="button" (click)="reload()">Try again</button>
    </section>
  `,
})
export class RemoteUnavailable {
  /** Bound from route data by withComponentInputBinding */
  readonly remote = input<string>('this section');

  protected readonly title = computed(() =>
    this.remote() === 'checkout' ? 'Checkout is temporarily unavailable' : 'This page is temporarily unavailable',
  );

  protected reload(): void {
    // The router caches failed lazy routes for the session, so a full reload is the reliable retry
    window.location.reload();
  }
}
```

The shell's header badge calls `listenToQuickCartEvent('qc:cart-changed', (detail) => this.count.set(detail.itemCount))` in its constructor, and the listener is removed automatically when the badge is destroyed.

Put together, here's what a shopper sees when a remote is down, the path the 3 a.m. war story below made the team build:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Shell router
  participant R as Checkout remoteEntry.json
  participant O as Checkout on-call
  B->>S: clicks Checkout
  S->>R: loadRemoteRoutes checkout
  R-->>S: 403
  S->>S: catch the error and log it with the remote's name
  S->>B: dispatch the remote-failed event on window
  S-->>B: fallback route, Checkout is temporarily unavailable
  Note over S: the router keeps this fallback for the session
  B->>B: Try again does a full page reload
  Note over R,O: a synthetic check fetches every remote's metadata each minute and pages the owning team
```

### 10. The Checkout remote

**apps/checkout-remote/src/app/checkout.routes.ts**

```ts
import { Routes } from '@angular/router';
import { CartStore } from '@quickcart/checkout/data-access';

export const CHECKOUT_ROUTES: Routes = [
  {
    path: '',
    // Route-level providers: one CartStore for the whole checkout subtree
    providers: [CartStore],
    children: [
      { path: '', loadComponent: () => import('@quickcart/checkout/feature-cart').then((m) => m.CartPage) },
      { path: 'payment', loadComponent: () => import('@quickcart/checkout/feature-payment').then((m) => m.PaymentPage) },
      {
        path: 'confirmation/:orderId',
        loadComponent: () => import('@quickcart/checkout/feature-cart').then((m) => m.ConfirmationPage),
      },
    ],
  },
];
```

**libs/checkout/data-access/src/lib/cart-store.ts** (trimmed to the cross-remote part)

```ts
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SESSION_CONTEXT, dispatchQuickCartEvent } from '@quickcart/shared/contracts';
import { CartLine } from './cart-models';

@Injectable()
export class CartStore {
  readonly #session = inject(SESSION_CONTEXT);
  readonly #lines = signal<readonly CartLine[]>([]);

  readonly lines = this.#lines.asReadonly();
  readonly itemCount = computed(() => this.#lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly totalMinor = computed(() =>
    this.#lines().reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0),
  );

  constructor() {
    // An effect is right here: we're syncing to a non-signal world (DOM events for the shell)
    effect(() => {
      dispatchQuickCartEvent('qc:cart-changed', {
        version: 1,
        itemCount: this.itemCount(),
        totalMinor: this.totalMinor(),
        currency: this.#session.currency(),
      });
    });
  }

  replaceLines(lines: readonly CartLine[]): void {
    this.#lines.set(lines);
  }
}
```

For local development the remote also boots on its own: its `main.ts` calls `initFederation()` with no manifest, and its `bootstrap.ts` calls `bootstrapApplication(DevShell, ...)` with `provideRouter(CHECKOUT_ROUTES)`, `provideHttpClient()` and a fake `SESSION_CONTEXT` built from `signal(...).asReadonly()` values. `DevShell` is a tiny component with a fake header and a `<router-outlet>`. None of it ships: the remote's production artefact is the exposed `./routes`.

### 11. An Angular Element for the marketing CMS

**libs/checkout/feature-mini-cart/src/lib/mini-cart.ts**

```ts
import { Component, ViewEncapsulation, computed, input, numberAttribute, output } from '@angular/core';

@Component({
  selector: 'qc-mini-cart-view',
  // Shadow DOM keeps the CMS page's CSS out, and ours in
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `
    <button type="button" class="mini-cart" (click)="openCart.emit()" [attr.aria-label]="label()">
      <span class="text">Cart</span>
      <span class="count" aria-hidden="true">{{ itemCount() }}</span>
    </button>
  `,
  styles: `
    .mini-cart { display: inline-flex; gap: 0.5rem; align-items: center; min-height: 44px; padding: 0 0.75rem; }
    .count { min-width: 1.5rem; border-radius: 999px; text-align: center; }
  `,
})
export class MiniCart {
  /** Set as the item-count attribute or the itemCount property */
  readonly itemCount = input(0, { transform: numberAttribute });
  /** Dispatched as a DOM CustomEvent named openCart */
  readonly openCart = output<void>();

  protected readonly label = computed(() => `Cart, ${this.itemCount()} items`);
}
```

**apps/mini-cart-element/src/main.ts**

```ts
import { createApplication } from '@angular/platform-browser';
import { createCustomElement } from '@angular/elements';
import { provideZonelessChangeDetection } from '@angular/core';
import { MiniCart } from '@quickcart/checkout/feature-mini-cart';

createApplication({
  // Zoneless is the default for new apps since v21; it's explicit here for readers of a non-CLI host
  providers: [provideZonelessChangeDetection()],
})
  .then((app) => {
    const element = createCustomElement(MiniCart, { injector: app.injector });
    if (!customElements.get('qc-mini-cart')) {
      customElements.define('qc-mini-cart', element);
    }
  })
  .catch((error: unknown) => console.error('qc-mini-cart failed to start', error));
```

**On the CMS page**

```html
<script type="module" src="https://www.quickcart.example/elements/mini-cart/v3/main.js"></script>

<qc-mini-cart item-count="0"></qc-mini-cart>

<script type="module">
  const miniCart = document.querySelector('qc-mini-cart');
  miniCart.addEventListener('openCart', () => location.assign('/checkout'));
  window.addEventListener('qc:cart-changed', (event) => {
    miniCart.itemCount = event.detail.itemCount;
  });
</script>
```

The CLI emits hashed file names, so publish the element under a **versioned folder** (`/elements/mini-cart/v3/`) with a small stable entry file, and let marketing move from `v3` to `v4` on purpose. Never hot-swap a widget under a page you don't control.

### Production guardrails

- [ ] Every project has one `type:` and one `scope:` tag; `@nx/enforce-module-boundaries` runs as an **error**, and exceptions need platform review.
- [ ] Every library has a small `index.ts`; CODEOWNERS covers every app, library and workspace config file.
- [ ] CI runs `nx affected` with correct base and head commits; release builds build the whole deployable.
- [ ] Task inputs are honest (env vars, generated files, implicit dependencies); only trusted CI writes to the remote cache.
- [ ] Each remote has a named owner, a written reason (cadence or autonomy) and a yearly "does it still earn its keep?" review.
- [ ] `@angular/*`, `rxjs` and the contracts library are `singleton` with `strictVersion`; the network tab shows **one** copy of Angular.
- [ ] Angular upgrades happen in lockstep across shell and remotes.
- [ ] `federation.manifest.json` and every `remoteEntry.json` are served `no-cache`; hashed chunks are immutable.
- [ ] Every remote route has a fallback; failures are logged with the remote's name and version and alert the **owning** team.
- [ ] A composed E2E smoke test (shell plus that environment's real remotes) runs before production ([Chapter 14](#ng-testing)).
- [ ] Cross-remote communication uses the URL, versioned events or read-only signals. No shared mutable store.
- [ ] SSR plus federation is proven by a spike with real LCP numbers before an SEO-critical page becomes a remote.

## War stories

> **Production war story:** **One token, two identities.** In week 19, Aditi's staging E2E run failed on the first checkout page: `NullInjectorError: No provider for InjectionToken SESSION_CONTEXT`, although the shell clearly provided it. The Checkout remote had an older hand-written `share({...})` list that left out `@quickcart/shared/contracts`, so it loaded its **own** copy of the library and with it a second token object. Injection tokens match by **identity**, not by name ([Chapter 4](#ng-di)'s lesson in a new costume). Fix: `shareAll` in both configs, plus a shell startup check that logs an error if the contracts library is evaluated twice. In federation, "shared" is a **runtime** fact: check the network tab, not just the config.

> **Production war story:** **The 3 a.m. blank page.** Two weeks after go-live, a storage permission change made Checkout's `remoteEntry.json` return 403 at 02:50. The shell's route still used a bare `loadRemoteModule(...)` with no `catch`, so every click on "Checkout" left a blank main area. Chetan's dashboards were green, because no server was failing. The fallback route and the `qc:remote-failed` event above came out of that retro, along with a synthetic check that fetches every remote's metadata each minute and pages the owning team.

> **Production war story:** **The distributed monolith (a well-known public pattern).** A company splits its frontend into a dozen micro-frontends, one per team. A year later every release still needs four of them deployed in a set order, because they share a global store, import each other's exposed modules and depend on each other's CSS. All the costs of distribution, none of the independence. The usual cure is to merge most remotes back into monorepo libraries and keep only the one or two that need their own cadence. QuickCart started there.

## Interview corner

**Q: What's the difference between a monorepo and a monolith?**
A monorepo is where code **lives** (one repository); a monolith is how it **deploys** (one unit). QuickCart runs a monorepo with one shell and two independently deployed remotes. More in [Interview bank, Tier 3](#ng-interview-tier3).

**Q: How does `nx affected` decide what to run, and what can make it wrong?**
It diffs base and head commits, maps changed files to projects and walks the graph to every dependent. It goes wrong when dependencies are invisible to imports (runtime JSON, generated code, env vars); declare implicit dependencies or task inputs. More in [Tier 3](#ng-interview-tier3).

**Q: Leadership wants micro-frontends "because builds are slow". What do you say?**
Slow builds are a build problem: fix with affected and caching, then measure. Micro-frontends solve deployment coupling and team autonomy, at the cost of version skew, duplicate bytes, UX drift and runtime failures. Start with a modular monolith; promote one domain when it needs its own cadence. Practise it in [Live coding and frontend system design](#ng-interview-practical).

**Q: Why must Angular be a singleton in Native Federation, and what does `strictVersion` do?**
Two copies of `@angular/core` mean two DI and change-detection worlds, so tokens and services don't match. `singleton` asks for one runtime copy; `strictVersion` makes a mismatch fail loudly instead of loading a second copy. More in [Tier 3](#ng-interview-tier3).

**Q: How should two micro-frontends communicate?**
URL first, then versioned DOM custom events, then a tiny shared library of contracts and read-only signals provided by the shell. Never a shared mutable store. Signals background in [Tier 2](#ng-interview-tier2).

## Check your understanding

1. What's the difference between a monorepo and a monolith?

<details><summary>Answer</summary>

A monorepo is where code lives (one repository); a monolith is how it deploys (one unit). You can have either without the other.

</details>

2. Yash imports `@quickcart/checkout/ui` from an Admin feature. What stops him, and when?

<details><summary>Answer</summary>

`@nx/enforce-module-boundaries`, at lint time on his pull request: `scope:admin` may depend only on `scope:admin` and `scope:shared`.

</details>

3. A build reads `API_BASE_URL`, but the task's inputs don't list it. What can go wrong with the remote cache?

<details><summary>Answer</summary>

Staging and production builds hash the same, so the cache can serve one environment's artefact to the other. Declare every environment variable a task reads.

</details>

4. Checkout's `remoteEntry.json` returns 403 at 02:50. With QuickCart's final code, what does the shopper see, and who is paged?

<details><summary>Answer</summary>

The fallback page ("Checkout is temporarily unavailable, your cart is saved"), with a "Try again" that reloads. The synthetic check pages Checkout's on-call.

</details>

5. Which would you choose for marketing's CMS pages, which aren't Angular: a federated remote, an iframe or an Angular Element?

<details><summary>Answer</summary>

An Angular Element: a real custom element the CMS can drop in, versioned under its own folder. Federation needs an Angular shell; an iframe is for untrusted UI.

</details>

6. Checkout dispatches `qc:cart-changed` before a lazily created mini-cart drawer has started listening. What happens, and what's the better source for the current count?

<details><summary>Answer</summary>

The drawer misses it; DOM events aren't replayed. Let a long-lived shell service listen from startup and expose the count as a read-only signal, and use events only for notifications.

</details>

## Key takeaways

- **Conway's law is real.** Draw team and code boundaries together, then let tools enforce them.
- A **monorepo is not a monolith**: repo layout and deploy units are separate choices.
- In Nx, **apps are thin, libraries are thick**: four types (feature, ui, data-access, util) plus a scope per team, each with a small `index.ts`.
- **`@nx/enforce-module-boundaries`** turns "please don't import that" into a failing lint.
- **Affected plus caching** cut QuickCart's PR pipeline from 28 minutes to about 6 without dropping a test.
- **Micro-frontends buy independent deploys and autonomy**, and cost version skew, duplicate bytes, UX drift, runtime failures and harder debugging.
- **Native Federation** composes at runtime on the esbuild builder via import maps; share Angular as a **strict singleton** and give every remote a fallback.
- **Share contracts, not state.**
- Most teams should stop at a **modular monolith in Nx**. QuickCart stopped at two remotes, on purpose.

## Sources

- Nx documentation, guides on project graph, affected tasks, caching (local and remote), library types and "Enforce Module Boundaries": https://nx.dev
- Native Federation for Angular, `@angular-architects/native-federation` README: https://www.npmjs.com/package/@angular-architects/native-federation
- Angular Elements guide, angular.dev: https://angular.dev/guide/elements
- Routing guide (lazy loading and `loadChildren`), angular.dev: https://angular.dev/guide/routing
- Dependency injection guide, angular.dev: https://angular.dev/guide/di
- Angular release and versioning policy, angular.dev: https://angular.dev/reference/releases
- webpack documentation, Module Federation concept: https://webpack.js.org/concepts/module-federation/
- Module Federation documentation (runtime, Rspack support): https://module-federation.io/
- Cam Jackson, "Micro Frontends", martinfowler.com: https://martinfowler.com/articles/micro-frontends.html
- MDN, `CustomEvent`: https://developer.mozilla.org/en-US/docs/Web/API/CustomEvent
- MDN, import maps (`script type="importmap"`): https://developer.mozilla.org/en-US/docs/Web/HTML/Element/script/type/importmap
- MDN, `Window.postMessage()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
- GitHub Docs, "About code owners": https://docs.github.com/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
- Melvin E. Conway, "How Do Committees Invent?", Datamation, April 1968 (the origin of Conway's law).
