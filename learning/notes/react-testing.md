---
title: Chapter 14 · Testing strategy
track: React
date: 2026-12-01
summary: A release breaks mobile checkout while 1,912 tests pass, so Kriti rebuilds PulseStream's testing around the trophy, with Vitest, React Testing Library, user-event and MSW for integration tests, Playwright for flake-free end-to-end runs, and accessibility, visual and contract checks in CI.
---

## In short

A test suite exists to fail **when the product breaks, and only then**. PulseStream's 1,912 tests stayed green while mobile checkout was dead, yet went red whenever someone renamed a `div`. This chapter rebuilds testing around the **testing trophy**: static checks, some unit tests, many **integration tests** that render real trees, click like a user and mock only the network (Vitest, React Testing Library, user-event, MSW), and a few **Playwright** journeys that never flake, plus accessibility, visual and contract checks in CI.

## The crisis

**Year 3, eleven weeks after the global launch. A Thursday.**

**18:40.** The evening release goes out. CI is green:

```text
Vitest      1,912 passed   0 failed   coverage 84%
Playwright    141 passed   9 flaky    3 skipped
```

**21:00.** Anushka Rathore's Winter Capsule Drop opens. Kunal, on his phone in Pune, picks a hoodie, fills in his address and taps **"Pay ₹2,598"**. Nothing happens. He taps it six more times. No spinner, no error, no vibration: the sticky sheet just sits there with the price glowing, as if it hadn't heard him.

**21:04.** Support tickets: *"Pay button does nothing."* All from phones.

**21:12.** Nikhil Bose (SRE lead) is paged: mobile-web orders per checkout visit have fallen from 3.1% to 0.2%. Desktop is normal.

**21:26.** Dhruv Sinha (platform engineer) rolls back the release. By 21:31, mobile orders recover. Since 18:40, about 38,000 mobile checkout attempts had failed, most of them in the first half hour of the biggest Drop of the quarter.

**Friday, 10:00. The post-mortem.** Tejas Iyengar (Web Platform lead) puts two trees on the screen.

Mihir Agarwal's redesign moved the order summary and the Pay button into a sticky **bottom sheet** on phones. The sheet is rendered with `createPortal` into `document.body` ([Chapter 4](#react-refs)). In the **React** tree, the button still sits inside `CheckoutForm`. In the **DOM** tree, it's no longer inside the `form` element. A `type="submit"` button with no form around it, and no `form` attribute, submits nothing.

> **Tejas:** "React events bubble through portals the way the React tree says. Native form submission follows the DOM. The button looked fine and did nothing."

Then the harder question: why didn't 1,912 tests notice?

- The checkout test called `fireEvent.submit(container.querySelector("form"))`. It submitted the form **directly**, without touching the button.
- The bottom sheet was mocked away with `vi.mock("./order-summary-sheet", () => ({ OrderSummarySheet: () => null }))`.
- The payment hook was mocked too. The test asserted it was "called with the right props".
- 1,140 of the 1,912 tests were **snapshots**. The redesign changed a 600-line snapshot, and the diff was approved with `vitest -u`.
- The Playwright checkout spec had been `test.skip`-ped seven weeks earlier: *"flaky, fix later"*. And the E2E suite ran on desktop Chrome only.

> **Mihir:** "I approved that snapshot. It was 600 lines. I didn't read it."
>
> **You:** "Nobody reads 600-line snapshots. That's the snapshot's fault, not yours."
>
> **Ira Deshpande (CTO):** "We have 1,912 tests, and not one of them is a customer."

Kriti Bansal (QA and test automation engineer) started on Monday. She spent her first week reading the suite.

> **Kriti:** "These tests don't fail when checkout breaks. They fail when you rename a class. I'd rather have 400 tests that behave like Kunal than 1,900 that inspect the wiring."

The decision: Kriti owns the testing strategy and the E2E platform. Tejas's team owns the shared test helpers. Every bug fix starts with a failing test that a user could describe in one sentence.

> **Aha!** A test that can't fail when the user is hurt is worse than no test: it costs time **and** gives false confidence.

## How it works in plain English

### 1. What a test is for: confidence per minute

A test is a bet. You pay to write it, run it and maintain it. It pays out when it **fails for a real reason**.

Your component has two users: the **end user** (Kunal, clicking and reading) and the **developer user** (the code that renders it and passes props). **Implementation details** are everything neither of them can observe: internal state, which child got which props, how many times a hook ran, class names and DOM structure.

Tests coupled to implementation details fail in both directions:

| Failure | What happens | Checkout example |
|---|---|---|
| **False negative** (breaks on a refactor) | Red build, nothing is wrong | Renaming `isSubmitting` to `isPending` broke 40 tests |
| **False positive** (passes when broken) | Green build, users are hurt | `fireEvent.submit` passed while Pay was dead |

Testing Library's guiding principle, paraphrased: the more your tests resemble how the software is used, the more confidence they give.

**The everyday analogy:** a smoke alarm that shrieks whenever you make toast but stays silent during a real fire. You'd rip it off the ceiling, and you'd be right to. PulseStream's suite was that alarm: red for renamed `div`s, green while checkout burned.

> **Boundary check:** "test behaviour, not implementation" applies at the boundary of what you're testing. For a pure pricing function, the return value **is** the behaviour; for a reusable hook, its API is the behaviour its developer users see. It never means "only test through the UI".

### 2. The testing trophy

Kent C. Dodds' **testing trophy** shapes a suite by return on investment, not by a fixed pyramid:

**In plain English:** different tests buy different confidence at different prices. The trophy says: catch typos for free with the compiler, test logic cheaply, spend most of your effort on tests that wire real pieces together, and keep a small set of slow full-journey tests.

**The everyday analogy:** checking a car. You inspect the bolts (static), bench-test the engine (unit), start the assembled car in the garage (integration) and take it for one drive round the block (end-to-end). Only drive-testing would take all week; only checking bolts would miss that nobody connected the fuel line.

```mermaid
flowchart TB
  E2E["End-to-end<br/>Playwright: real browser, real server<br/>few, slow, highest fidelity"]
  INT["Integration<br/>Testing Library, user-event, MSW<br/>the biggest layer"]
  UNIT["Unit<br/>pure functions, reducers, schemas, stores"]
  ST["Static<br/>TypeScript, ESLint, react-hooks rules"]
  E2E --- INT --- UNIT --- ST
```

| Layer | Catches | Speed | PulseStream after the rebuild |
|---|---|---|---|
| Static | Typos, wrong props, Rules of Hooks, missing labels | Instant | Everything, on every save |
| Unit | Logic bugs in pricing, validation, reducers | Milliseconds | \~400 tests |
| Integration | Wiring between components, state, network and accessibility | Tens of ms | \~650 tests |
| End-to-end | Routing, real browsers, real server, layouts, deploy config | Seconds | \~40 critical journeys |

Integration tests give the most confidence per minute: they render the real tree (real children, real Query client, real form library) and replace only the **network**. Guillermo Rauch's line sums it up: "Write tests. Not too many. Mostly integration."

