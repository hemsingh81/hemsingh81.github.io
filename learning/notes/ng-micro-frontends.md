---
title: Chapter 15 · Monorepos, micro-frontends and many teams
track: Angular
date: 2026-12-01
summary: Nine teams fought over one code repository and builds took 28 minutes. QuickCart moved to an Nx workspace with strict boundaries and cached builds of only what changed. Then, only where it paid off, it used a shell with Checkout and Catalog micro-frontends.
---

Four lines of code are finished and tested on Monday morning. They repair card payments, and customers need them now. They can leave on Thursday. After this chapter, you can say what really holds such a fix back, and choose the cheapest way to let it go.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between a monorepo and a monolith
- Set library boundaries that tools can enforce
- Speed up builds with affected commands and caching
- Decide when micro-frontends are worth their cost
- Share data between frontends safely

## In short

The key point comes first: this is mostly a people problem, not a tool problem.

Nine teams in one Angular app is really a **problem of how people are organised**, although it looks like a build tool problem.

In this chapter you will:

- fix **boundaries** first (an Nx workspace, library types, tags and the module boundary lint rule);
- then fix **speed** (affected commands and saving build results);
- only then ask if you need **micro-frontends** (one frontend split into apps that are released separately).

For QuickCart the answer is "two of them": a shell plus Checkout and Catalog remotes loaded with Native Federation. For most teams, the honest answer is "not yet".

## Words you need

| Word | Simple meaning |
|---|---|
| Monorepo | Many projects in one code repository |
| Nx | A tool that manages and speeds up a monorepo |
| Library | A folder of shared code with a clear purpose |
| Barrel (`index.ts`) | The one file that says what a library shares |
| Tag | A label on a project, such as its type or owner |
| Lint rule | An automatic code check |
| Affected | Only the projects that your change touches |
| Cache | Saved results, reused when nothing changed |
| CI | The build pipeline that runs checks |
| Micro-frontend | A part of the frontend released on its own |
| Shell | The main app that loads the other parts |
| Remote | A separate part that the shell loads |
| Native Federation | A way to load remotes using browser standards |
| Coupling | Parts that depend on each other |

## The crisis

Nine teams share one app, and every team does good work. Still, everybody waits for somebody.

**Year 4, week 11. Monday, 09:12.**

QuickCart now has **nine frontend teams**, about 60 engineers, one Git repository and one Angular workspace that still has the structure of Amit's launch-month prototype (first trial version). Manoj, the platform engineer on Suresh's team who owns frontend builds and releases, opens the CI screen.

His coffee has gone cold next to a progress bar that has stayed at 71% for six minutes. In the build channel, a developer from the Catalog team posts one emoji: a skeleton. Nobody laughs, because everyone has been that skeleton this week.

| Number | Value |
|---|---|
| Median pull-request pipeline | **28 minutes** |
| What every PR runs | lint, tests and builds for **everything**: Storefront, Admin, 2,600 spec files |
| Open pull requests | 47, with 11 in the merge queue |

**09:20.** `app.routes.ts` is 640 lines long. 23 PRs (pull requests) changed it last week, and 9 had a merge conflict. On Friday at 18:05, someone fixed one by keeping "their" side and, without noticing, deleted the `returns` route.

For **3 hours and 10 minutes**, customers who clicked "Return an item" in their order emails got "Page not found". Geeta tried to return the headphones from order **QC-20417**, gave up and emailed support.

**09:41.** In the release channel:

> **Amit:** PayGate changed their 3-D Secure redirect (the extra card check). About 4% of card payments now fail at that step. The fix is four lines and tested. When can we release it?
>
> **Manoj:** On Thursday's release train (the fixed release time). Main has Catalog's half-finished filter panel, and QA has not approved it. If I release main today, that goes too.
>
> **Anjali:** Please, not another hand-built hotfix (urgent fix) branch at midnight. Last time it missed a commit, and the order summary showed the wrong total for an hour.

**10:05.** Admin's export of seller commission breaks. Rohan had fixed a rounding bug for the shop in `shared/utils/price.ts`. His editor updated every place that used it, and all 2,600 tests passed.

Nobody told him that Admin's export needed the old output with four decimals, because nobody *knew*. The `shared/` folder has 412 files and no owner. Rohan broke no rules. There were no rules.

**11:00.** Crisis meeting: Meera, Pooja, Amit, Manoj, Suresh, the Catalog team lead and you.

> **Catalog lead:** Everyone does micro-frontends now. Give each team its own app and its own release.
>
> **Pooja:** Nine apps, nine copies of Angular, nine almost identical headers. Radha downloads all of it on weak mobile data. I have seen that film.
>
> **Meera:** What does it cost? And what happens at 3 a.m. when one of those apps doesn't load?
>
> **Suresh:** And who gets paged?

You draw three boxes on the whiteboard:
1. **Builds are slow.** This is a build problem.
2. **Anyone can import anything.** This is a boundaries problem.
3. **Checkout must release daily and Catalog weekly, and everybody waits for everybody.** This is a release coupling problem.

You say, "Only the third box *might* need micro-frontends. We fix the first two this month, measure, then decide the third one with numbers."

This is the whiteboard as a plan, with each problem matched to its cheapest fix:

```mermaid
flowchart LR
  p1["Builds are slow<br/>28-minute pipelines"] --> f1["Nx affected<br/>and computation caching"]
  p2["Anyone can import anything<br/>412 ownerless shared files"] --> f2["Library types, scope tags<br/>and the boundary rule"]
  p3["Everybody waits for everybody<br/>Checkout daily, Catalog weekly"] --> q3{"Still coupled after<br/>the first two fixes?"}
  q3 -->|"yes, for one domain"| f3["Promote that domain<br/>to a micro-frontend"]
  q3 -->|"no"| f4["Stay a modular monolith"]
```

> **Aha!** "Micro-frontends" is often the answer to a question that nobody asked clearly. Write each problem down separately. Most have a much cheaper fix than turning your frontend into a distributed system (many parts that talk over a network).

> **Mini-challenge:** The Catalog lead says micro-frontends would have stopped both Friday's missing `returns` route and Rohan's rounding bug. Would they?

<details><summary>Answer</summary>

Only one of them, and not in the way he means. The route was deleted because nine teams edit one busy file. One routes file for each domain (business area) fixes that, with or without separate releases.

Rohan's bug came from a shared helper with no owner and two users who did not know about each other. If you split into remotes, each would still use `price.ts`. Or worse, each would have its own copy and they would quietly disagree.

Boundaries and ownership fix this, not joining apps at run time.

</details>

## How it works in plain English

Boundaries come first, then speed. Micro-frontends come last, with their full cost.

> [!IMPORTANT]
> Fix boundaries and build speed first. Add micro-frontends only when teams really need separate release times.

### Conway's law: the codebase copies the org chart

In 1968, Melvin Conway saw that organisations tend to design systems that copy how their own people communicate. That is **Conway's law**. QuickCart has nine teams but one tangled codebase. So the code does not match the organisation, and every team gets in the others' way.

