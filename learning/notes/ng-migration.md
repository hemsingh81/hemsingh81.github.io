---
title: Chapter 17 · Migrating a legacy Angular app
track: Angular
date: 2026-12-01
summary: How QuickCart climbed NorthStar's Angular 8 warehouse portal to Angular 22 one major at a time with no feature freeze, using ng update and the official schematics, RxJS 7, ESLint, Playwright and Vitest, the v22 OnPush default, a zoneless checklist and a strangler fig into QuickCart Admin.
---

Dock door 6, 02:47 at night. A supervisor holds a new label under the scanner, and the light is red. The next parcel: red again. After this chapter, you can bring an Angular app that is many years old up to version 22, while people keep working with it.

## Learning objectives

After reading this page, you'll be able to:

- Assess an old app before you change it
- Upgrade one major version at a time with `ng update`
- Replace dead tools for testing and linting
- Run schematics to modernise code after upgrading
- Choose between a rewrite, step-by-step upgrades and the strangler method

## In short

The plan is short: protect, upgrade, clean up, then move. Here it is in order.

A legacy (old) Angular app does not die in one day. It slowly gets worse until one morning nobody can build it. The fix is simple and reliable:

- First, **build a safety net** (tests that catch breakage).
- Then **upgrade one major version at a time** with `ng update`.
- Replace the dead tools (TSLint, Protractor, Karma) with living ones.
- Run the official **schematics** (automatic code changes) to modernise the code.
- Use the **strangler** method: move the old app into the new one, route by route.

You keep shipping features all the time.


## Words you need

| Word | Simple meaning |
|---|---|
| Legacy | Old code that still runs the business |
| Major version | A big release, such as 8 or 9. It can break things |
| Hop | One upgrade from a major version to the next |
| `ng update` | The CLI command that upgrades Angular and edits your code |
| Schematic | A small program that rewrites your code safely |
| Dependency | A library that your app uses |
| Peer dependency | A library version that another library expects you to have |
| Deprecated | Still works, but will be removed later |
| NgModule | The old way to group Angular parts |
| Standalone | A component that needs no NgModule |
| Zone.js | A library that tells Angular "something may have changed" |
| OnPush | Angular re-checks a component only when it has a reason |
| Canary | Release to one small group first |
| Strangler fig | Build new parts beside the old app and move routes over |
## The crisis

In the office, few people think about this app. It simply prints the labels, night after night.

### 02:47, a Tuesday in year 4

Dock door 6 (a loading door), NorthStar's biggest warehouse. A night-shift supervisor holds a new shipping label under the carrier's handheld scanner. Red light. She tries the next parcel. Red again. "Every label from the last hour," she says into her radio. "The hub is rejecting all of them."

The night shift notices the problem first. Every shipping label for one carrier (delivery company) has last month's carrier code. The carrier's sorting hub rejects them. By 03:00, **214 parcels** are waiting on the wrong side of the dock door.

QuickCart bought NorthStar Logistics in year 3. NorthStar's warehouse portal came with it. 400 warehouse staff use this app every day to pick, pack, label and load. It is an **Angular 8** app. Arjun is NorthStar's last platform engineer. Nobody else at QuickCart has ever deployed the app.

**02:58.** The on-call engineer wakes Arjun. In four minutes Arjun finds the bug: a carrier code written directly in `carrier-codes.ts`. It is a one-line fix.

**03:05.** He pushes it. The pipeline (the automatic build) fails:

```console
npm ERR! node-sass@4.12.0 postinstall: `node scripts/build.js`
gyp ERR! build error
gyp ERR! stack Error: `make` failed with exit code: 2
Node Sass does not yet support your current environment
```

Last week, Manoj removed the old build machines. He is the platform engineer on Suresh's team who owns builds and deploys. The new machine images do not have Node 10. The portal's libraries do not install on any newer Node.

**03:31.** Arjun gets his own laptop, which still has Node 10 through `nvm`. `ng build --prod` takes **6 minutes 40 seconds**.

**03:52.** Manoj is also awake now. He copies the `dist` folder by hand onto the old NorthStar web server.

**04:18.** Labels print correctly. The night shift relabels 214 parcels by hand.

This is the night as a sequence. It also shows where the only working build machine was:

```mermaid
sequenceDiagram
  participant OC as On-call engineer
  participant J as Arjun
  participant CI as New build agents
  participant L as Arjun's laptop
  participant M as Manoj
  participant WS as Old NorthStar web server
  Note over OC: 02:47 labels print with last month's carrier code
  OC->>J: 02:58 wakes Arjun
  J->>J: finds the hard-coded carrier code in four minutes
  J->>CI: 03:05 pushes the one-line fix
  CI-->>J: red, node-sass will not install without Node 10
  J->>L: 03:31 builds with Node 10 through nvm
  L-->>M: the dist folder, 6 minutes 40 seconds later
  M->>WS: 03:52 copies dist by hand
  Note over OC,WS: 04:18 labels print correctly, and 214 parcels are relabelled by hand
```

### The post-mortem

Meera, QuickCart's CTO, reads the timeline twice.

> "So only one machine on Earth can build a system that 400 people use every day, and it is Arjun's laptop. What happens at 3 a.m. when Arjun is on a beach?"

Arjun shrugs. "My laptop is also seven years old."

Then Divya, product manager for QuickCart Admin, adds a second problem. "Pankaj's fulfilment centre (order packing warehouse) starts to use NorthStar's pick lists next quarter. He already works in QuickCart Admin ten hours a day. He will not use two apps, two logins and two designs. The portal must **join Admin** this year."

"The warehouses are also adding two docks," she says. "I need **dock scheduling** (booking times for trucks) shipped next quarter. If it is late, trucks wait on the road. So we cannot stop feature work."

Seema, the CFO, asks about money. "One team says rewrite it. That is four developers for nine months, with no new features until it is done. What does your option cost?"

Everyone looks at you.

### What you find on day one

You and Arjun spend a morning checking everything. This is the portal, honestly:

| Area | What's there |
|---|---|
| Framework | Angular 8.2, Angular CLI 8.3, TypeScript 3.5, RxJS 6.4, zone.js 0.9, Node 10 |
| Structure | 11 NgModules, 187 components, 42 services, 23 pipes and directives |
| Dynamic UI | 14 uses of `ComponentFactoryResolver` for dialogs, 9 `entryComponents` |
| Gestures | HammerJS for swipe-to-confirm on the handheld scanners |
| Routing and HTTP | 6 class-based guards, 4 class-based interceptors, 1 `APP_INITIALIZER` |
| Unit tests | Karma and Jasmine, 512 specs, 38 of them skipped with `xit`, 61% statement coverage |
| E2E tests | Protractor, 44 specs, about 1 in 4 flaky, 31 minutes per run |
| Lint | TSLint 5 with Codelyzer |
| Build | Webpack builder, 6 min 40 s, main bundle 2.9 MB |
| Risky dependencies | An abandoned barcode-scanner wrapper compiled only for the old View Engine; `@angular/flex-layout`, which has reached end of life; `node-sass` |

"Fourteen major versions behind," Arjun says. "Can we just set everything to 22 in `package.json` and fix what breaks?"

"We could," you say. "Then we would spend three months looking at 4,000 compiler errors. We would not know which change caused which. Instead we will go up one step at a time, and the warehouses will never notice."

That afternoon you give Seema a number: **two developers for about five months**. Arjun works with them, and features keep shipping the whole time. This chapter shows how.

## How it works in plain English

Why do apps age, although nobody touches them? That comes first. Then come the check, the steps and the plan.

> [!IMPORTANT]
> Build a safety net of tests first. Then upgrade one major version at a time.

### Why apps rot: the staircase

**In plain English:** an old Angular app rarely breaks because its own code changed. It breaks because everything around it changed: Node, npm, browsers, build machines and libraries. Every month without an upgrade, you are further from "current", and the first step costs more.

Think of Angular versions as stairs. Each step (each major version) is small and easy to see. The Angular team gives each step a **handrail**. This is automatic code changes (migrations) that `ng update` runs for you. There is also an update guide that lists anything it cannot fix.

If you go up one step at a time, you hold the handrail all the way. If you jump fourteen steps, there is no handrail. This is because each migration expects code **from the version just before it**.

The v9 migrations expect v8 code. The v15 migrations expect v14 code. If you skip the middle, nobody changes your code into the form that the next migration expects.

But real stairs do not move. Angular adds new steps at the top (one new major a year from v22). The bottom steps break as Node versions and build images move on. So if you stand still, you slowly fall behind. Arjun's build machine showed this at 03:05.

> **Aha!** `ng update` does not only "change the version numbers". It changes the version numbers **and runs the code changes that the Angular team wrote for exactly this hop**. If you skip a hop, you skip its code changes.

This is also why `ng update` refuses to jump more than one major version of `@angular/core` at a time. It tells you to upgrade each major version separately. Listen to it.

**A worked example: three handrails that the portal needed.** Three hops in the table below change a lot of code. This shows what each one does to the portal, and what happens if you jump from 8 to 22 instead:

| Hop | What its migration writes for you | Portal code touched | If you skip the hop |
|---|---|---|---|
| 13 → 14 | Renames `FormGroup` to `UntypedFormGroup` and friends | Every reactive form | Forms become strictly typed overnight, with type errors wherever code reads `form.value.anything` |
| 18 → 19 | Adds `standalone: false` to every NgModule declaration | 187 components plus 23 pipes and directives: 210 edits | The compiler now assumes "standalone", so all 210 fail with "cannot be declared in an NgModule" |
| 21 → 22 | Adds `ChangeDetectionStrategy.Eager` to components with no strategy | 187 components | It compiles. Then screens quietly stop updating, because every component just became OnPush |

The first two fail with clear errors at build time. The third fails without any error, in front of a picker (warehouse worker) at 3 a.m.

