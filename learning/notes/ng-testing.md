---
title: Chapter 14 · Testing strategy
track: Angular
date: 2026-12-01
summary: How a broken coupon field slipped past 2,400 green unit tests and a 70-minute flaky E2E suite, and how QuickCart rebuilt its tests around the testing trophy with Vitest, zoneless TestBed, Angular Testing Library, harnesses, HttpTestingController, Playwright and contract checks against the .NET API.
---

## In short

A test suite isn't valuable because it's big or green. It's valuable when it fails for real bugs and passes for working code, quickly and reliably. This chapter shows how 2,400 tests that mocked everything missed a checkout bug any shopper would have found in ten seconds, and how to rebuild around the **testing trophy**: types and lint at the base, small unit tests for pure logic, lots of **integration tests** that render real components with real services and fake only the network, and a few fast, stable **Playwright** journeys on top. Along the way: Vitest, zoneless TestBed, Angular Testing Library, harnesses, `HttpTestingController`, signals, resources, SignalStore, guards, interceptors and contract tests with the .NET API.

## The crisis

### Tuesday, two weeks before the Christmas sale

It's year 3, a grey Tuesday afternoon, and the Checkout corner smells of reheated biryani and release-week nerves. Yash Saxena watches the CI circle beside his pull request turn green. "Ship it?" he asks. Riya Malhotra, passing with a mug, glances at the tick: "Two thousand four hundred tests say yes." Nobody knows that by evening, about 1,900 shoppers will be told their perfectly good coupons are fake.