> **Boundary check:** the trophy is a heuristic for **apps**. A design-system package of pure components leans towards component tests, and a pricing library towards unit tests. The Angular track draws the same shape from the other side in [Angular · Ch 14 · The pyramid and the trophy](#ng-testing/h-the-pyramid-and-the-trophy).

**Edge cases and exceptions:**

- **Integration tests can grow into mini end-to-end tests** that render the whole app for one assertion. Keep each one to a feature's tree; slow integration tests get skipped like slow E2E tests.
- **Coverage counts lines, not layers.** 84% coverage came almost entirely from snapshots, which executed every line of checkout without asserting a single behaviour.

### 3. How Vitest runs React tests

**In plain English:** Vitest runs your test files, using the same build settings as your app, and gives React a fake browser to render into.

**The everyday analogy:** a dress rehearsal on a stage with no lighting rig. The actors, lines and cues are real, but nobody can tell you whether the spotlight hits the right spot. jsdom is that stage: real DOM and events, no layout.

**Vitest** is a test runner built on Vite: it reuses your Vite transforms, aliases and plugins, has a Jest-compatible API (`describe`, `it`, `expect`, `vi`) and runs test files in parallel workers. Vitest 5 is current; check its migration guide when upgrading.

React components need a DOM, so each test file runs in an **environment**:

| Environment | What it is | Use for |
|---|---|---|
| `node` | No DOM | Pure logic, Server Actions, schemas |
| `jsdom` | A JavaScript DOM implementation; the most complete | Most component tests |
| `happy-dom` | A faster, lighter DOM | Large suites, if your components work with it |
| Browser Mode | Runs tests in a real browser through a provider such as Playwright | Layout, real events, CSS; check the Vitest docs for its current status |

jsdom has **no layout engine**: `getBoundingClientRect` returns zeros, and there's no `matchMedia`, `IntersectionObserver`, `ResizeObserver` or `scrollIntoView`. The setup file stubs what your components touch, and the stub for `matchMedia` must be good enough to test **phone layouts**. That's exactly the gap the checkout bug fell into. Anything that truly depends on layout belongs in Browser Mode or Playwright.

> **Boundary check:** jsdom passing means "the DOM logic works", not "the page works". No CSS layout, no real scrolling, no media queries beyond your stub, and no fonts.

**Edge cases and exceptions:**

- **CSS classes don't hide things in jsdom.** Vitest doesn't process CSS files by default (check its `css` option), so `toBeVisible()` can't see a class that hides an element. Assert on `hidden`, `aria-hidden` or what's rendered instead.
- **A stub that always answers `false`** for `matchMedia` silently pins every test to one layout. That's how a phone-only bug lived in a desktop-only suite.

### 4. React Testing Library: query like a user

React Testing Library (RTL) renders a component into the DOM and gives you queries that find elements **the way people do**. Use them in this order:

**The everyday analogy:** finding a guest at a wedding by the name on their badge, not by "third chair from the pillar". Move the chairs and the badge still works; move the chairs and the seat number points at a stranger.

1. `getByRole` with a `name`: `getByRole("button", { name: /pay/i })`. It reads the accessibility tree ([Chapter 13](#react-a11y-design-system)), so if it can't find the button, a screen reader can't either.
2. `getByLabelText` for form fields.
3. `getByPlaceholderText`, `getByText`, `getByDisplayValue`, `getByAltText`.
4. `getByTestId` only when nothing user-visible identifies the element (a canvas chart, say).

| Variant | No match | One match | Many matches | Waits? |
|---|---|---|---|---|
| `getBy…` | Throws | Returns it | Throws | No |
| `queryBy…` | Returns `null` | Returns it | Throws | No |
| `findBy…` | Rejects after timeout | Resolves | Rejects | **Yes**, retries until the timeout (1 s by default) |
| `…AllBy…` | Same rules, returns arrays | | | |

Use `queryBy` only to assert absence. When a query fails, `screen.debug()` prints the DOM and `logRoles(container)` prints every role and name.

> **Try this yourself:** In an existing test, replace one `getByTestId` with `getByRole` and a `name`. If it fails, you've found an accessibility bug, not a test bug.

> **Boundary check:** role queries prove an element is in the accessibility tree with that name. They don't prove it's on screen, in view or not covered by something else; that's layout, which needs a real browser.

**Edge cases and exceptions:**

- **Hidden elements are excluded.** `getByRole` ignores elements hidden from assistive tech, such as a closed sheet. Pass `{ hidden: true }` only when you mean to test hidden content.
- **Two matches throw.** A Drop page with two "Buy" buttons fails `getByRole("button", { name: "Buy" })`. Scope with `within(card)` rather than switching to `getAllBy…()[0]`, which picks whichever comes first.

### 5. user-event vs `fireEvent`

**In plain English:** `fireEvent` pokes one event at an element. user-event acts out what a person does, step by step, including everything the browser does in between.

**The everyday analogy:** testing a car's brakes by tapping the brake light wire with a screwdriver, versus putting a driver in the seat. The light comes on either way; only the driver finds that the pedal is jammed.

`fireEvent.click(button)` dispatches **one** DOM event. A real click is a sequence: pointer down, mouse down, focus, pointer up, mouse up, click, and then the browser's **default action**, such as submitting the button's form.

`@testing-library/user-event` v14 simulates the whole interaction. It respects disabled elements, `pointer-events: none` and focus. It types character by character with keydown, input and keyup, and it triggers default actions the way the DOM implementation does.

```tsx
const user = userEvent.setup(); // once per test, before render
await user.click(screen.getByRole("button", { name: /pay/i })); // real activation
await user.type(screen.getByLabelText("PIN code"), "411004");
await user.keyboard("{ArrowDown}{Enter}");
await user.tab();
```

Every user-event call is `async`; always `await` it. The checkout test that used `fireEvent.submit(form)` skipped the button entirely. `user.click(payButton)` on a portalled button with no form owner submits nothing, and the test goes red. That's the point.

> **Boundary check:** user-event still runs on jsdom. It honours `disabled` and `pointer-events: none`, but it can't know that a cookie banner visually covers the button. Only a real browser (Playwright's actionability checks) can.

**Edge cases and exceptions:**

- **Fake timers hang user-event** unless you pass `advanceTimers` to `userEvent.setup()`, because it waits between keystrokes.
- **`{` and `[` are special** in `user.type` and `user.keyboard`. Typing a coupon like `DROP{25}` needs `{{` to type a literal brace.

### 6. Async UI: `findBy`, `waitFor` and the `act` warning

**The everyday analogy:** photographing a race finish. You don't snap at exactly 10.0 seconds and hope; you wait for the runner to cross the line. `findBy` waits for the line; a fixed sleep snaps at 10.0 seconds.

React applies state updates in batches and commits them later. **`act`** is the test helper that says: "run this, then flush every update and effect before I assert." RTL already wraps `render`, user-event and its async utilities in `act`, so you rarely call it yourself. In React 19, import `act` from `react`; the `react-dom/test-utils` export is deprecated.

The warning *"An update to X inside a test was not wrapped in act(...)"* means **something happened after your test stopped watching**: a fetch resolved or a timer fired. Fix the test, not the warning:

- Await the UI that the async work produces: `await screen.findByRole("heading", { name: "Order confirmed" })`.
- Use `waitFor` when an element already exists but its content will change: `await waitFor(() => expect(status).toHaveTextContent("Drop scheduled"))`.
- Put one assertion inside `waitFor`, never side effects (no clicks inside it).
- For timers: `vi.useFakeTimers()`, then `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, and advance time inside `act` when no RTL helper does it for you.

```mermaid
sequenceDiagram
  participant T as Test
  participant R as React
  participant N as MSW network
  T->>R: user.click Pay
  R->>N: POST order
  T->>R: findByRole heading Order confirmed
  loop every 50 ms until timeout
    R-->>T: not there yet
  end
  N-->>R: 201 Created
  R->>R: commit new UI
  R-->>T: heading found, assertion runs
```

> **Boundary check:** `findBy` gives up after 1 second by default. A slow CI runner can need more, but raising the global timeout hides real slowness; raise it per assertion, with a comment saying why.

**Edge cases and exceptions:**

- **A `waitFor` that passes immediately** (`expect(result).toBeDefined()`) never waits for anything. Assert on the final value you expect.
- **Testing the loading state** needs a response that never arrives: `delay("infinite")` in an MSW override freezes the spinner long enough to assert on it.

### 7. MSW: mock the network, not your code

**Mock Service Worker** (MSW v2) intercepts requests at the network boundary. In the browser it uses a Service Worker; in Node (Vitest) it patches the request APIs. Your component, your `fetch` wrapper, TanStack Query and the URL building all run for real. Only the server is a stunt double.

```mermaid
sequenceDiagram
  participant C as CartBadge
  participant Q as TanStack Query
  participant F as apiFetch
  participant M as MSW interceptor
  participant H as Handler
  C->>Q: useCartQuery
  Q->>F: GET /api/cart
  F->>M: request leaves the app code
  M->>H: match method and URL
  H-->>M: HttpResponse.json cart fixture
  M-->>F: a real Response object
  F-->>Q: parsed data
  Q-->>C: re-render with the cart
```

The working rules:

- **Default handlers** describe the happy path for the whole suite.
- **Per-test overrides** with `server.use(...)` describe errors: a 503, a 422 validation problem, `HttpResponse.error()` for a dropped connection, or `delay("infinite")` to freeze the loading state.
- `server.resetHandlers()` after each test removes overrides.
- `onUnhandledRequest: "error"` makes an unexpected request fail the test loudly instead of hitting a real server.
- The same handlers power Storybook and local development without a backend.

The risk is **drift**: the real API changes and the handlers don't. Section 12 deals with that.

**A real-life worked example.** Kriti's cart-outage test overrides one handler with a 503. The real `useCartQuery` calls the real `apiFetch`, which builds the real URL; MSW answers 503; `apiFetch` turns it into an `ApiError` with `kind: "http"`; TanStack Query (retries off) moves to `isError`. Five layers ran for real, and only the server was fake.

> **Boundary check:** MSW proves your app handles the responses **you wrote**. It proves nothing about what the real API returns, and it only sees requests made in the test's own process.

**Edge cases and exceptions:**

- **Relative URLs in Node.** `fetch("/api/cart")` has no origin in Node, so it throws before MSW sees it. That's why `apiFetch` builds absolute URLs and handlers match `*/api/cart`.
- **The newest handler wins.** `server.use()` prepends, so an override beats the default; `{ once: true }` lets a handler answer once, for "fails, then succeeds on retry" tests.

### 8. Testing with providers: queries, stores, routers, forms and hooks

**In plain English:** most components need something around them (a data cache, a store, a router) to work. Tests give each one a fresh, real version of those surroundings instead of faking the component's insides.

**The everyday analogy:** testing a lamp needs a socket. Wire in a fresh socket for each lamp; don't share one that a previous lamp left switched on.

**TanStack Query.** Create a **fresh `QueryClient` per test**. A shared client leaks cached data from one test into the next. Turn **retries off**: by default a failed query retries three times with increasing delays, so an error test would take seconds or time out.

**Zustand.** A store is a module-level singleton, so state leaks between tests unless you reset it: `useLiveStore.setState(useLiveStore.getInitialState(), true)` in `beforeEach`. Test the store's actions directly with `getState()`, and test components that read it by rendering them for real. (The Zustand docs also show a mock that resets every store automatically.)

**Redux Toolkit.** Build a **real store** per test with a `setupStore(preloadedState)` helper and a `renderWithProviders` wrapper, as the Redux docs recommend. Test reducers and selectors as plain functions. Never mock `useSelector`.

**Routers.** Render the route tree in a **memory router** with initial entries, such as `createMemoryRouter(routes, { initialEntries: ["/drops/42?tab=stats"] })` with `RouterProvider`, and assert what the user sees after navigating (shape only; check the React Router v8 docs, which also describe a test-stub helper). TanStack Router offers a memory history for the same job.

**Forms** (React Hook Form + Zod, [Chapter 10](#react-forms)). Type into fields, submit, and assert **accessible** errors: `toBeInvalid()` checks `aria-invalid`, `toHaveAccessibleDescription()` checks the linked message, `toHaveFocus()` checks focus moved to the first error. Test the shared Zod schema separately as fast unit tests; the server uses the same schema.

**Custom hooks.** `renderHook` from `@testing-library/react` renders a hook inside a tiny component. Use it for reusable, library-like hooks ([Chapter 6](#react-custom-hooks)); test one-off hooks through the component that uses them.

> **Boundary check:** a test wrapper should mirror the app's real providers. If production wraps everything in an `IntlProvider` with Hindi messages and the test wrapper doesn't, translations and number formats go untested.

**Edge cases and exceptions:**

- **Persisted stores rehydrate.** Zustand's `persist` reads `localStorage` on creation, so yesterday's test can seed today's. The live-store test clears storage before resetting state.
- **A memory router doesn't touch `window.location`.** Assert on what renders, not on the browser's URL bar.

### 9. Server Components and Server Actions

**In plain English:** server-side React code can't easily run inside a component test, so you move logic into plain functions, test Server Actions as ordinary async functions, and let Playwright prove the whole flow.

Async Server Components are hard to unit-test: at the time of writing, the Next.js docs say Vitest doesn't support them and recommend end-to-end tests instead (check the Next.js testing guide for your version). PulseStream's strategy:

1. **Keep logic out of components.** Pricing, validation and permission checks are plain functions with unit tests.
2. **Test Server Actions as functions.** A `"use server"` module is just a module in Vitest, so you can call `placeOrder(prevState, formData)` directly. Mock what only exists inside a Next.js request (the session, `server-only`, `next/cache`), and assert the returned state and the calls made to the API client.
3. **Test the Client Components** that receive an action as a prop with a fake action.
4. **Cover the whole flow with Playwright** against a production build (`next build && next start`) or a preview deployment.

**The everyday analogy:** a restaurant kitchen you can't bring into the dining room. You taste each sauce on its own (unit), test the waiter with a pretend kitchen (fake action), and once a night you eat a real meal (end-to-end).

> **Boundary check:** calling an action directly skips everything Next.js does around it: the action ID, serialisation, the CSRF origin check and the request context. Those are covered only by Playwright against a real build.

**Edge cases and exceptions:**

- **`redirect()` and `notFound()` work by throwing** a special error. A test expects the promise to reject; don't swallow it in a `try/catch` inside the action.
- **`cookies()` and `headers()` outside a request** throw in a plain Node test. Mock the session module that wraps them, as `actions.test.ts` does.

### 10. Playwright: end-to-end tests that don't flake

**In plain English:** Playwright opens real browsers, loads the real app and clicks through it like a person, checking what appears.

**The everyday analogy:** a mystery shopper. They walk in the front door, buy something and report back. Slow and expensive, so you send one for the journeys that pay the bills, not to test every shelf.

Playwright drives the Chromium, Firefox and WebKit engines. Each test gets a fresh **browser context**, an isolated profile like an incognito window, so cookies and storage never leak between tests.

What makes it reliable:

- **Auto-waiting.** Before clicking, Playwright waits until the element is attached, visible, stable (not animating), enabled and able to receive events.
- **Web-first assertions.** `await expect(locator).toBeVisible()` retries until it passes or times out. Never `waitForTimeout(3000)`.
- **Role locators.** `page.getByRole("button", { name: /^Pay/ })` is the same query style as RTL.
- **Fixtures.** `test.extend` builds reusable setup, such as a signed-in account per worker or a page object, with automatic teardown.
- **Network routing.** `page.route` stubs or blocks **browser** requests (analytics, the ClipKit video CDN). It can't see requests that the Next.js server makes to PayFlex; for those, point the server at PayFlex's sandbox or a mock server.
- **Storage state.** Sign in once, save cookies and local storage to a file, and start each test already signed in.
- **Trace viewer.** With `trace: "on-first-retry"`, a failed retry records a trace: every action, DOM snapshot, network call and console line. Open it with `npx playwright show-trace`.
- **Sharding and retries.** `--shard=2/4` splits the suite across machines, and blob reports merge into one HTML report. Retries in CI absorb rare infrastructure blips, and a test that passes only on retry is reported as **flaky**, not green.

> **Boundary check:** an E2E pass proves one path works, in one environment, today. It doesn't cover permutations (that's the integration layer's job), and auto-waiting waits for an element, not for the **right data** in it.

**Edge cases and exceptions:**

- **Strict locators.** If `getByRole("button", { name: /^Pay/ })` matches two buttons (the sheet and a hidden desktop copy), Playwright fails with a strict-mode violation instead of guessing. Good: fix the page or scope the locator.
- **Cookie banners and overlays** make clicks wait until timeout, because the button isn't receiving events. Seed consent in the storage state rather than clicking the banner in every test.
- **Cached sign-ins expire.** The fixture reuses `.auth` files across local runs; when sessions expire, sign-in failures look like flakes. Delete the files or give them a short life.

### 11. A flaky-test policy

A **flaky test** passes and fails on the same code. Its usual causes:

**The everyday analogy:** a fire alarm that goes off at random. After the third false alarm, people stop leaving the building. Flaky tests train a team to ignore red, which is exactly how a real checkout failure got `test.skip`.

**A real-life worked example.** Before the rebuild, 9 Playwright tests were flaky. Suppose each fails 5% of runs on good code (illustrative). Without retries, a whole run is green only 0.95^9, about **63%** of the time: more than one run in three goes red for nothing. With retries that silently report "pass", real failures hide in the same noise.

| Cause | Example | Fix |
|---|---|---|
| Timing | `waitForTimeout(3000)` | Web-first assertions |
| Shared data | All workers use one account's cart | One account per worker, data seeded per test |
| Order dependence | Test B needs test A's leftovers | Every test creates what it needs |
| Animations | Clicking a sliding sheet | Auto-waiting; reduced motion in test runs |
| Third parties | The video CDN is slow | `page.route` to block or stub it |
| Environment | Fonts, time zones, locales | Pin `locale` and `timezoneId` in config |

Kriti's policy:

1. A test that passes only on retry is **flaky**. CI reports it on the pull request.
2. A flaky test gets the `@quarantine` tag, an owner and a ticket. Quarantined tests still run nightly but don't block merges.
3. Fix it within **14 days**, or delete it and write a better one.
4. **Tests tagged `@critical` can never be quarantined**: checkout, sign-in and buying in a Drop. A flaky critical test is a release blocker until it's fixed.

The same policy as a lifecycle every test can go through:

```mermaid
stateDiagram-v2
  state "Flaky, reported on the PR" as Flaky
  state "Quarantined, runs nightly, never blocks merges" as Quarantined
  state "Release blocker" as Blocker
  [*] --> Passing
  Passing --> Flaky: passes only on retry
  Flaky --> Quarantined: tagged quarantine, with an owner and a ticket
  Flaky --> Blocker: the test is tagged critical
  Quarantined --> Passing: fixed within 14 days
  Quarantined --> Deleted: still flaky after 14 days, a better test replaces it
  Blocker --> Passing: fixed before the release ships
  Deleted --> [*]
```

Rule 4 alone would have saved the Winter Capsule Drop.

> **Boundary check:** quarantine is a waiting room, not a bin. A quarantined test still runs nightly, still has an owner, and leaves after 14 days one way or the other. And a retry that "fixes" a test can hide a real race, like the countdown bug in the war stories.

**Edge cases and exceptions:**

- **A flaky test that's actually right.** Some flakes are real bugs that only show under load or timing. Read the trace before blaming the test.

### 12. Accessibility, visual and contract tests

**In plain English:** three cheap checks for things behaviour tests miss: can everyone use it (accessibility), does it still look right (visual), and do the front end and the API still agree on the data's shape (contract).

**The everyday analogy:** a contract test is a plug standard. Sid's team makes the socket and PulseStream Web makes the plug; both are tested against the same written shape, so they fit before anyone tries them in the wall.

**Accessibility.** Component tests use role queries and axe-core (Chapter 13). Playwright runs `@axe-core/playwright` on the top pages in each locale, plus keyboard journeys: the size picker with arrow keys, and focus returning when a dialog closes.

**Visual regression.** `await expect(page).toHaveScreenshot()` compares pixels with a stored baseline. Rendering differs by operating system and fonts, so baselines are generated and compared inside the same container image in CI. Mask dynamic parts such as countdown timers and viewer counts, and disable animations. Storybook-based services do the same per component; check their docs.

**Contract testing with the .NET API.** MSW handlers are only as honest as their fixtures. When Sid's team renamed `totalMinor` to `amountMinor`, every web test stayed green and staging broke. The options:

- **Consumer-driven contracts** with Pact: the web tests record the requests and responses they rely on, and the ASP.NET Core build verifies the API still honours them (check the Pact docs for the .NET verifier).
- **Schema-first:** ASP.NET Core publishes an OpenAPI document; the web build generates TypeScript types or Zod schemas from it; MSW fixtures are typed with `satisfies` against those types, so a renamed field fails `tsc`. A small `@smoke` Playwright set also runs against staging.

PulseStream chose schema-first: it reuses tooling both teams already have. As a pipeline, it moves the `totalMinor` rename from a broken staging to a failed build:

```mermaid
flowchart LR
  api["ASP.NET Core API<br/>Sid's team"] --> oas["OpenAPI document"]
  oas --> gen["Web build generates<br/>TypeScript types or Zod schemas"]
  gen --> fx["MSW fixtures<br/>typed with satisfies"]
  fx --> tsc{"tsc passes?"}
  tsc -->|"a field was renamed"| red["Build fails before merge"]
  tsc -->|"types match"| ok["Integration tests run<br/>on honest fixtures"]
  smoke["Small smoke set<br/>in Playwright"] -.->|"runs against staging"| api
```

> **Boundary check:** each check catches one kind of bug. Automated accessibility rules find only part of what WCAG covers, so keyboard and screen-reader passes still need a human ([Chapter 13 · Testing accessibility](#react-a11y-design-system/h-13-testing-accessibility)). Types catch a renamed field, not a changed meaning.

**Edge cases and exceptions:**

- **Same shape, different meaning.** If the API kept `amountMinor` but switched it from paise to rupees, every type would still match and every price would be 100 times too small. Pin a few real example payloads from the API's own tests, not only types.
- **Visual baselines per platform.** A baseline captured on a Mac differs from Linux CI in font rendering; generate and compare only inside the same container image.

### 13. Why snapshot tests mostly hurt

**The everyday analogy:** checking a contract by holding the photocopy against the original to the light. You'll spot any change, but not whether a clause makes sense, and after the hundredth harmless change you stop looking.

A snapshot test serialises output and fails on **any** change. That sounds safe; in practice:

- It checks **markup**, not behaviour. A dead button snapshots perfectly.
- Big diffs get approved with `-u` without being read.
- Every harmless refactor fails it, which teaches the team to ignore red.

Keep snapshots small, inline and about **data**: a serialised error, a generated URL, a formatted price table. Use `toMatchInlineSnapshot()` so the expected value sits in the test where reviewers read it. PulseStream deleted 1,100 snapshot tests and rewrote the useful 40 as assertions.

**Mutation testing** checks the tests themselves. A tool such as StrykerJS makes small changes to your code (flips `<` to `<=`, deletes a line) and reruns the tests. If they still pass, that "mutant survived", and your assertions are too weak. It's slow, so PulseStream runs it nightly on pricing and checkout logic only; check the StrykerJS docs for its Vitest support.

**A real-life worked example** (illustrative): free delivery starts at ₹999. StrykerJS changes `subtotal >= FREE_DELIVERY_FROM` to `>`. The tests check ₹500 and ₹1,500 baskets, so both still pass and the mutant survives. The report points at the gap: nobody tested exactly ₹999, the boundary where customers notice.

> **Boundary check:** a snapshot is fine when the output **is** the contract and is small enough to read: a generated URL, a serialised error. It's wrong whenever the thing you care about is behaviour.

### 14. The post-mortem: which test would have caught it?

```mermaid
flowchart LR
  subgraph RT["React tree"]
    CF["CheckoutForm"] --> F1["form"]
    CF --> SH["OrderSummarySheet"]
    SH --> B1["Pay button"]
  end
  subgraph DT["DOM tree on a phone"]
    BODY["body"] --> ROOT["div id=root"]
    ROOT --> F2["form"]
    BODY --> PORTAL["sheet portal"]
    PORTAL --> B2["button type=submit<br/>no form owner"]
  end
```

| Layer | What existed | Why it missed | What catches it now |
|---|---|---|---|
| Snapshot | 600-line snapshot | Approved with `-u` | Deleted |
| "Unit" test | `fireEvent.submit(form)`, sheet and hook mocked | Never clicked the button; the sheet never rendered | An integration test clicks Pay by role at **phone and desktop widths** with nothing mocked except the action |
| End-to-end | Checkout spec skipped; desktop only | Flaky from `waitForTimeout` and a shared account | Per-worker accounts, role locators, phone projects; `@critical` can't be skipped |
| Monitoring | An alert 2.5 hours after the release | Quiet-evening phone traffic hid in the all-device average | Per-device checkout alerts and a synthetic checkout every few minutes ([Chapter 16](#react-azure-deploy)) |

The fix itself was one attribute: `form={formId}` on the button, which ties it to the form wherever the portal puts it.

> **Boundary check:** the `form` attribute links by ID inside one document. It works for a portal into `document.body`; it wouldn't for a portal into an iframe, and a duplicated ID would tie the button to the wrong form. `useId` keeps the ID unique.

> **Mini-challenge:** This test passes. Name three ways it can lie.

```tsx
render(<LikeButton postId="42" />);
fireEvent.click(screen.getByTestId("like-btn"));
expect(mockUseLike).toHaveBeenCalledWith("42");
```

<details><summary>Answer</summary>

1. `getByTestId` passes even if the button has no accessible name, so screen-reader users can't find it.
2. `fireEvent.click` skips focus and ignores whether the button is covered by another element or has `pointer-events: none`; `user.click` checks these.
3. Mocking `useLike` means the test checks that a function was called, not that the like happened. The network call, optimistic update, error handling and the heart turning red are all untested.

A better test renders it with MSW, clicks the button by role and name (`"Like"`), and asserts `aria-pressed="true"` plus the request MSW received.

</details>

## Trade-offs and anti-patterns

### Where tests run

| Option | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| jsdom | Fast DOM in Node | Most component and integration tests | Layout, scrolling, real CSS | Mature, complete | No layout; needs stubs |
| happy-dom | Faster DOM | Big suites that pass on it | When it diverges from browsers | Speed | Less complete |
| Vitest Browser Mode | Real browser engine | Layout-dependent components | Before checking its status for your version | Real events and CSS | Slower; newer |
| Playwright | Real app, real browsers | Critical journeys, a11y, visual | Every edge case | Highest fidelity | Slowest; needs environments |

### What to mock

| Approach | Verdict | Why |
|---|---|---|
| MSW at the network boundary | **Default** | Everything above the network runs for real |
| `vi.mock` of a third-party SDK or server-only module | Fine, sparingly | When there's no network seam (`server-only`, the session) |
| Mocking your own hooks or child components | Avoid | You stop testing the wiring, which is where bugs live |
| A real backend in component tests | Avoid | Slow, shared state, flaky; save it for E2E |

> **Mini-challenge:** for a test of PulseBoard's "Schedule Drop" form, which of these would you mock: the `fetch` to `/api/drops`, the `useCreateDrop` hook, the Zod schema, the date-picker child component, `Date.now()`?

<details><summary>Answer</summary>

Mock the **network** (MSW for `/api/drops`) and **time** (fake timers or an injected clock for `Date.now()`, or "tomorrow" breaks after 18:30 UTC). Keep the hook, the schema and the date picker real: the hook's wiring and the picker's keyboard behaviour are exactly what the test exists to check.

</details>

### Tools, old and new

> **Legacy vs modern:** Enzyme's `shallow()` rendering, `wrapper.state()` and `instance()` tested implementation details by design, and Enzyme never got an official adapter for React 18. `react-test-renderer` is deprecated in React 19. `@testing-library/react-hooks` was folded into RTL's `renderHook`. `act` moved from `react-dom/test-utils` to `react`. Create React App's built-in Jest setup went away with CRA itself ([Chapter 17](#react-architecture)); Vitest reuses your Vite config instead.

- **Jest vs Vitest.** Jest still works, but it needs its own transform setup. Vitest shares Vite's, which removes a whole class of "works in the app, fails in tests" problems.
- **Cypress vs Playwright.** Both are good. Playwright's multi-browser support (including WebKit), parallel workers, browser contexts and trace viewer fit PulseStream's needs.
- **Other frameworks.** The Angular track uses `TestBed` and Angular Testing Library; Angular deprecated Karma, and newer CLI versions default to Vitest (check the Angular docs). The trophy applies everywhere.

### Common mistakes

- Test IDs or class names when a role and name exist; `fireEvent` for user interactions.
- Mocking child components or your own hooks, then asserting on the props the mocks received.
- One `QueryClient` shared across tests, or retries left on.
- Side effects inside `waitFor`, or `waitForTimeout` anywhere.
- Large snapshots, and `-u` as a reflex.
- E2E tests that share accounts, run on one viewport, or get skipped "for now".
- Treating coverage as the goal. It shows what never ran, not what's tested well.

> **How to choose:** Ask "what would the user notice?" and test that, at the cheapest layer that can see it. Pure logic gets unit tests. Anything with UI, state and network gets an integration test with RTL, user-event and MSW. Anything that needs a real browser, real routing, a real server or a real layout gets Playwright, for the critical journeys only.

## The production code

The rebuilt setup for PulseStream Web (Next.js 16.4.x, React 19.3). PulseBoard has an identical `src/test` folder with its own handlers.

**apps/web/vitest.config.ts**

```ts
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    clearMocks: true, // reset call history between tests, keep implementations
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      thresholds: { lines: 70, branches: 65 }, // a floor against big drops, not a goal
    },
  },
});
```

**apps/web/src/test/setup.ts**

```ts
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { server } from "./msw/server";
import { setViewportWidth } from "./viewport";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// DOM-only setup, skipped in files that opt into `// @vitest-environment node`.
if (typeof window !== "undefined") {
  beforeEach(() => setViewportWidth(1280));
  afterEach(() => cleanup()); // explicit, because this config doesn't enable Vitest globals

  // jsdom has no layout engine: stub the browser APIs our components touch.
  Element.prototype.scrollIntoView = () => {};
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  globalThis.IntersectionObserver ??= NoopObserver as unknown as typeof IntersectionObserver;
  globalThis.ResizeObserver ??= NoopObserver as unknown as typeof ResizeObserver;
}
```

**apps/web/src/test/viewport.ts**

```ts
/** jsdom has no matchMedia. This stub answers min-width and max-width queries for one width,
 *  so tests can render the phone layout that broke checkout. */