> **Boundary check:** `ng update` changes code that it can read in your workspace: TypeScript and templates. It does not touch compiled libraries, templates built from text at runtime, or things outside the workspace such as CI scripts, Dockerfiles and server rewrite rules. The handrail protects your code, not your pipeline.

### Step zero: assess before you touch anything

**An everyday example:** a surveyor (building inspector) checks an old house before you buy it. They do not fix anything. They check the walls and floors and give you a list: damp here, bad wiring there, roof fine.

But a house is checked once. You check an upgrade again at every hop, because each step shows new problems.

You cannot plan a climb if you do not know how high the stairs are and which steps are broken. A good assessment (check) answers five questions:

1. **Versions.** Angular, CLI, TypeScript, RxJS, zone.js and Node. `npx ng version` prints most of it.
2. **Dependencies.** Does every Angular-dependent package have a release for each version you need? Check `npm ls`, `npm outdated` and changelogs.
3. **Deprecated and removed APIs.** Which old APIs does the code use, and when does each disappear? A few `grep` commands find most.
4. **The safety net.** Which tests exist, pass, and cover the journeys that matter? Skipped and flaky tests count as missing.
5. **Baseline metrics.** Build time, bundle size, test run time, production error rate.

**A worked example: Arjun's morning of `grep`** (a text search command). A few commands gave most of the answers. He ran them on the whole repository, not only on `src/`:

| Question | Command | What it found |
|---|---|---|
| Versions | `npx ng version` | Angular 8.2, CLI 8.3, TypeScript 3.5, RxJS 6.4, Node 10 |
| APIs removed in v22 | `grep -rn "ComponentFactoryResolver" src/` | 14 uses |
| Old promise bridges | `grep -rn "toPromise()" src/` | 23 uses |
| Hidden holes in the tests | `grep -rn "xit(" src/` | 38 skipped specs |
| Dead libraries | `npm ls @angular/flex-layout node-sass` | Both installed, both direct dependencies |
| Node pinned outside the app | `grep -rn "node:10" .` | The old build agent's Dockerfile, and a deploy script |

> **Boundary check:** an assessment finds only what you can search for. It cannot find behaviour that nobody wrote down. For example, a supervisor relies on a strange double-click behaviour, or only one carrier checks a label layout. The Playwright smoke tests (quick basic tests) and a canary at one warehouse are for this.

**Edge cases and exceptions:**

- **Coverage that misleads.** 61% statement coverage with 38 skipped tests usually means that the skipped ones covered the most risky code. Read the `xit` list before you trust the number.
- **Old things outside `src/`.** A Dockerfile fixed to Node 10, or a script that reads the page, breaks on the first hop if nobody listed it. Search the whole repository.

> **Aha!** The most useful safety net for an upgrade is **end-to-end tests in a tool that does not care which Angular version is below**. A Playwright test clicks through "pick, pack, label" on the Angular 8 portal. The same test runs, without changes, on the Angular 22 portal. It is the one test set that stays useful at every hop.

So before the first `ng update`, Swati (QA, quality testing) and Arjun write **25 Playwright smoke tests**. They cover the main warehouse tasks: log in, open a pick list, scan, confirm, print a label, load a truck.

They run on the current Angular 8 portal and they pass. Now every hop must keep them passing.

### What `ng update` does underneath

**In plain English:** `ng update` upgrades packages and also edits your code. It changes the version numbers. Then it runs small programs, written for exactly this hop. They edit your files so that they still compile and behave the same.

**An everyday example:** a car's yearly service with the maker's recall list (known faults). The mechanic does not only add oil. They check every recall for your exact model and year, and fix each one.

But recalls only cover the maker's parts. Your third-party libraries (made by others) get no recalls. The next section is about that.

When you run `ng update @angular/core@9 @angular/cli@9`, the CLI:

1. Finds related packages that should move together, and checks peer dependencies.
2. Updates `package.json` and installs.
3. Runs every **migration schematic** that the new version has for this hop. A schematic is a small program. It reads your code as a tree of code parts and rewrites it safely: it renames APIs, adds flags and moves config.
4. Prints what it changed and any manual steps.

```mermaid
flowchart TB
  A["Green on version N<br/>build, lint, unit, Playwright"] --> B["Read the update guide<br/>for N to N+1"]
  B --> C["Move Node and TypeScript<br/>to versions the table allows"]
  C --> D["ng update core and cli<br/>to N+1"]
  D --> E["ng update Material and CDK<br/>then third-party libraries"]
  E --> F["Fix what the guide lists<br/>as manual steps"]
  F --> G["Build, lint, unit tests,<br/>Playwright smoke"]
  G -->|"all green"| H["Merge to main<br/>deploy behind a flag or canary"]
  G -.->|"red"| F
  H --> A
```

> **Manoj:** "It ran without an error. So version 9 is done?"
>
> **Arjun:** "No. It has changed our code as well. Now we read what it changed, and then the 25 tests click through the warehouse work."

Three habits keep each hop boring. That is exactly what you want:

- **First go to the latest minor version of your current major.** Moving from 8.2.0 to 8.2.14 is free. It gets fixes that the next hop expects.
- **Use the official update guide** at angular.dev/update-guide. Choose "from" and "to", and tick the features you use. It lists the steps for that exact hop.
- **Check the version compatibility table** on angular.dev for Node and TypeScript. Each Angular major supports a certain range. Set the Node version for each hop in `.nvmrc`, so every developer and the CI agent use the same one.

> **Watch out!** `ng update` wants a clean Git working tree (no unsaved changes), so give it one. Use `--create-commits`, so each migration becomes its own commit. If something breaks three days later, `git log` shows exactly which migration changed that file.

**A worked example: why `--create-commits` is worth it.** On the v19 hop, the branch ended with two migration commits. The first changed the package and lockfile. The second added `standalone: false` to 210 declarations. Later a reviewer may ask why `ns-scan-badge` changed. Then `git log -p` points to the migration commit, not to a person.

> **Boundary check:** `ng update` checks peer dependencies, but a clean install does not mean a working app. It cannot know that a library calls a removed API until a user opens that screen. Only your tests and a canary can tell you that.

**Edge cases and exceptions:**

- **Peer dependency conflicts.** npm 7 and later stop the install with `ERESOLVE` when a library does not accept the new Angular. `--force` or `--legacy-peer-deps` hides the error, but the problem is still there. Treat it as a third-party blocker.
- **Several projects in one workspace.** The migrations run on every project in `angular.json`. A library that you also publish to other teams forces them to upgrade, unless its peer range stays honest.

> **Mini-challenge:** on the v9 hop, the install fails with `ERESOLVE`. The barcode wrapper says it accepts only `@angular/core ^8.0.0`. Arjun wants to use `--force`. What should he check first, and what should he do instead?

<details><summary>Answer</summary>

First check if it really works on v9. It is a View Engine-only library, so it runs through `ngcc` until v16. The peer range is only out of date.

That is rung 6 below. Add an `overrides` entry for that one package, with a reason, a removal date and Playwright scan tests. A general `--force` would hide all other conflicts too.

</details>

### Third-party blockers

**An everyday example:** you move house and you have a piano. Most boxes go in the van with no thought. The piano needs a plan. Do you take it, sell it, buy a keyboard instead, or leave it? Your code is the boxes. The abandoned library is the piano.

> **Divya:** "We write our own code. What can stop us?"
>
> **Arjun:** "A library for barcodes. Its author changed jobs, and nobody has updated it since."

When a library blocks a hop, go down this ladder. Stop at the first step that works:

1. **Upgrade it** to a release that supports your target version.
2. **Replace it** with a maintained alternative or the platform: `@angular/flex-layout` becomes CSS flexbox and grid.
3. **Wrap it, then swap it.** Put it behind your own small interface (`BarcodeScanner`) so only one file knows it exists.
4. **Fork or vendor it** if it's small and you can own it.
5. **Delete the feature** if analytics say nobody uses it.
6. **Force it temporarily** with npm `overrides` only if the peer range is just stale and tests prove it works. Write down why, with a removal date.

The portal's barcode wrapper was the worrying one. It was compiled for **View Engine**, Angular's old rendering engine. From v9 to v15, Angular ran such libraries through a helper compiler called `ngcc`.

In **v16, `ngcc` was removed**, so that library cannot go past v16. You know this on day one, so it goes on the plan: wrap it at v9, and replace it before v16.

**A worked example: the ladder used on the portal's three risky libraries.**

| Dependency | Rung | Why | Done by |
|---|---|---|---|
| `node-sass` | 2 · Replace with `sass` (Dart Sass) | Deprecated, and it's what broke at 03:05 | Phase 0, before any hop |
| `@angular/flex-layout` | 2 · Replace with CSS flexbox and grid | End of life; no release for later majors | Before v16 |
| The barcode wrapper | 3 · Wrap, then swap | View Engine-only; works through `ngcc` until v15 | Wrapped at v9, replaced before v16 |