The EU launch went well, and the Checkout team is tidying up before the sale. One small pull request moves the coupon box in the order summary onto the new design-system components from [Chapter 13](#ng-a11y-i18n) and renames a few things to match the frontend model. Yash Saxena wrote it; it was reviewed and approved the same morning.

**15:52.** CI goes green. **2,400 unit tests pass in 4 minutes 10 seconds.** The E2E suite doesn't run on pull requests, because it takes 70 minutes, but last night's run says "passed (37 skipped)".

**16:10.** Storefront 3.14 deploys.

**16:41.** The first support chat arrives: "Your email gave me WINTER15 but it says the coupon isn't valid."

**17:02.** Ishita, one of QuickCart's most loyal customers, tries WINTER15 three times, sees "This coupon isn't valid" each time, and pays full price for order **QC-20417**. Then she writes to support, politely but firmly.

**17:20.** Chetan Mehta, the SRE lead, pins a chart in the incident channel. The share of `POST /api/coupons/apply` calls returning **400 Bad Request** has gone from 0.3% to **97%**.

**17:26.** Vivek Chauhan, who owns the Checkout API, reads the logs. Every failing request has the same validation error:

```json
{ "title": "One or more validation errors occurred.", "status": 400, "errors": { "Code": ["The Code field is required."] } }
```

**17:31.** Tarun Bhatia, who leads Checkout, finds the line in the diff:

```ts
// coupon-api.ts in Storefront 3.14
return this.http.post<CouponResponse>('/api/coupons/apply', { couponCode: code });
```

The API expects `code`. The frontend now sends `couponCode`. And the component turned *every* error into "This coupon isn't valid", so shoppers were told their perfectly good coupons were wrong.

Here's Ishita's attempt, hop by hop, with both bugs in it:

```mermaid
sequenceDiagram
  participant I as Ishita
  participant CF as Coupon field
  participant CA as CouponApi
  participant API as Checkout API
  I->>CF: types WINTER15 and clicks Apply
  CF->>CA: apply WINTER15
  CA->>API: POST /api/coupons/apply with couponCode
  API-->>CA: 400, The Code field is required
  CA-->>CF: error
  CF-->>I: This coupon isn't valid
  Note over I,API: our request was wrong, but the shopper was told her coupon was
```

**17:48.** The rollback finishes. In 1 hour 38 minutes, about **1,900 shoppers** saw a false "invalid coupon" message and support received **410 tickets**. Pallavi Shah, the payments lead, spends Wednesday issuing **236 partial refunds** to customers who paid full price, Ishita included, each one exactly once, with an idempotency key, because she will never let a customer be refunded twice.

### Wednesday, the post-mortem

Naina Oberoi, the CTO, opens with one question.

> "Two thousand four hundred tests passed. **What were they testing?**"

The answer comes from Aditi Menon, QA and test automation engineer, who joined on Monday. She spent her first two days reading the test suite and has one slide:

| What the 2,400 tests do | Count |
|---|---|
| `it('should create')` and nothing else | 612 |
| Assert that a mocked collaborator was called with certain arguments | 1,130 |
| Test pure functions, pipes and validators | 410 |
| Everything else | 248 |

"The 410 are honest," Aditi says. "The 1,130 are the problem. Look at the two coupon tests."

```ts
// coupon-api.spec.ts, before the incident
const http = { post: vi.fn().mockReturnValue(of({ valid: true, discountPercent: 15 })) };
// ...
expect(http.post).toHaveBeenCalledWith('/api/coupons/apply', { couponCode: 'WINTER15' });

// coupon-field.spec.ts, before the incident
const couponApi = { apply: vi.fn().mockReturnValue(of({ valid: true, discountPercent: 15 })) };
// ...
expect(couponApi.apply).toHaveBeenCalledWith('WINTER15');
```

"The first test was updated in the same commit that introduced the bug. It agreed with the code because the same person wrote both from the same belief. The second never sends a request and never sees an error, so the 'every error means invalid coupon' branch has never run in any test. These tests couldn't fail for this bug. They can only fail when someone refactors."

Yash looks at the floor. Aditi notices. "This isn't Yash's mistake," she says. "Any of us would have renamed that field. The *process* let it through. A test that restates the implementation can't catch a wrong implementation."

"And the E2E test?" Tarun asks. "We had one for coupons."

Aditi scrolls. The coupon journey was switched off three weeks ago:

```ts
test.skip('applies a coupon at checkout', async ({ page }) => { // flaky, fix after release
```

The E2E suite has **412 tests**. It runs on one worker, in series, for **70 minutes**. It contains **900** calls to `page.waitForTimeout()`, CSS selectors like `.btn-primary:nth-child(2)`, and one shared test account whose cart every test changes. About **9%** of runs fail for no real reason, so retries are set to 3 and developers rerun until it goes green. Manav Sethi, the platform engineer who owns CI, adds that each nightly run, rerun two or three times, eats hours of runner time. Naina asks what that costs. Nobody likes the answer.

"So we have lots of tests and very little confidence," Aditi says. "Let's turn that around."

## How it works in plain English

### What a test is for: confidence per minute

**In plain English:** a test is a small machine that watches your code and shouts when it breaks. You can't afford every possible test, so you spend effort on the ones that buy the most trust.

**The everyday analogy:** think of tests as different safety checks on a new building. An **inspector's checklist** (types and lint) is instant and catches whole classes of mistakes. **Checking each beam** (unit tests) is quick and precise. **Testing that the doors, wiring and plumbing work together in each flat** (integration tests) catches most real problems. A **full fire drill** (end-to-end tests) proves the building works for the people in it, but it's slow and you can't run one every hour. Where the analogy breaks: a building stands still after inspection, while your code changes forty times a day, so re-running cost matters as much as writing cost.

Every test has two numbers: how much **confidence** it gives (would it catch a real bug a user would hit?) and how much it **costs** (time to write, time to run, time to maintain, and how often it fails for no reason). The goal is the most confidence per minute.

One principle from the Testing Library project drives most good decisions: the more a test resembles the way your software is actually used, the more confidence it can give you. Shoppers don't call `couponApi.apply()`. They type in a box and press a button, and the browser sends JSON to a server.

> **Aha!** A test that asserts *how* the code works (which method was called with which arguments) breaks when you refactor and passes when you're wrong. A test that asserts *what* the user sees, or *what goes over the network*, does the opposite. That's the whole lesson of the coupon incident.

**A worked example: three ways to guard the coupon field.** Here are three tests Aditi could write for the same feature. The run times are illustrative, but the pattern is real:

| Test | Run time | Would it catch the 3.14 bug? | Breaks on a harmless rename? |
|---|---|---|---|
| Mock `CouponApi`, assert `apply` was called | About 5 ms | No | Yes |
| Render the real field, fake only HTTP, answer with a 400 | About 150 ms | Yes, the wrong error message | No |
| Playwright journey against staging | About 20 s | Yes, both bugs | Rarely, with role locators |

The middle row is the bargain: nearly all the confidence of the browser test at a hundredth of its cost. Most of this chapter is about writing more tests like it.

> **Boundary check:** "confidence per minute" ranks tests; it isn't a formula. Some slow tests are worth every second: one run of the payment journey costs far less than an hour of broken payments.

**Edge case:** a test that has never failed may be guarding nothing. Break the code on purpose once (or use mutation testing, below) and check it goes red.

### The pyramid and the trophy

**The everyday analogy:** a restaurant opening a new menu. The pyramid says: taste every ingredient alone, many times. The trophy says: proofread the menu (static), taste the tricky sauces alone (unit), mostly cook whole dishes and taste the plate (integration), and hold one full service before opening night (E2E). Where the analogy breaks: in a kitchen, cooking a whole dish is expensive. In Angular, rendering a whole component tree costs milliseconds, which is exactly why the shape changed.

The classic **test pyramid** says: lots of unit tests at the bottom, fewer integration tests, very few UI tests at the top, because higher tests used to be slow and brittle. The **testing trophy** (popularised by Kent C. Dodds) reshapes it for modern frontends: a wide base of **static analysis**, a modest layer of unit tests, the **biggest layer of integration tests**, and a small cap of E2E tests.

```mermaid
flowchart TB
  subgraph PYR["Test pyramid"]
    direction TB
    PE["E2E<br/>few"] --> PI["Integration<br/>some"]
    PI --> PU["Unit<br/>many"]
  end
  subgraph TRO["Testing trophy"]
    direction TB
    TE["E2E<br/>critical journeys only"] --> TI["Integration<br/>most of the effort"]
    TI --> TU["Unit<br/>pure logic"]
    TU --> TS["Static analysis<br/>types, templates, lint"]
  end
```

The trophy works for Angular because integration tests became cheap: Vitest runs them in seconds, Angular Testing Library renders real component trees, and `HttpTestingController` fakes the network boundary. Here's QuickCart's map of what goes where:

| Level | What it tests in Angular | Tools | QuickCart example |
|---|---|---|---|
| **Static** | Types, strict templates, lint rules, generated API types | TypeScript strict mode, strict templates, angular-eslint | `couponCode` isn't in the generated `ApplyCouponRequest` type, so the build fails |
| **Unit** | Pure functions, pipes, validators, `computed` logic | Vitest | `discountedPrice()` rounding for EUR and JPY |
| **Integration** | A component with its real children and services, with only HTTP faked; a store with a fake API; guards and interceptors with the real router or `HttpClient` | Vitest, TestBed, Angular Testing Library, harnesses, `HttpTestingController` | Type a coupon, click Apply, check the request body and what the shopper sees for 200, 422 and 500 |
| **E2E** | Critical journeys in a real browser against a real build and a real (staging) API | Playwright | Add to cart, apply a coupon, pay with a test card |

> **Watch out!** "Integration" doesn't mean "slow" or "needs a database". In a frontend, it means "several real pieces of *our* code working together, faked only at the boundary we don't own".

**QuickCart's suite, before and after.** The E2E numbers come from the rebuild below; the other "after" numbers are illustrative:

| Layer | Before the incident | After the rebuild |
|---|---|---|
| Static | Hand-written API types | Generated API types, strict templates, lint bans on `test.skip` and sleeps |
| Unit | 410 honest tests, plus 612 `should create` | The 410 kept; the 612 deleted |
| Integration | Few, if any; 1,130 mocks of our own code instead | About 600, rendering real components and faking only HTTP |
| E2E | 412 tests, 70 minutes, 37 skipped | 96 tests, 11 minutes on every pull request |

The suite got smaller and more trustworthy at once.

> **Boundary check:** the trophy is a heuristic for UI code. A library of pure logic (the pricing engine, a date maths package) is legitimately a pyramid, because nearly everything in it is a unit.

### How the coupon bug slipped through

```mermaid
flowchart LR
  CH["PR renames code<br/>to couponCode"] --> ST["Static checks<br/>hand-written types: pass"]
  ST --> UT["2,400 unit tests<br/>mocked HttpClient: pass"]
  UT --> E2E["Coupon E2E<br/>skipped as flaky"]
  E2E --> PROD["Production<br/>97% of coupon calls fail"]
  ST -.->|"generated API types<br/>fail the build"| OK["Caught before merge"]
  UT -.->|"integration test with a<br/>contract-shaped fake server"| OK
  E2E -.->|"smoke test on every PR"| OK
```

Three layers could each have caught it on their own. The production code below adds all three.

> **Boundary check:** generated types catch **shape** drift, not **meaning** drift. If the API starts returning `discountPercent: 0.15` instead of `15`, everything still compiles. Only a test that runs against the real API, such as the staging smoke test, sees "0.15% off".

> **Mini-challenge:** a year later, Vivek's team renames the response field `discountPercent` to `percentOff` and publishes the new OpenAPI document. Nobody has regenerated the Storefront's types yet. Which safety net catches it first, and what would the shopper have seen if none did?

<details><summary>Answer</summary>

`oasdiff` in Vivek's own pipeline catches it first: renaming a response property is a breaking change, so the API build fails before deploy. If someone overrode it, the Storefront would still compile against its old contract, and the staging smoke test would fail on "Coupon applied: % off." (undefined renders as nothing). The safe way to rename is expand and contract: add `percentOff`, ship both, move every consumer, then remove the old field (the same dance as [Databases · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)).

</details>

### Vitest and the Angular CLI

**The everyday analogy:** jsdom is a flight simulator. You can practise every procedure quickly and safely, crash as often as you like, and reset in a second. But you never feel real turbulence. Where the analogy breaks: a simulator models physics approximately, while jsdom doesn't model layout at all. Sizes aren't roughly right; they're zero.

**Vitest** is a fast test runner from the Vite ecosystem. It's the **default unit-test runner for new Angular CLI projects**. `ng test` uses the `@angular/build:unit-test` builder, which compiles your specs and components with the same esbuild pipeline as the app, then hands them to Vitest, which runs them in parallel workers. By default the tests run in **jsdom**, a pure-JavaScript imitation of a browser DOM running in Node.

```mermaid
flowchart LR
  NT["ng test"] --> B["@angular/build:unit-test"]
  B --> C["esbuild compiles<br/>specs and components"]
  C --> V["Vitest<br/>parallel workers, watch mode"]
  V --> J["jsdom<br/>the default"]
  V -.->|"optional"| BR["Browser mode<br/>real Chromium"]
```

jsdom is fast but not a real browser: there's no layout (sizes are all zero), and APIs like `IntersectionObserver` are missing. For the few tests that need real rendering, the builder can run tests in a real browser (check the unit-testing guide for the current options), and for `@defer` blocks TestBed can render deferred states on demand with `DeferBlockBehavior.Manual` and `fixture.getDeferBlocks()`.

**Karma** is still supported for existing projects. Migrating is mostly mechanical:

1. Switch the `test` target's builder to `@angular/build:unit-test`.
2. Convert Jasmine syntax. Recent CLI versions include a schematic that refactors Jasmine specs to Vitest syntax; check `ng generate --help` or the migration guide for your version.
3. Replace `fakeAsync`, `tick` and `waitForAsync`, which depend on Zone.js, with `await fixture.whenStable()` and Vitest's fake timers.
4. Delete `karma.conf.js` and the Karma and Jasmine packages.

| Jasmine and Karma | Vitest |
|---|---|
| `jasmine.createSpy()` | `vi.fn()` |
| `spyOn(obj, 'load').and.returnValue(x)` | `vi.spyOn(obj, 'load').mockReturnValue(x)` |
| `jasmine.objectContaining({ ... })` | `expect.objectContaining({ ... })` |
| `fit`, `xit` | `it.only`, `it.skip` |
| `jasmine.clock().tick(300)` or `fakeAsync` with `tick(300)` | `vi.useFakeTimers()` then `await vi.advanceTimersByTimeAsync(300)` |
| `done` callbacks | `async` and `await` |

**A worked example: the test that belongs elsewhere.** Shreya's new order summary collapses into an accordion when it's narrower than 600 px. Yash's Vitest test renders it in a 500 px container and expects the accordion. In jsdom every width is 0, so the component always thinks it's narrow and the test passes whatever the CSS says. He moves that one test to browser mode, where real Chromium lays out the page, and keeps the other order-summary tests in jsdom.

> **Boundary check:** Vitest with jsdom proves logic, DOM structure and behaviour, never pixels, CSS or scrolling. Browser mode is slower, so keep it for tests that genuinely need layout.

**Edge cases and exceptions:**

- **Missing browser APIs** (`IntersectionObserver`, `ResizeObserver`, `matchMedia`) throw in jsdom. Stub them in `test-setup.ts`, or wrap them in a service you can fake.
- **Fake timers leak.** A test that calls `vi.useFakeTimers()` and fails before cleaning up freezes the clock for the next one. Call `vi.useRealTimers()` in `afterEach`.

### Zoneless TestBed and whenStable

**The everyday analogy:** Zone.js was a manager watching every door and phone. Zoneless is staff ringing a bell whenever an order changes. `whenStable()` is you asking the head waiter, "tell me when every table is served",. Where the analogy breaks: the head waiter only knows about orders Angular was told about. A dish cooked on a camping stove out the back (a raw `setTimeout`) is invisible to him.

In Zone.js days, tests used `fakeAsync` to control time and `fixture.detectChanges()` to push updates to the DOM. New Angular apps are zoneless, and **TestBed is zoneless by default**. Change detection is scheduled by the same triggers as in the app: a signal read in a template changes, a template or host listener fires, `ComponentRef.setInput` is called, or something calls `markForCheck`.

So the rule in tests is simple: **do something, then `await fixture.whenStable()`**, which resolves once Angular has finished its scheduled work, including change detection and pending tasks such as in-flight resources. `fixture.detectChanges()` still works, but leaning on it hides the bugs zoneless is designed to expose, like a component that changes a plain field and never tells Angular.

```mermaid
sequenceDiagram
  participant T as Test
  participant U as user-event
  participant C as Component
  participant S as Zoneless scheduler
  participant F as Fixture
  T->>U: click Apply
  U->>C: click listener runs
  C->>C: state signal set to checking
  C->>S: template signal changed, schedule change detection
  T->>F: await whenStable
  S->>C: change detection runs
  F-->>T: resolves, the DOM is up to date
```

> **Legacy vs modern:** `fakeAsync` and `waitForAsync` need Zone.js, so they don't work in a zoneless test environment. Use `await fixture.whenStable()` for Angular's own work, and `vi.useFakeTimers()` with `vi.advanceTimersByTimeAsync()` for debounce timers and countdowns.

> **Boundary check:** `whenStable()` waits for Angular's own work: scheduled change detection and registered pending tasks. It doesn't advance clocks, and it can't see work Angular was never told about.

**Edge cases and exceptions:**

- **Debounces and delays** (`debounceTime`, `setTimeout`) aren't pending tasks, so `whenStable()` resolves before they fire. Use fake timers and advance them first.
- **A third-party callback that sets a plain field** never notifies Angular, so the test fails. That's the test doing its job: make the field a signal rather than adding `detectChanges()`.

> **Mini-challenge:** the product search box uses `debounceTime(300)`. Yash's test types "kett", awaits `fixture.whenStable()`, then calls `backend.expectOne('/api/search?q=kett')`. It fails with "found none". The code is fine. What's wrong with the test?

<details><summary>Answer</summary>

`whenStable()` resolved at once: a 300 ms timer isn't Angular work, so nothing had been sent. Call `vi.useFakeTimers()` before typing, then `await vi.advanceTimersByTimeAsync(300)`, then `expectOne`, and restore real timers in `afterEach`.

</details>

### Testing pure functions and pipes

**In plain English and by analogy:** pure functions are the easiest code in the world to test: same input, same output, no setup, like checking a calculator with sums you already know. Price maths, coupon normalisation, sort comparators and validators belong here. Vitest's `it.each` turns a table of cases into a test per row. A pipe is a class with a `transform` method; if it uses `inject()`, create it inside `TestBed.runInInjectionContext()`.

**Edge cases and exceptions:**

- **Half-cent rounding.** In binary floating point, 2.01 × 50 ÷ 100 × 100 is 100.49999999999999, so a naive "round to cents" turns 2.01 at 50% off into 1.00. `discountedPrice()` below converts to whole cents first, and a half-cent test row guards it. Agree the rounding rule with finance.
- **Time zones and locales.** CI machines usually run in UTC. Pass an explicit zone and a fixed instant, as the `ZonedDatePipe` test does, or the test passes on your laptop and fails in CI.

> **Boundary check:** a pure test proves the maths, not that the component calls it with the right currency. That wiring needs an integration test.

### Services with signals, computed and effects

**The everyday analogy:** a `computed` is a spreadsheet formula cell: change an input and the answer is there when you look. An effect is a macro that emails the sheet after you've finished typing. Where the analogy breaks: many macros fire on every edit, while Angular batches effects, which is why a test must flush them.

A `computed` is synchronous and lazy: set the source signal, read the computed, assert. No ceremony.

**Effects** are different. They're scheduled and run later, as part of Angular's change-detection cycle. In a test, flush them explicitly with `TestBed.tick()` (older versions called this `TestBed.flushEffects()`; check the API name for your version), then assert on the **side effect itself**: what was written to storage, what was logged. That's the right shape anyway, because effects exist to sync signals to non-signal APIs.

**Edge case:** effects batch. Several changes before one flush produce one run with the final value, so assert on the end state, not a call count per change.

> **Mini-challenge:** with `MemoryStorage` spied on, a test calls `add('a')`, `add('b')`, `add('a')`, then `TestBed.tick()` once. How many times was `setItem` called, and with what?

<details><summary>Answer</summary>

Once, with `["a","b"]`. The effect's first run is scheduled when the service is created, and all three changes land before the flush, so the effect runs a single time and sees only the latest value.

</details>

### Components with Angular Testing Library

**The everyday analogy:** a mystery shopper. They don't read the shop's wiring diagram; they walk in, look for the sign that says "Tills", and try to pay. If they can't find the till, neither can a real customer.

**Angular Testing Library** (`@testing-library/angular`, a community project) renders a component with TestBed under the hood and gives you **queries that find elements the way users do**:

1. `getByRole('button', { name: 'Apply' })`: the best default. It also checks accessibility, because if you can't find it by role and name, neither can a screen reader ([Chapter 13](#ng-a11y-i18n)).
2. `getByLabelText('Coupon code')`: for form fields.
3. `getByText(...)`: for non-interactive content.
4. `getByTestId(...)`: a last resort for things with no accessible handle.

`getBy...` throws if nothing matches, `queryBy...` returns `null` (for asserting absence), and `findBy...` waits for something to appear, which is what you want after an async response. Pair it with `@testing-library/user-event`, which simulates real typing and clicking (focus, keydown, input, keyup, click) instead of firing one synthetic event. Use a recent version that supports zoneless apps, and check its docs for the exact `render` options in your version.

> **Boundary check:** role queries in jsdom check the accessibility tree that the DOM implies, not what a real screen reader announces. Keep the manual and browser checks from [Chapter 13](#ng-a11y-i18n).

**Edge cases and exceptions:**

- **Two matches.** If the coupon field and the gift-card field both have an "Apply" button, `getByRole` throws. Scope the query with `within(region)`.
- **Text split across elements**, such as `15<span>%</span> off`, defeats plain string matching. Assert on the whole `role="status"` region instead.

### Component harnesses

A **component harness** is a page object for one component, from `@angular/cdk/testing`. Instead of a test reaching into a component's DOM (`querySelector('.qc-coupon__input')`), it asks the harness: `await coupon.apply('WINTER15')`, `await coupon.statusText()`. When the component's markup changes, you fix one harness, not forty tests. Angular Material ships harnesses for its components (`MatButtonHarness`, `MatSelectHarness` and more); QuickCart's design-system rule from Chapter 13 says every shared component ships with its own. In TestBed you load them with `TestbedHarnessEnvironment`, which also waits for Angular to be stable after every interaction.

**The everyday analogy:** a TV remote. You press "volume up"; you don't open the back and solder the speaker. When the manufacturer redesigns the inside, the remote still works.

**Edge cases and exceptions:**

- **First match wins.** `locatorFor('button')` returns the first button. If the coupon field later gains a "Remove coupon" button, the harness may click the wrong one without failing. Use a precise selector, or a nested harness filtered by text.
- **Harnesses hide the DOM**, so they don't check roles or labels. Pair them with role queries or axe checks.

### HTTP: provideHttpClientTesting and HttpTestingController

The Angular way to fake the network in unit and integration tests is to keep the **real** `HttpClient` and swap only its backend. `provideHttpClient()` followed by `provideHttpClientTesting()` installs a backend that records requests instead of sending them. `HttpTestingController` then lets the test find a request, inspect it and answer it.

```mermaid
sequenceDiagram
  participant T as Test
  participant A as CouponApi
  participant H as HttpClient
  participant M as HttpTestingController
  T->>A: apply winter15
  A->>H: POST /api/coupons/apply
  H->>M: request recorded, nothing sent
  T->>M: expectOne, then check the body
  T->>M: flush a 422 with ProblemDetails
  M-->>A: error response
  A-->>T: rejected result
  T->>M: verify, no stray requests
```

`expectOne` fails if there isn't exactly one matching request, which catches double submits. `verify()` in `afterEach` fails if anything was requested and never answered. Interceptors registered with `withInterceptors([...])` run for real, so the same setup tests them too.

**The everyday analogy:** a switchboard operator who takes every outgoing call, notes the number and what you said, and lets the test decide the reply. Where the analogy breaks: a real network can reorder, duplicate or drop replies, and the testing backend only does what you tell it, so races need tests that answer requests in a deliberate order.

> **Boundary check:** it only sees requests made through Angular's `HttpClient`. A direct `fetch()`, a third-party SDK or a web worker goes straight past it; use MSW or Playwright's `page.route()` for those.

**Edge cases and exceptions:**

- **Cancelled requests** (a `switchMap` dropping the previous search) are marked `cancelled`, and `verify()` ignores them by default.
- **HTTP errors and network errors differ.** `flush(body, { status })` is an HTTP error; `.error(new ProgressEvent('error'))` is a network failure with status 0. Test both.

> **Mini-challenge:** a test calls `api.apply('WINTER15')` without subscribing, then `backend.expectOne('/api/coupons/apply')`. It fails with "found none". Why?

<details><summary>Answer</summary>

`HttpClient` observables are cold: nothing is sent until someone subscribes. That's why the specs wrap the call in `firstValueFrom`, which subscribes immediately.

</details>

### Resources and httpResource

`resource()` and `httpResource()` load data in response to signals. Two steps make them testable. `TestBed.tick()` lets the resource notice its parameters and start a request. After you answer that request, `await TestBed.inject(ApplicationRef).whenStable()` waits until the value has propagated, because resources register their in-flight work as pending tasks. Remember that reading `value()` in the error state throws, so assert on `status()`, `hasValue()` and `error()`.

**Edge cases:** if the ID changes before you flush, the first request is cancelled and a new one appears; answer the new one. After `reload()`, expect a fresh request.

### Stores, interceptors and guards

**The everyday analogy:** a store is the shop's till, an interceptor is the post room that stamps every outgoing letter, and a guard is the doorman. Each can be tested alone, but the doorman must also stand at the right door.

**SignalStore** ([Chapter 10](#ng-state)) is injectable, so provide it in TestBed, replace its API dependency with a **fake** (below), call methods and read its signals. NgRx also has testing helpers in `@ngrx/signals/testing`, such as one for writing protected state directly; check the NgRx docs for your version.

**Functional interceptors and guards** are plain functions that call `inject()`, so they need an injection context. `TestBed.runInInjectionContext(() => adminGuard(route, segments))` provides one. For confidence in the wiring, also run the guard through the real router with `RouterTestingHarness` from `@angular/router/testing`, which navigates and renders the routed component.

> **Boundary check:** a passing guard test proves the screen is hidden, not that the data is safe. The API must still refuse a non-admin ([Ch 7 · Guards are UX; the API is security](#ng-routing/h-guards-are-ux-the-api-is-security)).

**Edge cases and exceptions:**

- **A route that forgot the guard** passes every function test; only a router test on the real routes notices.
- **Order matters.** `withInterceptors([a, b])` runs `a` first on the way out and last on the way back. Test the combination you ship, not each one alone.

> **Mini-challenge:** during a refactor, someone moves the refunds page into a new `admin.routes.ts` and forgets `canMatch: [adminGuard]`. All three guard tests above stay green, and a curious shopper can now open the refunds screen. Why didn't the router-level test catch it, and how would you change it?

<details><summary>Answer</summary>

It builds its own hand-written route table, so it tests the guard in a copy of the wiring, not the wiring you ship. Pass the app's real routes to `provideRouter()`, and the test navigates the configuration production uses.

</details>

### Fakes, mocks, stubs and network-level mocking

**The everyday analogy:** a film set. A stub is a painted door on a backdrop: it looks right but opens nothing. A mock is the continuity supervisor writing down every line an actor says. A fake is a real, working door on a smaller set.

These words get mixed up, so here's the vocabulary (following Martin Fowler's *Mocks Aren't Stubs*):

| Double | What it is | QuickCart example | Good for |
|---|---|---|---|
| **Stub** | Returns canned answers | `{ apply: () => of(applied) }` | Getting a test into a state |
| **Mock** | Records calls so the test can assert on them | `vi.fn()` plus `toHaveBeenCalledWith` | Checking an interaction that *is* the behaviour, like "the analytics event fired" |
| **Fake** | A working, simplified implementation | An in-memory `CartApi` that really adds lines and sums totals | Stores and services one level up |
| **Network-level fake** | Real HTTP code, fake responses | `HttpTestingController`, MSW, Playwright's `page.route` | Testing real request and error handling |

QuickCart's rule: **use the real code for everything we own, and fake only at the boundary we don't own.** For a component, that boundary is the network. Mocking our own `CouponApi` in the coupon component's test is exactly how the 1,130 hollow tests were born.

**MSW** (Mock Service Worker) is a framework-agnostic library that intercepts requests at the network level, in the browser through a service worker and in Node through request interception. Its handlers can be shared between local development, a component gallery such as Storybook, and browser-mode tests. QuickCart writes its handlers to **validate requests the way the real API does**: send `couponCode` instead of `code`, and the fake answers 400, just like Vivek's API. A fake that mirrors the contract is a fake that can catch contract bugs.

> **Boundary check:** a fake is only as honest as its last check against reality. Type it from the contract, and run the same scenarios against fake and real API where you can.

> **Mini-challenge:** marketing wants proof that applying a coupon fires a `coupon_applied` analytics event. Stub, mock, fake or network-level fake?

<details><summary>Answer</summary>

A mock of the analytics service. Here the interaction *is* the behaviour, with nothing user-visible to assert on, so "was it called once with these arguments" is the right question.

</details>

### Playwright for end-to-end tests

**Playwright** drives real Chromium, Firefox and WebKit browsers. The 70-minute suite wasn't slow because of Playwright; it was slow because of how it was written. Aditi's rebuild used Playwright's strengths:

- **Role locators.** `page.getByRole('button', { name: 'Apply' })` instead of `.btn-primary:nth-child(2)`. They survive redesigns and double as accessibility checks.
- **Auto-waiting and web-first assertions.** Actions wait for elements to be visible, stable and enabled. `await expect(locator).toHaveText(...)` retries until it passes or times out. All 900 `waitForTimeout()` calls were deleted.
- **Isolation.** Every test gets a fresh browser context: its own cookies, storage and guest cart. No more shared test account.
- **Setup through the API, not the UI.** A **fixture** seeds a cart with one API call in milliseconds. The "add to cart through the UI" path is tested once, not in every test.
- **Network routing.** `page.route()` can answer specific requests, for example to simulate the coupon API being down, or to stub the third-party PayGate widget. QuickCart routes only what it doesn't own or can't trigger on demand; the coupon happy path hits the real staging API, because that's where contract bugs live.
- **Trace viewer.** With `trace: 'on-first-retry'`, every failure that is retried in CI comes with a trace: a timeline of actions, DOM snapshots, console logs and network calls you can step through in a browser.
- **Parallelism and sharding.** `fullyParallel: true` runs tests in parallel workers; `--shard=1/4` splits the suite across four CI machines, and `merge-reports` combines the results.

After four weeks: **96 E2E tests** (the rest moved down to integration tests), **11 minutes on every pull request** across four shards, and a flake rate under 1%.

**The everyday analogy:** a dress rehearsal on the real stage, in costume, under the real lights. It proves the quick change works, but you can't hold one after every script edit.

**The arithmetic:** 412 tests in series for 70 minutes is about 10 seconds a test. After the rebuild, four shards share 96 tests, 24 each, and finish in 11 minutes including start-up.

> **Boundary check:** a red run against shared staging can mean "staging is down", not "the code is broken". Triage it as an environment failure first, and never make E2E the only test of an edge case.

**Edge cases and exceptions:**

- **Seeded data with limits.** If `E2E-15-OFF` had a usage cap, four parallel shards would exhaust it by lunchtime and coupon tests would fail at random. Seed it uncapped, or create one per test.
- **Third-party frames** such as the PayGate card form are outside your control. Route them in most tests; keep one journey for the real integration.

### Retries and the flaky-test quarantine policy

A **flaky test** passes and fails on the same code. Flakes are poison: once people learn that red sometimes means nothing, they stop believing red at all, and that's how a real failure gets skipped.

Playwright marks a test that fails and then passes on retry as **flaky** in its report. QuickCart's policy:

1. **One retry in CI**, never three. Retries are for *detecting* flakes, not hiding them.
2. A flaky test gets an issue filed automatically, with its trace, and an owner.
3. The owner either fixes it the same day or tags it `@quarantine`. Quarantined tests run in a separate nightly lane that doesn't block merges.
4. Quarantine is limited to **7 days and 10 tests**. After 7 days, the test is fixed or deleted, and the journey it covered must be covered somewhere else first.
5. `test.skip` with a "fix later" comment is banned by lint. Skipping silently is how the coupon test died.

```mermaid
flowchart TB
  F["Test fails, then passes on retry"] --> FL["Report marks it flaky"]
  FL --> I["Issue filed with the trace<br/>and an owner"]
  I --> FIX["Fixed the same day"]
  I --> Q["Tagged @quarantine<br/>nightly lane, non-blocking"]
  Q --> D["Seven days later"]
  D -->|"fixed"| BACK["Back in the PR suite"]
  D -->|"not fixed"| DEL["Deleted after coverage<br/>moves elsewhere"]
```

**The everyday analogy:** taping over the car's warning light because it sometimes flickers. The flicker might be a loose wire, or it might be the engine.

**The arithmetic:** with 412 tests, a 9% suite failure rate needs each test to flake only about once in 4,400 runs. Now take a real bug that fails one checkout in fifty. With three retries and nobody reading the flaky column, all four attempts fail about once in six million runs: the suite never goes red. Under the new policy it files an issue, with a trace, about one run in fifty.

> **Boundary check:** quarantine is a holding pen, not a fix. If its 10 slots are always full, the suite's design is the problem, not bad luck.

**Edge case:** the flake may be in the app. A test that fails only when the cart API answers before hydration may be reporting a real race. Read the trace before blaming the test.

> 🔗 **Deep dive:** the same quarantine idea, run by an agent in CI, is in [Agentic Engineering · Ch 6 · Flaky tests and quarantine](#agentic-testing-review/h-flaky-tests-and-quarantine).

### Visual regression and accessibility checks

`await expect(page).toHaveScreenshot()` compares a page or element against a stored baseline image and fails if too many pixels differ. Three rules keep visual tests stable: **mask** anything that changes by itself (countdowns, live stock), let Playwright **disable animations** (it does by default for screenshots), and **render in the same environment every time**, such as Playwright's official Docker image, because fonts render differently on each operating system. QuickCart screenshots a component gallery page for each design-system component in both themes, so a token change is a reviewed diff, not a surprise.

Accessibility checks run axe-core inside the same Playwright tests through `@axe-core/playwright`, as [Chapter 13](#ng-a11y-i18n) introduced. Here they become a CI gate on key pages.

**A worked example:** `maxDiffPixelRatio: 0.01` lets 1% of pixels differ. On an 800 × 600 gallery that's 4,800 pixels, while a five-letter button label at 16 px covers roughly 600. A typo such as "Aply" can pass, so check text with text assertions.

> **Boundary check:** axe rules find only some accessibility problems. They can't judge whether a label makes sense or whether focus order is logical, so the keyboard and screen-reader checks from Chapter 13 still apply.

### Contract tests with the .NET API

The coupon bug was a **contract** bug: the frontend and backend disagreed about the shape of a request. Contract testing makes that agreement explicit and checked. QuickCart uses the lightest approach that would have caught it:

1. **The API publishes its contract.** Recent ASP.NET Core versions can generate an OpenAPI document (a machine-readable description of every endpoint and schema) as part of the build; check Microsoft Learn for the setup in your .NET version. Vivek's pipeline publishes it as a versioned file.
2. **The frontend generates its types from it.** A tool such as `openapi-typescript` turns the document into TypeScript types. Hand-written request types are banned. `{ couponCode: code }` now fails to compile.
3. **The API checks for breaking changes.** A diff tool such as `oasdiff` compares the new document with the one in production and fails Vivek's build if he removes or renames something the frontend may use. Check its docs for the exact flags.
4. **Fakes are shaped by the contract.** MSW handlers and fixtures use the generated types, so a fake can't drift from the real API without a compile error.

```mermaid
flowchart LR
  subgraph API["Checkout API, ASP.NET Core"]
    OA["OpenAPI document<br/>generated at build"]
    OD["oasdiff<br/>breaking change check"]
  end
  subgraph FE["Storefront"]
    GT["openapi-typescript<br/>generated types"]
    TSC["TypeScript compile"]
    FK["Fakes and fixtures<br/>typed by the contract"]
  end
  OA --> OD
  OA --> GT
  GT --> TSC
  GT --> FK
```

**Consumer-driven contract testing** with **Pact** goes further: the frontend's tests record the exact requests and responses they rely on into a contract file, and the API's pipeline replays them against the real service (PactNet on .NET) before it may deploy. It's powerful when many consumers depend on one API, at the cost of a broker and more moving parts. Check the Pact docs for current tooling. QuickCart started with OpenAPI types plus `oasdiff` and plans Pact for the APIs that partner apps use.

**The everyday analogy:** a plug and socket standard. The kettle maker and the electrician never meet; both build to the published shape, and an inspector checks each new socket against it.

**The rename, a second time:** rename `code` in the Storefront and the build fails with TS2353; rename it in the API and `oasdiff` stops Vivek's deploy. Either way the bug dies on a developer's screen, not in a shopper's checkout.

> **Boundary check:** contracts check shape, not behaviour. Pact adds recorded interactions at the price of a broker; it pays off when many consumers share one API.

**Edge case:** "non-breaking" for the API can still break you. A new enum value is usually allowed, but an exhaustive `switch` in the Storefront has no case for it. Give such switches a default branch that degrades gracefully.

### The CI pipeline and sensible coverage goals

```mermaid
flowchart LR
  PR["Pull request"] --> S["Static<br/>types, lint, API types"]
  S --> U["Vitest<br/>unit and integration"]
  U --> B["Production build"]
  B --> E1["Playwright shard 1"]
  B --> E2["Playwright shard 2"]
  B --> E3["Playwright shard 3"]
  B --> E4["Playwright shard 4"]
  E1 --> R["Merged report<br/>and traces"]
  E2 --> R
  E3 --> R
  E4 --> R
  R --> M["Merge allowed"]
  N["Nightly"] -.->|"full suite plus<br/>quarantine lane"| Q["Flaky test triage"]
```

The order matters: cheapest and most likely to fail first. A type error fails in 40 seconds, not after 11 minutes of browsers.

**Coverage** measures which lines ran during tests, not whether anything was checked. The 2,400 hollow tests had 84% line coverage. QuickCart's goals:

- **A floor, not a target**: around 70 to 80% line coverage overall, mostly to spot untested folders. When a measure becomes a target, people game it (Goodhart's law), and `should create` tests are what gaming looks like.
- **Changed-lines coverage** on pull requests: new and changed code should be exercised by tests.
- **Risk-based depth**: checkout, payments, pricing and auth get the most integration tests, whatever the percentage says.
- **Occasional mutation testing** on critical modules: a tool (StrykerJS is a common choice; check its Vitest support) makes small changes to your code and checks that some test fails. Surviving mutants show assertions that don't really assert.

**The everyday analogy:** airport security. Passports are checked first because it's quick and stops most problems; only those who pass go on to the slower scanners.

**How hollow tests reach 84%:** a `should create` test renders the component, so every line in its constructor and template counts as covered, though nothing is asserted. Mutation testing exposes it: change `error.status === 422` to `error.status !== 422` in `toCouponResult` and rerun. Before the incident, no test failed, so the mutant survived. Today the 422 and 400 tests both go red.

> **Boundary check:** coverage tells you what wasn't tested, never what was tested well. Mutation testing is slow, so aim it at checkout and pricing only.

> **Mini-challenge:** A teammate's component test passes, but the component shows stale data in the app. The test does `component.items = [...]` and then asserts on the DOM after `fixture.detectChanges()`. Why can the test pass while the app is broken, and how would you rewrite it?

<details><summary>Answer</summary>

`fixture.detectChanges()` forces change detection, so the test sees the new DOM even though, in the real zoneless app, setting a plain field schedules nothing and the view never updates. The test hides the bug. Make `items` a signal or a signal `input()`, drive it the way the app does (`fixture.componentRef.setInput('items', [...])`, or a user action), then `await fixture.whenStable()` and assert. If the app wouldn't update, now the test fails too.

</details>

## Modern vs legacy, and the trade-offs

### Test runners

| | Vitest (default) | Karma and Jasmine | Jest (community preset) |
|---|---|---|---|
| **Why** | Fast, watch mode, modern API, uses the CLI's esbuild pipeline | Real browser for every test | Popular, large ecosystem |
| **When to use** | New projects and most migrations | Existing suites not yet migrated | Existing Jest suites in a monorepo |
| **When NOT to use** | Tests that truly need real layout (use browser mode or Playwright) | New projects | New Angular CLI projects, where Vitest is built in |
| **Pros** | Fast startup, parallel, first-party integration | Real browser | Mature mocking and snapshots |
| **Cons** | jsdom isn't a browser | Slow, legacy | Separate build pipeline, community-maintained |

### End-to-end tools

| | Playwright | Protractor | Cypress |
|---|---|---|---|
| **Why** | Multi-browser, auto-waiting, parallel, traces | Was Angular's E2E tool | Great interactive runner |
| **When to use** | Default for new E2E suites | Never: it's long gone | Teams already invested in it |
| **Pros** | Role locators, sharding, network routing, WebKit | None today | Developer experience, time travel |
| **Cons** | You still need discipline about test data | Unmaintained | Historically one tab per test and limited multi-origin support; check current docs |

### TestBed and test doubles

| Legacy | Modern Angular 22 | Why it changed |
|---|---|---|
| `fakeAsync`, `tick`, `waitForAsync` | `await fixture.whenStable()`, `vi.useFakeTimers()` | Zone-based helpers need Zone.js; TestBed is zoneless by default |
| `fixture.detectChanges()` after every step | Act, then `await fixture.whenStable()` | Tests should trigger updates the way the app does |
| `HttpClientTestingModule` | `provideHttpClient()` plus `provideHttpClientTesting()` | Standalone providers; the module is deprecated |
| `RouterTestingModule` | `provideRouter(routes)` plus `RouterTestingHarness` | Real router, real navigation |
| Class guards with `CanActivate` and constructor injection | Functional guards tested with `TestBed.runInInjectionContext` | Guards are functions that call `inject()` |
| `component.input = value` | `fixture.componentRef.setInput('input', value)` | Signal inputs are read-only from outside; `setInput` also schedules change detection |
| `jasmine.createSpyObj` for every collaborator | Real services, fakes, network-level fakes | Mocks of your own code restate the implementation |
| Querying CSS classes | Role queries and harnesses | Tests that survive refactors and check accessibility |

React and Vue teams converged on the same shape: Testing Library plus Vitest or Jest for integration tests, MSW for the network, and Playwright or Cypress for E2E. The ideas transfer one to one.

### Where to spend effort

| | Unit | Integration | E2E |
|---|---|---|---|
| **Why** | Pinpoint logic errors fast | Catch wiring and behaviour bugs cheaply | Prove critical journeys work for real |
| **When to use** | Pure functions, pipes, validators | Components, stores, guards, interceptors, HTTP services | Revenue-critical paths, cross-system flows |
| **When NOT to use** | To restate implementation with mocks | For every visual detail | For edge cases that integration tests can cover |
| **Pros** | Milliseconds, precise | Realistic and fast | Highest confidence |
| **Cons** | Low confidence alone | Needs a good network fake | Slow, flaky without discipline, needs environments |

The same trade-off as a chart, with the hollow tests from the crisis placed alongside. The positions are judgement calls, not measurements:

```mermaid
quadrantChart
  title Confidence per minute by kind of test
  x-axis Cheap to write and run --> Costly to run and maintain
  y-axis Low confidence --> High confidence
  quadrant-1 Worth it for critical journeys
  quadrant-2 Best value
  quadrant-3 Cheap but shallow
  quadrant-4 Avoid
  Static checks and API types: [0.08, 0.6]
  Pure unit tests: [0.15, 0.4]
  Integration tests: [0.35, 0.8]
  Playwright journeys: [0.85, 0.9]
  Should create tests: [0.08, 0.05]
  Mocks of our own services: [0.6, 0.12]
  E2E full of sleeps: [0.9, 0.25]
```

> **How to choose:** Ask "what would a real user or caller do, and where is the boundary we don't own?" Test through the public surface (the DOM for components, the methods and signals for stores), fake only at that boundary, and push each test down to the cheapest level that can still catch the bug. Keep E2E for the journeys that would cost money or trust if they broke.

> **Mini-challenge:** the NorthStar warehouse portal arrives with Karma, Jasmine and Protractor tests. Do you migrate the tests first, or upgrade the app first?

<details><summary>Answer</summary>

Neither all at once. Protractor is long unmaintained, so write a handful of Playwright journeys for the warehouses' critical flows first: they test from outside, so they survive the upgrade. Then upgrade the app, converting specs to Vitest as you touch them. [Chapter 17](#ng-migration) walks through it.

</details>

## The production code

All code targets Angular 22 with the CLI's v20+ file names (`coupon-field.ts`, `coupon-field.spec.ts`). Older projects use `.component.ts`; the tests are the same. Every spec imports from `vitest` explicitly, so it works whether or not Vitest globals are enabled.

### 1. Test setup

**angular.json** (the `test` target; **shape only — check `ng test --help` for the options in your version**)

```json
"test": {
  "builder": "@angular/build:unit-test",
  "options": {
    "tsConfig": "tsconfig.spec.json",
    "setupFiles": ["src/test-setup.ts"]
  }
}
```

**src/test-setup.ts**

```ts
// Templates use i18n attributes (Chapter 13), so tests need the $localize global.
import '@angular/localize/init';
// Adds matchers such as toBeInTheDocument and toHaveTextContent to Vitest's expect.
import '@testing-library/jest-dom/vitest';
```

```bash
ng test                              # watch mode while you work
ng test --watch=false --coverage     # what CI runs
```

### 2. The generated API contract

**package.json** (script)

```json
{
  "scripts": {
    "api:types": "openapi-typescript contracts/checkout-api.json -o src/app/api/schema.d.ts"
  }
}
```

**src/app/api/schema.d.ts** (generated from Vivek's OpenAPI document; excerpt; never edit by hand)

```ts
export interface components {
  schemas: {
    ApplyCouponRequest: {
      code: string;
    };
    ApplyCouponResponse: {
      code: string;
      discountPercent: number;
    };
  };
}
```

With this in place, the line from Storefront 3.14 doesn't compile:

```ts
const body: ApplyCouponRequest = { couponCode: code };
// error TS2353: Object literal may only specify known properties,
// and 'couponCode' does not exist in type '{ code: string; }'.
```

### 3. The coupon service and its HTTP test

**src/app/checkout/coupon/coupon-api.ts**

```ts
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import type { components } from '../../api/schema';

type ApplyCouponRequest = components['schemas']['ApplyCouponRequest'];
type ApplyCouponResponse = components['schemas']['ApplyCouponResponse'];

export type CouponResult =
  | { readonly kind: 'applied'; readonly code: string; readonly discountPercent: number }
  | { readonly kind: 'rejected'; readonly detail: string | null }
  | { readonly kind: 'unavailable' };

export function normaliseCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

@Injectable({ providedIn: 'root' })
export class CouponApi {
  private readonly http = inject(HttpClient);

  apply(rawCode: string): Observable<CouponResult> {
    const body: ApplyCouponRequest = { code: normaliseCouponCode(rawCode) };
    return this.http.post<ApplyCouponResponse>('/api/coupons/apply', body).pipe(
      map((res): CouponResult => ({ kind: 'applied', code: res.code, discountPercent: res.discountPercent })),
      catchError((error: unknown) => of(toCouponResult(error))),
    );
  }
}

function toCouponResult(error: unknown): CouponResult {
  // 422: we understood the request and the coupon can't be used. The shopper's problem.
  if (error instanceof HttpErrorResponse && error.status === 422) {
    const detail: unknown = error.error?.detail;
    return { kind: 'rejected', detail: typeof detail === 'string' ? detail : null };
  }
  // 400, 5xx, network errors: our problem. Never blame the shopper's coupon.
  return { kind: 'unavailable' };
}
```

**src/app/checkout/coupon/coupon-api.spec.ts**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CouponApi } from './coupon-api';

describe('CouponApi', () => {
  let api: CouponApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CouponApi);
    backend = TestBed.inject(HttpTestingController);
  });

  // Fails the test if a request was made that nobody expected or answered.
  afterEach(() => backend.verify());

  it('posts the normalised code and maps success', async () => {
    const result = firstValueFrom(api.apply('  winter15 '));

    const req = backend.expectOne({ method: 'POST', url: '/api/coupons/apply' });
    // The body's shape is guarded by the generated type at compile time.
    // This assertion guards the normalisation, which is our own logic.
    expect(req.request.body).toEqual({ code: 'WINTER15' });
    req.flush({ code: 'WINTER15', discountPercent: 15 });

    await expect(result).resolves.toEqual({ kind: 'applied', code: 'WINTER15', discountPercent: 15 });
  });

  it('treats 422 as a rejected coupon and keeps the server reason', async () => {
    const result = firstValueFrom(api.apply('OLD10'));

    backend
      .expectOne('/api/coupons/apply')
      .flush(
        { title: 'Coupon rejected', status: 422, detail: 'This coupon expired.' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );

    await expect(result).resolves.toEqual({ kind: 'rejected', detail: 'This coupon expired.' });
  });

  it.each([400, 500, 503])('never blames the coupon for a %i', async (status) => {
    const result = firstValueFrom(api.apply('WINTER15'));

    backend.expectOne('/api/coupons/apply').flush({ title: 'Error', status }, { status, statusText: 'Error' });

    await expect(result).resolves.toEqual({ kind: 'unavailable' });
  });

  it('reports a network failure as unavailable', async () => {
    const result = firstValueFrom(api.apply('WINTER15'));

    backend.expectOne('/api/coupons/apply').error(new ProgressEvent('error'));

    await expect(result).resolves.toEqual({ kind: 'unavailable' });
  });
});
```

`firstValueFrom` subscribes immediately, so the request exists by the time `expectOne` looks for it.

### 4. The coupon component and the test that would have caught the bug

**src/app/checkout/coupon/coupon-field.ts**

```ts
import { Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Button } from '../../ui/button/button';
import { CouponApi, CouponResult } from './coupon-api';

type FieldState = { readonly kind: 'idle' } | { readonly kind: 'checking' } | CouponResult;

export interface AppliedCoupon {
  readonly code: string;
  readonly discountPercent: number;
}

@Component({
  selector: 'qc-coupon-field',
  imports: [Button],
  templateUrl: './coupon-field.html',
})
export class CouponField {
  private readonly couponApi = inject(CouponApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly applied = output<AppliedCoupon>();

  protected readonly code = signal('');
  protected readonly state = signal<FieldState>({ kind: 'idle' });

  protected readonly discount = computed(() => {
    const s = this.state();
    return s.kind === 'applied' ? s.discountPercent : null;
  });

  protected readonly rejection = computed(() => {
    const s = this.state();
    if (s.kind !== 'rejected') return null;
    return s.detail ?? $localize`:@@coupon.rejected:This coupon can't be used.`;
  });

  protected apply(): void {
    const code = this.code().trim();
    if (!code || this.state().kind === 'checking') return; // no double submits

    this.state.set({ kind: 'checking' });
    this.couponApi
      .apply(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        this.state.set(result);
        if (result.kind === 'applied') {
          this.applied.emit({ code: result.code, discountPercent: result.discountPercent });
        }
      });
  }
}
```

**src/app/checkout/coupon/coupon-field.html**

```html
<form class="qc-coupon" (submit)="$event.preventDefault(); apply()">
  <label for="coupon-code" i18n="@@coupon.label">Coupon code</label>
  <input
    #codeInput
    id="coupon-code"
    name="coupon"
    autocomplete="off"
    [value]="code()"
    (input)="code.set(codeInput.value)"
  />
  <button qcButton variant="secondary" type="submit" [disabled]="state().kind === 'checking'" i18n="@@coupon.apply">
    Apply
  </button>

  <!-- Always rendered, so screen readers hear every change (Chapter 13). -->
  <p role="status" class="qc-coupon__status">
    @switch (state().kind) {
      @case ('checking') {
        <span i18n="@@coupon.checking">Checking your coupon...</span>
      }
      @case ('applied') {
        <span i18n="@@coupon.applied">Coupon applied: {{ discount() }}% off.</span>
      }
      @case ('rejected') {
        <span>{{ rejection() }}</span>
      }
      @case ('unavailable') {
        <span i18n="@@coupon.unavailable">We couldn't check coupons just now. Your code may still be fine, so please try again.</span>
      }
    }
  </p>
</form>
```

The field's whole lifecycle fits in one picture, and each arrow out of `Checking` gets a test below:

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Checking: Apply with a non-empty code
  Checking --> Checking: a second click is ignored
  Checking --> Applied: 200, emits applied
  Checking --> Rejected: 422, shows the server reason
  Checking --> Unavailable: 400, 5xx or a network error
  Applied --> Checking: Apply again
  Rejected --> Checking: Apply again
  Unavailable --> Checking: Apply again
```

This integration test uses the **real** component, the **real** `CouponApi`, the real `HttpClient` and the real Button, and fakes only the network. It's the test the incident needed: it would have failed on the error-message bug, and with the generated types the rename would never have compiled.

**src/app/checkout/coupon/coupon-field.spec.ts**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppliedCoupon, CouponField } from './coupon-field';

async function setup() {
  const user = userEvent.setup();
  const { fixture } = await render(CouponField, {
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const applied = vi.fn<(coupon: AppliedCoupon) => void>();
  fixture.componentInstance.applied.subscribe(applied);
  return { user, applied, backend: TestBed.inject(HttpTestingController) };
}

describe('CouponField (integration)', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('applies a valid coupon and tells the parent', async () => {
    const { user, applied, backend } = await setup();

    await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'winter15');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const req = backend.expectOne('/api/coupons/apply');
    expect(req.request.body).toEqual({ code: 'WINTER15' });
    req.flush({ code: 'WINTER15', discountPercent: 15 });

    expect(await screen.findByText('Coupon applied: 15% off.')).toBeInTheDocument();
    expect(applied).toHaveBeenCalledExactlyOnceWith({ code: 'WINTER15', discountPercent: 15 });
  });

  it('shows the server reason when the coupon is rejected', async () => {
    const { user, applied, backend } = await setup();

    await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'OLD10{Enter}');
    backend
      .expectOne('/api/coupons/apply')
      .flush({ status: 422, detail: 'This coupon expired.' }, { status: 422, statusText: 'Unprocessable Entity' });

    expect(await screen.findByText('This coupon expired.')).toBeInTheDocument();
    expect(applied).not.toHaveBeenCalled();
  });

  // The Storefront 3.14 bug: a 400 caused by OUR request was shown as "invalid coupon".
  it('blames the server, not the shopper, when the request fails', async () => {
    const { user, backend } = await setup();

    await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'WINTER15');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    backend
      .expectOne('/api/coupons/apply')
      .flush({ title: 'One or more validation errors occurred.', status: 400 }, { status: 400, statusText: 'Bad Request' });

    expect(await screen.findByText(/couldn't check coupons/i)).toBeInTheDocument();
    expect(screen.queryByText(/can't be used/i)).not.toBeInTheDocument();
  });

  it('sends one request even if the shopper double-clicks', async () => {
    const { user, backend } = await setup();

    await user.type(screen.getByRole('textbox', { name: 'Coupon code' }), 'WINTER15');
    await user.dblClick(screen.getByRole('button', { name: 'Apply' }));

    // expectOne fails if there are two matching requests.
    backend.expectOne('/api/coupons/apply').flush({ code: 'WINTER15', discountPercent: 15 });
    expect(await screen.findByText('Coupon applied: 15% off.')).toBeInTheDocument();
  });
});
```

`toHaveBeenCalledExactlyOnceWith` is a recent Vitest matcher; on older versions use `toHaveBeenCalledTimes(1)` plus `toHaveBeenCalledWith`.

### 5. A harness for the shared coupon field

**src/app/checkout/coupon/testing/coupon-field-harness.ts**

```ts
import { ComponentHarness } from '@angular/cdk/testing';

export class CouponFieldHarness extends ComponentHarness {
  static hostSelector = 'qc-coupon-field';

  private readonly input = this.locatorFor('input');
  private readonly applyButton = this.locatorFor('button');
  private readonly status = this.locatorFor('[role="status"]');

  async apply(code: string): Promise<void> {
    const input = await this.input();
    await input.clear();
    await input.sendKeys(code);
    await (await this.applyButton()).click();
  }

  async statusText(): Promise<string> {
    return (await this.status()).text();
  }

  async isBusy(): Promise<boolean> {
    return (await this.applyButton()).getProperty<boolean>('disabled');
  }
}
```

A parent's test now talks to the coupon field through the harness and swaps `CouponApi` for a **fake**. That's fine one level up, because the real `CouponApi` has its own HTTP tests and its types come from the contract.

**src/app/checkout/order-summary.spec.ts**

```ts
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { CouponApi, CouponResult, normaliseCouponCode } from './coupon/coupon-api';
import { AppliedCoupon, CouponField } from './coupon/coupon-field';
import { CouponFieldHarness } from './coupon/testing/coupon-field-harness';

/** A working, in-memory coupon service: a fake, not a mock. */
class FakeCouponApi implements Pick<CouponApi, 'apply'> {
  private readonly valid = new Map([['WINTER15', 15]]);

  apply(raw: string): Observable<CouponResult> {
    const code = normaliseCouponCode(raw);
    const discountPercent = this.valid.get(code);
    return of<CouponResult>(
      discountPercent === undefined
        ? { kind: 'rejected', detail: 'Unknown coupon.' }
        : { kind: 'applied', code, discountPercent },
    );
  }
}

@Component({
  imports: [CouponField],
  template: `<qc-coupon-field (applied)="lastApplied.set($event)" />`,
})
class OrderSummaryHost {
  readonly lastApplied = signal<AppliedCoupon | null>(null);
}

describe('order summary with a coupon', () => {
  it('passes an applied coupon up to the summary', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CouponApi, useClass: FakeCouponApi }],
    });
    const fixture = TestBed.createComponent(OrderSummaryHost);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const coupon = await loader.getHarness(CouponFieldHarness);

    await coupon.apply('winter15');

    expect(await coupon.statusText()).toContain('15% off');
    expect(fixture.componentInstance.lastApplied()).toEqual({ code: 'WINTER15', discountPercent: 15 });
  });
});
```

### 6. Pure functions, pipes and a zoneless component test

**src/app/pricing/discounted-price.ts**

```ts
/** Applies a percentage discount and rounds to the currency's minor units (2 for EUR, 0 for JPY). */
export function discountedPrice(amount: number, discountPercent: number, currencyDigits: number): number {
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const factor = 10 ** currencyDigits;
  const minorUnits = Math.round(amount * factor); // whole cents first: 2.01 becomes 201, not 200.99999999999997
  return Math.round((minorUnits * (100 - discountPercent)) / 100) / factor;
}
```

**src/app/pricing/discounted-price.spec.ts**

```ts
import { describe, expect, it } from 'vitest';
import { discountedPrice } from './discounted-price';

describe('discountedPrice', () => {
  it.each([
    { amount: 184, percent: 15, digits: 2, expected: 156.4 },
    { amount: 19.99, percent: 10, digits: 2, expected: 17.99 },
    { amount: 129900, percent: 15, digits: 0, expected: 110415 }, // JPY: no decimals
    { amount: 50, percent: 0, digits: 2, expected: 50 },
    { amount: 50, percent: 100, digits: 2, expected: 0 },
    { amount: 2.01, percent: 50, digits: 2, expected: 1.01 }, // half a cent rounds up, not down to 1.00
  ])('$amount minus $percent% is $expected', ({ amount, percent, digits, expected }) => {
    expect(discountedPrice(amount, percent, digits)).toBe(expected);
  });

  it('rejects impossible discounts', () => {
    expect(() => discountedPrice(10, 120, 2)).toThrow(RangeError);
  });
});
```

The `zonedDate` pipe from Chapter 13 uses `inject()`, so it's created inside an injection context:

**src/app/core/zoned-date-pipe.spec.ts**

```ts
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ZonedDatePipe } from './zoned-date-pipe';

describe('ZonedDatePipe', () => {
  it('formats the same instant in each warehouse time zone', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de' }] });
    const pipe = TestBed.runInInjectionContext(() => new ZonedDatePipe());
    const midnightUtc = Date.UTC(2030, 0, 15, 0, 0); // a fixed test instant in winter

    expect(pipe.transform(midnightUtc, 'Asia/Tokyo')).toContain('09:00');
    expect(pipe.transform(midnightUtc, 'Europe/Berlin')).toContain('01:00');
    expect(pipe.transform(null, 'Europe/Berlin')).toBe('');
  });
});
```

A plain TestBed component test, zoneless style: set inputs through `setInput`, then wait.

**src/app/pricing/price-tag.ts**

```ts
import { Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';

@Component({
  selector: 'qc-price-tag',
  imports: [CurrencyPipe],
  template: `<span class="qc-price">{{ amount() | currency: currency() }}</span>`,
})
export class PriceTag {
  readonly amount = input.required<number>();
  readonly currency = input.required<'EUR' | 'USD' | 'JPY'>();
}
```

**src/app/pricing/price-tag.spec.ts**

```ts
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PriceTag } from './price-tag';

describe('PriceTag', () => {
  it('re-renders when an input changes', async () => {
    const fixture = TestBed.createComponent(PriceTag);
    fixture.componentRef.setInput('amount', 1299);
    fixture.componentRef.setInput('currency', 'EUR');
    await fixture.whenStable();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('€1,299.00'); // the default en-US locale

    fixture.componentRef.setInput('currency', 'JPY');
    await fixture.whenStable();
    expect(el.textContent).not.toContain('.00'); // yen has no minor units
  });
});
```

### 7. A service with signals and an effect

**src/app/catalog/recently-viewed.ts**

```ts
import { Injectable, InjectionToken, computed, effect, inject, signal } from '@angular/core';

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Browser storage by default; SSR and tests provide their own. */
export const BROWSER_STORAGE = new InjectionToken<KeyValueStorage>('BROWSER_STORAGE', {
  providedIn: 'root',
  factory: () => localStorage,
});

const KEY = 'qc.recentlyViewed';
const MAX = 10;

@Injectable({ providedIn: 'root' })
export class RecentlyViewed {
  private readonly storage = inject(BROWSER_STORAGE);
  private readonly ids = signal<readonly string[]>(this.readInitial());

  readonly productIds = this.ids.asReadonly();
  readonly count = computed(() => this.ids().length);

  constructor() {
    // An effect syncs a signal to a non-signal API. That's what effects are for.
    effect(() => this.storage.setItem(KEY, JSON.stringify(this.ids())));
  }

  add(productId: string): void {
    this.ids.update((ids) => [productId, ...ids.filter((id) => id !== productId)].slice(0, MAX));
  }

  private readInitial(): readonly string[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
}
```

**src/app/catalog/recently-viewed.spec.ts**

```ts
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BROWSER_STORAGE, KeyValueStorage, RecentlyViewed } from './recently-viewed';

class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('RecentlyViewed', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    TestBed.configureTestingModule({ providers: [{ provide: BROWSER_STORAGE, useValue: storage }] });
  });

  it('keeps the newest first, without duplicates (computed: synchronous)', () => {
    const recent = TestBed.inject(RecentlyViewed);
    recent.add('a');
    recent.add('b');
    recent.add('a');
    expect(recent.productIds()).toEqual(['a', 'b']);
    expect(recent.count()).toBe(2);
  });

  it('persists to storage once effects have run', () => {
    const recent = TestBed.inject(RecentlyViewed);
    recent.add('hp-700');

    TestBed.tick(); // flushes effects; older versions: TestBed.flushEffects()

    expect(JSON.parse(storage.data.get('qc.recentlyViewed') ?? 'null')).toEqual(['hp-700']);
  });

  it('survives corrupted storage', () => {
    storage.setItem('qc.recentlyViewed', '{not json');
    expect(TestBed.inject(RecentlyViewed).productIds()).toEqual([]);
  });
});
```

### 8. A SignalStore with a fake API

**src/app/cart/cart-store.ts**

```ts
import { Injectable, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { Observable, firstValueFrom } from 'rxjs';

export interface CartLine {
  readonly productId: string;
  readonly unitPrice: number;
  readonly quantity: number;
}

export interface Cart {
  readonly lines: readonly CartLine[];
}

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);
  addLine(productId: string, quantity: number): Observable<Cart> {
    return this.http.post<Cart>('/api/cart/lines', { productId, quantity });
  }
}