export function setViewportWidth(width: number): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      const min = /min-width:\s*(\d+)px/.exec(query);
      const matches = (!max || width <= Number(max[1])) && (!min || width >= Number(min[1]));
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      };
    },
  });
}
```

**apps/web/src/test/msw/handlers.ts** and **server.ts**

```ts
import { http, HttpResponse } from "msw";
import type { Cart } from "@/features/cart/types";

// `satisfies Cart`: when the API's generated types change, fixtures stop compiling.
export const cartFixture = {
  id: "cart_1",
  lines: [{ sku: "drop-hoodie-m", title: "Winter Capsule hoodie (M)", unitPriceMinor: 129_900, quantity: 2 }],
  total: { amountMinor: 259_800, currency: "INR" },
} satisfies Cart;

// apiFetch builds absolute URLs from the page origin, so "*/api/..." matches in every environment.
export const handlers = [http.get("*/api/cart", () => HttpResponse.json(cartFixture))];
```

```ts
import { setupServer } from "msw/node";
import { handlers } from "./handlers";

export const server = setupServer(...handlers);
```

**apps/web/src/test/render.tsx**

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement, ReactNode } from "react";
import { IntlProvider } from "react-intl";
import messages from "../../messages/en.json";

export function createTestQueryClient(): QueryClient {
  // Fresh per test; no retries, or error tests wait through the default back-off.
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

type ProviderOptions = Omit<RenderOptions, "wrapper"> & { queryClient?: QueryClient };

export function renderWithProviders(
  ui: ReactElement,
  { queryClient = createTestQueryClient(), ...options }: ProviderOptions = {},
) {
  function Providers({ children }: { children: ReactNode }) {
    return (
      <IntlProvider locale="en-IN" timeZone="Asia/Kolkata" messages={messages}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </IntlProvider>
    );
  }
  return { user: userEvent.setup(), queryClient, ...render(ui, { wrapper: Providers, ...options }) };
}
```

