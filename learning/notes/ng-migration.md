---
title: Chapter 17 · Migrating a legacy Angular app
track: Angular
date: 2026-12-01
summary: How QuickCart climbed NorthStar's Angular 8 warehouse portal to Angular 22 one major at a time with no feature freeze, using ng update and the official schematics, RxJS 7, ESLint, Playwright and Vitest, the v22 OnPush default, a zoneless checklist and a strangler fig into QuickCart Admin.
---

## In short

A legacy Angular app doesn't die in one day. It rots quietly until the morning nobody can build it. The cure is boring and reliable: **build a safety net first**, then **climb one major version at a time** with `ng update`, swap the dead tools (TSLint, Protractor, Karma) for living ones, run the official **schematics** to modernise the code, and **strangle** the old app into the new one route by route. You never stop shipping features while you do it.

## The crisis

### 02:47, a Tuesday in year 4

The night shift at NorthStar's biggest warehouse notices it first. Every shipping label for one carrier is printing with last month's carrier code. The carrier's sorting hub rejects them. By 03:00, **214 parcels** are stacked on the wrong side of the dock door.

QuickCart bought NorthStar Logistics in year 3. NorthStar's warehouse portal came with it: the app 400 warehouse staff use every day to pick, pack, label and load. It's an **Angular 8** app. Jayant Verma, NorthStar's last platform engineer, is the only person at QuickCart who has ever deployed it.

**02:58.** The on-call engineer wakes Jayant. He finds the bug in four minutes: a hard-coded carrier code in `carrier-codes.ts`. It's a one-line fix.

**03:05.** He pushes it. The pipeline goes red:

```text
npm ERR! node-sass@4.12.0 postinstall: `node scripts/build.js`
gyp ERR! build error
gyp ERR! stack Error: `make` failed with exit code: 2
Node Sass does not yet support your current environment
```

Last week, Manav Sethi, the platform engineer on Chetan Mehta's team who owns builds and deploys, retired the old build agents. The new images don't have Node 10. The portal's dependencies don't install on anything newer.

**03:31.** Jayant digs out his own laptop, which still has Node 10 through `nvm`. `ng build --prod` takes **6 minutes 40 seconds**.

**03:52.** Manav, now also awake, copies the `dist` folder by hand onto the old NorthStar web server.

**04:18.** Labels print correctly. The night shift relabels 214 parcels by hand.

Here's the night as a sequence, and where the only working build machine turned out to be:

```mermaid
sequenceDiagram
  participant OC as On-call engineer
  participant J as Jayant
  participant CI as New build agents
  participant L as Jayant's laptop
  participant M as Manav
  participant WS as Old NorthStar web server
  Note over OC: 02:47 labels print with last month's carrier code
  OC->>J: 02:58 wakes Jayant
  J->>J: finds the hard-coded carrier code in four minutes
  J->>CI: 03:05 pushes the one-line fix
  CI-->>J: red, node-sass will not install without Node 10
  J->>L: 03:31 builds with Node 10 through nvm
  L-->>M: the dist folder, 6 minutes 40 seconds later
  M->>WS: 03:52 copies dist by hand
  Note over OC,WS: 04:18 labels print correctly, and 214 parcels are relabelled by hand
```

### The post-mortem

Naina Oberoi, QuickCart's CTO, reads the timeline twice.

> "So the only machine on Earth that can build a system 400 people use every day is Jayant's laptop. What happens at 3 a.m. when Jayant is on a beach?"

Jayant shrugs. "My laptop is also seven years old."

Then Radhika Pandey, product manager for QuickCart Admin, adds the second problem. "Gopal's fulfilment centre starts using NorthStar's pick lists next quarter. He already lives in QuickCart Admin ten hours a day. He is not going to juggle two apps, two logins and two looks. The portal has to **join Admin** this year."

"And the warehouses are adding two docks," she says. "I need **dock scheduling** shipped in the next quarter. If it slips, trucks queue on the road. So no feature freeze."

Hema Wadhwa, the CFO, asks the money question. "One team says rewrite it. That's four developers for nine months, with no new features until it's done. What does your option cost?"

Everyone looks at you.

### What you find on day one

You and Jayant spend a morning taking stock. Here's the portal, honestly:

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

"Fourteen major versions behind," Jayant says. "Can we just set everything to 22 in `package.json` and fix what breaks?"