interface CartState {
  readonly lines: readonly CartLine[];
  readonly status: 'idle' | 'saving' | 'error';
}

export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [], status: 'idle' }),
  withComputed(({ lines }) => ({
    itemCount: computed(() => lines().reduce((n, line) => n + line.quantity, 0)),
    subtotal: computed(() => lines().reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)),
  })),
  withMethods((store, api = inject(CartApi)) => ({
    async add(productId: string, quantity = 1): Promise<void> {
      patchState(store, { status: 'saving' });
      try {
        const cart = await firstValueFrom(api.addLine(productId, quantity));
        patchState(store, { lines: cart.lines, status: 'idle' });
      } catch {
        patchState(store, { status: 'error' }); // keep the last known lines
      }
    },
  })),
);
```

**src/app/cart/cart-store.spec.ts**

```ts
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { Cart, CartApi, CartLine, CartStore } from './cart-store';

/** Behaves like the real API: merges lines and prices them. */
class FakeCartApi implements Pick<CartApi, 'addLine'> {
  private readonly prices = new Map([['hp-700', 299], ['kettle-2', 49]]);
  private lines: CartLine[] = [];
  failNext = false;

  addLine(productId: string, quantity: number): Observable<Cart> {
    if (this.failNext) {
      this.failNext = false;
      return throwError(() => new Error('503'));
    }
    const existing = this.lines.find((l) => l.productId === productId);
    this.lines = existing
      ? this.lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + quantity } : l))
      : [...this.lines, { productId, quantity, unitPrice: this.prices.get(productId) ?? 0 }];
    return of({ lines: this.lines });
  }
}