**apps/web/src/features/checkout/checkout-form.tsx** (excerpt, after the fix)

```tsx
"use client";

export function CheckoutForm({ cart, placeOrder }: CheckoutFormProps) {
  const formId = useId();
  const intl = useIntl();
  const isPhone = useMediaQuery("(max-width: 767px)");
  const [state, formAction, isPending] = useActionState(placeOrder, { status: "idle" });

  if (state.status === "success") return <OrderConfirmed orderId={state.orderId} />;

  // form={formId} ties the button to the form wherever the portal puts it in the DOM.
  const payButton = (
    <Button type="submit" form={formId} loading={isPending} loadingLabel="Paying">
      Pay {formatMoney(cart.total, intl.locale)}
    </Button>
  );

  return (
    <>
      <form id={formId} action={formAction} aria-label="Checkout">
        {/* React 19 resets uncontrolled fields after an action, so the action echoes
            the submitted values back and the fields use them as defaultValue. */}
        <DeliveryFields
          values={state.status === "idle" ? undefined : state.values}
          errors={state.status === "invalid" ? state.fieldErrors : undefined}
        />
        {state.status === "declined" ? <p role="alert">{state.message}</p> : null}
        {isPhone ? null : payButton}
      </form>
      {isPhone ? <OrderSummarySheet cart={cart}>{payButton}</OrderSummarySheet> : null}
    </>
  );
}
```