Think of a restaurant kitchen:
- **Today:** nine chefs, one table, one fridge with no labels. Someone uses the pastry chef's butter for garlic bread.
- **A kitchen with stations (a modular monolith: one app with clear parts inside):** each chef owns a **station**. The shared store has **labelled shelves** with rules. Every plate still leaves through **one window**.
- **Micro-frontends:** nine **food trucks** side by side. Great for the cooks. The customer queues nine times and gets nine different napkins.

The fix has a name: the **inverse Conway manoeuvre** (turning Conway's law around). Choose team boundaries on purpose, draw code boundaries along the same lines, and let a tool enforce them.

But chefs stay at their stations for years, and teams change. So name boundaries after **business domains** (checkout, catalog), not after today's team names. Then a team change only moves ownership lines in CODEOWNERS (a file that says who reviews what), not code.

**A worked example.** QuickCart's nine teams do not get nine tags. They get one `scope:` for each business domain: `checkout`, `catalog`, `storefront` (the shell and the libraries it holds), `admin`, and `shared` for the few things everyone needs.

> **Divya:** "We're several teams in Admin. Doesn't each of us get a label?"
>
> **You:** "Do you ever release apart?"
>
> **Divya:** "No. Every week, all together. We even sit together."
>
> **You:** "Then you're one domain, and `scope:admin` is enough."

That is Conway's law working *for* you.

> **Boundary check:** Conway's law is a strong tendency, not a law of nature. It says that the code will drift towards the company chart. It does not say the chart is right. If two teams always need each other's changes, fix the team boundary before you put it into tools ([Services: Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart)).

### Monorepo, polyrepo and the "monolith" confusion

- **Monorepo:** many projects in **one Git repository**.
- **Polyrepo:** each project in **its own repository**.
- **Monolith:** the app is **one deployable unit**.

> **Catalog lead:** "So we split the repository, and then everybody can release alone."
>
> **Pooja:** "Those are two choices: where the code lives, and what must leave together. Eight repositories that must release together are still a monolith, with extra steps."

Repository layout and release layout are **separate** choices. A monorepo is not a monolith.

**The everyday analogy:** one large central library or twelve small branch libraries. In the central one, a new edition replaces the old on every shelf at once. With branches, each one updates when it has time. So a reader can find three editions of the same book across town.

| | Monorepo | Polyrepo |
|---|---|---|
| **Atomic changes** (all at once) | One PR changes a library and everything that uses it | A release, then N upgrade PRs |
| **Version drift** (different versions) | Everyone is on one version automatically | Every repo falls behind at its own speed |
| **Tooling** | **Needs** a smart build tool, or CI time grows very fast | Plain CLI for each repo is fine |
| **Access control** | Less fine-grained. Use CODEOWNERS and boundary rules | Natural permissions for each repo |
| **Failure mode** | Slow, tangled builds without boundaries | Old copies and clashing dependency versions |

QuickCart's problem was not the monorepo. It was a monorepo **with no boundaries and a simple-minded build**. For example, Rohan's change to `price.ts` reached the shop and Admin at the same time. But nothing told him that Admin's export was there.

**Edge cases and exceptions:**

- **Code you must share outside the company.** Some code is open source, or a library that partners install from npm. It still needs a published package, a changelog and semantic versions. You can keep it in the monorepo, but release it as a separate repo would.
- **Very large repositories.** With hundreds of thousands of files, plain `git clone` and `git status` get slow. Sparse checkout and partial clone help. QuickCart is nowhere near that size.
- **Access you cannot share.** A contractor may be allowed to see Admin but not Checkout's payment code. One repository makes that hard. Move that code out, or accept the weaker control on purpose.

### An Nx workspace: apps, libs and the project graph

**Nx** is an open-source build system and monorepo toolkit with strong Angular support. Three ideas do most of the work.

**1. Apps are thin, libraries are thick.** An **app** is something you release: start-up code, top-level routes and config. Everything else lives in **libraries** with a clear purpose and a public API.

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

**2. Every project has a `project.json`** with its name, type and **tags**. Modern Nx workspaces often **work out** tasks such as `build`, `test` and `lint` from config files. So this file can be very small.

**3. Nx builds a project graph** (a map of who uses what) from every `import` and every project config. `nx graph` draws it. The first time QuickCart ran it, the room went quiet. `shared` was connected to everything, in both directions.

**In plain English:** Nx reads your code, works out which project uses which, and uses that map to decide what to lint, test, build and save.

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

Now you can see Rohan's bug **before** it happens. `util-money` is used in two scopes, so a change to it affects both Storefront and Admin.

> **Boundary check:** the graph is built from what Nx can *see*: static imports, project settings and declared dependencies. A dynamic `import()` built from a variable, a JSON file read while running or a URL fetched over HTTP does not appear in it.

> **Try this yourself:** In any Angular CLI workspace, run `npx nx@latest init` (it adds Nx without moving files), then `npx nx graph`. Count the arrows that point into your biggest shared folder. That is your blast radius (how much can break).

### Four library types, and who may depend on whom

| Type | What's inside | May depend on | Example |
|---|---|---|---|
| **feature** | Smart, routed components for one use case | feature, ui, data-access, util | `checkout/feature-cart` |
| **ui** | Display components: inputs in, outputs out, no HTTP | ui, util | `checkout/ui` |
| **data-access** | HTTP, `httpResource` wrappers, signal stores, DTOs (data shapes) | data-access, util | `checkout/data-access` |
| **util** | Pure functions (no side effects) and types | util | `shared/util-money` |

Think of **Lego**: util libraries are bricks, ui and data-access are small builds, features are finished models, and apps are the display shelf. A brick never depends on a finished model.

Every library also gets a **scope**: the team or domain that owns it (`scope:checkout`, `scope:admin`, `scope:shared`). **Type** keeps layers clean. **Scope** keeps teams out of each other's work. You may depend on your own scope and on `shared`, nothing else. For example, an Admin screen may use `shared/util-money`, but not Checkout's cart line.

**A worked example: sorting Checkout's code.**

- `CartPage` reads the store and handles routing: **feature**.
- `CartLineRow` takes a line as an input and sends "remove": **ui**.
- `CartStore` calls the cart API and holds signals: **data-access**.
- `toMinorUnits(amount)` is a pure function: **util**. Admin needs it too, so it lives in `shared/util-money`.

**Edge cases and exceptions:**

- **A ui component that wants data.** The moment `CartLineRow` calls `inject(CartStore)`, it becomes a feature component. Either move it, or keep it for display only and pass the data in.
- **Too many tiny libraries.** One library for each component makes moving around painful and the graph unreadable. Start with one library for each type in each domain. Split a library when it gets two clear purposes.

> **Mini-challenge:** Checkout's new `DeliveryEstimate` component shows "Arrives Thursday" on the cart page. It calls a delivery API and formats the date. Which library type is it, and is there a better split?

<details><summary>Answer</summary>

As written, it is a **feature** component, because it fetches data. Here is a cleaner split. Put the HTTP call in `checkout/data-access`. Put the date formatting in a **util** function. Make the component **ui**, which takes the estimate as an input. Then Admin can reuse the formatter without touching Checkout's API.

</details>

### Public APIs: `index.ts` is the shop counter

Each library shares what others may use from one file, `src/index.ts`. Customers buy at the **counter**. They do not walk into the **storeroom**, so the shop can reorganise the storeroom freely. For example, Checkout can rename its retry helper today, and no other team has to change a line.

```ts
// libs/checkout/data-access/src/index.ts
export { CartStore } from './lib/cart-store';
export type { CartLine } from './lib/cart-models';
// Not exported: DTOs, the HTTP mapper, the retry helper. They're stockroom.
```

The short path name `@quickcart/checkout/data-access` points at that one file. So a deep import into `src/lib/...` does not even work.

> **Watch out!** Keep barrels **small**. An `index.ts` that exports 200 files invites circular imports (A needs B, and B needs A), slows test runs and hides what the library is for. A huge public API usually means two libraries.

**Edge cases and exceptions:**

- **`export *` opens the storeroom.** A wildcard export from a file that later gets a helper shares that helper too. Name what you export.
- **Relative deep imports.** A short path name cannot stop `../../checkout/data-access/src/lib/dto`. The boundary rule below catches relative imports that cross a project boundary.

### Tags and the module-boundary rule

Tags are just labels until the ESLint rule **`@nx/enforce-module-boundaries`** (from `@nx/eslint-plugin`) enforces them. On every import, it finds the source and target projects in the graph, reads their tags and checks your `depConstraints`.

Say Rohan, working in an Admin feature, imports from `@quickcart/checkout/ui`. Lint fails with a message like *"A project tagged with scope:admin can only depend on libs tagged with scope:admin, scope:shared"*. The PR fails before a reviewer opens it. The rule also flags:

- **circular dependencies** between projects;
- **relative imports** that cross a project boundary;
- **banned outside packages** for each tag (for example, no `@angular/common/http` in `type:util`).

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

> **Aha!** Boundaries turn a **code review opinion** ("please don't import that from there") into a **build fact**. Reviewers no longer have to guard the borders.

**Edge cases and exceptions:**

- **Rules add up.** A project tagged `scope:checkout` and `type:feature` must pass **every** rule that matches one of its tags. So a Checkout feature can only import libraries that are both an allowed type and an allowed scope.
- **Exceptions grow.** The `allow` list is for real one-off cases. Treat each entry like a database migration: reviewed by the platform team, with a reason in the pull request and a date to remove it.
- **Untagged projects.** A new library with no tags may be rejected or ignored, depending on your settings. Make the code generator add tags, and fail CI on untagged projects.

> **Boundary check:** the rule sees **imports**. It cannot see a remote loaded while running, a copied file, an HTTP call to another team's API, or a CSS selector that reaches into another team's HTML. Those need contracts, CODEOWNERS and review.

### Affected: only check what your change can break

`nx affected` finds the **base** commit (where your branch left `main`) and the **head** commit (your latest). It lists the changed files and links them to projects. Then it walks the graph **upwards** to every project that depends on them. Only those are linted, tested and built.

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

A change only in Checkout now touches 4 projects, not 31. A change to `util-money` still affects half the graph. That is right: that change *is* risky, and now everyone can see it.

**The everyday analogy:** after a plumber changes one pipe, the building inspector checks that pipe and every flat below it, not the whole block. But if you change the main water pipe (the lockfile, `tsconfig.base.json`, `nx.json`), every flat is below it.

**Edge cases and exceptions:**

- **Workspace-wide files.** Editing `nx.json` or the root TypeScript config marks everything as affected. That is correct, not a bug. Group those changes.
- **A dependency update.** Changing one package in `package.json` affects the projects that use it. Recent Nx versions work this out from the graph and do not rebuild everything (check your version's behaviour).
- **The wrong base on `main`.** Say the base is "the previous commit" and the previous pipeline failed. Then its changes are never checked again. That is why `nx-set-shas` uses the last **successful** run as the base.

> **Watch out!** `affected` is only as smart as your graph. A project may read a JSON file while running, or depend on something Nx cannot see through an import. Then declare an **implicit dependency** or a task **input**. If not, Nx will skip a project that your change really breaks.

### Computation caching: never build the same thing twice

Before it runs a task, Nx **hashes** (makes a fingerprint of) everything that could change the result:

- the project's source files and those of its dependencies;
- related config and the lockfile;
- declared environment variables;
- the command itself.

If it has seen that fingerprint before, it **brings back the outputs** and **shows the old logs** and does not run anything. It is like a teacher who sees exactly the same homework again and returns the marked copy.

**A worked example: the rerun that mostly did not run.** A Checkout pull request fails one flaky test (a test that fails at random). Amit's team fixes the test and pushes again. Test files are not build inputs.

So all four builds have fingerprints that are already in the remote cache, and come back in seconds. Only lint and tests for the one changed project really run. The six-minute pipeline drops to about two (illustrative), and most of that is installing dependencies.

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

The **local cache** helps when you switch branches. The **remote cache** is shared by every CI machine and, if you want, every laptop.

> **Rohan:** "The log says that the build is done. But my laptop has done nothing!"
>
> **Manoj:** "That's an old log. A CI machine has already built exactly these files, and you get its result."
>
> **Rohan:** "And if I change one line?"
>
> **Manoj:** "Then the fingerprint is new, and your laptop has to work."

Nx's hosted product, **Nx Cloud**, offers remote caching and sharing tasks across machines.

Nx also documents options you host yourself. The packages and licences have changed over time, so check the Nx remote cache docs for the current ones.

**Edge cases and exceptions:**

- **An environment variable you did not declare.** The build reads `API_BASE_URL` but the task inputs do not list it. Then a staging build and a production build get the same fingerprint. The cache can give production the staging files. Declare every variable a task reads.
- **Outputs that are different each time.** A build that writes the current time into a file never gives the same output twice. This confuses anyone who compares files. Take version stamps from the commit, not the clock.
- **Missing the cache when you should not.** If the fingerprint includes the full folder path or an untracked generated file, every machine misses. `nx show project <name>` and the task's fingerprint details show what went in.

> **Watch out!** A remote cache is a **supply chain risk**: anyone who can write to it can release code. Let only trusted CI write, give developers read-only access, and read Nx's advice on cache security first.

### Where the 28 minutes went

This is a normal pull request from one team, before and after. The numbers are illustrative but realistic for a workspace of this size.

| Step | Before (everything, no cache) | After (affected + cache) |
|---|---|---|
| Install packages | 3 min | 1 min |
| Lint | 6 min, all projects | under 1 min, 4 projects |
| Unit tests | 11 min, 2,600 spec files | 2 min, 180 spec files, many cached |
| Production builds | 8 min, both apps | 2 min, one app, libraries cached |
| **Total median** | **28 min** | **about 6 min** |

> **Meera:** "Six minutes. And which tests did you throw away?"
>
> **Manoj:** "None. This change can reach 180 spec files. The other 2,420 can't notice it."

CI simply stopped redoing work when it already knew the answer.

The `app.routes.ts` conflicts disappeared for a different reason. The shell's route file shrank from 640 lines to 31: **one line per domain**. Each line lazy-loads that domain's own routes file, which that team owns in CODEOWNERS. Nine teams stopped sharing one busy file.

> **Boundary check:** affected plus caching reduces the work for each pull request. It does not reduce the work for each **release**. Release pipelines still build every releasable app from the start, or from a trusted cache. A change to `util-money` still costs most of the old time, because most of the graph really is affected.

### What a micro-frontend really is

Six weeks later, builds are fast and boundaries are enforced. But Amit's 4-line fix would *still* wait for Thursday, because the shop is still **one deployable** (one unit that is released).

A **micro-frontend** is a part of the screen that is **built, tested and released on its own** by the team that owns it. It is then **joined** with other parts into what feels like one app. The key word is *released*: if two parts are always released together, they are not micro-frontends.

Words used here:
- **Shell** (or **host**): the app the user loads. It owns layout, navigation, login and top-level routes.
- **Remote:** a part released on its own that the shell loads, such as Checkout.
- **Exposed module:** what a remote offers, usually its route list.
- **Shared dependencies:** packages loaded **once** and used by everyone (Angular, RxJS, the design system).

This is Amit's PayGate fix from 09:41, before and after Checkout became a remote:

| Step | One deployable | Checkout as a remote |
|---|---|---|
| Fix ready and tested | Monday 09:41 | Monday 09:41 |
| Waits for | Thursday's train and Catalog's QA approval | Checkout's own pipeline |
| Reaches customers | Thursday's release | Monday, within two hours |
| Payments failing at the challenge step meanwhile | About 4%, for three more days | About 4%, for under two more hours |

**Good reasons** to pay the price:

- **independent releases** (Checkout's urgent fix should not wait for Catalog's testing);
- **team freedom** for a domain that one team owns completely, including being on call;
- **moving an old app step by step** ([Chapter 17](#ng-migration));
- **placing parts inside** host sites that you do not control.

**Fake reasons:**

- "builds are slow" (use affected and caching);
- "the code is a mess" (use boundaries; a spread-out mess is worse);
- "teams break each other" (use boundaries, CODEOWNERS and contract tests);
- "we want three frameworks on one page" (Radha downloads all three).

> **Mini-challenge:** QuickCart might have two remotes, Reviews and Product Details. They have been released together in every release for six months, because Product Details reads Reviews' internal store. What are they, really?

<details><summary>Answer</summary>

One micro-frontend split across two pipelines: a small distributed monolith. Either join them into one remote or library, or give them a real contract (an API or a versioned event) so they can really be released apart. Separate pipelines alone do not give independent releases.

</details>

### The bill: what micro-frontends cost

| Cost | What it looks like |
|---|---|
| **Version skew** (different versions) | Shell on Angular 22.2, Checkout on 22.3, Catalog still on 21. Shared single copies cannot satisfy everyone. |
| **Framework downloaded twice** | A wrongly set remote ships its own Angular. Radha downloads it twice. |
| **Look and feel drifts** | Three slightly different buttons, two date formats, focus styles that change between routes. |
| **Failures while running** | Everything built and tested fine. But in production a remote's metadata returns 404 and the page is blank. |
| **Harder debugging** | One error trace, two builds, two source maps, two pipelines. "Which Checkout was this user on?" |
| **Shared work done twice** | Login, analytics, translation, error handling and feature flags must behave the same everywhere. |
| **Testing the joined app** | Each remote's tests pass. Nobody tests shell plus remotes together until production does. |

**A worked example: the cost that hides in the network tab.** Say a remote's federation config forgets to share `@angular/core`. Everything works. But Radha's phone now downloads, reads and runs a second copy of the framework before Checkout appears, on mobile data.

The joined app also has two separate dependency injection worlds. No test fails. The only sign is a slower checkout in real user measures.

So the guardrails ask someone to *look* at the network tab.

> **Boundary check:** most of these costs do not show on the first day. They grow with every remote, every release and every year that remotes drift apart. So "it worked in the trial" proves very little.

### Run-time integration with Native Federation

There are five ways to join frontends together: packages at build time, federation at run time, web components, iframes, and joining at the server or edge. The trade-offs section compares them. Run-time federation is the one QuickCart needed.

**Native Federation** (`@angular-architects/native-federation`) is a community library from the Angular Architects team. It brings the Module Federation *way of thinking* to Angular's **esbuild-based application builder**. It uses web standards: **ES modules** and **import maps**.

An import map is a JSON object that the browser understands by itself: "when code imports `@angular/core`, fetch it from *this* URL". If everyone uses the same entry, Angular loads **once**.

**The everyday analogy:** a hotel desk with one printed list of addresses. Every guest who asks for "the station" is sent to the same station, so nobody goes to a different one. But two guests may insist on different stations (versions that do not fit). Then the desk must refuse one (`strictVersion`) or quietly send them to two places (a second copy).

1. **Build.** Each project has a `federation.config.js` that lists what it **exposes** (a remote's routes) and what it **shares**. The build creates normal bundles plus `remoteEntry.json`, which describes the exposed modules and shared package versions.
2. **Start-up.** The shell's `main.ts` calls `initFederation('federation.manifest.json')` **before** it starts Angular. The manifest links remote names to `remoteEntry.json` URLs.
3. **Matching.** Native Federation reads the remotes' metadata and builds an import map. Shared packages that fit together become a **single** copy.
4. **Navigation.** On `/checkout`, `loadChildren` calls `loadRemoteModule('checkout', './routes')`, and the remote's routes render inside the shell's `<router-outlet>`.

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
- **`shareAll` or `share`.** `shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' })` shares every dependency in `package.json`. `share({...})` lists packages one by one. Start with `shareAll` plus a `skip` list.
- **`singleton: true`**: exactly one copy while running. It is essential for `@angular/*`, `rxjs` and your shared contracts library. Two copies of Angular mean two dependency injection worlds and confusing `inject()` errors.
- **`strictVersion: true`**: if versions do not match, fail **loudly**. Do not quietly load a second copy.

The **manifest** is plain JSON, so each environment gets its own without a new build. Releasing Checkout means uploading new files under `/remotes/checkout/`, with `remoteEntry.json` served **without caching**. The shell does not change: that is Amit's independent release. ([Chapter 16](#ng-azure-deploy) covers hosting and caching on Azure.)

> **Try this yourself:** Point one manifest entry at a URL that returns 404 and reload the shell. Depending on the version and settings, that remote is either skipped with a console error or stops the start-up. Find out **which** in staging, before 3 a.m. finds out for you.

**Edge cases and exceptions:**

- **A cached `remoteEntry.json`.** If a CDN saves this file, the shell keeps loading last week's Checkout after a release. Worse, the file may point at chunks that no longer exist. Serve it with `no-cache`, and keep old hashed chunks for a while after each release.
- **Packages that should not be shared.** `shareAll` also tries to share packages for Node only or tests only. Put them in `skip`, and check the build's shared list once for each upgrade.
- **Content Security Policy** (rules on what the page may run). The shell adds an import map while running, so a strict CSP must allow it. Use a nonce or hash, depending on how your version adds it; check the README. Test the joined app under the production CSP, not a looser staging one.

### Module Federation, Angular Elements, iframes and edge composition

**Module Federation** is the original idea from webpack 5 (a build tool). A host loads remote bundles while running and agrees shared dependencies. It also runs on **Rspack**, a fast bundler that works like webpack.

Angular's default builder is esbuild. So for Angular you get Module Federation **through Nx**. Nx gives host and remote generators, a development server that serves them together, and builds based on webpack or Rspack (check the Nx docs for current generator names).

Choose it if you already use webpack or Rspack, or have React remotes that use Module Federation. Choose Native Federation to stay on the CLI's default builder.

**Angular Elements** (`@angular/elements`) wraps a component as a **custom element**: a real browser tag like `<qc-mini-cart>`. Inputs become properties and attributes with dashes (`itemCount` becomes `item-count`). Outputs become DOM `CustomEvent`s with the value in `event.detail`.

It is best when the **host is not Angular**. Marketing's CMS pages want the live mini-cart, and [Chapter 17](#ng-migration) puts Angular 22 parts into NorthStar's old website. It is weak as the main way to put Angular inside Angular. Each element bundle usually includes **its own copy of Angular**, attributes are strings, and the host owns the URL.

Signal inputs and outputs work with Elements in current versions. Check the Elements guide if you use an older release.

Think of an Angular Element as a vending machine in someone else's lobby. It is complete in itself, with its own power supply (its own copy of Angular). The building only gives a plug.

But every extra machine brings its own power supply. So three Angular parts on one CMS page can mean three copies of Angular, unless they are built into one element bundle.

**Iframes** (a page inside a page) give the strongest separation: a separate document, JavaScript, CSS and even origin. They are perfect for **untrusted or outside** screens such as PayGate's hosted card fields. They are painful for your own screens:

- unknown content height;
- direct links and the Back button must be kept in step by hand;
- harder focus and screen reader flow;
- every `postMessage` needs an origin check.

> **Catalog lead:** "Iframes have the strongest walls. Then why don't we use them everywhere?"
>
> **Simran:** "Because a shopper presses Back, and we must repair by hand what the browser normally does."
>
> **Anjali:** "But around PayGate's card fields, I want exactly this wall. We must never touch the card number."

**Server or edge composition** splits the site **by URL** before JavaScript runs: a CDN sends `/checkout/*` to one app and everything else to another. There is no joining while running, so it is the simplest choice. The price is a full page load between sections and a header and footer built twice.

> **Boundary check:** iframes separate code, not results. A slow or broken iframe still makes the page feel broken, and an iframe cannot show a dialog on top of the host page. Edge composition shares cookies across paths on one hostname. So a session cookie set by one app is visible to the other. Limit cookies by path, or trust both apps equally.

### Routing across remotes

Think of a shopping mall. The **mall** (shell) owns the entrances, halls and direction board. Each **shop** (remote) owns its own floor plan. The board says "Checkout: second floor", not where every shelf is.

- The **shell** owns `provideRouter(...)` and top-level paths: `catalog`, `checkout`, `account`.
- Each **remote** offers a `Routes` array (`CHECKOUT_ROUTES`). It never calls `provideRouter` when loaded inside the shell. Only its own stand-alone start-up does.
- Links between remotes use **absolute** URLs (`routerLink="/checkout"`).
- `providers` on a route give a remote its own **environment injector** ([Chapter 4](#ng-di)). Services shared with the shell come from a shared **singleton** library.

QuickCart's loader returns backup routes when a remote fails. When `loadChildren` does this, the router **saves** that result for the session. If Checkout was down on the first click, the shopper keeps seeing the backup page until a full reload. So the "Try again" button on that page should reload the page.

**Edge cases and exceptions:**

- **A loader that throws an error** and returns no backup routes lets the router try again on the next navigation. But the browser may remember the failed download, and the shopper sees a navigation error meanwhile. Catching the error, returning a backup and then reloading is the path you can predict.
- **Relative links inside a remote.** `routerLink="payment"` inside Checkout is worked out from Checkout's own mount point, which is what you want. A remote should never write the shell's prefix (`/checkout/payment`) into links to its own pages. If it does, moving it to `/basket` breaks every link.
- **Guards live in the shell** for anything that protects a whole area (signed-in users only). A remote can add guards for its own steps. But it must never be the only protection: the API is.

### Talking across remotes: share contracts, not state

The shell, Checkout and Catalog share a few facts: cart count, signed-in user, locale and currency. There are three good ways to share them, in this order:

1. **The URL.** Filters, selected product, step in a flow. It can be shared, survives reloads and needs no shared code.
2. **DOM custom events.** Checkout sends `qc:cart-changed` on `window`, and the shell's header badge listens. Give the data a version number.
3. **A very small shared singleton library** (`@quickcart/shared/contracts`): event names, typed data and **read-only** signals that the shell provides.

Avoid **shared state that can be changed**: a global store that the shell and three remotes all write to. It becomes the god service from [Chapter 10](#ng-state), but now the writers are released on **different days**.

Catalog changes the store's shape on Tuesday. Checkout, on last week's build, writes the old shape on Wednesday. That bug exists only in production, only between two particular releases.

**The everyday analogy:** a notice board or a shared diary. Anyone can pin a notice in an agreed form, and readers decide what to do with it. A diary that everyone writes in ends up with three people's handwriting on one line, and nobody can tell which entry is current.

This is the race that the first point below describes, and the fix: one long-living listener that remembers.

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

- **Events are not remembered.** A DOM event reaches only listeners that exist **at that moment**. A component created later, such as a mini-cart drawer loaded late, misses everything before it. Use events for "something happened". Let one long-living shell service listen from start-up and keep "what is true now" in a read-only signal.
- **Changing the data shape.** Adding a field to `CartChangedDetail` is safe. Renaming `itemCount` breaks every listener on an older build. Release `version: 2` alongside version 1 for one release cycle, then remove the old one.
- **Events on the server.** During SSR there is no `window`. So `dispatchQuickCartEvent` checks for it and does nothing.

> **Aha!** **Share contracts, not state.** You can test a versioned event. A shared object that anyone can change can only be argued about.

### Dependency and version policy

QuickCart's rules fit on one card:
- **One Angular major version** across shell and remotes, upgraded **together** within one release window. The shell releases last.
- Shared singletons match in production. `strictVersion` makes differences fail in staging.
- The contracts library only **adds** things. Removing a field takes two releases.
- Dependency bots group all `@angular/*` packages into one update.
- Each remote publishes its build version, and the shell records it with every error.

The third rule needs patience. For example, a field gets a better name. The first release sends both names. The second drops the old one, when nobody reads it any more.

**The everyday analogy:** an orchestra tunes to one note before the concert. Each player can practise alone all week. But on the night everyone plays at the same pitch, and the leader tunes last.

Angular releases a major version once a year (every 12 months since v22). This makes upgrading together much less painful.

> **Mini-challenge:** Angular 23 is released. Checkout's team wants to upgrade at once to use a new forms feature. The shell team cannot start for three weeks. With `singleton` and `strictVersion` on, what happens if Checkout releases first?

<details><summary>Answer</summary>

The versions no longer match, so `strictVersion` makes it fail loudly and does not load a second Angular. Depending on version and settings, that means a start-up error, or Checkout showing its "unavailable" route, in production.

So the rule says the shell releases **last** and everyone upgrades in one window. Checkout waits, or the teams do the upgrade together.

</details>

### Micro-frontends and SSR

The shop is rendered on the server ([Chapter 12](#ng-ssr)). SSR plus run-time federation is one of the hardest areas here: the server must load remote code too, and hydration must find the same HTML. Native Federation documents SSR and hydration support, but the details have changed between versions.

So trust the README for your version and **do a short trial (spike)**. QuickCart tried one Catalog route for two weeks and measured LCP on a phone like Radha's. It kept a backup plan: Catalog only releases weekly, so it can be built back into the shell if needed.

> **Boundary check:** a successful trial proves one route on one version. Measure again after every Angular or Native Federation upgrade, because SSR plus federation is exactly where versions change behaviour.

### QuickCart's final shape

- **One Nx monorepo**, with nine teams as tagged libraries.
- **A shop shell** owned by Pooja's Storefront Core team: layout, header, login, home, search and accounts, all built in.
- **Two remotes** with Native Federation. **Checkout** (Amit's team) releases **daily** with its own pipeline and on-call person. **Catalog** releases **weekly** with approval from the product team (merchandising), and no longer blocks anyone.
- **Seven teams stay as libraries.** No remote, no extra pipeline, no risk while running.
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

Meera's 3 a.m. question now has a written answer. If Checkout's remote fails, the shell shows "Checkout is temporarily unavailable, your cart is saved". It records the remote's version and pages **Checkout's** on-call person, not the shell team's.

> **Mini-challenge:** Catalog wants a "recently viewed" strip inside Checkout's confirmation page. It suggests that Checkout imports Catalog's remote module while running. What is wrong with that, and what would you do instead?

<details><summary>Answer</summary>

An import from one remote to another while running creates a **hidden release dependency**. Checkout's confirmation page breaks whenever Catalog is down or changes what it offers. Neither team's tests cover the two together.

Better options, in order:
1. Make it a **build-time** library (for example `catalog/ui-recently-viewed`, with a reviewed boundary exception). Checkout builds it in and upgrades when it chooses.
2. If it must update on its own, let the **shell** own that space around the confirmation route, so Checkout never knows Catalog exists.
3. Either way, data passes through a contract (an API or the contracts library), never through Catalog's internal store.

</details>

### When one part breaks the whole page

Micro-frontends let teams release alone. So one team's fault can reach everybody, unless the host page protects itself.

**The everyday analogy:** a food court. If one stall catches fire, you close that stall, not the whole hall.

**During the fault:** put back the last good version of that one part. With a manifest (a file that says where each remote lives), this can be a change of one address. Whoever is on call must be allowed to do it, without waiting for the owning team.

**Afterwards, design for failure:**

- Load each part with a time limit and a fallback, so a fault leaves a gap, not a white page.
- Keep the last good versions online.
- Let the host owner own the whole page, while each team owns its part.
- Practise the rollback in working hours.

Shape only, for a lazy route with a fallback:

```typescript
{
  path: 'recommendations',
  loadComponent: () => loadRemoteModule('recs', './Panel')
    .then(m => m.Panel)
    .catch(() => GapComponent),
}
```

This catches a failed load. It doesn't catch every error inside a loaded part, so test those too, and watch errors for each part.

Avoid risky releases when nobody will watch them.

**The mistake:** "it's not our part", with no one who's allowed to act.

## Modern vs legacy, and the trade-offs

Every option here has a price. If you read only one table, take the last one: it says when one app is enough.

### Nx monorepo, boundaries and caching vs a plain workspace

| | Nx workspace with boundaries | Affected plus caching |
|---|---|---|
| **Why** | Ownership, layers and public APIs are enforced by tools | CI time grows with the size of the change, not the size of the repo |
| **When to use** | Two or more teams, or several apps that share code | Any monorepo with more than a few projects |
| **When NOT to use** | One team, one app, fast builds: the Angular CLI alone is simpler (add Nx later with `nx init`) | Never skip a full build of a releasable app at release time (it will mostly come from the cache anyway) |
| **Pros** | Errors at lint time and not arguments in review. Safe code changes behind `index.ts`. Generators keep structure the same. | Minutes and not half hours. Reuse of CI results on your machine. |
| **Cons** | Another tool to learn and upgrade. Boundary exceptions need rules. Too many tiny libraries make moving around hard. | Depends on honest inputs. A remote cache needs rules on who to trust. |

> **Legacy vs modern:** Older Angular monorepos used a CLI workspace with **ng-packagr** libraries published to a private registry ("publish, then raise the version in N apps"). There was also a `SharedModule` that declared 140 things, and everything imported it ([Chapter 1](#ng-mental-model)). Nx libraries are used **from source**, so a change and all its users move in one PR. Standalone imports take exactly one thing from one public API. Turborepo, Bazel, Rush and npm workspaces are other options. Nx has the strongest Angular support.

### Micro-frontends vs a modular monolith

> **Catalog lead:** "So with enough teams, micro-frontends are simply better?"
>
> **Suresh:** "They're one more thing that can fail at night. Read the row about not using them first."

| | |
|---|---|
| **Why** | Independent releases and team freedom for domains that really need different release times |
| **When to use** | Several teams. At least one domain needs its own release rhythm. A platform team owns the shell, shared dependencies and manifest |
| **When NOT to use** | One or two teams. Problems that are really slow builds or missing boundaries. Search-critical pages without a proven SSR trial. Nobody to own the platform |
| **Pros** | Release on your own schedule. Less damage from each release. Move old apps step by step |
| **Cons** | Version skew, files downloaded twice, look drifts apart, failures while running, harder debugging, more pipelines |

### Integration options compared

| | Native Federation | Module Federation via Nx | Angular Elements | Iframes | Edge composition |
|---|---|---|---|---|---|
| **Builder** | CLI esbuild builder | webpack or Rspack | Any | Any | Any |
| **One copy of Angular** | Yes, import maps | Yes, federation runtime | Not by default | No | No |
| **Isolation** | Low | Low | Medium (Shadow DOM) | High | High |
| **Routing** | Shell mounts remote routes | Shell mounts remote routes | Host owns the URL | Manual sync | Separate pages |
| **Best for** | Angular shell, Angular remotes | Companies already on webpack or Rspack | Hosts that are not Angular | Untrusted screens | Splits by whole path |
| **Main risk** | Shared version differences | Same, plus bundler settings | Bundle size, string attributes | User experience and accessibility | Full page loads |

> **Simran:** "And which of these does the shopper notice?"
>
> **Pooja:** "A full page load, or a page inside a page. In the picture, those two are at the bottom right."

Plain build-time libraries are added to compare. The positions are judgement calls:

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

> **Legacy vs modern:** Before the esbuild builder became the default in Angular 17, Angular micro-frontends meant webpack Module Federation and remotes that exposed NgModules. Today a remote exposes a plain `Routes` array of standalone components, and Native Federation keeps you on the default builder. The **costs** come from splitting things apart, not from the tools, so they have not changed.

**Other frameworks:** React teams often use Module Federation (webpack or Rspack) or single-spa, a tool that works with any framework to run several apps together. The trade-offs are the same. Vue has `defineCustomElement`.

Svelte and Solid compile to very small runtimes, so their web components are cheap to include. Angular Elements carry Angular's runtime and are heavier for each part.

### When NOT to use micro-frontends: the decision table

Find your own complaint on the left. For example, "we wait 28 minutes for every check" is the second row, and the answer there is not a micro-frontend.

| Your situation | Recommendation |
|---|---|
| One or two teams | Modular monolith |
| CI is slow | Nx affected plus caching |
| Teams break each other's code | Library types, tags, the boundary rule, CODEOWNERS |
| Merge conflicts in shared route files | One routes file per domain; one line per domain in the shell |
| Everyone can share one release time if unfinished work is hidden behind flags | Trunk-based development (everyone merges into main often) and feature flags (see [zero-downtime deployments](#services-deployments)) |
| One domain really needs its own release rhythm, owner and on-call | Move **only that domain** to a remote |
| Moving an old app route by route | Federation or Elements, for a while, with an end date |
| A non-Angular host needs one widget | Angular Elements |
| Untrusted or third-party UI | Iframe |
| Pages where search matters, with no proven SSR and federation trial | Keep them in the shell |

> **Mini-challenge:** Admin's sellers team asks for its own remote "so we can move faster". They release with the rest of Admin every week and have no separate on-call. Their real complaint is a 20-minute Admin pipeline. What do you suggest?

<details><summary>Answer</summary>

Stay a library. Every row of the table points that way. The problem is CI time (use affected and caching). They have no different release rhythm and nobody to own an extra runtime from end to end. Look again if they later need to release daily while the rest of Admin cannot.

</details>

> **How to choose:**
>
> 1. Start with a **modular monolith in Nx**.
> 2. Move a domain to a **remote** only when it meets all these rules. It has a different release rhythm, **and** an owner for the whole of it. **And** someone owns the shell and shared dependencies.
> 3. Use **Native Federation** on the esbuild builder, or **Module Federation via Nx** if you use webpack or Rspack.
> 4. Use **Elements** for hosts that are not Angular, **iframes** for untrusted screens and **edge composition** for splits by whole path.
> 5. Every year, ask if each remote is still worth having.

## The production code

Here are the config files and code for the workspace, the shell and the remotes. Some are marked "shape only".

> [!NOTE]
> Where a file is marked "shape only", create it with the official generator and then compare.

All code targets Angular 22 and uses the CLI's v20+ file names (`cart-page.ts`, not `cart-page.component.ts`; older projects use `.component.ts`). Nx and Native Federation config is marked **shape only** where options change between versions. Create the real files with the official generators, then compare.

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

`production` inputs leave out test files, so editing a test does not throw away the **build** cache. `^production` means "the production inputs of the things I depend on". Remote caching is set up separately, with its token in a CI secret, never in this file.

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

Native Federation's builder **wraps** the normal esbuild application build (here a target called `esbuild`) and adds the federation metadata. Create libraries with `nx g @nx/angular:library` and pass `--tags`. The flags differ between Nx versions, so try `--dry-run` first.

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

Notice that no rule lets `scope:storefront` import `scope:checkout`. The shell reaches Checkout only through **federation at run time**, never through an `import`. That keeps Checkout releasable on its own. If the shell could import Checkout's code, Checkout changes would be built into shell builds again.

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

`util-money` now has two owning teams, one for each scope that uses it. Rohan's rounding fix would have added an Admin reviewer automatically.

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

This is the **only** thing that every remote and the shell agree on while running. It is tagged `scope:shared, type:util`, and federation shares it as a **singleton**. That matters: an `InjectionToken` is matched by **object identity** (the very same object).

So if two copies of this library load, the shell's provider and the remote's `inject()` will not find each other.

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

Remotes get **read-only** signals. There is no `set` method to call, because the shell keeps the writable signals private.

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

`useClass` creates a **new** `ShellSession` for the token. It is separate from the root `ShellSession` on which the shell's login flow calls `signIn`. The shell writes to one copy, and remotes read the other, which never changes. `useExisting` makes the token another name for the same copy, so there is exactly one session.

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

The shell's `federation.config.js` is the same, without `name` and `exposes`. It uses remotes and shares the same packages with the same settings. Monorepo libraries such as `@quickcart/shared/contracts` come from TypeScript path mappings. Native Federation can share those too (check the README on shared mappings).

### 8. The manifest, per environment

**apps/storefront-shell/public/federation.manifest.json** (production)

```json
{
  "checkout": "https://www.quickcart.example/remotes/checkout/remoteEntry.json",
  "catalog": "https://www.quickcart.example/remotes/catalog/remoteEntry.json"
}
```

The pipeline writes a different manifest for each environment (staging points at staging remotes) **without building** the shell again. It must be served with `Cache-Control: no-cache`, like `index.html`.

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

`bootstrap.ts` is the normal `bootstrapApplication(App, appConfig)`. It is in a separate file so federation can finish before Angular's code is even imported.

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

The shell's header badge calls `listenToQuickCartEvent('qc:cart-changed', (detail) => this.count.set(detail.itemCount))` in its constructor. The listener is removed automatically when the badge is destroyed.

Put together, this is what a shopper sees when a remote is down. The 3 a.m. war story below made the team build this path:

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

For local development the remote also starts on its own. Its `main.ts` calls `initFederation()` with no manifest. Its `bootstrap.ts` calls `bootstrapApplication(DevShell, ...)` with `provideRouter(CHECKOUT_ROUTES)`, `provideHttpClient()` and a fake `SESSION_CONTEXT` built from `signal(...).asReadonly()` values. `DevShell` is a tiny component with a fake header and a `<router-outlet>`. None of it is released: what the remote releases is the shared `./routes`.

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

The CLI creates file names with a hash. So publish the element in a **versioned folder** (`/elements/mini-cart/v3/`) with a small, fixed entry file. Let marketing move from `v3` to `v4` on purpose. Never swap a widget under a page you do not control.

### Production guardrails

Most of these lines were learned the hard way. For example, nobody had planned a backup page for Checkout, until one night at 02:50.

- [ ] Every project has one `type:` and one `scope:` tag. `@nx/enforce-module-boundaries` runs as an **error**, and exceptions need platform review.
- [ ] Every library has a small `index.ts`. CODEOWNERS covers every app, library and workspace config file.
- [ ] CI runs `nx affected` with the correct base and head commits. Release builds build the whole releasable app.
- [ ] Task inputs are honest (environment variables, generated files, implicit dependencies). Only trusted CI writes to the remote cache.
- [ ] Each remote has a named owner, a written reason (release rhythm or team freedom) and a yearly "is it still worth having?" review.
- [ ] `@angular/*`, `rxjs` and the contracts library are `singleton` with `strictVersion`. The network tab shows **one** copy of Angular.
- [ ] Angular upgrades happen together across the shell and remotes.
- [ ] `federation.manifest.json` and every `remoteEntry.json` are served `no-cache`. Hashed chunks never change.
- [ ] Every remote route has a backup. Failures are logged with the remote's name and version and alert the **owning** team.
- [ ] A quick E2E test of the joined app (shell plus that environment's real remotes) runs before production ([Chapter 14](#ng-testing)).
- [ ] Remotes talk through the URL, versioned events or read-only signals. No shared store that can be changed.
- [ ] SSR plus federation is proven by a trial with real LCP numbers before a search-critical page becomes a remote.

## War stories

In the first story, an error says that something is missing. Everybody can see that it is there.

> **Production war story:** **One token, two identities.** In week 19, Swati's E2E run on staging failed on the first checkout page. The error was `NullInjectorError: No provider for InjectionToken SESSION_CONTEXT`, although the shell clearly provided it. The Checkout remote had an older hand-written `share({...})` list that left out `@quickcart/shared/contracts`. So it loaded its **own** copy of the library, and with it a second token object. Injection tokens match by **identity**, not by name ([Chapter 4](#ng-di)'s lesson in a new form).
>
> Fix: `shareAll` in both configs, plus a start-up check in the shell that logs an error if the contracts library is run twice. In federation, "shared" is a fact **while running**: check the network tab, not only the config.

> **Production war story:** **The 3 a.m. blank page.** Two weeks after going live, a change to storage permissions made Checkout's `remoteEntry.json` return 403 at 02:50. The shell's route still used a plain `loadRemoteModule(...)` with no `catch`. So every click on "Checkout" left the main area blank. Suresh's dashboards were green, because no server was failing.
>
> The backup route and the `qc:remote-failed` event above came from that review meeting. So did an automatic check that fetches every remote's metadata each minute and pages the owning team.

> **Production war story:** **The distributed monolith (a well-known public pattern).** A company splits its frontend into twelve micro-frontends, one for each team. A year later every release still needs four of them released in a fixed order. They share a global store, import each other's exposed modules and depend on each other's CSS. They pay all the costs of splitting and get none of the independence. The usual cure is to merge most remotes back into monorepo libraries, and keep only the one or two that need their own release rhythm. QuickCart started there.

## Interview corner

Practise these answers. Start by saying where code lives and how it is released.

**Q: What is the difference between a monorepo and a monolith?**
A monorepo is where code **lives** (one repository). A monolith is how it is **released** (one unit). QuickCart runs a monorepo with one shell and two remotes that are released on their own. More in [Interview bank, Tier 3](#ng-interview-tier3).

**Q: How does `nx affected` decide what to run, and what can make it wrong?**
It compares the base and head commits and links changed files to projects. Then it walks the graph to every project that depends on them. It goes wrong when a dependency cannot be seen in imports (JSON read while running, generated code, environment variables). Then declare implicit dependencies or task inputs. More in [Tier 3](#ng-interview-tier3).

**Q: Managers want micro-frontends "because builds are slow". What do you say?**
Slow builds are a build problem. Fix it with affected and caching, then measure. Micro-frontends solve release coupling and team freedom. Their costs are version skew, files downloaded twice, look drifting apart and failures while running. Start with a modular monolith, and move one domain out when it needs its own release rhythm. Practise it in [Live coding and frontend system design](#ng-interview-practical).

**Q: Why must Angular be a singleton in Native Federation, and what does `strictVersion` do?**
Two copies of `@angular/core` mean two separate worlds of dependency injection and change detection. So tokens and services do not match. `singleton` asks for one copy while running. `strictVersion` makes a version difference fail loudly and not load a second copy. More in [Tier 3](#ng-interview-tier3).

**Q: How should two micro-frontends communicate?**
Use the URL first. Then versioned DOM custom events. Then a very small shared library of contracts and read-only signals that the shell provides. Never a shared store that can be changed. Signals background is in [Tier 2](#ng-interview-tier2).

## Check your understanding

1. What is the difference between a monorepo and a monolith?

<details><summary>Answer</summary>

A monorepo is where code lives (one repository). A monolith is how it is released (one unit). You can have one without the other.

</details>

2. Rohan imports `@quickcart/checkout/ui` from an Admin feature. What stops him, and when?

<details><summary>Answer</summary>

`@nx/enforce-module-boundaries` stops him, at lint time on his pull request: `scope:admin` may depend only on `scope:admin` and `scope:shared`.

</details>

3. A build reads `API_BASE_URL`, but the task's inputs don't list it. What can go wrong with the remote cache?

<details><summary>Answer</summary>

Staging and production builds get the same fingerprint. So the cache can give the files of one environment to the other. Declare every environment variable a task reads.

</details>

4. Checkout's `remoteEntry.json` returns 403 at 02:50. With QuickCart's final code, what does the shopper see, and who is paged?

<details><summary>Answer</summary>

The backup page ("Checkout is temporarily unavailable, your cart is saved"), with a "Try again" button that reloads. The automatic check pages Checkout's on-call person.

</details>

5. Which would you choose for marketing's CMS pages, which are not Angular: a federated remote, an iframe or an Angular Element?

<details><summary>Answer</summary>

An Angular Element: a real custom element that the CMS can drop in, with versions in its own folder. Federation needs an Angular shell, and an iframe is for untrusted screens.

</details>

6. Checkout sends `qc:cart-changed` before a late-created mini-cart drawer has started listening. What happens, and what is the better source for the current count?

<details><summary>Answer</summary>

The drawer misses it, because DOM events are not played again. Let a long-living shell service listen from start-up and offer the count as a read-only signal. Use events only for notices.

</details>

## Key takeaways

- **Conway's law is real.** Draw team and code boundaries together, then let tools enforce them.
- A **monorepo is not a monolith**: repository layout and release units are separate choices.
- In Nx, **apps are thin, libraries are thick**: four types (feature, ui, data-access, util) plus a scope per team, each with a small `index.ts`.
- **`@nx/enforce-module-boundaries`** turns "please don't import that" into a failing lint check.
- **Affected plus caching** cut QuickCart's PR pipeline from 28 minutes to about 6 without removing a test.
- **Micro-frontends buy independent releases and team freedom**, and cost version skew, files downloaded twice, look drifting apart, failures while running and harder debugging.
- **Native Federation** joins apps at run time on the esbuild builder through import maps. Share Angular as a **strict singleton**, and give every remote a backup.
- **Share contracts, not state.**
- Most teams should stop at a **modular monolith in Nx**. QuickCart stopped at two remotes, on purpose.

## Next steps

- [Chapter 16 · Deploying Angular to Azure](#ng-azure-deploy)
- [Chapter 4 · Dependency injection in depth](#ng-di)
- [Chapter 17 · Migrating a legacy Angular app](#ng-migration)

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