describe('CartStore', () => {
  let api: FakeCartApi;

  beforeEach(() => {
    api = new FakeCartApi();
    TestBed.configureTestingModule({ providers: [{ provide: CartApi, useValue: api }] });
  });

  it('adds lines and derives count and subtotal', async () => {
    const store = TestBed.inject(CartStore);
    await store.add('hp-700');
    await store.add('hp-700');
    await store.add('kettle-2');

    expect(store.itemCount()).toBe(3);
    expect(store.subtotal()).toBe(647);
    expect(store.status()).toBe('idle');
  });

  it('keeps the last good cart when the API fails', async () => {
    const store = TestBed.inject(CartStore);
    await store.add('hp-700');
    api.failNext = true;
    await store.add('kettle-2');

    expect(store.status()).toBe('error');
    expect(store.itemCount()).toBe(1);
  });
});
```

### 9. A functional interceptor

**src/app/core/http/api-headers-interceptor.ts**

```ts
import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  readonly accessToken = signal<string | null>(null);
  readonly roles = signal<readonly string[]>([]);
}

export const CORRELATION_ID_FACTORY = new InjectionToken<() => string>('CORRELATION_ID_FACTORY', {
  providedIn: 'root',
  factory: () => () => crypto.randomUUID(),
});

/** Adds a correlation ID and the bearer token, but only for our own API. */
export const apiHeadersInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);

  const token = inject(AuthSession).accessToken();
  const correlationId = inject(CORRELATION_ID_FACTORY)();
  return next(
    req.clone({
      setHeaders: {
        'X-Correlation-Id': correlationId,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }),
  );
};
```

**src/app/core/http/api-headers-interceptor.spec.ts**

```ts
import {
  HttpClient,
  HttpHandlerFn,
  HttpRequest,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthSession, CORRELATION_ID_FACTORY, apiHeadersInterceptor } from './api-headers-interceptor';