**apps/web/src/features/checkout/checkout-form.test.tsx** (the test that would have caught it)

```tsx
import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { cartFixture } from "@/test/msw/handlers";
import { renderWithProviders } from "@/test/render";
import { setViewportWidth } from "@/test/viewport";
import { CheckoutForm } from "./checkout-form";
import type { CheckoutState, DeliveryValues } from "./types";

async function fillDelivery(user: UserEvent) {
  await user.type(screen.getByLabelText("Full name"), "Kunal");
  await user.type(screen.getByLabelText("Mobile number"), "9000000000");
  await user.type(screen.getByLabelText("Delivery address"), "12 FC Road, Pune");
  await user.type(screen.getByLabelText("PIN code"), "411004");
}

const payButton = () => screen.getByRole("button", { name: /^pay/i });

describe.each([
  { layout: "desktop", width: 1280 },
  { layout: "phone", width: 390 },
])("checkout on $layout", ({ width }) => {
  it("places the order when the viewer taps Pay", async () => {
    setViewportWidth(width);
    const placeOrder = vi.fn(
      async (_state: CheckoutState, _form: FormData): Promise<CheckoutState> => ({ status: "success", orderId: "ord_123" }),
    );
    const { user } = renderWithProviders(<CheckoutForm cart={cartFixture} placeOrder={placeOrder} />);

    await fillDelivery(user);
    await user.click(payButton());

    expect(await screen.findByRole("heading", { name: "Order confirmed" })).toBeVisible();
    expect(placeOrder).toHaveBeenCalledTimes(1);
    expect(placeOrder.mock.calls[0]?.[1].get("pin")).toBe("411004");
  });
});

describe("checkout edge cases", () => {
  it("explains a declined payment and keeps what the viewer typed", async () => {
    const placeOrder = vi.fn(
      async (_state: CheckoutState, form: FormData): Promise<CheckoutState> => ({
        status: "declined",
        message: "PayFlex declined this payment. Try another method.",
        values: Object.fromEntries(form) as DeliveryValues,
      }),
    );
    const { user } = renderWithProviders(<CheckoutForm cart={cartFixture} placeOrder={placeOrder} />);

    await fillDelivery(user);
    await user.click(payButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("PayFlex declined this payment");
    expect(screen.getByLabelText("Full name")).toHaveValue("Kunal");
  });

  it("sends one order even if the viewer taps Pay twice", async () => {
    let finish: (state: CheckoutState) => void = () => {};
    const placeOrder = vi.fn(
      (_state: CheckoutState, _form: FormData) =>
        new Promise<CheckoutState>((resolve) => {
          finish = resolve;
        }),
    );
    const { user } = renderWithProviders(<CheckoutForm cart={cartFixture} placeOrder={placeOrder} />);

    await fillDelivery(user);
    const pay = payButton();
    await user.click(pay);
    await user.click(pay);

    expect(pay).toHaveAttribute("aria-disabled", "true");
    expect(placeOrder).toHaveBeenCalledTimes(1);

    finish({ status: "success", orderId: "ord_123" });
    expect(await screen.findByRole("heading", { name: "Order confirmed" })).toBeVisible();
    // useActionState queues a second submit instead of dropping it, so check again once the first has finished.
    expect(placeOrder).toHaveBeenCalledTimes(1);
  });
});
```