"We could," you say. "And spend three months staring at 4,000 compiler errors with no idea which change caused which. We'll climb the stairs instead, one step at a time, and the warehouses never notice."

You give Hema a number that afternoon: **two developers for about five months**, with Jayant pairing, and features keep shipping the whole time. This chapter is how.

## How it works in plain English

### Why apps rot: the staircase

Think of Angular versions as a staircase. Each step (each major version) is a small, well-lit rise. The Angular team builds a **handrail** for each step: automatic code migrations that `ng update` runs for you, plus an update guide that lists anything it can't fix.

If you climb one step at a time, you hold the handrail the whole way. If you try to jump fourteen steps, there is no handrail, because each migration was written to run **from the version just before it**. The v9 migrations assume v8 code. The v15 migrations assume v14 code. Skip the middle and nobody rewrites your code into the shape the next migration expects.

> **Aha!** `ng update` isn't "change the version numbers". It's "change the version numbers **and run the code changes the Angular team wrote for exactly this hop**". Skipping a hop skips its code changes.

That's also why `ng update` itself refuses to jump more than one major version of `@angular/core` at a time. It tells you to migrate each major version individually. Listen to it.

### Step zero: assess before you touch anything

You can't plan a climb without knowing how high the stairs are and which ones are broken. A good assessment answers five questions:

1. **Versions.** Angular, CLI, TypeScript, RxJS, zone.js and Node. `npx ng version` prints most of it.
2. **Dependencies.** Does every Angular-dependent package have a release for each version you need? Check `npm ls`, `npm outdated` and changelogs.
3. **Deprecated and removed APIs.** Which old APIs does the code use, and when does each disappear? A few `grep` commands find most.
4. **The safety net.** Which tests exist, pass, and cover the journeys that matter? Skipped and flaky tests count as missing.
5. **Baseline metrics.** Build time, bundle size, test run time, production error rate.

> **Aha!** The most valuable safety net for a migration is **end-to-end tests written in a tool that doesn't care which Angular version is underneath**. A Playwright test that clicks through "pick, pack, label" on the Angular 8 portal will run, unchanged, against the Angular 22 portal. It's the one test suite that survives every hop.

So before the first `ng update`, Aditi Menon (QA) and Jayant write **25 Playwright smoke tests** for the journeys the warehouse lives on: log in, open a pick list, scan, confirm, print a label, load a truck. They run against the current Angular 8 portal and they pass. Now every hop has to keep them green.

### What `ng update` does underneath

When you run `ng update @angular/core@9 @angular/cli@9`, the CLI:

1. Finds related packages that should move together, and checks peer dependencies.
2. Updates `package.json` and installs.
3. Runs every **migration schematic** the new version registered for this hop. A schematic is a small program that reads your code as a syntax tree and rewrites it safely: renaming APIs, adding flags, moving config.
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

Three habits make each hop boring, which is exactly what you want:

- **Go to the latest minor of your current major first.** Moving from 8.2.0 to 8.2.14 is free and picks up fixes the next hop assumes.
- **Use the official update guide** at angular.dev/update-guide. Pick "from" and "to", tick the features you use, and it lists the steps for that exact hop.
- **Check the version compatibility table** on angular.dev for Node and TypeScript. Each Angular major supports a specific range. Pin Node per hop in `.nvmrc` so every developer and the CI agent use the same one.

> **Watch out!** `ng update` wants a clean Git working tree, and you should give it one. Pass `--create-commits` so each migration lands as its own commit. When something breaks three days later, `git log` tells you exactly which migration touched that file.

### Third-party blockers

Your code is rarely the problem. The problem is the library that hasn't been updated since its author changed jobs. When a dependency blocks a hop, walk down this ladder and stop at the first rung that works:

1. **Upgrade it** to a release that supports your target version.
2. **Replace it** with a maintained alternative or the platform: `@angular/flex-layout` becomes CSS flexbox and grid.
3. **Wrap it, then swap it.** Put it behind your own small interface (`BarcodeScanner`) so only one file knows it exists.
4. **Fork or vendor it** if it's small and you can own it.
5. **Delete the feature** if analytics say nobody uses it.
6. **Force it temporarily** with npm `overrides` only if the peer range is just stale and tests prove it works. Write down why, with a removal date.