describe('apiHeadersInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiHeadersInterceptor])),
        provideHttpClientTesting(),
        { provide: CORRELATION_ID_FACTORY, useValue: () => 'corr-123' },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthSession).accessToken.set('token-abc');
  });

  afterEach(() => backend.verify());

  it('adds the token and correlation ID to our API calls', () => {
    http.get('/api/cart').subscribe();
    const req = backend.expectOne('/api/cart');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-abc');
    expect(req.request.headers.get('X-Correlation-Id')).toBe('corr-123');
    req.flush({});
  });

  it('never leaks the token to third parties', () => {
    const url = 'https://cdn.paygate.example/widget/config.json';
    http.get(url).subscribe();
    const req = backend.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('can also be called directly inside an injection context', async () => {
    let seen: HttpRequest<unknown> | undefined;
    const next: HttpHandlerFn = (req) => {
      seen = req;
      return of(new HttpResponse({ status: 200 }));
    };

    await firstValueFrom(
      TestBed.runInInjectionContext(() => apiHeadersInterceptor(new HttpRequest('GET', '/api/me'), next)),
    );

    expect(seen?.headers.get('X-Correlation-Id')).toBe('corr-123');
  });
});
```

### 10. A functional guard, alone and through the real router

**src/app/admin/admin-guard.ts**

```ts
import { inject } from '@angular/core';
import { CanMatchFn, RedirectCommand, Router } from '@angular/router';
import { AuthSession } from '../core/http/api-headers-interceptor';