> **Watch out!** The declined-payment test caught a *second* bug on its first run: React 19 resets uncontrolled forms after an action, so Kunal's address vanished after every decline. Echoing the values back in the action's state fixed it.

> **Watch out!** In the double-tap test, the first `toHaveBeenCalledTimes(1)` alone can lie. `useActionState` runs queued submissions one after another, so a second tap that got through would call `placeOrder` only **after** the first resolves. The assertion at the end is the one that proves a single order.

**apps/web/src/features/cart/use-cart-query.test.tsx** (a hook test with TanStack Query and MSW)

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { cartFixture } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { createTestQueryClient } from "@/test/render";
import { useCartQuery } from "./use-cart-query";

function createWrapper() {
  const client = createTestQueryClient(); // created once per test, not once per render
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useCartQuery", () => {
  it("loads the cart", async () => {
    const { result } = renderHook(() => useCartQuery(), { wrapper: createWrapper() });

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(cartFixture);
  });

  it("surfaces a server error", async () => {
    server.use(http.get("*/api/cart", () => HttpResponse.json({ code: "CART_UNAVAILABLE" }, { status: 503 })));
    const { result } = renderHook(() => useCartQuery(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "http", status: 503 }); // ApiError from Chapter 8
  });

  it("treats a dropped connection as an error", async () => {
    server.use(http.get("*/api/cart", () => HttpResponse.error()));
    const { result } = renderHook(() => useCartQuery(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "network" });
  });
});
```

**src/state/live-store.test.ts** (next to the Zustand store from [Chapter 7](#react-context-state))

```ts
import { beforeEach, describe, expect, it } from "vitest";
import { useLiveStore } from "./live-store";

const tick = (streamId: string, viewers: number, updatedAt: number) => ({ streamId, viewers, likes: 0, updatedAt });

beforeEach(() => {
  // Stores are module singletons: reset them, and their persisted prefs, or state leaks between tests.
  localStorage.clear();
  useLiveStore.setState(useLiveStore.getInitialState(), true);
});

describe("live store", () => {
  it("applies a batch of ticks in one update", () => {
    useLiveStore.getState().applyTicks([tick("s1", 120, 1), tick("s2", 80, 1)]);
    expect(useLiveStore.getState().counters).toEqual({
      s1: { viewers: 120, likes: 0, updatedAt: 1 },
      s2: { viewers: 80, likes: 0, updatedAt: 1 },
    });
  });

  it("drops ticks that arrive out of order", () => {
    const { applyTicks } = useLiveStore.getState();
    applyTicks([tick("s1", 500, 10)]);
    applyTicks([tick("s1", 450, 9)]); // a late packet from the past
    expect(useLiveStore.getState().counters.s1?.viewers).toBe(500);
  });

  it("toggles a muted stream on and off", () => {
    const { toggleMuted } = useLiveStore.getState();
    toggleMuted("s1");
    expect(useLiveStore.getState().mutedStreamIds).toEqual(["s1"]);
    toggleMuted("s1");
    expect(useLiveStore.getState().mutedStreamIds).toEqual([]);
  });
});
```

**apps/board/src/features/drops/create-drop-form.test.tsx** (React Hook Form + Zod, in PulseBoard)

```tsx
import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/render";
import { CreateDropForm } from "./create-drop-form";

describe("CreateDropForm", () => {
  it("shows accessible errors and focuses the first invalid field", async () => {
    const { user } = renderWithProviders(<CreateDropForm />);
    await user.click(screen.getByRole("button", { name: "Schedule Drop" }));

    expect(await screen.findByText("Enter a title for the Drop.")).toBeVisible();
    const title = screen.getByLabelText("Drop title");
    expect(title).toBeInvalid();
    expect(title).toHaveAccessibleDescription(/enter a title/i);
    expect(title).toHaveFocus();
  });

  it("sends a valid Drop and confirms it", async () => {
    let sent: unknown;
    server.use(
      http.post("*/api/drops", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: "drop_77" }, { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<CreateDropForm />);

    await user.type(screen.getByLabelText("Drop title"), "Winter Capsule");
    await user.type(screen.getByLabelText("Price (₹)"), "1499");
    await user.type(screen.getByLabelText("Stock"), "500");
    await user.click(screen.getByRole("button", { name: "Schedule Drop" }));

    // The status region exists from the start; wait for its text to change.
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Drop scheduled"));
    expect(sent).toEqual({ title: "Winter Capsule", priceMinor: 149_900, stock: 500 });
  });

  it("puts the server's validation error on the right field", async () => {
    server.use(
      http.post("*/api/drops", () =>
        HttpResponse.json({ errors: { title: ["A Drop with this title already exists."] } }, { status: 422 }),
      ),
    );
    const { user } = renderWithProviders(<CreateDropForm />);

    await user.type(screen.getByLabelText("Drop title"), "Winter Capsule");
    await user.type(screen.getByLabelText("Price (₹)"), "1499");
    await user.type(screen.getByLabelText("Stock"), "500");
    await user.click(screen.getByRole("button", { name: "Schedule Drop" }));

    expect(await screen.findByText("A Drop with this title already exists.")).toBeVisible();
    expect(screen.getByLabelText("Drop title")).toHaveAccessibleDescription(/already exists/);
  });
});
```

**apps/web/src/features/checkout/actions.test.ts** (a Server Action tested as a function)

```ts
// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createOrder } from "@/server/orders-api";
import { placeOrder } from "./actions";

// vi.mock calls are hoisted above the imports.
vi.mock("server-only", () => ({})); // the real package throws outside a React Server environment
vi.mock("@/server/session", () => ({ requireViewerId: vi.fn(async () => "viewer_42") }));
vi.mock("@/server/orders-api", () => ({ createOrder: vi.fn() }));

function deliveryForm(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();
  const values = { name: "Kunal", phone: "9000000000", address: "12 FC Road, Pune", pin: "411004", ...overrides };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

describe("placeOrder", () => {
  it("rejects an invalid PIN code without calling the API", async () => {
    const state = await placeOrder({ status: "idle" }, deliveryForm({ pin: "12" }));

    expect(state).toMatchObject({ status: "invalid", fieldErrors: { pin: [expect.any(String)] } });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("charges the signed-in viewer, never an id sent in the form", async () => {
    vi.mocked(createOrder).mockResolvedValueOnce({ kind: "confirmed", orderId: "ord_9" });
    const form = deliveryForm();
    form.set("viewerId", "someone_else");

    await expect(placeOrder({ status: "idle" }, form)).resolves.toEqual({ status: "success", orderId: "ord_9" });
    expect(createOrder).toHaveBeenCalledWith(expect.objectContaining({ viewerId: "viewer_42" }));
  });

  it("turns a PayFlex decline into a state that keeps the details", async () => {
    vi.mocked(createOrder).mockResolvedValueOnce({ kind: "declined", reason: "insufficient_funds" });
    const state = await placeOrder({ status: "idle" }, deliveryForm());

    expect(state).toMatchObject({ status: "declined", values: { name: "Kunal", pin: "411004" } });
  });
});
```

**apps/web/playwright.config.ts**

```ts
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI, // a stray test.only fails CI
  retries: process.env.CI ? 2 : 0, // a pass on retry is reported as flaky, not hidden
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [["blob"], ["github"]] : [["html", { open: "never" }]],
  grepInvert: process.env.RUN_QUARANTINE ? undefined : /@quarantine/,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "phone-chrome", use: { ...devices["Pixel 7"] } },
    { name: "phone-safari", use: { ...devices["iPhone 14"] } },
  ],
  // Locally, build and start the real app; in CI, test the PR's preview environment.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm build && pnpm start", url: baseURL, reuseExistingServer: !process.env.CI, timeout: 180_000 },
});
```

**apps/web/e2e/fixtures.ts**

```ts
import fs from "node:fs";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";