Rung 3 is the frontend version of [branch by abstraction](#dp-strangler-acl/h-pattern-branch-by-abstraction) (hide the old part behind your own interface). When only `BarcodeScanner` knows the library, you replace it by changing one file. The tests already use the interface.

> **Boundary check:** `overrides` silences npm, not the running app. A library can install without errors and still call a removed API. It then fails only when someone opens that screen. Rung 6 is safe only with a test that uses that screen, and only until the next hop.

**Edge cases and exceptions:**

- **The library is fine, but its own dependency is not.** A maintained library can fix an old package version. `npm ls <package>` shows the path. An override on that inner package is often smaller than replacing the whole library.
- **Removing a layout library can break without errors.** Delete flex-layout, and plain `fxLayout="row"` attributes still compile, because they are now unknown HTML attributes. There is no error, but the layout collapses. Search templates and TypeScript, and compare screenshots before and after.

### The landmarks between v8 and v22

You do not need to remember every release. You need to know which hops need extra work. For example, 12 → 13 ends the support for an old browser, IE11. So before that hop, somebody must ask which browsers the warehouses use. You and Arjun put this map on the wall. Use it to know where to look, then check the update guide for each hop.

| Hop | What changes that matters for a legacy app |
|---|---|
| **8 → 9** | **Ivy** replaces View Engine as the compiler and renderer. `entryComponents` stops being needed. Old libraries still work through `ngcc`. |
| **9 → 10** | `ModuleWithProviders` needs its generic type, which breaks old libraries. |
| **10 → 11** | TSLint and Codelyzer are deprecated in favour of ESLint with angular-eslint. |
| **11 → 12** | View Engine deprecated. **Strict mode** and production builds become defaults for new projects. Protractor deprecated. |
| **12 → 13** | View Engine removed for apps. **IE11 support ends.** `ComponentFactoryResolver` deprecated. New projects get RxJS 7. |
| **13 → 14** | **Typed reactive forms**; the update renames your classes to `UntypedFormGroup` and friends so nothing breaks. Standalone in developer preview. |
| **14 → 15** | **Standalone APIs stable.** Functional guards. The standalone schematic arrives in 15.2. |
| **15 → 16** | **`ngcc` removed**, so View Engine-only libraries stop working. Signals preview, `DestroyRef`, `takeUntilDestroyed`. |
| **16 → 17** | Built-in **control flow** and `@defer`. The esbuild and Vite **application builder** becomes the default for new projects. |
| **17 → 18** | Zoneless as an experiment. `HttpClientModule` deprecated for `provideHttpClient()`. |
| **18 → 19** | **Standalone becomes the default**; the update adds `standalone: false` to NgModule declarations. `provideAppInitializer` arrives. Signal inputs, outputs and queries stable. |
| **19 → 20** | Signals stable. **`*ngIf`, `*ngFor` and `*ngSwitch` deprecated.** Zoneless in developer preview, then stable in 20.2. New file-naming style guide. |
| **20 → 21** | **Zoneless and Vitest become the defaults for new projects.** |
| **21 → 22** | **OnPush becomes the default**; the update adds `ChangeDetectionStrategy.Eager` to existing components. **`ComponentFactoryResolver` and the HammerJS integration removed.** `FetchBackend` is the default. Releases move to **one major every 12 months**. |

> **Legacy vs modern:** the portal uses old Angular with modules and decorators: `NgModule`, `@Input()`, `*ngIf`, constructor injection, Zone.js. Modern Angular is standalone, signal-based, zoneless and OnPush by default. The upgrades give you the modern **version**. The schematics and some hand work give you the modern **style**. These are two different jobs, so plan them separately.

> **Boundary check:** this table shows where to look. It is not the full list. Every hop also raises the lowest Node and TypeScript versions and removes smaller APIs. The update guide for that exact hop is the final source.


This is the portal's own climb as a timeline. It is grouped by the phases described below, and the hops with extra work are marked:

```mermaid
timeline
  title The portal's climb from 8 to 22
  section Phase 1, 8 to 12
    v9 : Ivy replaces View Engine : the barcode library goes behind BarcodeScanner
    v11 : TSLint and Codelyzer deprecated
    v12 : Protractor deprecated : TSLint and Protractor deleted after Playwright parity
  section Phase 2, 12 to 16
    v13 : IE11 support ends : the portal moves to RxJS 7
    v16 : ngcc removed, so the barcode library and flex-layout must already be gone
  section Phase 3, 16 to 22
    v17 : control flow, deferrable views and the application builder
    v22 : OnPush default, Eager added to every existing component : ComponentFactoryResolver and HammerJS removed
```

### "Get current, then get modern"

This rule saves the most time. **First upgrade the versions, with the smallest changes that keep each hop passing. Then modernise the code on the latest version**, where the schematics are best. For example, an old `*ngIf` in the pick list may stay during the whole climb. It still works in v22.

**An everyday example:** you move house. First you move the boxes. Then you unpack and decorate in the new place. Painting the old flat in your last week is wasted work. But some furniture does not fit through the new door. That is the list of exceptions below.

There are exceptions. Anything that **blocks a later hop** must be fixed before that hop:

- The View Engine-only library before v16.
- `ComponentFactoryResolver` and the HammerJS integration before v22.
- TSLint early, because it stops understanding newer TypeScript syntax.
- Protractor before you delete it, which means Playwright first.

### RxJS 6 to 7

**In plain English:** RxJS is the library that Angular uses for streams of events (values that arrive over time). Version 7 is mostly the same, but stricter. Some old call styles are deprecated. `toPromise()` is replaced by two functions that say exactly which value you want.

RxJS 7 came out around Angular v12. New Angular projects use it from v13. For most code, you raise the version and fix a few deprecations:

- **`toPromise()` is deprecated** (and planned for removal in RxJS 8). Use `firstValueFrom()` if you want the first value. Use `lastValueFrom()` if you want the last value before the stream completes.
- `subscribe(next, error, complete)` with three separate callbacks is deprecated. Pass one observer object instead.
- `throwError(err)` becomes `throwError(() => err)`.
- `combineLatest(a, b)` becomes `combineLatest([a, b])`.
- Operators can be imported straight from `'rxjs'` (from 7.2), so `'rxjs/operators'` imports can go.

> **Watch out!** `toPromise()` returned `undefined` if the observable completed with no value. `firstValueFrom()` and `lastValueFrom()` **fail** with an `EmptyError` instead. If an empty stream is normal for you, pass `{ defaultValue: null }`. Find every `toPromise()` and decide for each call which behaviour you want.

Check the RxJS peer dependency range in your target Angular version's `package.json`. Do not guess it.

**A worked example: sorting the portal's 23 `toPromise()` calls** (the split is illustrative):

| What the call awaited | Calls | Replacement | Why |
|---|---|---|---|
| One HTTP response | 17 | `firstValueFrom(...)` | `HttpClient` emits once and completes, so either works; "first" says what you mean |
| A filtered search that may complete with nothing | 4 | `lastValueFrom(..., { defaultValue: null })` | The old code relied on `undefined`; without a default it would now reject |
| A long-lived stream, such as scanner events, piped through `take(1)` | 2 | `firstValueFrom(...)`, dropping the `take(1)` | "One value, then stop" is exactly what `firstValueFrom` does |

**Edge cases and exceptions:**

- **`lastValueFrom` on a stream that never completes** never finishes: no error, no timeout, just a promise that waits forever. Use `firstValueFrom`, or limit the stream with `take` or `timeout`.
- **Two copies of RxJS.** A library that lists RxJS 6 as a normal dependency, not a peer, brings its own copy. Observables do not work well between two copies, and the bundle grows. `npm ls rxjs` should show one version.

> **Mini-challenge:** on the pack screen, Arjun changes `await this.scanner.scans$.pipe(take(1)).toPromise()` to `await lastValueFrom(this.scanner.scans$)`. He removes `take(1)` because "lastValueFrom already takes one value". The unit tests pass. What happens on a real handheld?

<details><summary>Answer</summary>

The pack screen waits forever. `lastValueFrom` waits for the stream to **complete**, and the scanner stream never does. The tests passed because the fake scanner was `of(scan)`, which completes at once. Use `firstValueFrom(this.scanner.scans$)`. In tests, fake the scanner with a `Subject` that never completes, like the real one.

</details>

### Swap the dead tools, not just the framework

**An everyday example:** replace the scaffolding (the frame around a building) before you renovate, not after. Playwright stands outside the building, so you can rebuild every floor behind it. Protractor was fixed to the old walls. It worked with Angular through hooks inside the page that need Zone.js.

An upgrade is not only about `@angular/core`. Three tools in the portal are dead or dying, and each has a clear replacement.

> **Swati:** "First, I write the clicks of the night shift again, in Playwright."
>
> **Divya:** "Before the upgrade? Then you test an app that we want to replace."
>
> **Swati:** "Yes. If a test is green on version 8 and red on version 9, we know which step did it."

**TSLint → ESLint.** The TSLint authors deprecated it, and Angular did the same. The replacement is **angular-eslint**. It has Angular rules for TypeScript and templates, including accessibility checks.

Older angular-eslint versions could convert TSLint config; current ones cannot. So on a modern app you add it new (`ng add angular-eslint`) and move your own rules by hand. Check its README for the current command.

**Protractor → Playwright.** Protractor was deprecated in v12 and nobody maintains it now. Playwright controls Chromium, Firefox and WebKit. It waits for elements automatically.

It finds them by role and label, as users do. A test with `getByRole('button', { name: 'Confirm pick' })` still works after you rewrite the component. That is why Playwright goes **first**.

**Karma → Vitest.** **Vitest** is the default test runner for new CLI projects (the `@angular/build:unit-test` builder). **Karma is still supported**, so this change is not urgent. Do it when you go zoneless, because Jasmine's `fakeAsync` and `tick` need Zone.js. Recent CLIs help to move Jasmine-style tests; check `ng generate @schematics/angular:` for your version.

[Chapter 14](#ng-testing) explains the target test tools in detail.

> **Boundary check:** Playwright does Protractor's job, but it does not convert its tests. There is no reliable converter. The idea is to rewrite by user task, with role-based locators. Move the important tasks and delete the rest.

**Edge cases and exceptions:**

- **`browser.sleep` everywhere** in old Protractor tests covered timing that Angular's hooks could not see. Do not move the sleeps. Playwright waits for the element, not for a clock.
- **Your own TSLint rules** have no converter in current angular-eslint. Move the few that are real team rules. Drop style rules that a formatter already handles.
- **Karma tests that use `fakeAsync`** keep working while Zone.js is loaded, and fail when it is gone. Move each test file to Vitest when its area goes zoneless, not before.

### The schematics that rewrite your code

**In plain English:** a schematic is a careful robot editor. It reads your code as the compiler does, not as plain text. So it can change `@Input()` to `input()` and also fix every place that reads it.

**An everyday example:** find-and-replace versus a human editor. Find-and-replace changes "colour" everywhere, even inside a quote that should not change. A human editor reads each sentence and leaves the quote alone.

But an editor asks when not sure. A schematic skips without telling you, unless you ask it to leave a note.

> **Divya:** "A program changes hundreds of places in our code? And we trust it?"
>
> **Arjun:** "We trust it, and we read every change. And we tell it to leave a note wherever it skips something."

When you are on a recent version, the Angular team gives you these **migration schematics**. Run each one on its own branch, read the changes, run the tests and merge.

Each release adds more, so run `ng generate @angular/core:` to see what your version has.

| Schematic | Command | What it does |
|---|---|---|
| Standalone | `ng generate @angular/core:standalone` | Converts NgModule apps to standalone, in **three modes** (below) |
| Control flow | `ng generate @angular/core:control-flow` | Rewrites `*ngIf`, `*ngFor` and `*ngSwitch` to `@if`, `@for` and `@switch` |
| `inject()` | `ng generate @angular/core:inject` | Moves constructor injection to `inject()` calls |
| Signal inputs | `ng generate @angular/core:signal-input-migration` | Turns `@Input()` into `input()` and updates reads to `x()` |
| Outputs | `ng generate @angular/core:output-migration` | Turns `@Output()` plus `EventEmitter` into `output()` |
| Signal queries | `ng generate @angular/core:signal-queries-migration` | Turns `@ViewChild` and friends into `viewChild()` and friends |
| Lazy routes | `ng generate @angular/core:route-lazy-loading` | Changes eager `component:` routes into `loadComponent` |
| Self-closing tags | `ng generate @angular/core:self-closing-tag` | Rewrites `<ns-spinner></ns-spinner>` as `<ns-spinner />` |

**The standalone migration has three modes.** Run it three times, in this order, and build and test between runs:

1. **Convert all components, directives and pipes to standalone.** Each one gets its own `imports`. NgModules still exist but now import standalone things.
2. **Remove unnecessary NgModule classes.** Modules that only re-exported standalone things are deleted.
3. **Bootstrap the application using standalone APIs.** `AppModule` and `bootstrapModule` become `bootstrapApplication` with providers.

> **Aha!** The schematics are careful on purpose. For example, the signal input migration skips inputs that your code **writes to**, because a signal input is read-only. Options such as `--insert-todos` leave a comment for every skip. The skipped list is your to-do list, and it is usually short.

**A worked example: the signal input migration on the portal** (illustrative counts). Of 412 `@Input()` properties, it converted 389. It skipped 23 with `TODO` notes:

- 17 that parents wrote to through a `@ViewChild` reference;
- 4 with setters that had side effects;
- 2 that the component changed itself.

> **Boundary check:** a schematic promises that the changed code still compiles and means the same. It does not make the code well-styled. After the `inject()` migration, an empty constructor may still be there. After the control flow migration, `track` may still call your old `trackBy` function.

**Edge cases and exceptions:**

- **Order is important.** Run `standalone` before `route-lazy-loading`, because lazy `loadComponent` routes need standalone components.
- **Very large changes hide mistakes.** If a schematic accepts a path option (check its `--help`), run it one folder at a time. Then a reviewer reads 30 files, not 400.

### The v22 OnPush default and the Eager safety net

**In plain English:** before, Angular checked every component on every event, just in case. From v22 it checks a component again only when it has a reason. Old components get a label that says "keep checking me the old way". So nothing changes on upgrade day.

**An everyday example:** hotel cleaning. `Eager` cleans every room every day. OnPush cleans only rooms with a "please clean" sign on the door.

That is much less work, if people put the sign up. In Angular, inputs, events and signals put up the sign for you. Only code that changes data without telling Angular forgets it.

An example is a `setInterval` that writes a plain field.

Before v22, a component with no `changeDetection` setting was checked in every change detection run ("check always"). In v22, **OnPush is the default**. A component is refreshed only when:

- one of its inputs gets a new reference (a new object);
- an event happens inside it;
- a signal that its template reads changes;
- someone calls `markForCheck` (the `async` pipe does this for you).

This would break old code without errors. So the v22 `ng update` **adds `changeDetection: ChangeDetectionStrategy.Eager`** to every old component that did not set a strategy. `Eager` is the new name for the old "check always" behaviour. Your app behaves exactly as before.

Then you remove this "Eager debt" (work left to do) one component at a time. Move its state into signals, or make sure it uses `async`, unchanging inputs and `markForCheck`. Delete the `Eager` line and test. [Chapter 11](#ng-change-detection) shows how it works.

**A worked example: the dock board.** It updates plain fields from a `setInterval` every 15 seconds.

| Setup | What the board shows after a refresh |
|---|---|
| `Eager`, with Zone.js (straight after `ng update`) | Zone.js sees the timer, Angular checks the board: correct |
| `Eager` line deleted, state still plain fields, Zone.js loaded | Angular runs, but the board isn't marked for refresh: stale until someone clicks inside it |
| OnPush with signals (the burn-down version) | The signal changes and marks the board: correct, with or without Zone.js |

The middle row is the classic bug when you remove `Eager`. [Chapter 11](#ng-change-detection/h-exactly-what-flags-an-onpush-view) lists exactly what marks an OnPush view.

> **Boundary check:** `Eager` only keeps the old behaviour of **your** components. It does not make the app faster, and it does not protect compiled libraries. It is a safety net for upgrade day, not a place to stay.

**Edge cases and exceptions:**

- **An `Eager` child under an OnPush parent.** When Angular skips the parent, it also skips the child. So a "safe" `Eager` child can still show old data. Remove `Eager` from the lowest components first.
- **Changed inputs.** OnPush compares inputs by reference (is it the same object?). A parent may add to an array and expect the child to redraw. This breaks when the child's `Eager` line goes. Pass new arrays, or signals.

Each portal component goes through the same states. Anything new on v22 starts as OnPush:

```mermaid
stateDiagram-v2
  state "Check always, the old default" as Old
  state "Eager, written in by ng update" as Eager
  state "OnPush, the v22 default" as OnPush
  state "Zoneless ready" as Ready
  [*] --> Old: built before v22 with no strategy
  Old --> Eager: the v22 ng update adds the Eager line
  Eager --> OnPush: burn-down PR moves state to signals and deletes Eager
  [*] --> OnPush: new component written on v22
  OnPush --> Ready: the zoneless checklist passes for its area
  Ready --> [*]
```

> **Mini-challenge:** someone deletes the `Eager` line on the dock board without moving to signals. In the same week, staging (the test system) switches to zoneless. What do supervisors see?

<details><summary>Answer</summary>

A board that is stuck on its first view. Without Zone.js, the `setInterval` does not start a refresh, and nothing marks the component. A click inside the board refreshes it once, so the bug looks random. A Playwright test such as "a new truck appears within 20 seconds" finds it in staging.

</details>

> **Watch out!** `ng update` changes **your** source code. It does not change compiled third-party library code. A library component that relied on the old default can stop updating after v22. That is the CarouselKit story from Chapter 11. It is why each library gets its own line in the assessment.

### The zoneless readiness checklist

**An everyday example:** you remove the building's main smoke alarm because every room now has its own sprinkler. Before you remove it, check every room. But a room without a sprinkler is easy to see. A missing signal means a screen that does not update, with no error. That is much harder to notice.

Zone.js is a library that changes the browser's async functions (work that finishes later). So Angular knows "something may have changed". Zoneless Angular removes it.

It relies on clear signals: template listeners, signal changes, `markForCheck`, `ComponentRef.setInput`, attaching a dirty view and the `async` pipe. It is the default for new apps since v21. An app that comes from v8 uses Zone, and stays that way until you choose otherwise.

A component is ready for zoneless if it would also work correctly as OnPush. So this checklist is mostly an OnPush checklist, plus a few Zone traps:

- [ ] **No `Eager` components left** in the area you're converting, or each remaining one has been tested zoneless.
- [ ] **State that changes over time is in signals**, or goes through the `async` pipe, or calls `markForCheck`. The classic bug is a plain field changed in `setTimeout`, `setInterval`, third-party callbacks or `subscribe` blocks.
- [ ] **No code waits on `NgZone.onStable`, `onMicrotaskEmpty`, `onUnstable` or `isStable`.** They don't emit without Zone.js. Use `afterNextRender` or `afterEveryRender` instead.
- [ ] **No `NgZone.run` or `runOutsideAngular` doing real work.** They become no-ops in effect; remove them once the code is signal-driven.
- [ ] **Reactive forms aren't relied on to refresh the view.** `setValue` and `patchValue` don't schedule change detection by themselves.
- [ ] **SSR async work is registered** with `PendingTasks` or `pendingUntilEvent()`, so the server knows when the page is ready.
- [ ] **Tests don't use `fakeAsync` and `tick`.** TestBed is zoneless by default; use `await fixture.whenStable()` and Vitest's fake timers.
- [ ] **`zone.js` is removed** from `polyfills` in `angular.json` (for both build and test), and the app uses `provideZonelessChangeDetection()`.

> **Try this yourself:** the Angular CLI's MCP server (`npx @angular/cli mcp`) gives AI coding assistants a tool called `onpush_zoneless_migration`. Point your assistant at one `Eager` component. Compare its plan with this checklist.

**A worked example: the checklist run on the label-printing area.**

| Checklist line | What the area had | Fix |
|---|---|---|
| Nothing waits on `NgZone.onStable` | The print service did (see the war stories) | `afterNextRender` in the print component |
| State lives in signals | A "label sent" toast hidden by `setTimeout` after 3 seconds | A signal the timeout writes |
| No `fakeAsync` | 12 specs (illustrative) | Vitest fake timers and `await fixture.whenStable()` |
| `zone.js` out of polyfills | Still in build and test | Removed last, once the rows above were done |

> **Boundary check:** the checklist finds only what you can search for. It cannot prove that a third-party library does not need Zone.js to update itself. Only using that library's screens without Zone.js can prove it. Prepare one area at a time. Then switch the whole app in staging first, because zoneless is a setting for the whole app. [Chapter 11](#ng-change-detection/h-zoneless-who-rings-the-bell-now) explains who starts refreshes when Zone.js is gone.

### Replacing removed and legacy APIs

Each of these v8-time APIs has a direct replacement. For example, the swipe that confirms a pick used HammerJS. Now it is a small directive with pointer events. The production code shows them before and after.

| Legacy API | Status | Modern replacement |
|---|---|---|
| `ComponentFactoryResolver` and `ComponentFactory` | **Removed in v22** | `ViewContainerRef.createComponent(Type)` or the standalone `createComponent()` |
| HammerJS integration (`HammerModule`, `HAMMER_GESTURE_CONFIG`) | **Removed in v22** | Pointer events in a small directive, or use HammerJS directly yourself |
| `entryComponents` | Not needed since Ivy | Delete it |
| `APP_INITIALIZER` token | Deprecated since v19 | `provideAppInitializer(() => ...)` |
| Class guards (`implements CanActivate`) | Legacy style | `CanActivateFn`, `CanMatchFn` and friends; `mapToCanActivate` bridges old classes |
| Class interceptors with `HTTP_INTERCEPTORS` | Legacy style | `HttpInterceptorFn` with `withInterceptors`; `withInterceptorsFromDi()` bridges old classes |

### Three strategies: big-bang, incremental and strangler fig

There are three ways to get from an old app to a modern one.

**Big-bang rewrite.** Build it again from zero and switch on one day. It feels clean, but it almost never is. The old app keeps changing meanwhile. The rewrite misses behaviour that nobody wrote down. Users see nothing until the end.

**Incremental upgrade in place.** Upgrade one app version by version, and improve the code as you go. Every hop ships. This is the right default when the app is healthy and only old.

**Strangler fig.** Martin Fowler named it after a fig plant that grows around a tree until the tree is gone. You put a router in front of the old app. You build new features in the **new** app.

You move old features one route at a time. The old app gets smaller until you switch it off. The [Services track](#services-breaking-monolith) shows the same pattern for backends.

**An everyday example:** a restaurant needs a new kitchen. It can close for a year and rebuild (big-bang). It can replace one cooking station at a time between meals (incremental). Or it can open a new dining room next door and move tables there each week, while the old room keeps serving (strangler).

For a frontend, the "router in front" can be three different things:

- **Route-level handoff.** The edge (Front Door) and the new app's router send each URL to the old or new app. Moving between them is a full page load. It is simple and works with any version, even AngularJS.
- **Angular Elements.** Wrap a component as a standard **custom element** (your own HTML tag that browsers understand) and put it into the other app. It is good for a small widget, such as QuickCart's order status, inside the old portal.
- **Native Federation.** Load another app's routes at runtime into the main app (shell), as in [Chapter 15](#ng-micro-frontends). It is powerful, but both sides need compatible Angular versions. So use it after the upgrade, not as a bridge from v8.

NorthStar's portal gets **both** methods: incremental and strangler. It upgrades in place, because it is healthy enough. Meanwhile, **new features stop going into it**.

Dock scheduling is built directly in QuickCart Admin on v22. Admin's router and Front Door join the two apps. When the portal reaches v22, its features move into Admin's monorepo (one shared code repository) one route at a time.

Each move is behind a flag that you can switch back.

**A worked example: the answer to Seema's question**, using the numbers from the post-mortem:

| | Rewrite | Climb plus strangler |
|---|---|---|
| People and time | 4 developers for 9 months: 36 developer-months | 2 developers for about 5 months: 10 developer-months, plus Arjun pairing |
| Dock scheduling, due next quarter | Waits for the rewrite, or gets built twice | Built once, in Admin on v22, on time |
| First value in production | Month 9 | Phase 0: CI builds the portal, so Arjun's laptop leaves the critical path in week one |
| If something goes wrong | Undo one giant switch-over | Roll back one hop, or switch off one flag |

> **Boundary check:** a strangler has a cost. Two apps run side by side. Users notice every join between them: sign-in, styles, the Back button, bookmarks. It is worth it when the apps must merge anyway, as here. If the old app has no clean places to split, for example one route that does everything, you cannot move it route by route.

**Edge cases and exceptions:**

- **Bookmarks.** Warehouse staff bookmark old URLs. When a route moves, keep a redirect from the old path for months. If not, the bookmarks break on the first morning.
- **Redirect loops.** The portal might also redirect "moved" routes to Admin. Then, when you switch a flag off to roll back, the browser goes back and forth between the two apps. Decide routing in one place (the flag in Admin). The portal should not know what has moved.

> **Mini-challenge:** pick lists have moved to Admin and their flag is on. At 07:10, in the middle of a shift, a bug appears in the new pick-list screen at one warehouse. What is the fastest safe rollback, and what must already be true for it to work?

<details><summary>Answer</summary>

Switch `warehouse.pick-lists.new` off in App Configuration. On the next page change, `canMatch` fails. The catch-all route shows `LegacyHandoff`, and pickers go to the portal's pick lists. This only works if:

- the old route is still deployed and healthy (keep old code for weeks after the flag goes on);
- flags are read at each page change, not saved for the whole session.

</details>

```mermaid
flowchart LR
  U["Warehouse staff<br/>and fulfilment teams"] --> FD["Azure Front Door"]
  FD -->|"admin paths"| ADM["QuickCart Admin<br/>Angular 22 on Static Web Apps"]
  FD -->|"legacy warehouse paths"| LEG["NorthStar portal<br/>climbing from 8 to 22"]
  ADM --> NEW["Dock scheduling<br/>and migrated pick lists"]
  ADM -.->|"route not migrated yet<br/>full page hop"| LEG
  LEG -.->|"embeds"| EL["Order status<br/>Angular Element"]
  NEW -.->|"flag off<br/>falls back"| LEG
```

### A note on AngularJS (1.x) apps

Some teams have something even older: **AngularJS**, the 1.x framework. It is a different framework, not an older Angular, and `ng update` cannot help. **Official support for AngularJS ended at the end of 2021**, so it gets no security fixes.

You have two real options:

- **ngUpgrade hybrid.** The `@angular/upgrade` package runs AngularJS and Angular in one page. So components and services can work across both while you move them one by one. The hybrid stays tied to NgModules and Zone.js while it exists; check its current status for your Angular version first.
- **Rewrite behind a strangler.** This is often simpler for small and medium apps. The edge sends moved routes to a new Angular app and the rest to AngularJS, one route at a time.

In both cases, start with the same Playwright safety net. It does not care which framework is below.

### Running it as a programme, not a side quest

Fourteen hops with no feature freeze is a **programme** (a large planned project). It needs several teams and months of work, and it has real risk. Manage it like one.

**An everyday example:** you renovate a hotel while guests keep arriving. You do one floor at a time, the lifts always work, every door has a notice, and there is no drilling at night. A hotel can close a floor, but a warehouse cannot stop for an afternoon.

So every hop is first practised at one site on a quiet shift.

**Order of work.** You split the work into five phases. Each has a clear end condition.

| Phase | Work | Exit criteria |
|---|---|---|
| 0 · Make it safe | CI on a pinned Node container, Playwright smoke suite, baseline metrics, inventory, deploy off the old server | Anyone can build and deploy from CI. 25 smoke tests green on v8. |
| 1 · Climb 8 → 12 | Ivy, ESLint, strictness where cheap, Protractor deleted after Playwright parity | v12 in production. TSLint and Protractor gone. |
| 2 · Climb 12 → 16 | RxJS 7, barcode library replaced, flex-layout removed | v16 in production. No View Engine code left. |
| 3 · Climb 16 → 22 | Application builder, CFR and HammerJS replaced, Eager migration | v22 in production with zero behaviour change. |
| 4 · Modernise and merge | Schematics, Eager burn-down, Vitest, zoneless, routes moved into Admin | Portal switched off. |

**Rules for "no feature freeze".**

- **New features go into Admin, not the portal.** Dock scheduling never touches Angular 8.
- **Only one hop at a time.** Each hop branch lives at most two days, then merges. Long-lived upgrade branches usually never finish.
- **A rotating "update captain".** One developer owns the current hop from start to end. Feature teams only rebase.
- **Bug fixes still ship daily** on whatever version `main` is on.

**Numbers on one dashboard:**

- Angular version in production;
- number of `Eager` components;
- number of NgModules;
- Playwright pass rate;
- build time and bundle size;
- production error rate from Application Insights ([Chapter 16](#ng-azure-deploy)), which Suresh's SRE team watches after every hop.

**Risk.** Every hop goes first to one warehouse on a quiet shift (a canary). The previous build is one click away ([Services: deployments](#services-deployments)). Nothing is deployed in the two weeks before Black Friday.

**Communication.** Each week, one page goes to Meera, Seema and Divya: version, hops left, numbers, risks, and what the warehouses will notice (ideally nothing). Pankaj hears about every canary at his site before it happens.

**A worked example: one hop, start to finish** (the days are illustrative):

| Day | What happens |
|---|---|
| Monday | The update captain branches, runs `ng update` with `--create-commits`, works through the guide's manual steps |
| Tuesday | Build, lint, unit tests and the 25 Playwright smoke tests are green; merge to `main` |
| Wednesday night | Canary at one warehouse on its quietest shift; Suresh's team watches the error rate |
| Thursday | All warehouses |
| Friday | Dashboard and the one-page update; next captain picks up the next hop |

At about one hop a week, fourteen hops take about fourteen weeks. Add about six weeks for phase 0 and the final modernise-and-merge work. That is the five months you promised Seema.

> **Boundary check:** a regular rhythm does not mean equal risk. Three hops need a longer canary and a calmer week: 8 → 9 (Ivy), 15 → 16 (the `ngcc` wall) and 21 → 22 (OnPush default, removed APIs). Also plan backwards from freeze dates. If a risky hop would land two weeks before Black Friday, it waits.

> **Mini-challenge:** Arjun wants to run the control flow schematic at v17 "while we're there", because the hop is small. With the rule "get current, then get modern", should you?

<details><summary>Answer</summary>

No. At v17, control flow was still in developer preview, and `*ngIf` and similar were not deprecated until v20. It adds extra changes to a hop whose only job is to keep tests passing. Run it once on v22, on its own branch. It does not block any later hop, so there is no hurry.

</details>

## Modern vs legacy, and the trade-offs

Two choices are waiting here: which technique, and which strategy. In both tables, look first at what goes wrong.

### The migration techniques

| Technique | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **One major at a time** | Each hop's migrations expect the previous version's code | Every Angular 2+ app | AngularJS (it doesn't apply) | Automatic fixes, small shippable diffs | Many hops; old Node for early ones |
| **Schematics** | Bulk, syntax-aware rewrites | On the latest version, one per branch | Mid-climb, while the feature is in preview | Fast and consistent | Skips tricky cases; review every diff |
| **Eager, then burn-down** | v22 behaves exactly as before | Every app upgraded to v22 | New components: OnPush from day one | Zero-risk upgrade | `Eager` lingers if nobody tracks it |
| **Zoneless** | Fewer wasted checks, smaller bundle | After most components are OnPush-ready | While code waits on `NgZone.onStable` | Speed and predictability | Hidden Zone.js reliance shows up as "screen didn't update" |
| **Tool swaps** | The old tools are dead | Playwright first, ESLint early, Vitest with zoneless | Rewriting 500 Karma specs for fun | Maintained and faster | Porting custom rules and specs |

### The strategies

> **Seema:** "A rewrite gives us a clean, new app. Why isn't that the best one?"
>
> **Meera:** "Look at the row for first value to users. I don't want to wait until the very end to learn what we forgot."

| | Big-bang rewrite | Incremental upgrade | Strangler fig |
|---|---|---|---|
| **Feature work during** | Frozen, or done twice | Continues | Continues, in the new app |
| **First value to users** | At the very end | After the first hop | After the first migrated route |
| **Rollback** | Hard: one giant switch | Per hop | Per route, with a flag |
| **Fits when** | The app is tiny, or the framework is dead (AngularJS) and the app is small | The app is healthy, just old | Two apps must merge, or the old app is too tangled to climb |
| **Main risk** | Missing undocumented behaviour; the deadline slips | Long tail of small breakages | Two stacks to run for a while; UX seams between apps |

> **Legacy vs modern:** React teams use codemods (automatic code changes). Vue 2 to 3 offered a compatibility build. Angular's strength is that the **framework team ships the codemods with every major** and runs them through `ng update`. AngularJS to Angular is the warning example: a different framework with no automatic path.

**How to choose:**

- If it is Angular 2 or later and mostly healthy, **upgrade it in place**.
- If it also has to merge into another app, or new features cannot wait, **add a strangler** and build new things in the new app.
- Use a **big-bang rewrite** only for small apps on dead frameworks. Even then, ship it route by route.

The same advice as a decision. NorthStar's portal takes the upgrade-plus-strangler path:

```mermaid
flowchart TB
  q1{"Angular 2 or later?"}
  q1 -->|"no, AngularJS"| a1["ng update cannot help<br/>ngUpgrade hybrid, or a rewrite<br/>behind a strangler, route by route"]
  q1 -->|"yes"| q2{"Basically healthy?"}
  q2 -->|"no, too tangled to climb"| s1["Strangler fig<br/>the new app takes routes over"]
  q2 -->|"yes"| c1["Climb it in place<br/>one major at a time"]
  c1 --> q3{"Must it merge into another app,<br/>or can new features not wait?"}
  q3 -->|"yes"| s2["Add a strangler<br/>new features go in the new app"]
  q3 -->|"no"| d1["Climbing is enough"]
```

## The production code

Here is real before-and-after code from the upgrade, from start-up to tests.

> [!CAUTION]
> Be careful when removing the `Eager` setting. A component with plain fields may stop updating on screen.

All code below comes from the portal's real upgrade. "Before" code is Angular 8 style, and "after" code is Angular 22. The old portal uses `.component.ts` file names. New files use the v20+ CLI names (`dock-board.ts`). `ng update` does not rename files, and you do not have to.

### The command log, 8 to 22

```bash
# Phase 0 · make it buildable and safe (on v8)
git switch -c upgrade/phase-0
echo "10" > .nvmrc && nvm use            # pin the Node the current version needs
npm ci && npx ng build --prod             # CI now does this in a container, not on Arjun's laptop
npm init playwright@latest                # Playwright beside the app; 25 smoke tests
npx ng update @angular/core@8 @angular/cli@8   # latest 8.x first

# Each hop: new branch, Node per the compatibility table, then:
git switch -c upgrade/v9
npx ng update @angular/core@9 @angular/cli@9 --create-commits
npx ng update @angular/material@9 --create-commits      # Material and CDK move together
npm run lint && npm test -- --watch=false && npx playwright test

# v10, v11: same loop
# v12: same loop, then retire TSLint and Protractor
npx ng add @angular-eslint/schematics     # this era's angular-eslint; check its README for your version
npm uninstall protractor tslint codelyzer && rm -rf e2e/   # Protractor's folder; Playwright lives in tests/

# v13: same loop, then RxJS 7
npm install rxjs@7
grep -rn "toPromise()" src/               # 23 hits, fixed by hand (see below)

# v14, v15: same loop. The typed-forms migration renames FormGroup to UntypedFormGroup.
# Before v16: the barcode wrapper and flex-layout must be gone (ngcc is removed in v16)
npm uninstall @angular/flex-layout      # and the View Engine barcode wrapper, now behind BarcodeScanner

# v16 to v21: same loop. At v18, take the optional builder migration:
npx ng update @angular/cli --name use-application-builder   # check the build guide for your version

# Before v22: no ComponentFactoryResolver, no HammerModule
grep -rn "ComponentFactoryResolver\|HammerModule\|HAMMER_GESTURE_CONFIG" src/   # must be empty

# v22: the update adds ChangeDetectionStrategy.Eager to existing components
npx ng update @angular/core@22 @angular/cli@22 --create-commits
grep -rl "ChangeDetectionStrategy.Eager" src/ | wc -l        # 187: the Eager debt starts here

# Phase 4 · modernise on v22, one schematic per branch
npx ng generate @angular/core:standalone      # run 3 times: convert, prune modules, bootstrap
npx ng generate @angular/core:control-flow
npx ng generate @angular/core:inject
npx ng generate @angular/core:signal-input-migration --insert-todos
npx ng generate @angular/core:output-migration
npx ng generate @angular/core:signal-queries-migration
npx ng generate @angular/core:route-lazy-loading
npx ng generate @angular/core:self-closing-tag
```

### Bootstrapping: NgModule to standalone

```ts
// BEFORE · app.module.ts and main.ts (Angular 8)
@NgModule({
  declarations: [AppComponent, PickListComponent, ConfirmDialogComponent /* ...184 more */],
  imports: [BrowserModule, HttpClientModule, AppRoutingModule, FlexLayoutModule],
  providers: [
    { provide: HTTP_INTERCEPTORS, useClass: WarehouseHeaderInterceptor, multi: true },
    { provide: APP_INITIALIZER, useFactory: (c: ConfigService) => () => c.load(), deps: [ConfigService], multi: true },
    { provide: HAMMER_GESTURE_CONFIG, useClass: ScannerGestureConfig },
  ],
  entryComponents: [ConfirmDialogComponent],
  bootstrap: [AppComponent],
})
export class AppModule {}

platformBrowserDynamic().bootstrapModule(AppModule);
```

```ts
// AFTER · app.config.ts (Angular 22)
import { ApplicationConfig, inject, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { warehouseHeader } from './core/warehouse-header';
import { RuntimeConfig } from './core/runtime-config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(), // only after the zoneless checklist passes
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([warehouseHeader])),
    provideAppInitializer(() => inject(RuntimeConfig).load()),
  ],
};

// main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

bootstrapApplication(App, appConfig).catch((err: unknown) => console.error(err));
```

`entryComponents` and the gesture config are simply gone.

### Templates: structural directives to control flow

```html
<!-- BEFORE -->
<div *ngIf="pickList$ | async as list; else loading">
  <ns-pick-line *ngFor="let line of list.lines; trackBy: trackBySku" [line]="line"></ns-pick-line>
</div>
<ng-template #loading><ns-spinner></ns-spinner></ng-template>

<!-- AFTER: the schematic keeps trackBy as "track trackBySku($index, line)"; tidy it by hand -->
@if (pickList$ | async; as list) {
  @for (line of list.lines; track line.sku) {
    <ns-pick-line [line]="line" />
  } @empty {
    <p>No lines left on this pick list.</p>
  }
} @else {
  <ns-spinner />
}
```

### Injection, inputs, outputs and queries

```ts
// BEFORE · pick-list.component.ts
export class PickListComponent implements OnChanges {
  @Input() pickList!: PickList;
  @Input() compact = false;
  @Output() confirmed = new EventEmitter<string>();
  @ViewChild('scanInput', { static: true }) scanInput!: ElementRef<HTMLInputElement>;
  remaining = 0;

  constructor(private http: HttpClient, @Inject(WAREHOUSE_ID) private warehouseId: string) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes.pickList) this.remaining = this.pickList.lines.filter((l) => !l.picked).length;
  }
}
```

```ts
// AFTER · pick-list.ts
import { Component, ElementRef, computed, inject, input, output, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { WAREHOUSE_ID } from '../core/tokens';
import { PickList } from './pick-list.model';

@Component({
  selector: 'ns-pick-list',
  templateUrl: './pick-list.html',
})
export class PickListView {
  private readonly http = inject(HttpClient); // used by methods not shown
  private readonly warehouseId = inject(WAREHOUSE_ID);

  readonly pickList = input.required<PickList>();
  readonly compact = input(false);
  readonly confirmed = output<string>();
  private readonly scanInput = viewChild.required<ElementRef<HTMLInputElement>>('scanInput');

  protected readonly remaining = computed(() => this.pickList().lines.filter((l) => !l.picked).length);
}
```

The `ngOnChanges` extra code becomes one `computed`. There is no `changeDetection` line. This component is new style, so it is OnPush by default. That is correct, because everything it shows comes from signals.

### Guards and interceptors: classes to functions

```ts
// BEFORE
@Injectable({ providedIn: 'root' })
export class SupervisorGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(): Observable<boolean | UrlTree> {
    return this.auth.user$.pipe(map((u) => (u?.roles.includes('supervisor') ? true : this.router.parseUrl('/forbidden'))));
  }
}

@Injectable()
export class WarehouseHeaderInterceptor implements HttpInterceptor {
  constructor(private ctx: WarehouseContext) {}
  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(req.clone({ setHeaders: { 'X-Warehouse-Id': this.ctx.id } }));
  }
}
```

```ts
// AFTER · supervisor-only.ts and warehouse-header.ts
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { HttpInterceptorFn } from '@angular/common/http';

export const supervisorOnly: CanMatchFn = () => {
  const auth = inject(AuthState);
  const router = inject(Router);
  return auth.hasRole('supervisor') ? true : router.parseUrl('/forbidden');
};

export const warehouseHeader: HttpInterceptorFn = (req, next) => {
  const warehouseId = inject(WarehouseContext).id();
  return next(req.clone({ setHeaders: { 'X-Warehouse-Id': warehouseId } }));
};

// Bridges while you convert: old classes keep working
//   { path: 'audit', canActivate: mapToCanActivate([SupervisorGuard]), ... }
//   provideHttpClient(withInterceptorsFromDi())   // honours HTTP_INTERCEPTORS
```

### Dynamic components: `ComponentFactoryResolver` to `createComponent`

```ts
// BEFORE (removed in v22)
const factory = this.cfr.resolveComponentFactory(ConfirmDialogComponent);
const ref = this.host.createComponent(factory);
ref.instance.message = 'Close this truck?';
ref.instance.closed.subscribe((ok: boolean) => { ref.destroy(); this.onClosed(ok); });
```

```ts
// AFTER · in truck-loading.ts, the page that hosts the dialog
export class TruckLoading {
  private readonly vcr = inject(ViewContainerRef);

  protected ask(message: string): Promise<boolean> {
    const ref = this.vcr.createComponent(ConfirmDialog);
    ref.setInput('message', message); // works with signal inputs and schedules change detection
    return new Promise((resolve) => {
      const sub = ref.instance.closed.subscribe((ok) => {
        sub.unsubscribe();
        ref.destroy();
        resolve(ok);
      });
    });
  }
}
```

> **Watch out!** `ref.instance.message = '...'` does not work with signal inputs. In a zoneless app it would not start change detection anyway. Always use `ref.setInput()`.

**Edge case:** a supervisor may leave the page while the dialog is open. Then the page is destroyed, `closed` never fires and the promise never finishes. Add `ref.onDestroy(() => resolve(false))`, so every path gives an answer. A second resolve after `resolve(ok)` does no harm.

### Gestures: HammerJS to pointer events

```ts
// AFTER · swipe.ts, replacing (swipeleft) and (swiperight) from HammerJS
import { Directive, input, output } from '@angular/core';

@Directive({
  selector: '[nsSwipe]',
  host: {
    '(pointerdown)': 'start($event)',
    '(pointerup)': 'finish($event)',
    '(pointercancel)': 'reset()',
    '[style.touch-action]': "'pan-y'", // let the page scroll vertically, we handle horizontal
  },
})
export class Swipe {
  readonly threshold = input(60);
  readonly swipeLeft = output<void>();
  readonly swipeRight = output<void>();
  private startX: number | null = null;

  protected start(e: PointerEvent): void {
    this.startX = e.clientX;
  }

  protected finish(e: PointerEvent): void {
    if (this.startX === null) return;
    const dx = e.clientX - this.startX;
    this.startX = null;
    if (Math.abs(dx) < this.threshold()) return;
    if (dx < 0) this.swipeLeft.emit();
    else this.swipeRight.emit();
  }

  protected reset(): void {
    this.startX = null;
  }
}
```

Use `<div nsSwipe (swipeRight)="confirmPick()">` instead of `(swiperight)`. Every swipe action also gets a visible button, because gestures alone are not accessible (some users cannot do them).

### RxJS: `toPromise()` to `firstValueFrom()`

```ts
// BEFORE (RxJS 6)
const label = await this.http.get<Label>(`/api/labels/${id}`).toPromise();

// AFTER (RxJS 7)
const label = await firstValueFrom(this.http.get<Label>(`/api/labels/${id}`));
// For a stream that may complete empty:
const latest = await lastValueFrom(this.events$, { defaultValue: null });
```

### Tests: Protractor to Playwright, Karma to Vitest

```ts
// BEFORE · e2e/src/pick.e2e-spec.ts (Protractor)
it('confirms a pick', async () => {
  await browser.get('/pick-lists/PL-1');
  await element(by.css('.pick-row')).click();
  await browser.sleep(2000);
  await element(by.buttonText('Confirm')).click();
  expect(await element(by.css('.toast')).getText()).toContain('Picked');
});
```

```ts
// AFTER · tests/pick.spec.ts (Playwright) · runs unchanged against v8 and v22
import { test, expect } from '@playwright/test';

test('a picker confirms a pick list line', async ({ page }) => {
  await page.goto('/pick-lists/PL-1');
  await page.getByRole('row', { name: /SKU-4471/ }).click();
  await page.getByRole('button', { name: 'Confirm pick' }).click();
  await expect(page.getByRole('status')).toContainText('Picked');
});
```

```ts
// AFTER · pick-list-api.spec.ts (Vitest, zoneless TestBed; was Jasmine with fakeAsync and TestBed.get)
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PickListApi } from './pick-list-api';

describe('PickListApi', () => {
  let api: PickListApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PickListApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads open pick lists', async () => {
    const result = firstValueFrom(api.open());
    http.expectOne('/api/pick-lists?status=open').flush([{ id: 'PL-1', lines: [] }]);
    expect(await result).toHaveLength(1);
  });
});
```

### Lint: TSLint to ESLint

```ts
// eslint.config.js · shape only; check the angular-eslint README for your version
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = tseslint.config(
  {
    files: ['**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'ns', style: 'kebab-case' }],
    },
  },
  { files: ['**/*.html'], extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility] },
);
```

### v22: the Eager safety net, then the burn-down

```ts
// What ng update wrote into dock-board.component.ts
@Component({
  selector: 'ns-dock-board',
  templateUrl: './dock-board.component.html',
  changeDetection: ChangeDetectionStrategy.Eager, // added by the v22 migration: old behaviour, unchanged
})
export class DockBoardComponent { /* plain fields updated from a setInterval */ }

// After its burn-down PR: state in signals, so the Eager line is deleted
@Component({ selector: 'ns-dock-board', templateUrl: './dock-board.component.html' })
export class DockBoardComponent {
  private readonly api = inject(DockApi);
  protected readonly docks = toSignal(
    timer(0, 15_000).pipe(switchMap(() => this.api.docks().pipe(catchError(() => EMPTY)))), // one failed poll keeps the last board
    { initialValue: [] },
  );
}
```

### The strangler: Admin's routes

New features are built in Admin. Moved portal features are in Admin behind a flag. Everything else goes to a handoff, which sends the browser to the old portal.

```ts
// warehouse.routes.ts (QuickCart Admin, Angular 22)
import { Routes } from '@angular/router';
import { whenMigrated } from './when-migrated';
import { LegacyHandoff } from './legacy-handoff';

export const WAREHOUSE_ROUTES: Routes = [
  // Built new in Admin. It never existed in the portal.
  { path: 'dock-scheduling', loadComponent: () => import('./dock-scheduling/dock-scheduler') },
  // Moved from the portal. If the flag is off, this route doesn't match and the catch-all wins.
  {
    path: 'pick-lists',
    canMatch: [whenMigrated('pick-lists')],
    loadChildren: () => import('./pick-lists/pick-lists.routes'),
  },
  // Not migrated yet: hand off to the legacy portal.
  { path: '**', component: LegacyHandoff },
];
```

```ts
// when-migrated.ts
import { CanMatchFn } from '@angular/router';
import { inject } from '@angular/core';
import { FeatureFlags } from '../core/feature-flags';

export type WarehouseFeature = 'pick-lists' | 'labels' | 'loading-bays';

export function whenMigrated(feature: WarehouseFeature): CanMatchFn {
  return () => inject(FeatureFlags).isOn(`warehouse.${feature}.new`); // flags from App Configuration
}
```

```ts
// legacy-handoff.ts
import { Component, afterNextRender, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router } from '@angular/router';
import { RuntimeConfig } from '../core/runtime-config';

@Component({
  selector: 'qc-legacy-handoff',
  template: `<p role="status">Opening the warehouse portal…</p>`,
})
export class LegacyHandoff {
  constructor() {
    const router = inject(Router);
    const config = inject(RuntimeConfig);
    const doc = inject(DOCUMENT);
    afterNextRender(() => {
      const rest = router.url.replace(/^\/warehouse/, '');
      doc.location.replace(`${config.legacyWarehouseBase()}${rest}`); // replace: Back skips this page
    });
  }
}
```

At the edge, Azure Front Door sends `/warehouse-legacy/*` to the portal's own origin (server). The portal is built with `ng build --base-href /warehouse-legacy/`. Everything else goes to Admin.

Both use one host name, so the BFF session cookie from [Chapter 9](#ng-http) works for both apps. This is the only sign-in change in the portal during the whole upgrade, and nobody logs in twice.

Links in the portal to features now in Admin are plain `href`s, so they are also full page loads.

This is one request for pick lists, with the flag on and with it off:

```mermaid
sequenceDiagram
  participant G as Pankaj's browser
  participant FD as Azure Front Door
  participant AD as QuickCart Admin router
  participant FF as FeatureFlags
  participant NS as NorthStar portal
  G->>FD: GET /warehouse/pick-lists
  FD->>AD: not a legacy path, so Admin
  AD->>FF: whenMigrated pick-lists, is the flag on
  alt flag on
    FF-->>AD: on
    AD-->>G: the migrated pick lists, Angular 22
  else flag off
    FF-->>AD: off
    AD->>AD: the route does not match, so the catch-all LegacyHandoff renders
    AD->>G: location.replace to /warehouse-legacy/pick-lists
    G->>FD: GET /warehouse-legacy/pick-lists
    FD->>NS: legacy path, the portal's own origin
    NS-->>G: the Angular 8 page, same host and same session cookie
  end
```

### The strangler: an Admin widget inside the old portal

```ts
// order-status-element/main.ts (built from the Admin monorepo with Angular 22)
import { createApplication } from '@angular/platform-browser';
import { createCustomElement } from '@angular/elements';
import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { OrderStatus } from './order-status';

createApplication({ providers: [provideZonelessChangeDetection(), provideHttpClient()] })
  .then((app) => customElements.define('qc-order-status', createCustomElement(OrderStatus, { injector: app.injector })))
  .catch((err: unknown) => console.error(err));
```

```html
<!-- inside the Angular 8 portal; its module adds CUSTOM_ELEMENTS_SCHEMA -->
<qc-order-status [orderId]="shipment.orderId"></qc-order-status>
```

The element is built zoneless. So it does not bring a second copy of Zone.js into a page that already has one.

### The end state: Native Federation, if you need separate deploys

```ts
// Admin shell route · shape only; check the Native Federation docs
import { loadRemoteModule } from '@angular-architects/native-federation';

export const routes: Routes = [
  { path: 'warehouse', loadChildren: () => loadRemoteModule('warehouse', './routes').then((m) => m.WAREHOUSE_ROUTES) },
];
```

QuickCart did not need it. On v22, the portal's features moved into Admin's Nx monorepo as libraries ([Chapter 15](#ng-micro-frontends)). That is simpler.

### Production guardrails

Each line prevents one bad night. For example, think of that Tuesday with the first line in place. Arjun finds the bug in four minutes, and CI builds the fix.

- [ ] The app builds and deploys from CI in a pinned container, never from a laptop.
- [ ] A Playwright smoke suite covers the main user tasks **before** the first hop, and every hop must pass it.
- [ ] One major per branch, `--create-commits`, Node pinned per hop, merged within two days.
- [ ] Every third-party Angular dependency has an owner and a plan for each hop it can't make.
- [ ] Every `overrides` or `--force` has a written reason and a removal date.
- [ ] `ComponentFactoryResolver` and HammerJS gone **before** the v22 hop.
- [ ] Count of `Eager` components on the dashboard, trending down.
- [ ] Zoneless only after the readiness checklist passes for that area.
- [ ] Canary each hop to one site; previous build one click away; nothing in the two weeks before Black Friday.
- [ ] Each strangled route has a flag that falls back to the legacy app.

## War stories

In the first story, a team wants to save time. In the second, a printer stops without a single error.

> **Production war story:** *The thirteen-version jump.* A team set every `@angular/*` package straight to the latest major and forced the install. After two weeks of fixes it compiled. But none of the in-between migrations had run: the typed forms rename, the router changes, the builder config. Runtime bugs kept appearing for months. They went back and upgraded one hop a week. That finished sooner than the "shortcut". **Lesson:** the handrail exists only one step at a time.

> **Production war story:** *The label printer that waited for a zone.* In the zoneless trial on staging, labels stopped printing, with no errors. The print service waited for `NgZone.onStable`, so the label template was drawn before it called the printer. Without Zone.js, `onStable` never fires, so it waited forever. A Playwright test that checked "label job sent" found it before production. The fix was `afterNextRender` in the print component. **Lesson:** search for `NgZone` before you remove Zone.js. Test the side effects, not only the screen.

## Interview corner

Give the safe order of steps, and the reason. A small case helps. For example, tell the interviewer about the one laptop that could still build the app.

**Q: Why can't you jump from Angular 8 straight to 22?**
Each major's migrations expect the previous major's code. And `ng update` moves `@angular/core` one major at a time. More in the [Tier 3 bank](#ng-interview-tier3).

**Q: A library doesn't support your target version. What do you do?**
Upgrade it, replace it, wrap then swap it, fork it, delete the feature, or force it for a while with `overrides` and strong tests. Name the hard limits early: View Engine-only libraries stop at v16.

**Q: What does `ng update` do in v22 about the OnPush default?**
It adds `ChangeDetectionStrategy.Eager` to existing components without a strategy. Compiled library code isn't migrated. See [Chapter 11](#ng-change-detection) and the [Tier 2 bank](#ng-interview-tier2).

**Q: Big-bang rewrite or strangler fig?**
Strangler, almost always: new features go in the new app, and old routes move behind flags. The [practical bank](#ng-interview-practical) has a full micro-frontend design round.

## Check your understanding

1. Why won't `ng update` take `@angular/core` from 8 to 22 in one go?

<details><summary>Answer</summary>

Each major's migrations expect code in the form of the major before it. So if you skip a hop, you skip its code changes.

</details>

2. After the v22 hop, someone deletes `ChangeDetectionStrategy.Eager` from a component whose plain fields are updated by `setInterval`. Zone.js is still loaded. What happens?

<details><summary>Answer</summary>

It is now OnPush. Zone.js still runs change detection, but nothing marks this component. So it shows old values until an input changes or someone clicks inside it. Move the state into a signal first.

</details>

3. A library's peer range excludes your target Angular version, but it passes all your tests on that version. Which rung of the ladder fits, and what must come with it?

<details><summary>Answer</summary>

Rung 6: an `overrides` entry for that one package, with a written reason, a removal date and tests that exercise its screens.

</details>

4. What does `await lastValueFrom(stream$)` do if `stream$` never completes?

<details><summary>Answer</summary>

It waits forever, with no error. Use `firstValueFrom` for "the next value", or bound the stream with `take` or `timeout`.

</details>

5. A small, stable AngularJS app with 30 screens must move to modern Angular. Climb, strangle or rewrite?

<details><summary>Answer</summary>

`ng update` cannot help with AngularJS, so upgrading is not possible. A rewrite is reasonable for a small app. But ship it route by route behind a strangler, with one Playwright suite that runs on both.

</details>

6. Why write the Playwright smoke tests before the first hop rather than after the last?

<details><summary>Answer</summary>

They are the only tests that do not care which Angular version is below. Written on v8, they prove that every hop kept the warehouse tasks working. Written at the end, they only describe what the upgrade left.

</details>

## Key takeaways

1. **A safety net comes first.** Playwright tests written against the old app survive every hop.
2. **One major at a time**, with `ng update`, the update guide and `--create-commits`. Skipping majors skips the migrations.
3. **Get current, then get modern.** Upgrade with small changes; run the schematics on the latest version, one per branch.
4. **Know the hard limits early:** `ngcc` is gone in v16; `ComponentFactoryResolver` and HammerJS are gone in v22.
5. **Swap the dead tools:** TSLint for ESLint, Protractor for Playwright, Karma for Vitest when you go zoneless.
6. **v22's `Eager` lines are debt.** Track them and remove them, moving toward OnPush and zoneless.
7. **No feature freeze:** new features go into the new app; the strangler moves old routes over behind flags.
8. **Run it as a programme:** phases with end conditions, one dashboard, canaries, and a weekly page for leaders.

That is the last chapter. The old portal is now history. Next, test yourself with interview questions in the [practical bank](#ng-interview-practical).

## Next steps

- [Chapter 14 · Testing strategy](#ng-testing)
- [Chapter 11 · Change detection internals and zoneless Angular](#ng-change-detection)
- [Chapter 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends)

## Sources

- angular.dev: [Update guide](https://angular.dev/update-guide)
- angular.dev: [Version compatibility](https://angular.dev/reference/versions) and [Releases and support](https://angular.dev/reference/releases)
- angular.dev: [Migrations](https://angular.dev/reference/migrations), including the standalone, control flow, `inject()`, signal input, output, signal queries, lazy-route and self-closing-tag guides
- angular.dev: [Zoneless](https://angular.dev/guide/zoneless) guide
- angular.dev: [Angular elements](https://angular.dev/guide/elements) guide
- angular.dev: [Angular CLI `ng update` reference](https://angular.dev/cli/update)
- The Angular blog: [blog.angular.dev](https://blog.angular.dev) (release posts for each major)
- RxJS docs: [Conversion to Promises](https://rxjs.dev/deprecations/to-promise)
- angular-eslint: [README](https://github.com/angular-eslint/angular-eslint)
- Playwright docs: [Getting started](https://playwright.dev/docs/intro)
- Vitest docs: [vitest.dev](https://vitest.dev)
- Native Federation: [@angular-architects/native-federation](https://www.npmjs.com/package/@angular-architects/native-federation)
- Martin Fowler: [Strangler Fig Application](https://martinfowler.com/bliki/StranglerFigApplication.html)
- AngularJS docs: [docs.angularjs.org](https://docs.angularjs.org) (version support status)
- Microsoft Learn: [Azure Front Door overview](https://learn.microsoft.com/azure/frontdoor/front-door-overview)