export const adminGuard: CanMatchFn = (_route, segments) => {
  if (inject(AuthSession).roles().includes('admin')) return true;

  const router = inject(Router);
  const returnUrl = '/' + segments.map((s) => s.path).join('/');
  return new RedirectCommand(router.createUrlTree(['/sign-in'], { queryParams: { returnUrl } }));
};
```

**src/app/admin/admin-guard.spec.ts**

```ts
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RedirectCommand, Router, UrlSegment, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { AuthSession } from '../core/http/api-headers-interceptor';
import { adminGuard } from './admin-guard';

@Component({ template: '<h1>Refunds</h1>' })
class RefundsStub {}

@Component({ template: '<h1>Sign in</h1>' })
class SignInStub {}

const segments = [new UrlSegment('admin', {}), new UrlSegment('refunds', {})];

describe('adminGuard (as a function)', () => {
  it('lets admins through', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthSession).roles.set(['admin']);

    const result = TestBed.runInInjectionContext(() => adminGuard({ path: 'admin/refunds' }, segments));

    expect(result).toBe(true);
  });

  it('redirects everyone else to sign-in with a return URL', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });

    const result = TestBed.runInInjectionContext(() => adminGuard({ path: 'admin/refunds' }, segments));

    expect(result).toBeInstanceOf(RedirectCommand);
    const target = (result as RedirectCommand).redirectTo;
    expect(TestBed.inject(Router).serializeUrl(target)).toMatch(/^\/sign-in\?/);
    expect(target.queryParams).toEqual({ returnUrl: '/admin/refunds' });
  });
});