export class CheckoutPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Test-data endpoint that exists only in E2E environments, never in production. */
  async seedCart(lines: Array<{ sku: string; quantity: number }>, paymentScenario: "approve" | "decline" = "approve") {
    const response = await this.page.request.post("/api/e2e/cart", { data: { lines, paymentScenario } });
    expect(response.ok()).toBe(true);
  }

  async open() {
    await this.page.goto("/en/checkout");
    await expect(this.page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  }

  async fillDelivery() {
    await this.page.getByLabel("Full name").fill("Kunal");
    await this.page.getByLabel("Mobile number").fill("9000000000");
    await this.page.getByLabel("Delivery address").fill("12 FC Road, Pune");
    await this.page.getByLabel("PIN code").fill("411004");
  }

  payButton() {
    return this.page.getByRole("button", { name: /^Pay/ });
  }
}

type TestFixtures = { checkout: CheckoutPage };
type WorkerFixtures = { workerStorageState: string };

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // One signed-in test account per parallel worker: no two tests ever share a cart.
  storageState: ({ workerStorageState }, use) => use(workerStorageState),
  workerStorageState: [
    async ({ browser }, use, workerInfo) => {
      const id = workerInfo.parallelIndex;
      const file = path.resolve(workerInfo.project.outputDir, `.auth/viewer-${id}.json`);
      if (!fs.existsSync(file)) {
        const page = await browser.newPage({ storageState: undefined, baseURL: workerInfo.project.use.baseURL });
        await page.goto("/en/sign-in");
        await page.getByLabel("Email").fill(`e2e-viewer-${id}@pulsestream.test`);
        await page.getByLabel("Password").fill(process.env.E2E_VIEWER_PASSWORD ?? "");
        await page.getByRole("button", { name: "Sign in" }).click();
        await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
        await page.context().storageState({ path: file });
        await page.close();
      }
      await use(file);
    },
    { scope: "worker" },
  ],
  checkout: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },
});

export { expect };
```

**apps/web/e2e/checkout.spec.ts**

```ts
import { expect, test } from "./fixtures";

test.describe("checkout", { tag: "@critical" }, () => {
  test("a viewer can pay for a Drop item", async ({ page, checkout }) => {
    await checkout.seedCart([{ sku: "e2e-hoodie-m", quantity: 2 }]);
    await checkout.open();
    await checkout.fillDelivery();
    await checkout.payButton().click();

    await expect(page.getByRole("heading", { name: "Order confirmed" })).toBeVisible({ timeout: 15_000 });
  });

  test("a declined payment explains itself and keeps the details", async ({ page, checkout }) => {
    await checkout.seedCart([{ sku: "e2e-hoodie-m", quantity: 1 }], "decline");
    await checkout.open();
    await checkout.fillDelivery();
    await checkout.payButton().click();

    await expect(page.getByRole("alert")).toContainText("declined");
    await expect(page.getByLabel("Full name")).toHaveValue("Kunal");
  });

  test("checkout survives a dead video CDN and analytics", async ({ page, checkout }) => {
    // Only browser requests are visible here; the server's PayFlex calls use PayFlex's sandbox.
    await page.route(/clipkit-cdn|analytics/, (route) => route.abort());
    await checkout.seedCart([{ sku: "e2e-hoodie-m", quantity: 1 }]);
    await checkout.open();
    await checkout.fillDelivery();
    await checkout.payButton().click();

    await expect(page.getByRole("heading", { name: "Order confirmed" })).toBeVisible({ timeout: 15_000 });
  });
});
```

Because the config runs every spec in three projects, the first test runs on a Pixel 7 and an iPhone 14 too. That's the run that would have failed at 18:30, before the release.

**apps/web/e2e/a11y.spec.ts**

```ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

const pages = [
  { name: "home feed", path: "/en" },
  { name: "Drop page", path: "/en/drops/e2e-demo" },
  { name: "Drop page in Hindi", path: "/hi/drops/e2e-demo" },
  { name: "checkout", path: "/en/checkout" },
];