The portal's barcode wrapper was the scary one. It was compiled for **View Engine**, Angular's old rendering engine. From v9 to v15, Angular ran such libraries through a compatibility compiler called `ngcc`. In **v16, `ngcc` was removed**, so that library becomes a hard wall at v16. You know the wall is there on day one, so it goes on the plan: wrap it at v9, replace it before v16.

### The landmarks between v8 and v22

You don't need to memorise every release. You need to know which hops carry heavy luggage. This is the map you and Jayant pin on the wall. Treat it as a guide to where to look, then check the update guide for the details of each hop.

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

> **Legacy vs modern:** the portal is written in the Angular of the "modules and decorators" era: `NgModule`, `@Input()`, `*ngIf`, constructor injection, Zone.js. Modern Angular is standalone, signal-based, zoneless and OnPush by default. The climb gets you to the modern **version**. The schematics and a little hand work get you to the modern **style**. Those are two different jobs; plan them separately.

Here's the portal's own climb as a timeline, grouped by the programme phases described below, with the hops that force extra work marked:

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

Here's the rule that saves the most time: **climb the versions first with the smallest changes that keep each hop green, then modernise the code on the latest version**, where every schematic is at its smartest.

There are exceptions. Anything that **blocks a later hop** has to be fixed before that hop:

- The View Engine-only library before v16.
- `ComponentFactoryResolver` and the HammerJS integration before v22.
- TSLint early, because it stops understanding newer TypeScript syntax.
- Protractor before you delete it, which means Playwright first.

### RxJS 6 to 7

RxJS 7 shipped while Angular was around v12, and new Angular projects use it from v13. For most code, the upgrade is a version bump plus a handful of deprecations:

- **`toPromise()` is deprecated** (and slated for removal in RxJS 8). Replace it with `firstValueFrom()` if you want the first value, or `lastValueFrom()` if you want the last one before completion.
- `subscribe(next, error, complete)` with three loose callbacks is deprecated. Pass an observer object instead.
- `throwError(err)` becomes `throwError(() => err)`.
- `combineLatest(a, b)` becomes `combineLatest([a, b])`.
- Operators can be imported straight from `'rxjs'` (from 7.2), so `'rxjs/operators'` imports can go.

> **Watch out!** `toPromise()` resolved with `undefined` if the observable completed without emitting. `firstValueFrom()` and `lastValueFrom()` **reject** with an `EmptyError` instead. If an empty stream is a normal case for you, pass `{ defaultValue: null }`. Search for every `toPromise()` and decide, per call, which behaviour you actually want.

Check the peer dependency range for RxJS in your target Angular version's `package.json` rather than assuming one.

### Swap the dead tools, not just the framework

A migration isn't only about `@angular/core`. Three tools in the portal are dead or dying, and each has a clear successor.

**TSLint → ESLint.** TSLint was deprecated by its own authors, and Angular followed. The successor is **angular-eslint**: Angular-aware rules for TypeScript and templates, including accessibility checks. Older angular-eslint versions shipped a TSLint converter; current ones don't, so on a modern app you add it fresh (`ng add angular-eslint`) and port custom rules by hand. Check its README for the current command.

**Protractor → Playwright.** Protractor was deprecated in v12 and is no longer maintained. Playwright drives Chromium, Firefox and WebKit, waits for elements automatically, and finds them by role and label, the way users do. Tests written with `getByRole('button', { name: 'Confirm pick' })` survive a rewrite of the component underneath. That's why Playwright goes **first**.

**Karma → Vitest.** **Vitest** is the default runner for new CLI projects (the `@angular/build:unit-test` builder). **Karma is still supported**, so this swap isn't urgent. Do it when you go zoneless, because Jasmine's `fakeAsync` and `tick` depend on Zone.js. Recent CLIs include help for moving Jasmine-style specs; check `ng generate @schematics/angular:` for your version.