describe('adminGuard (through the router)', () => {
  it('never renders the refunds page for a curious shopper', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'admin/refunds', canMatch: [adminGuard], component: RefundsStub },
          { path: 'sign-in', component: SignInStub },
        ]),
      ],
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/refunds');

    expect(harness.routeNativeElement?.textContent).toContain('Sign in');
    expect(TestBed.inject(Router).url.startsWith('/sign-in')).toBe(true);
  });
});
```

### 11. An httpResource

**src/app/catalog/product-resource.ts**

```ts
import { httpResource } from '@angular/common/http';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly price: number;
}

/** Call in an injection context. Idle until there is an ID. */
export function productResource(id: () => string | undefined) {
  return httpResource<Product>(() => {
    const value = id();
    return value ? `/api/products/${value}` : undefined;
  });
}
```

**src/app/catalog/product-resource.spec.ts**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { productResource } from './product-resource';

describe('productResource', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('is idle without an ID, then loads when one arrives', async () => {
    const id = signal<string | undefined>(undefined);
    const product = TestBed.runInInjectionContext(() => productResource(id));

    TestBed.tick();
    expect(product.status()).toBe('idle');

    id.set('hp-700');
    TestBed.tick(); // the resource notices the new ID and sends the request
    backend.expectOne('/api/products/hp-700').flush({ id: 'hp-700', name: 'Headphones 700', price: 299 });
    await TestBed.inject(ApplicationRef).whenStable(); // value propagates

    expect(product.status()).toBe('resolved');
    expect(product.value()?.name).toBe('Headphones 700');
  });

  it('reports errors without throwing', async () => {
    const product = TestBed.runInInjectionContext(() => productResource(() => 'missing'));

    TestBed.tick();
    backend.expectOne('/api/products/missing').flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(product.status()).toBe('error');
    expect(product.hasValue()).toBe(false); // reading value() here would throw
  });
});
```

### 12. A contract-shaped network fake with MSW

**Shape only — check the MSW docs for your version.** These handlers serve local development and the component gallery, and they validate requests the way the real API does.

**src/testing/msw/coupon-handlers.ts**

```ts
import { http, HttpResponse } from 'msw';
import type { components } from '../../app/api/schema';

type ApplyCouponResponse = components['schemas']['ApplyCouponResponse'];

export const couponHandlers = [
  http.post('*/api/coupons/apply', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;

    // Mirror the API's validation: a missing "code" is a 400, exactly like production.
    if (typeof body['code'] !== 'string') {
      return HttpResponse.json(
        { title: 'One or more validation errors occurred.', status: 400, errors: { Code: ['The Code field is required.'] } },
        { status: 400 },
      );
    }

    if (body['code'] !== 'WINTER15') {
      return HttpResponse.json({ title: 'Coupon rejected', status: 422, detail: 'This coupon expired.' }, { status: 422 });
    }

    const ok: ApplyCouponResponse = { code: 'WINTER15', discountPercent: 15 };
    return HttpResponse.json(ok);
  }),
];
```

### 13. Playwright: config, fixtures and specs

**playwright.config.ts**

```ts
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4000';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'], // a stray test.only can't sneak into main
  retries: process.env['CI'] ? 1 : 0, // detect flakes; don't hide them
  workers: process.env['CI'] ? 4 : undefined,
  reporter: process.env['CI'] ? [['blob'], ['github']] : [['html', { open: 'never' }]],
  expect: { timeout: 5_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'Europe/Berlin',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, grepInvert: /@quarantine/ },
    { name: 'mobile-safari', use: { ...devices['iPhone 13'] }, grepInvert: /@quarantine/ },
    { name: 'quarantine', use: { ...devices['Desktop Chrome'] }, grep: /@quarantine/, retries: 2 },
  ],
  // Without E2E_BASE_URL, start the production SSR build locally against the staging API.
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: 'npm run serve:ssr:storefront',
        url: 'http://localhost:4000/en/',
        reuseExistingServer: !process.env['CI'],
        timeout: 120_000,
      },
});
```

**e2e/fixtures.ts**

```ts
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export class CheckoutPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/en/checkout');
  }

  couponInput(): Locator {
    return this.page.getByRole('textbox', { name: 'Coupon code' });
  }

  couponStatus(): Locator {
    return this.page.getByRole('status').filter({ hasText: /coupon/i });
  }

  total(): Locator {
    return this.page.getByTestId('order-total');
  }

  async applyCoupon(code: string): Promise<void> {
    await this.couponInput().fill(code);
    await this.page.getByRole('button', { name: 'Apply' }).click();
  }
}

interface SeededCart {
  readonly productName: string;
}

interface Fixtures {
  seededCart: SeededCart;
  checkout: CheckoutPage;
  makeAxeBuilder: () => AxeBuilder;
}

export const test = base.extend<Fixtures>({
  // Seed through a staging-only test-support API: milliseconds, not a UI walk-through.
  // page.request shares cookies with the page, so this becomes this test's guest cart.
  seededCart: async ({ page }, use) => {
    const response = await page.request.post('/api/test-support/carts', {
      data: { lines: [{ sku: 'QC-HP-700', quantity: 1 }] },
    });
    expect(response.ok()).toBeTruthy();
    await use({ productName: 'QC Noise-Cancelling Headphones 700' });
  },

  checkout: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },

  makeAxeBuilder: async ({ page }, use) => {
    await use(() =>
      new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('[data-third-party]'),
    );
  },
});

export { expect };
```

**e2e/checkout-coupon.spec.ts**

```ts
import { expect, test } from './fixtures';

test.describe('checkout coupons', () => {
  // Hits the real staging API on purpose: that's where contract bugs live.
  test('a valid coupon reduces the total', { tag: '@smoke' }, async ({ page, seededCart, checkout }) => {
    await checkout.goto();
    await expect(page.getByText(seededCart.productName)).toBeVisible();
    await expect(checkout.total()).toHaveText('$299.00');

    await checkout.applyCoupon('E2E-15-OFF');

    await expect(checkout.couponStatus()).toHaveText('Coupon applied: 15% off.');
    await expect(checkout.total()).toHaveText('$254.15');
  });

  test('an expired coupon shows the server reason', async ({ page, seededCart, checkout }) => {
    await checkout.goto();
    await expect(page.getByText(seededCart.productName)).toBeVisible();

    await checkout.applyCoupon('E2E-EXPIRED');

    await expect(checkout.couponStatus()).toContainText('expired');
    await expect(checkout.total()).toHaveText('$299.00');
  });

  test('an API outage never blames the shopper', async ({ page, seededCart, checkout }) => {
    await page.route('**/api/coupons/apply', (route) =>
      route.fulfill({ status: 503, json: { title: 'Service Unavailable', status: 503 } }),
    );
    await checkout.goto();
    await expect(page.getByText(seededCart.productName)).toBeVisible();

    await checkout.applyCoupon('E2E-15-OFF');

    await expect(checkout.couponStatus()).toContainText("couldn't check coupons");
  });

  test('works with the keyboard alone', async ({ page, seededCart, checkout }) => {
    await checkout.goto();
    await expect(page.getByText(seededCart.productName)).toBeVisible();

    await checkout.couponInput().focus();
    await page.keyboard.type('E2E-15-OFF');
    await page.keyboard.press('Enter');

    await expect(checkout.couponStatus()).toHaveText('Coupon applied: 15% off.');
  });
});
```

`E2E-15-OFF` and `E2E-EXPIRED` are created in staging by a seed script that runs on every staging deploy, so the tests never depend on marketing's real coupons.

**e2e/quality-gates.spec.ts**

```ts
import { expect, test } from './fixtures';

const keyPages = [
  { name: 'home', path: '/en/' },
  { name: 'product', path: '/en/p/qc-hp-700' },
  { name: 'cart', path: '/en/cart' },
];

for (const { name, path } of keyPages) {
  test(`${name} has no WCAG A or AA violations`, { tag: '@a11y' }, async ({ page, makeAxeBuilder }) => {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();

    const results = await makeAxeBuilder().analyze();

    expect(results.violations).toEqual([]);
  });
}

test('design-system buttons look right in both themes', { tag: '@visual' }, async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) {
    // A gallery route that exists only in non-production builds.
    await page.goto(`/en/dev/gallery/button?theme=${theme}`);
    await expect(page.getByTestId('gallery')).toHaveScreenshot(`buttons-${theme}.png`, {
      mask: [page.getByTestId('live-clock')],
    });
  }
});
```

Run visual tests inside Playwright's official Docker image, matched to your Playwright version, so baselines render the same on every machine; update baselines deliberately with `--update-snapshots` and review the image diff in the pull request.

### 14. The CI pipeline