test.describe("accessibility", { tag: "@a11y" }, () => {
  for (const { name, path } of pages) {
    test(`${name} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("main")).toBeVisible();

      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .exclude("[data-third-party]")
        .analyze();

      expect(violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
    });
  }

  test("the size picker works with arrow keys", async ({ page }) => {
    await page.goto("/en/drops/e2e-demo");
    await page.getByRole("radio", { name: "M", exact: true }).focus();
    await page.keyboard.press("ArrowRight");

    const large = page.getByRole("radio", { name: "L", exact: true });
    await expect(large).toBeChecked();
    await expect(large).toBeFocused();
  });

  test("closing the share dialog returns focus to its trigger", async ({ page }) => {
    await page.goto("/en/drops/e2e-demo");
    const share = page.getByRole("button", { name: "Share" });
    await share.click();
    await expect(page.getByRole("dialog", { name: "Share this Drop" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(share).toBeFocused();
  });
});
```

The CI pipeline:

```mermaid
flowchart LR
  PR["Pull request"] --> S["Static<br/>tsc and ESLint"]
  S --> V["Vitest<br/>unit and integration"]
  V --> E["Playwright<br/>4 shards, 3 projects"]
  PV["Preview environment<br/>Chapter 16"] -.->|"E2E_BASE_URL"| E
  E --> R["Merged HTML report<br/>with traces"]
  N["Nightly job"] -.->|"quarantine, visual, mutation"| E
```

**.github/workflows/web-tests.yml**

```yaml
name: web-tests
on:
  pull_request:
  push:
    branches: [main]

concurrency:
  group: web-tests-${{ github.ref }}
  cancel-in-progress: true

jobs:
  static-and-vitest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter web typecheck
      - run: pnpm --filter web lint
      - run: pnpm --filter web exec vitest run --coverage

  e2e:
    needs: static-and-vitest
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    env:
      E2E_BASE_URL: ${{ vars.WEB_PREVIEW_URL }} # set by the preview deploy (Chapter 16)
      E2E_VIEWER_PASSWORD: ${{ secrets.E2E_VIEWER_PASSWORD }}
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter web exec playwright install --with-deps chromium webkit
      - run: pnpm --filter web exec playwright test --shard=${{ matrix.shard }}/4
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: blob-report-${{ matrix.shard }}
          path: apps/web/blob-report
          retention-days: 7

  e2e-report:
    needs: e2e
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - uses: actions/download-artifact@v4
        with:
          pattern: blob-report-*
          path: all-blob-reports
          merge-multiple: true
      - run: pnpm --filter web exec playwright merge-reports --reporter html ../../all-blob-reports
      - uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: apps/web/playwright-report
          retention-days: 14
```

Pin each action to its current major version. A nightly workflow runs the same suite with `RUN_QUARANTINE=1`, the `@visual` screenshot tests inside the official Playwright container image, and mutation testing on checkout logic.

### Production guardrails

- [ ] Role, label or text queries; a test ID needs a comment explaining why.
- [ ] user-event for every interaction, always awaited.
- [ ] MSW with `onUnhandledRequest: "error"`; never mock your own hooks or child components.
- [ ] A fresh `QueryClient` per test with retries off; stores reset in `beforeEach`.
- [ ] Every layout users get (phone and desktop) is rendered in an integration test.
- [ ] No snapshots over 20 lines.
- [ ] Server Actions tested as functions, and their flows with Playwright.
- [ ] Playwright: role locators, web-first assertions, no `waitForTimeout`, one account per worker, desktop and phone projects.
- [ ] Flaky tests are quarantined with an owner and a 14-day limit; `@critical` tests are never quarantined or skipped.
- [ ] axe on the top pages in every locale; MSW fixtures typed against the API's OpenAPI types.
- [ ] Every bug fix lands with the test that would have caught it.

## War stories

> **Production war story: the suite that tested its mocks.** A common pattern in large React codebases: a team mocks every child component and hook "for isolation", coverage reaches 90%, and each test checks that a mock received certain props. A refactor changes how two real components talk; every test passes, because none renders them together. The fix: delete the mocks, render the real tree, mock only the network.

The two suites side by side, with the seam where each one fakes things:

```mermaid
flowchart LR
  subgraph MOCKED["Mocked for isolation"]
    t1["Test"] --> a1["Component A"]
    a1 -.->|"wiring never runs"| b1["Child B<br/>a mock"]
    a1 -.-> h1["Own hook<br/>a mock"]
    t1 -->|"asserts the props the mock got"| b1
  end
  subgraph REAL["Real tree, network mocked"]
    t2["Test"] -->|"clicks by role"| a2["Component A"]
    a2 --> b2["Child B<br/>real"]
    a2 --> h2["Own hook<br/>real"]
    h2 --> msw["MSW at the<br/>network boundary"]
    t2 -->|"asserts what the user sees"| b2
  end
```

> **Production war story: green on retry.** Before Kriti's policy, PulseStream's E2E suite ran with three retries and reported a pass on any attempt. A real race in the Drop countdown (the Buy button enabled one render too early) failed about 1 run in 5, so every run eventually went green. After the policy, the test was reported as flaky on its first day, and the race was fixed in an afternoon.

> **Production war story: the time zone that broke Tuesdays.** A PulseBoard test asserted "Drop starts tomorrow". It passed in Pune and failed every night after 18:30 UTC (midnight in Pune) in CI, because the CI machines run in UTC and the date had already changed in IST. The fix: pin the time zone (Playwright's `timezoneId`, and `TZ` for Vitest), and pass fake "now" values to date logic instead of reading the clock.

## Interview corner

**Q: Why does the testing trophy favour integration tests?**
They render real component trees with real state, routing and data libraries and mock only the network, so they catch wiring bugs, where most UI bugs live, while staying fast. Unit tests miss wiring; E2E tests are slower and flakier, so keep them for critical journeys. More in [Tier 2](#react-interview-tier2).

**Q: What's wrong with `fireEvent` and test IDs?**
`fireEvent` dispatches a single event, skipping focus, disabled checks and default actions, so it can pass when a real click would fail. Test IDs pass even when an element has no accessible name. Use user-event and role queries. More in [Tier 1](#react-interview-tier1).

**Q: You see "not wrapped in act(...)" warnings. What do you do?**
Find the async work that finished after the test stopped watching and await its visible result with `findBy` or `waitFor`, rather than wrapping code in `act` to silence it.

**Q: How do you test a Next.js Server Action and the Server Component that uses it?**
Keep logic in plain functions, call the action directly in a Node test with the request-only modules mocked, test the Client Component with a fake action, and cover the full flow with Playwright against a production build. More in [Tier 3](#react-interview-tier3).

**Q: The E2E suite is flaky and the team skips failing tests. What's your policy?**
Report passes-on-retry as flaky, quarantine with an owner and a deadline, never quarantine critical journeys, and remove the causes: fixed timeouts, shared data and unpinned environments. Practise it in [Live coding and debugging](#react-interview-practical).

## Check your understanding

1. Which query should find the Pay button, and what does it tell you when it fails?

<details><summary>Answer</summary>

`getByRole("button", { name: /^pay/i })`. If it fails, assistive technology can't find the button either: an accessibility bug, not a test bug.

</details>

2. What happens if two tests share one `QueryClient`?

<details><summary>Answer</summary>

The second test can read the first test's cached cart and pass without making a request, or fail depending on test order. Create a client per test, with retries off.

</details>

3. Why did `fireEvent.submit(form)` pass while the phone's Pay button was dead?

<details><summary>Answer</summary>

It submitted the form directly and never touched the button, so it couldn't notice that the portalled button had no form owner. `user.click` on the button by role would have gone red.

</details>

4. A Playwright test passes on its second retry. Green or red?

<details><summary>Answer</summary>

Neither: it's **flaky**, reported on the pull request, and quarantined with an owner unless it's `@critical`, in which case it blocks the release.

</details>

5. Sid's team renames `totalMinor` to `amountMinor`. Which layer should go red first?

<details><summary>Answer</summary>

`tsc` in the web build, because the MSW fixtures are typed with `satisfies` against types generated from the API's OpenAPI document.

</details>

6. You must test a phone-only bottom sheet. jsdom integration test, Vitest Browser Mode or Playwright?

<details><summary>Answer</summary>

An integration test at a phone width (with the `matchMedia` stub) for the behaviour, as the post-mortem test does, plus the Playwright phone projects for real layout and touch. Browser Mode suits layout-dependent components once its status fits your version.

</details>

## Key takeaways

1. **A test must fail when the user is hurt, and only then.** Test behaviour, not implementation details.
2. **Mostly integration**: real trees, user-event and role queries, with MSW at the network boundary.
3. **Fresh providers per test**: a new `QueryClient` with retries off, and reset stores.
4. **Render every layout users get.** jsdom needs a `matchMedia` stub that can render phones.
5. **Server Actions are functions**; test their logic directly and their flows end to end.
6. **Playwright without flake**: role locators, auto-waiting, isolated accounts, per-test data, traces and a quarantine policy that never covers critical journeys.
7. **Snapshots rarely earn their keep**; contract checks and axe do.

## Sources

- Testing Library docs, guiding principles and query priority: https://testing-library.com/docs/
- Testing Library, user-event v14: https://testing-library.com/docs/user-event/intro
- Vitest docs (environments, mocking, coverage, Browser Mode): https://vitest.dev/
- Mock Service Worker (MSW) docs: https://mswjs.io/docs/
- TanStack Query docs, Testing guide: https://tanstack.com/query/latest/docs/framework/react/guides/testing
- Zustand docs, Testing guide: https://zustand.docs.pmnd.rs/guides/testing
- Redux docs, Writing Tests: https://redux.js.org/usage/writing-tests
- React Router docs: https://reactrouter.com/
- React Hook Form docs: https://react-hook-form.com/
- react.dev, `act`: https://react.dev/reference/react/act
- React blog, "React v19" (form Actions and form reset): https://react.dev/blog/2024/12/05/react-19
- Next.js docs, Testing guides for Vitest and Playwright: https://nextjs.org/docs/app/guides/testing
- Playwright docs (best practices, authentication, fixtures, network, traces, sharding, visual and accessibility testing): https://playwright.dev/docs/intro
- Deque axe-core and `@axe-core/playwright`: https://github.com/dequelabs/axe-core
- Kent C. Dodds, "The Testing Trophy and Testing Classifications": https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications
- Kent C. Dodds, "Testing Implementation Details": https://kentcdodds.com/blog/testing-implementation-details
- Martin Fowler, "Eradicating Non-Determinism in Tests": https://martinfowler.com/articles/nonDeterminism.html
- Pact docs (consumer-driven contract testing): https://docs.pact.io/
- StrykerJS (mutation testing): https://stryker-mutator.io/
- GitHub Actions docs: https://docs.github.com/actions
- Microsoft Learn, OpenAPI documents in ASP.NET Core: https://learn.microsoft.com/aspnet/core/fundamentals/openapi/overview