[Chapter 14](#ng-testing) covers the target testing stack in depth.

### The schematics that rewrite your code

Once you're on a recent version, the Angular team gives you a set of **migration schematics**: programs that rewrite your code from the old style to the new one, safely and in bulk. Run each one on its own branch, review the diff, run the tests and merge. The list grows with each release, so run `ng generate @angular/core:` and read what your version offers.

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

**The standalone migration's three modes.** Run it three times, in this order, building and testing in between:

1. **Convert all components, directives and pipes to standalone.** Each one gets its own `imports`. NgModules still exist but now import standalone things.
2. **Remove unnecessary NgModule classes.** Modules that only re-exported standalone things are deleted.
3. **Bootstrap the application using standalone APIs.** `AppModule` and `bootstrapModule` become `bootstrapApplication` with providers.

> **Aha!** The schematics are conservative on purpose. The signal input migration, for example, skips inputs your code **writes to**, because a signal input is read-only. Options such as `--insert-todos` leave a comment explaining every skip. The skipped list is your to-do list, and it's usually short.

### The v22 OnPush default and the Eager safety net

Until v22, a component with no `changeDetection` setting was checked on every change detection pass ("check always"). In v22, **OnPush is the default**: a component is only refreshed when one of its inputs changes reference, an event fires inside it, a signal it reads in its template changes, or someone calls `markForCheck` (the `async` pipe does this for you).

That would break old code silently, so the v22 `ng update` **adds `changeDetection: ChangeDetectionStrategy.Eager`** to every existing component that didn't set a strategy. `Eager` is simply the new name for the old check-always behaviour. Your app behaves exactly as before.

Then you pay the "Eager debt" down, one component at a time: move its state into signals (or make sure it uses `async`, immutable inputs and `markForCheck`), delete the `Eager` line, and test. [Chapter 11](#ng-change-detection) shows the mechanics.

Each of the portal's components goes through the same states, while anything written new on v22 starts at OnPush:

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

> **Watch out!** `ng update` migrates **your** source code. It does not migrate compiled third-party library code. A library component that quietly relied on the old default can stop updating after v22. That's the CarouselKit story from Chapter 11, and it's why each library gets its own line in the assessment.

### The zoneless readiness checklist

Zone.js is the library that patches the browser's async APIs so Angular knows "something might have changed". Zoneless Angular drops it and relies on explicit signals: template listeners, signal changes, `markForCheck`, `ComponentRef.setInput`, attaching a dirty view and the `async` pipe. It's the default for new apps since v21. An app climbing from v8 is Zone-based, and stays that way until you choose otherwise.

A component is ready for zoneless when it would also work correctly as OnPush. So the checklist is mostly an OnPush checklist plus a few Zone-specific traps:

- [ ] **No `Eager` components left** in the area you're converting, or each remaining one has been tested zoneless.
- [ ] **State that changes over time lives in signals**, or flows through the `async` pipe, or calls `markForCheck`. Plain fields changed in `setTimeout`, `setInterval`, third-party callbacks or `subscribe` blocks are the classic bug.
- [ ] **No code waits on `NgZone.onStable`, `onMicrotaskEmpty`, `onUnstable` or `isStable`.** They don't emit without Zone.js. Use `afterNextRender` or `afterEveryRender` instead.
- [ ] **No `NgZone.run` or `runOutsideAngular` doing real work.** They become no-ops in effect; remove them once the code is signal-driven.
- [ ] **Reactive forms aren't relied on to refresh the view.** `setValue` and `patchValue` don't schedule change detection by themselves.
- [ ] **SSR async work is registered** with `PendingTasks` or `pendingUntilEvent()`, so the server knows when the page is ready.
- [ ] **Tests don't use `fakeAsync` and `tick`.** TestBed is zoneless by default; use `await fixture.whenStable()` and Vitest's fake timers.
- [ ] **`zone.js` is removed** from `polyfills` in `angular.json` (for both build and test), and the app uses `provideZonelessChangeDetection()`.

> **Try this yourself:** the Angular CLI's MCP server (`npx @angular/cli mcp`) gives AI coding assistants a tool called `onpush_zoneless_migration`. Point yours at one `Eager` component and compare its plan with this checklist.

### Replacing removed and legacy APIs

Each of these v8-era APIs has a direct replacement, shown before and after in the production code.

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

**Big-bang rewrite.** Rebuild from scratch and switch over on one day. It feels clean. It almost never is: the old app keeps changing meanwhile, the rewrite misses behaviour nobody wrote down, and users see nothing until the end.

**Incremental upgrade in place.** Climb one app version by version, refactoring as you go. Every hop ships. The right default when the app is healthy, just old.

**Strangler fig.** Named by Martin Fowler after the fig that grows around a host tree until the host is gone. You put a router in front of the old app. New features are built in the **new** app. Old features move across one route at a time. The old app shrinks until you switch it off. The [Services track](#services-breaking-monolith) shows the same pattern for backends.

For a frontend, the "router in front" can be three different things:

- **Route-level handoff.** The edge (Front Door) and the new app's router send each URL to the old or new app. Moving between them is a full page load. Simple, and works across any versions, even AngularJS.
- **Angular Elements.** Wrap a component as a standard **custom element** (a browser-native tag) and drop it into the other app. Good for embedding a widget, such as QuickCart's order status, inside the old portal.
- **Native Federation.** Load another app's routes at runtime into the shell, as in [Chapter 15](#ng-micro-frontends). Powerful, but both sides must share compatible Angular versions, so it's a destination for after the climb, not a bridge from v8.

NorthStar's portal gets **both** incremental and strangler. It climbs in place, because it's healthy enough. Meanwhile, **new features stop going into it**: dock scheduling is built directly in QuickCart Admin on v22, and Admin's router plus Front Door stitch the two together. When the portal reaches v22, its features move into Admin's monorepo one route at a time, each behind a flag you can switch back.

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

Some teams have something older still: **AngularJS**, the 1.x framework. It's a different framework, not an older Angular, and `ng update` can't help. **Official support for AngularJS ended at the end of 2021**, so it receives no security fixes.

You have two real options:

- **ngUpgrade hybrid.** The `@angular/upgrade` package runs AngularJS and Angular in one page, so components and services can cross over while you migrate piece by piece. The hybrid stays tied to NgModules and Zone.js while it lives; check its current status for your Angular version first.
- **Rewrite behind a strangler.** Often simpler for small and medium apps: the edge sends migrated routes to a new Angular app and the rest to AngularJS, one route at a time.

Either way, start with the same Playwright safety net. It doesn't care which framework is underneath.

### Running it as a programme, not a side quest

A fourteen-hop climb with no feature freeze is a **programme**: several teams, months of work, real risk. Run it like one.

**Sequencing.** You split the work into five phases. Each has a clear exit.

| Phase | Work | Exit criteria |
|---|---|---|
| 0 · Make it safe | CI on a pinned Node container, Playwright smoke suite, baseline metrics, inventory, deploy off the old server | Anyone can build and deploy from CI. 25 smoke tests green on v8. |
| 1 · Climb 8 → 12 | Ivy, ESLint, strictness where cheap, Protractor deleted after Playwright parity | v12 in production. TSLint and Protractor gone. |
| 2 · Climb 12 → 16 | RxJS 7, barcode library replaced, flex-layout removed | v16 in production. No View Engine code left. |
| 3 · Climb 16 → 22 | Application builder, CFR and HammerJS replaced, Eager migration | v22 in production with zero behaviour change. |
| 4 · Modernise and merge | Schematics, Eager burn-down, Vitest, zoneless, routes moved into Admin | Portal switched off. |

**Rules for "no feature freeze".**

- **New features go into Admin, not the portal.** Dock scheduling never touches Angular 8.
- **One hop in flight at a time.** Each hop branch lives for two days at most, then merges. Long-lived upgrade branches are where migrations go to die.
- **A rotating "update captain".** One developer owns the current hop end to end; feature teams just rebase.
- **Bug fixes still ship daily** on whatever version `main` is on.

**Metrics on one dashboard.** Angular version in production, `Eager` count, NgModule count, Playwright pass rate, build time, bundle size and the production error rate from Application Insights ([Chapter 16](#ng-azure-deploy)), which Chetan Mehta's SRE team watches after every hop.

**Risk.** Every hop goes out as a canary to one warehouse on a quiet shift, with the previous build one click away ([Services: deployments](#services-deployments)). Nothing deploys in the two weeks before Black Friday.

**Communication.** One page a week to Naina, Hema and Radhika: version, hops left, metrics, risks, and what the warehouses will notice (ideally nothing). Gopal hears before every canary at his site.

> **Mini-challenge:** Jayant suggests running the control flow schematic at v17 "while we're there", because the hop is small. Using "get current, then get modern", should you?

<details><summary>Answer</summary>

No. At v17, control flow was still in developer preview, and the `*ngIf` family wasn't deprecated until v20. It adds diff noise to a hop whose only job is to stay green. Run it once on v22, on its own branch. It isn't blocking any later hop, so there's no reason to rush it.

</details>

## Modern vs legacy, and the trade-offs

### The migration techniques

| Technique | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **One major at a time** | Each hop's migrations expect the previous version's code | Every Angular 2+ app | AngularJS (it doesn't apply) | Automatic fixes, small shippable diffs | Many hops; old Node for early ones |
| **Schematics** | Bulk, syntax-aware rewrites | On the latest version, one per branch | Mid-climb, while the feature is in preview | Fast and consistent | Skips tricky cases; review every diff |
| **Eager, then burn-down** | v22 behaves exactly as before | Every app upgraded to v22 | New components: OnPush from day one | Zero-risk upgrade | `Eager` lingers if nobody tracks it |
| **Zoneless** | Fewer wasted checks, smaller bundle | After most components are OnPush-ready | While code waits on `NgZone.onStable` | Speed and predictability | Hidden Zone.js reliance shows up as "screen didn't update" |
| **Tool swaps** | The old tools are dead | Playwright first, ESLint early, Vitest with zoneless | Rewriting 500 Karma specs for fun | Maintained and faster | Porting custom rules and specs |

### The strategies

| | Big-bang rewrite | Incremental upgrade | Strangler fig |
|---|---|---|---|
| **Feature work during** | Frozen, or done twice | Continues | Continues, in the new app |
| **First value to users** | At the very end | After the first hop | After the first migrated route |
| **Rollback** | Hard: one giant switch | Per hop | Per route, with a flag |
| **Fits when** | The app is tiny, or the framework is dead (AngularJS) and the app is small | The app is healthy, just old | Two apps must merge, or the old app is too tangled to climb |
| **Main risk** | Missing undocumented behaviour; the deadline slips | Long tail of small breakages | Two stacks to run for a while; UX seams between apps |

> **Legacy vs modern:** React teams lean on codemods; Vue 2 to 3 offered a compatibility build. Angular's edge is that the **framework team ships the codemods with every major** and runs them through `ng update`. AngularJS to Angular is the cautionary tale: a different framework with no automatic path.

**How to choose:** if it's Angular 2 or later and basically healthy, **climb it in place**. If it also has to merge into another app, or new features can't wait, **add a strangler** and build new things in the new app. Reserve a **big-bang rewrite** for small apps on dead frameworks, and even then, ship it route by route.

The same advice as a decision. NorthStar's portal takes the climb-plus-strangler path:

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

Everything below is from the portal's real climb. "Before" code is Angular 8 style; "after" code is Angular 22. The old portal uses `.component.ts` file names; new files use the v20+ CLI naming (`dock-board.ts`). `ng update` doesn't rename files, and you don't have to either.

### The command log, 8 to 22

```bash
# Phase 0 · make it buildable and safe (on v8)
git switch -c upgrade/phase-0
echo "10" > .nvmrc && nvm use            # pin the Node the current version needs
npm ci && npx ng build --prod             # CI now does this in a container, not on Jayant's laptop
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

`entryComponents` and the gesture config simply disappear.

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

The `ngOnChanges` bookkeeping becomes one `computed`. No `changeDetection` line: this component is new-style, so it's OnPush by default and correct, because everything it shows comes from signals.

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

> **Watch out!** `ref.instance.message = '...'` doesn't work with signal inputs, and wouldn't trigger change detection in a zoneless app anyway. Always use `ref.setInput()`.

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

Usage: `<div nsSwipe (swipeRight)="confirmPick()">` instead of `(swiperight)`. Every swipe action also gets a visible button, because gestures alone aren't accessible.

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
  protected readonly docks = toSignal(timer(0, 15_000).pipe(switchMap(() => this.api.docks())), { initialValue: [] });
}
```

### The strangler: Admin's routes

New features are built in Admin. Migrated portal features live in Admin behind a flag. Everything else falls through to a handoff that sends the browser to the legacy portal.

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

At the edge, Azure Front Door sends `/warehouse-legacy/*` to the portal's own origin (built with `ng build --base-href /warehouse-legacy/`) and everything else to Admin. One host name means the BFF session cookie from [Chapter 9](#ng-http) serves both apps (the portal's only auth change in the whole climb), so nobody logs in twice. Links inside the portal to features that now live in Admin are plain `href`s, so they're full page loads too.

Here's one request for pick lists, with the flag on and with it off:

```mermaid
sequenceDiagram
  participant G as Gopal's browser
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

The element is built zoneless, so it doesn't drag a second copy of Zone.js into a page that already has one.

### The end state: Native Federation, if you need separate deploys

```ts
// Admin shell route · shape only; check the Native Federation docs
import { loadRemoteModule } from '@angular-architects/native-federation';

export const routes: Routes = [
  { path: 'warehouse', loadChildren: () => loadRemoteModule('warehouse', './routes').then((m) => m.WAREHOUSE_ROUTES) },
];
```

QuickCart didn't need it: on v22, the portal's features moved into Admin's Nx monorepo as libraries ([Chapter 15](#ng-micro-frontends)). Simpler.

### Production guardrails

- [ ] The app builds and deploys from CI in a pinned container, never from a laptop.
- [ ] A Playwright smoke suite covers the top journeys **before** the first hop, and gates every hop.
- [ ] One major per branch, `--create-commits`, Node pinned per hop, merged within two days.
- [ ] Every third-party Angular dependency has an owner and a plan for each hop it can't make.
- [ ] Every `overrides` or `--force` has a written reason and a removal date.
- [ ] `ComponentFactoryResolver` and HammerJS gone **before** the v22 hop.
- [ ] Count of `Eager` components on the dashboard, trending down.
- [ ] Zoneless only after the readiness checklist passes for that area.
- [ ] Canary each hop to one site; previous build one click away; nothing in the two weeks before Black Friday.
- [ ] Each strangled route has a flag that falls back to the legacy app.

## War stories

> **Production war story:** *The thirteen-version jump.* A team set every `@angular/*` package straight to the latest major and forced the install. It compiled after two weeks of fixes, but none of the in-between migrations had run: the typed forms rename, the router changes, the builder config. Runtime bugs trickled in for months. They reset and climbed one hop a week; it finished sooner than the "shortcut". **Lesson:** the handrail only exists one step at a time.

> **Production war story:** *The label printer that waited for a zone.* In the zoneless trial on staging, labels stopped printing. No errors. The print service had waited for `NgZone.onStable` so the label template was rendered before calling the printer. Without Zone.js, `onStable` never emits, so it waited forever. A Playwright test that checked "label job sent" caught it before production. The fix was `afterNextRender` in the print component. **Lesson:** grep for `NgZone` before you remove Zone.js, and test the side effects, not just the screen.

## Interview corner

**Q: Why can't you jump from Angular 8 straight to 22?**
Each major's migrations expect the previous major's code, and `ng update` moves `@angular/core` one major at a time. More in the [Tier 3 bank](#ng-interview-tier3).

**Q: A library doesn't support your target version. What do you do?**
Upgrade, replace, wrap then swap, fork, delete the feature, or force temporarily with `overrides` and strong tests. Name the hard walls early: View Engine-only libraries stop at v16.

**Q: What does `ng update` do in v22 about the OnPush default?**
It adds `ChangeDetectionStrategy.Eager` to existing components without a strategy. Compiled library code isn't migrated. See [Chapter 11](#ng-change-detection) and the [Tier 2 bank](#ng-interview-tier2).

**Q: Big-bang rewrite or strangler fig?**
Strangler, almost always: new features in the new app, old routes moved behind flags. The [practical bank](#ng-interview-practical) has a full micro-frontend design round.

## Key takeaways

1. **A safety net comes first.** Playwright tests written against the old app survive every hop.
2. **One major at a time**, with `ng update`, the update guide and `--create-commits`. Skipping majors skips the migrations.
3. **Get current, then get modern.** Climb with minimal changes; run the schematics on the latest version, one per branch.
4. **Know the walls early:** `ngcc` gone in v16; `ComponentFactoryResolver` and HammerJS gone in v22.
5. **Swap the dead tools:** TSLint for ESLint, Protractor for Playwright, Karma for Vitest when you go zoneless.
6. **v22's `Eager` lines are debt.** Track them and burn them down toward OnPush and zoneless.
7. **No feature freeze:** new features go into the new app; the strangler moves old routes over behind flags.
8. **Run it as a programme:** phases with exit criteria, one dashboard, canaries, and a weekly page for leadership.

That's the last chapter. The old portal is a memory. Now prove it under interview pressure in the [practical bank](#ng-interview-practical).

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