**.github/workflows/storefront-ci.yml**

```yaml
name: storefront-ci

on:
  pull_request:
  schedule:
    - cron: '0 2 * * *' # nightly: full suite plus the quarantine lane

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      # The generated contract types must match the committed ones.
      - run: npm run api:types && git diff --exit-code src/app/api/schema.d.ts
      - run: npx ng lint
      - run: npx ng test --watch=false --coverage
      - run: npx ng build --configuration production
      - uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist
          retention-days: 3

  e2e:
    needs: verify
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    env:
      CI: 'true'
      QC_API_ORIGIN: ${{ vars.STAGING_API_ORIGIN }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          name: dist
          path: dist
      - run: npx playwright install --with-deps chromium webkit
      - run: npx playwright test --project=chromium --project=mobile-safari --shard=${{ matrix.shard }}/4
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: blob-report-${{ matrix.shard }}
          path: blob-report
          retention-days: 7

  e2e-report:
    needs: e2e
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          path: all-blob-reports
          pattern: blob-report-*
          merge-multiple: true
      - run: npx playwright merge-reports --reporter html ./all-blob-reports
      - uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report
          retention-days: 14

  quarantine:
    if: github.event_name == 'schedule'
    needs: verify
    runs-on: ubuntu-latest
    continue-on-error: true # visible, never blocking
    env:
      CI: 'true'
      QC_API_ORIGIN: ${{ vars.STAGING_API_ORIGIN }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          name: dist
          path: dist
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --project=quarantine
```

On the API side, Vivek's pipeline adds one step before deploying: compare the new OpenAPI document with production's using `oasdiff` and fail on breaking changes (check the oasdiff docs for the exact command and flags in your version). [Chapter 16](#ng-azure-deploy) swaps the local SSR server for per-PR preview environments, at which point `E2E_BASE_URL` points at the preview URL instead.

### Production guardrails

- [ ] Request and response types are generated from the API's OpenAPI document; hand-written API types are banned.
- [ ] The API pipeline fails on breaking contract changes before deploy.
- [ ] Components are tested through the DOM by role and name, with real child components and real services; only HTTP is faked.
- [ ] No mocks of our own services in component tests; fakes are allowed one level up, typed from the contract.
- [ ] Every HTTP-calling service has tests for success, the expected business error (422) and unexpected errors (400, 5xx, network).
- [ ] `HttpTestingController.verify()` runs after every HTTP test.
- [ ] Tests act, then `await fixture.whenStable()`; no `fakeAsync` in zoneless code; timers use Vitest fake timers.
- [ ] Effects are tested by their side effects after `TestBed.tick()`; resources by `status()` and `hasValue()`.
- [ ] Guards and interceptors have a direct test in `TestBed.runInInjectionContext` and one through the real router or `HttpClient`.
- [ ] Every shared design-system component ships a harness.
- [ ] E2E tests use role locators, web-first assertions, isolated contexts and API-seeded data; `waitForTimeout` is banned by lint.
- [ ] One retry in CI; traces on first retry; flaky tests are fixed or quarantined within a day and deleted after 7 days.
- [ ] `test.skip` and `test.only` can't be merged (`forbidOnly` plus a lint rule).
- [ ] A coupon, cart and payment smoke suite runs on every pull request, sharded, in under 15 minutes.
- [ ] axe checks gate key pages; visual baselines are rendered in one pinned Docker image.
- [ ] Coverage is a floor (about 70 to 80%) plus changed-lines coverage, never a target to game.

## War stories

> **Production war story:** *The mock that agreed with everyone.* The coupon incident in one sentence: a unit test mocked `HttpClient`, asserted that `post` was called with `{ couponCode }`, and was updated in the same commit as the bug. **Lesson:** tests that restate the implementation can't catch a wrong implementation. Move the source of truth outside your head: generated contract types, a fake server that validates like the real one, and a smoke test against the real API.

> **Production war story:** *Retry roulette.* A pattern seen in many teams: an E2E suite with three retries and a 9% flake rate. Because a test passing on its third attempt shows as green, a real race condition in the payment step hid inside the "flaky" noise for weeks, failing about one real checkout in fifty. **Lesson:** retries are a smoke detector, not a fire extinguisher. Keep one retry, surface every flaky result, and treat "flaky" as "a bug we haven't found yet", which may be in the app, not the test.

> **Production war story:** *The 900 sleeps.* QuickCart's old suite slept for three seconds before almost every assertion "to be safe". On a fast day that wasted 45 minutes; on a slow staging day three seconds wasn't enough, so tests failed anyway. Replacing sleeps with web-first assertions (`await expect(locator).toHaveText(...)`, which retries until the condition holds) made the suite both faster and more reliable at the same time. **Lesson:** never wait for time; wait for a condition.

## Interview corner

**Q: Testing pyramid or testing trophy? What goes where in an Angular app?**
The trophy fits modern frontends: static analysis (strict types, strict templates, lint, generated API types) at the base; unit tests for pure logic such as pipes and validators; most effort in integration tests that render real components with real services and fake only HTTP; a few Playwright journeys for revenue-critical paths. The deciding question is where the boundary you don't own is. More in [Tier 2](#ng-interview-tier2).

**Q: Why do `fakeAsync` tests break when an app goes zoneless, and what replaces them?**
`fakeAsync`, `tick` and `waitForAsync` are built on Zone.js. TestBed is zoneless by default now, so act through the real triggers (user events, `setInput`, signal changes), then `await fixture.whenStable()`; for timers use Vitest's fake timers with `advanceTimersByTimeAsync`. See [Tier 1](#ng-interview-tier1).

**Q: How do you test a service that uses `HttpClient`?**
Provide `provideHttpClient()` then `provideHttpClientTesting()`, inject `HttpTestingController`, call the service, `expectOne` the request, assert method, URL and body, `flush` success or an error with a status, assert the mapped result, and `verify()` in `afterEach`. Interceptors run for real with `withInterceptors`. Never mock `HttpClient` itself.

**Q: How do you test a functional guard?**
Call it inside `TestBed.runInInjectionContext()` with a route and segments, and assert `true` or the `RedirectCommand` or `UrlTree` it returns. Then add one integration test with `provideRouter` and `RouterTestingHarness` to prove the wiring: the protected component never renders for the wrong user. More in [Tier 3](#ng-interview-tier3).

**Q: Your E2E suite takes 70 minutes and fails 9% of the time. What do you do?**
Measure flakiness per test; delete sleeps in favour of web-first assertions; use role locators; isolate each test with its own context and API-seeded data; push edge cases down to integration tests; run `fullyParallel` and shard; use one retry with traces on first retry; quarantine flaky tests with an owner and a deadline; and run a small smoke suite on every PR. Walk through it live in the [practical bank](#ng-interview-practical).

## Check your understanding

1. Why couldn't the mocked `coupon-api.spec.ts` catch the `couponCode` rename?

<details><summary>Answer</summary>

It was updated in the same commit, from the same belief, so it asserted the bug. A test that restates the implementation can't catch a wrong implementation.

</details>

2. Your component calls a third-party SDK that uses `fetch()` directly. Which network fake do you reach for?

<details><summary>Answer</summary>

Not `HttpTestingController`, which only sees `HttpClient`. Use MSW, or wrap the SDK in a service you can fake one level up.

</details>

3. Which `CouponResult` should a 400 from the coupon API produce, and why?

<details><summary>Answer</summary>

`unavailable`. A 400 means our request was wrong, so the shopper must never be told her coupon is invalid. Only a 422 is "rejected".

</details>

4. The E2E suite fails 3% of runs with one retry enabled. Raise retries to three, or quarantine?

<details><summary>Answer</summary>

Neither blindly. Find which tests are flaky from the report, file issues with traces, fix or quarantine those tests within a day, and keep one retry so flakes stay visible.

</details>

5. Coverage is 84%. Is the coupon module well tested?

<details><summary>Answer</summary>

You can't tell. Coverage shows which lines ran, not what was checked. Look for tests of the 200, 422, 400 and network paths, or run mutation testing.

</details>

## Key takeaways

1. **A green suite isn't the goal; confidence is.** Ask of every test: would it fail for a real bug a user would hit?
2. **Tests that restate the implementation with mocks can't catch a wrong implementation.** Assert what users see and what goes over the network.
3. **Use the testing trophy**: static analysis, some unit tests, mostly integration tests, a few E2E journeys.
4. **Vitest is the default runner** through `@angular/build:unit-test` with jsdom. Karma is still supported; migration is mostly mechanical.
5. **TestBed is zoneless by default**: act, then `await fixture.whenStable()`. `fakeAsync` needs Zone.js.
6. **Query by role** with Angular Testing Library, drive with user-event, and give shared components **harnesses**.
7. **Fake only the boundary you don't own**: `HttpTestingController` or MSW for HTTP, fakes for collaborators one level up.
8. **Signals, effects and resources have simple recipes**: read computeds directly, `TestBed.tick()` for effects and resources, `ApplicationRef.whenStable()` for resource values.
9. **Contract tests turn API drift into compile errors**: generated types, a breaking-change check and contract-shaped fakes.
10. **Fast, stable E2E is a design choice**: role locators, auto-waiting, isolation, API seeding, sharding, one retry, traces and a strict quarantine policy.
11. **Coverage is a floor, not a target.**

Next: QuickCart now has nine frontend teams in one repo, 28-minute builds and merge conflicts in `app.routes.ts`. On to [Chapter 15: Monorepos, micro-frontends and many teams](#ng-micro-frontends).

## Sources

- angular.dev: [Testing guide](https://angular.dev/guide/testing), including the pages on component testing, services, pipes, component harnesses, the unit-test builder and migrating from Karma to Vitest
- angular.dev: [Testing HTTP requests](https://angular.dev/guide/http/testing) and the `httpResource` guide
- angular.dev: Zoneless guide (testing section) and the Router testing guide for `RouterTestingHarness` (start from [angular.dev](https://angular.dev))
- Angular CDK documentation: Component harnesses ([material.angular.dev](https://material.angular.dev))
- Vitest documentation ([vitest.dev](https://vitest.dev)): mocking, fake timers and browser mode
- Testing Library: Angular Testing Library, queries by role and user-event ([testing-library.com](https://testing-library.com/docs/))
- NgRx documentation: SignalStore and its testing guide ([ngrx.io](https://ngrx.io))
- Playwright docs: [Best practices](https://playwright.dev/docs/best-practices), [Fixtures](https://playwright.dev/docs/test-fixtures), [Network](https://playwright.dev/docs/network), [Trace viewer](https://playwright.dev/docs/trace-viewer), [Retries](https://playwright.dev/docs/test-retries), [Sharding](https://playwright.dev/docs/test-sharding), [Visual comparisons](https://playwright.dev/docs/test-snapshots) and [Accessibility testing](https://playwright.dev/docs/accessibility-testing)
- Mock Service Worker documentation ([mswjs.io](https://mswjs.io))
- Microsoft Learn: OpenAPI support in ASP.NET Core ([learn.microsoft.com/aspnet/core](https://learn.microsoft.com/aspnet/core/))
- openapi-typescript ([github.com/openapi-ts/openapi-typescript](https://github.com/openapi-ts/openapi-typescript))
- oasdiff ([github.com/oasdiff/oasdiff](https://github.com/oasdiff/oasdiff))
- Pact documentation ([docs.pact.io](https://docs.pact.io))
- Deque: [axe-core](https://github.com/dequelabs/axe-core)
- Kent C. Dodds: "The Testing Trophy and Testing Classifications" ([kentcdodds.com](https://kentcdodds.com))
- Martin Fowler: [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html), [Mocks Aren't Stubs](https://martinfowler.com/articles/mocksArentStubs.html) and [Eradicating Non-Determinism in Tests](https://martinfowler.com/articles/nonDeterminism.html)
