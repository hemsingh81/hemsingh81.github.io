---
title: Chapter 14 · Testing strategy
track: React
date: 2026-12-01
summary: A release breaks mobile checkout while 1,912 tests pass. So Swati rebuilds PulseStream's testing around the testing trophy. It uses Vitest, React Testing Library, user-event and MSW for integration tests, Playwright for stable end-to-end runs, and accessibility, visual and contract checks in CI.
---

1,912 tests are green. Raju taps Pay seven times, and nothing happens. Both sentences are true on the same evening. After this chapter, you can write tests that fail when a customer cannot do something. You also know which tests are not worth your time.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a test should check behaviour and not internal details.
- Use the testing trophy to decide where to spend effort.
- Write component tests that act like a user.
- Fake only the network with MSW.
- Keep end-to-end tests stable with clear rules.

## In short

A set of tests exists to fail **when the product breaks, and only then**. PulseStream's 1,912 tests all passed while checkout on phones did not work at all. But they failed whenever someone renamed a `div`.

This chapter rebuilds testing around the **testing trophy** (a shape that shows where to spend test effort):

- static checks (checks without running the code);
- some unit tests (test one small piece);
- many **integration tests**. They render real component trees, click like a user and fake only the network (Vitest, React Testing Library, user-event, MSW);
- a few **Playwright** user paths that never fail at random;
- accessibility, visual and contract checks in CI (automatic checks on every change).

## Words you need

| Word | Simple meaning |
|---|---|
| Unit test | A test of one small piece of code |
| Integration test | A test of several pieces working together |
| End-to-end (E2E) test | A test of a whole user path in a real browser |
| Mock / stub | A fake that stands in for the real thing |
| CI | Computers that run checks on every change |
| Flaky test | A test that passes and fails on the same code |
| Snapshot test | A test that compares output with a saved copy |
| Assert | Check that something is true |
| jsdom | A fake browser page that runs inside Node |
| Query | A way to find an element in a test |
| Fixture | Ready setup that tests share |
| Regression | Something that worked before and now breaks |
| Coverage | How much of the code the tests run |
| Portal | A way to place elements elsewhere in the page |

## The crisis

Read the first box as the team read it that evening: with relief. Then look at Raju's thumb.

**Year 3, eleven weeks after the global launch. A Thursday.**

**18:40.** The evening release goes out. CI is green (all checks passed):

```text
Vitest      1,912 passed   0 failed   coverage 84%
Playwright    141 passed   9 flaky    3 skipped
```

**21:00.** Priya's Winter Capsule Drop (a timed sale) opens. Raju is on his phone in Pune. He picks a hoodie, fills in his address and taps **"Pay ₹2,598"**.

Nothing happens. He taps six more times. There is no spinner, error or vibration.

The panel at the bottom just shows the price, as if it did not hear him.

**21:04.** Support tickets arrive: *"Pay button does nothing."* All of them are from phones.

**21:12.** Suresh (SRE lead) gets an urgent alert. On mobile web, orders for each checkout visit have fallen from 3.1% to 0.2%. Desktop is normal.

**21:26.** Manoj (platform engineer) rolls back the release (returns to the old version). By 21:31, mobile orders recover. Since 18:40, about 38,000 mobile checkout tries had failed. Most of them were in the first half hour of the biggest Drop of the quarter.

**Friday, 10:00. The post-mortem** (a review after a problem). Karan (Web Platform lead) shows two trees on the screen.

Rohan's redesign moved the order summary and the Pay button into a **bottom sheet** (a panel fixed to the bottom of the phone screen). The sheet is rendered with `createPortal` into `document.body` ([Chapter 4](#react-refs)).

- In the **React** tree, the button is still inside `CheckoutForm`.
- In the **DOM** tree, it is no longer inside the `form` element.

A `type="submit"` button with no form around it, and no `form` attribute, submits nothing.

> **Karan:** "React events move up through portals following the React tree. The browser's form submit follows the DOM. The button looked fine and did nothing."

Then the harder question: why did 1,912 tests not notice?

- The checkout test called `fireEvent.submit(container.querySelector("form"))`. It submitted the form **directly** and never touched the button.
- The bottom sheet was faked away with `vi.mock("./order-summary-sheet", () => ({ OrderSummarySheet: () => null }))`.
- The payment hook was faked too. The test only checked that it was "called with the right props".
- 1,140 of the 1,912 tests were **snapshots**. The redesign changed a snapshot of 600 lines. The change was approved with `vitest -u` (accept the new snapshot).
- Seven weeks earlier, the Playwright checkout test was turned off with `test.skip`: *"flaky, fix later"*. Also, the E2E tests ran on desktop Chrome only.

> **Rohan:** "I approved that snapshot. It was 600 lines. I did not read it."
>
> **You:** "Nobody reads snapshots of 600 lines. That is the fault of the snapshot, not yours."
>
> **Meera (CTO):** "We have 1,912 tests, and not one of them behaves like a customer."

Swati (QA and test automation engineer) started on Monday. She spent her first week reading the tests.

> **Swati:** "These tests do not fail when checkout breaks. They fail when you rename a class. I prefer 400 tests that behave like Raju to 1,900 that look at the inside."

The decision: Swati owns the testing plan and the E2E platform. Karan's team owns the shared test helpers. Every bug fix starts with a failing test. A user must be able to describe it in one sentence.

> **Aha!** A test that cannot fail when the user is harmed is worse than no test. It costs time **and** makes you feel safe when you are not.

## How it works in plain English

Take one question with you through all the tools: would this test have noticed Raju?

> [!IMPORTANT]
> Test what the user sees and does. A test tied to class names or inner functions breaks when you tidy code.

### 1. What a test is for: confidence per minute

A test is a bet. You pay to write it, run it and look after it. It pays you back when it **fails for a real reason**.

Your component has two users:

- the **end user** (Raju, who clicks and reads);
- the **developer user** (the code that renders it and passes props).

**Implementation details** are all the things neither of them can see. These are internal state, which child got which props, how many times a hook ran, class names and DOM structure.

Tests tied to implementation details fail in both directions:

| Failure | What happens | Checkout example |
|---|---|---|
| **False negative** (breaks after a safe code change) | Red build, nothing is wrong | Renaming `isSubmitting` to `isPending` broke 40 tests |
| **False positive** (passes when broken) | Green build, users are harmed | `fireEvent.submit` passed while Pay did not work |

Testing Library's main idea, in other words: the more your tests are like how people use the software, the more you can trust them.

**The everyday analogy:** a smoke alarm that screams when you make toast but is silent in a real fire. You would remove it, and you would be right. PulseStream's tests were like that alarm: red for renamed `div`s, green while checkout was broken.

> **Boundary check:** "test behaviour, not implementation" applies at the edge of the thing you test. For a price function, the return value **is** the behaviour. For a reusable hook, its API is the behaviour its developer users see. It never means "only test through the screen".

### 2. The testing trophy

Kent C. Dodds' **testing trophy** shapes a set of tests by what you get back for the effort, not by a fixed pyramid:

**In plain English:** different tests give different trust at different costs. The trophy says:

- catch typing mistakes for free with the compiler;
- test logic cheaply;
- spend most effort on tests that connect real pieces;
- keep a few slow tests of full user paths.

**The everyday analogy:** checking a car. You check the bolts (static). You test the engine alone on a table (unit). You start the whole car in the garage (integration). You drive it once around the street (end-to-end). Only driving would take all week. Only checking bolts would miss that nobody connected the fuel pipe.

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
| Static | Typing mistakes, wrong props, Rules of Hooks, missing labels | Instant | Everything, on every save |
| Unit | Logic bugs in prices, input checks, reducers | Milliseconds | \~400 tests |
| Integration | Connections between components, state, network and accessibility | Tens of ms | \~650 tests |
| End-to-end | Routing, real browsers, real server, layouts, deploy settings | Seconds | \~40 important user paths |

Integration tests give the most trust for each minute. They render the real tree (real children, real Query client, real form library) and fake only the **network**. Guillermo Rauch's line says it: "Write tests. Not too many. Mostly integration."

> **Boundary check:** the trophy is a rule of thumb for **apps**. A design system package of pure components needs more component tests. A price library needs more unit tests. The Angular track shows the same shape from the other side in [Angular · Ch 14 · The pyramid and the trophy](#ng-testing/h-the-pyramid-and-the-trophy).

**Edge cases and exceptions:**

- **Integration tests can grow into small end-to-end tests** that render the whole app to check one thing. Keep each one to one feature. Slow integration tests get skipped, just like slow E2E tests.
- **Coverage counts lines, not layers.** 84% coverage came almost only from snapshots. They ran every line of checkout and checked no behaviour.

### 3. How Vitest runs React tests

**In plain English:** Vitest runs your test files with the same build settings as your app. It gives React a fake browser to render into.

**The everyday analogy:** a play practice on a stage with no lights. The actors and lines are real, but nobody can tell if the spotlight hits the right place. jsdom is that stage: real DOM and events, but no layout.

**Vitest** is a test runner built on Vite. It reuses your Vite transforms, aliases and plugins. It has an API like Jest (`describe`, `it`, `expect`, `vi`). It runs test files in parallel. Vitest 5 is current; check its migration guide when you upgrade.

React components need a DOM. So each test file runs in an **environment**:

| Environment | What it is | Use for |
|---|---|---|
| `node` | No DOM | Pure logic, Server Actions, schemas |
| `jsdom` | A DOM written in JavaScript; the most complete | Most component tests |
| `happy-dom` | A faster, smaller DOM | Large test sets, if your components work with it |
| Browser Mode | Runs tests in a real browser through a tool such as Playwright | Layout, real events, CSS. Check the Vitest docs for its current status. |

jsdom has **no layout engine** (it does not work out sizes and positions). So `getBoundingClientRect` returns zeros. It also has no `matchMedia`, `IntersectionObserver`, `ResizeObserver` or `scrollIntoView`.

The setup file fakes the ones your components use. The fake for `matchMedia` must be good enough to test **phone layouts**. That is exactly the gap where the checkout bug hid.

Anything that really depends on layout belongs in Browser Mode or Playwright.

> **Boundary check:** if jsdom passes, it means "the DOM logic works", not "the page works". There is no CSS layout, no real scrolling, no media queries except your fake, and no fonts.

**Edge cases and exceptions:**

- **CSS classes do not hide things in jsdom.** By default, Vitest does not process CSS files (check its `css` option). So `toBeVisible()` cannot see a class that hides an element. Check `hidden`, `aria-hidden` or what is rendered.
- **A fake `matchMedia` that always says `false`** locks every test to one layout. That is how a phone-only bug lived in tests that only ran the desktop layout.

### 4. React Testing Library: query like a user

React Testing Library (RTL) renders a component into the DOM. It gives you queries that find elements **the way people do**. Use them in this order:

**The everyday analogy:** finding a wedding guest by the name on their badge, not by "third chair from the post". If you move the chairs, the badge still works. The chair number now points to a stranger.

1. `getByRole` with a `name`: `getByRole("button", { name: /pay/i })`. It reads the accessibility tree ([Chapter 13](#react-a11y-design-system)). If it cannot find the button, a screen reader cannot either.
2. `getByLabelText` for form fields.
3. `getByPlaceholderText`, `getByText`, `getByDisplayValue`, `getByAltText`.
4. `getByTestId` only when nothing the user can see identifies the element (a chart drawn on a canvas, for example).

| Variant | No match | One match | Many matches | Waits? |
|---|---|---|---|---|
| `getBy…` | Throws an error | Returns it | Throws an error | No |
| `queryBy…` | Returns `null` | Returns it | Throws an error | No |
| `findBy…` | Fails after the time limit | Returns it | Fails | **Yes**, tries again until the time limit (1 s by default) |
| `…AllBy…` | Same rules, returns lists | | | |

Use `queryBy` only to check that something is missing. When a query fails, `screen.debug()` prints the DOM. `logRoles(container)` prints every role and name.

> **Try this yourself:** In an existing test, change one `getByTestId` to `getByRole` with a `name`. If it fails, you have found an accessibility bug, not a test bug.

> **Boundary check:** role queries prove that an element is in the accessibility tree with that name. They do not prove it is on screen, in view or not covered by something else. That is layout, and it needs a real browser.

**Edge cases and exceptions:**

- **Hidden elements are left out.** `getByRole` ignores elements hidden from screen readers, such as a closed sheet. Pass `{ hidden: true }` only when you want to test hidden content.
- **Two matches cause an error.** A Drop page with two "Buy" buttons fails `getByRole("button", { name: "Buy" })`. Search inside one card with `within(card)`. Do not switch to `getAllBy…()[0]`, which takes whichever comes first.

### 5. user-event vs `fireEvent`

**In plain English:** `fireEvent` sends one event to an element. user-event acts out what a person does, step by step, including everything the browser does in between.

**The everyday analogy:** you can test car brakes by touching the brake light wire with a tool, or by putting a driver in the seat. The light comes on both ways. Only the driver finds that the pedal is stuck.

`fireEvent.click(button)` sends **one** DOM event. A real click is a chain: pointer down, mouse down, focus, pointer up, mouse up, click. Then the browser does its **default action**, such as submitting the form of the button.

`@testing-library/user-event` v14 acts out the whole action. It respects disabled elements, `pointer-events: none` and focus. It types one character at a time with keydown, input and keyup. It also runs default actions the way the DOM does.

```tsx
const user = userEvent.setup(); // once per test, before render
await user.click(screen.getByRole("button", { name: /pay/i })); // real activation
await user.type(screen.getByLabelText("PIN code"), "411004");
await user.keyboard("{ArrowDown}{Enter}");
await user.tab();
```

Every user-event call is `async`, so always `await` it. The checkout test that used `fireEvent.submit(form)` skipped the button completely. `user.click(payButton)` on a portal button with no form submits nothing, and the test fails.

"So my new test is red," says Rohan. "On the code from Thursday."

"Good," says Swati. "That's the first test here that has met Raju."

> **Boundary check:** user-event still runs on jsdom. It respects `disabled` and `pointer-events: none`. But it cannot know that something covers the button on screen, for example a cookie banner. Only a real browser can (Playwright checks that the element can be clicked).

**Edge cases and exceptions:**

- **Fake timers make user-event hang** unless you pass `advanceTimers` to `userEvent.setup()`, because it waits between key presses.
- **`{` and `[` are special** in `user.type` and `user.keyboard`. To type a coupon like `DROP{25}`, write `{{` for a real brace.

### 6. Async UI: `findBy`, `waitFor` and the `act` warning

**The everyday analogy:** taking a photo at the end of a race. You do not take it at exactly 10.0 seconds and hope. You wait for the runner to cross the line. `findBy` waits for the line. A fixed sleep takes the photo at 10.0 seconds.

React groups state updates and applies them later. **`act`** is a test helper. It says: "run this, then finish every update and effect before I check." RTL already puts `render`, user-event and its async tools inside `act`.

So you rarely call it yourself. In React 19, import `act` from `react`. The export from `react-dom/test-utils` is deprecated.

You may see the warning *"An update to X inside a test was not wrapped in act(...)"*. It means **something happened after your test stopped watching**: a fetch finished or a timer ran. Fix the test, not the warning:

- Wait for the screen change that the async work makes: `await screen.findByRole("heading", { name: "Order confirmed" })`.
- Use `waitFor` when the element exists but its content will change: `await waitFor(() => expect(status).toHaveTextContent("Drop scheduled"))`.
- Put one check inside `waitFor`, and no actions (no clicks inside it).
- For timers: use `vi.useFakeTimers()`, then `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`. Move time forward inside `act` when no RTL helper does it for you.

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

> **Boundary check:** `findBy` gives up after 1 second by default. A slow CI computer can need more. But raising the limit for all tests hides real slowness. For example, with a limit of 10 seconds, a page that got five times slower still passes. Raise it for one check only, with a comment that says why.

**Edge cases and exceptions:**

- **A `waitFor` that passes at once** (`expect(result).toBeDefined()`) never waits for anything. Check the final value you expect.
- **To test the loading state**, you need a response that never arrives. `delay("infinite")` in an MSW override keeps the spinner long enough to check it.

### 7. MSW: mock the network, not your code

**Mock Service Worker** (MSW v2) catches requests at the edge of the network. In the browser it uses a Service Worker. In Node (Vitest) it changes the request APIs. Your component, your `fetch` wrapper, TanStack Query and the URL building all run for real. Only the server is fake.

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

The rules we follow:

- **Default handlers** describe the normal, successful case for all tests.
- **Overrides in one test** with `server.use(...)` describe errors: a 503, a 422 input problem, `HttpResponse.error()` for a lost connection, or `delay("infinite")` to keep the loading state.
- `server.resetHandlers()` after each test removes the overrides.
- `onUnhandledRequest: "error"` makes an unexpected request fail the test loudly, so it never reaches a real server.
- Storybook and local development without a backend use the same handlers.

The risk is **drift** (moving apart): the real API changes but the handlers do not. Section 12 handles this. For example, your fake server still answers with `totalMinor`, and the real one no longer does. Every test stays green.

**A real-life worked example.** Swati's cart outage test changes one handler to return a 503.

1. The real `useCartQuery` calls the real `apiFetch`, which builds the real URL.
2. MSW answers 503.
3. `apiFetch` turns it into an `ApiError` with `kind: "http"`.
4. TanStack Query (retries off) moves to `isError`.

Five layers ran for real, and only the server was fake.

> **Boundary check:** MSW proves that your app handles the responses **you wrote**. It proves nothing about what the real API returns. It only sees requests made in the test's own process.

**Edge cases and exceptions:**

- **Relative URLs in Node.** `fetch("/api/cart")` has no origin (site address) in Node. So it throws before MSW sees it. That is why `apiFetch` builds full URLs and handlers match `*/api/cart`.
- **The newest handler wins.** `server.use()` puts it first, so an override beats the default. `{ once: true }` lets a handler answer only once, for "fails, then works on retry" tests.

### 8. Testing with providers: queries, stores, routers, forms and hooks

**In plain English:** most components need something around them (a data cache, a store, a router). Tests give each one a new, real copy of these things. They do not fake the inside of the component.

**The everyday analogy:** to test a lamp you need a socket. Use a new socket for each lamp. Do not share one that the last lamp left switched on.

**TanStack Query.** Make a **new `QueryClient` for each test**. A shared client lets saved data move from one test into the next. For example, test 1 puts a hoodie in the bag, and test 2 starts with a bag that is already full. Turn **retries off**. By default, a failed query tries again three times with longer waits each time. So an error test would take seconds or run out of time.

**Zustand.** A store is one shared object for the whole module. So state moves between tests unless you reset it: `useLiveStore.setState(useLiveStore.getInitialState(), true)` in `beforeEach`. Test the store's actions directly with `getState()`. Test components that read it by rendering them for real. (The Zustand docs also show a fake that resets every store automatically.)

**Redux Toolkit.** Build a **real store** for each test with a `setupStore(preloadedState)` helper and a `renderWithProviders` wrapper, as the Redux docs advise. Test reducers and selectors as simple functions. Never mock `useSelector`.

**Routers.** Render the route tree in a **memory router** (a router that keeps the URL in memory) with starting entries. For example, `createMemoryRouter(routes, { initialEntries: ["/drops/42?tab=stats"] })` with `RouterProvider`. Then check what the user sees after moving. (This shows the shape only. Check the React Router v8 docs, which also describe a test helper.) TanStack Router has a memory history for the same job.

**Forms** (React Hook Form + Zod, [Chapter 10](#react-forms)). Type into fields, submit and check for **accessible** errors:

- `toBeInvalid()` checks `aria-invalid`;
- `toHaveAccessibleDescription()` checks the linked message;
- `toHaveFocus()` checks that focus moved to the first error.

Test the shared Zod schema separately with fast unit tests. The server uses the same schema.

**Custom hooks.** `renderHook` from `@testing-library/react` renders a hook inside a tiny component. Use it for reusable, library-like hooks ([Chapter 6](#react-custom-hooks)). Test a hook used only once through the component that uses it.

> **Boundary check:** a test wrapper should match the app's real providers. If production wraps everything in an `IntlProvider` with Hindi messages and the test wrapper does not, then translations and number formats are never tested.

**Edge cases and exceptions:**

- **Saved stores reload.** Zustand's `persist` reads `localStorage` when it is created. So yesterday's test can fill today's. The live store test clears storage before it resets state.
- **A memory router does not change `window.location`.** Check what renders, not the browser's address bar.

### 9. Server Components and Server Actions

**In plain English:** React code for the server is hard to run inside a component test. So you move logic into simple functions, test Server Actions as normal async functions and let Playwright prove the whole flow.

"And how do I test a component that only lives on the server?" asks Rohan.

"Mostly, you don't," says Vivek. "You take the logic out of it, and you test that."

Async Server Components are hard to unit test. At the time of writing, the Next.js docs say Vitest does not support them and advise end-to-end tests (check the Next.js testing guide for your version). PulseStream's plan:

1. **Keep logic out of components.** Price, input checks and permission checks are simple functions with unit tests. For example, "free delivery from ₹999" needs no component at all.
2. **Test Server Actions as functions.** A `"use server"` module is just a module in Vitest. So you can call `placeOrder(prevState, formData)` directly. Fake what exists only inside a Next.js request (the session, `server-only`, `next/cache`). Check the returned state and the calls to the API client.
3. **Test the Client Components** that get an action as a prop with a fake action.
4. **Cover the whole flow with Playwright** against a production build (`next build && next start`) or a preview deployment.

**The everyday analogy:** you cannot bring a restaurant kitchen into the dining room. You taste each sauce alone (unit). You test the waiter with a pretend kitchen (fake action). Once a night you eat a real meal (end-to-end).

> **Boundary check:** calling an action directly skips everything Next.js does around it. That means the action ID, turning data into text and the request context. It also means the check of the request origin (against CSRF, forged requests from other sites). Only Playwright against a real build covers these.

**Edge cases and exceptions:**

- **`redirect()` and `notFound()` work by throwing** a special error. A test should expect the promise to fail. Do not catch it with `try/catch` inside the action.
- **`cookies()` and `headers()` outside a request** throw an error in a plain Node test. Fake the session module that wraps them, as `actions.test.ts` does.

### 10. Playwright: end-to-end tests that don't flake

**In plain English:** Playwright opens real browsers, loads the real app and clicks through it like a person. It checks what appears.

**The everyday analogy:** a secret shopper. They walk in the front door, buy something and report back. This is slow and costs money. So you send one only for the paths that earn money, not to test every shelf.

Playwright controls the Chromium, Firefox and WebKit browser engines. Each test gets a new **browser context**. This is a separate profile, like a private window. So cookies and storage never pass between tests.

What makes it reliable:

- **Auto-waiting.** Before it clicks, Playwright waits until the element is on the page, visible, stable (not moving), enabled and able to receive events.
- **Checks that retry.** `await expect(locator).toBeVisible()` tries again until it passes or time runs out. Never use `waitForTimeout(3000)`.
- **Role locators.** `page.getByRole("button", { name: /^Pay/ })` is the same query style as RTL.
- **Fixtures.** `test.extend` builds reusable setup, such as a signed-in account for each worker or a page object (a class that holds a page's actions). It cleans up automatically.
- **Network routing.** `page.route` fakes or blocks **browser** requests (analytics, the ClipKit video CDN). It cannot see requests that the Next.js server sends to PayFlex. For those, point the server to PayFlex's sandbox (test system) or a fake server.
- **Storage state.** Sign in once, save cookies and local storage to a file, and start each test already signed in.
- **Trace viewer.** With `trace: "on-first-retry"`, a failed retry records a trace: every action, page copy, network call and console line. Open it with `npx playwright show-trace`.
- **Sharding and retries.** `--shard=2/4` splits the tests across machines, and the reports join into one HTML report. Retries in CI absorb rare machine problems. A test that passes only on retry is reported as **flaky**, not green.

> **Boundary check:** a passing E2E test proves that one path works, in one environment, today. It does not cover all the combinations (the integration layer does that). Auto-waiting waits for an element, not for the **right data** in it. For example, the total is on the screen, but it is still the old one.

**Edge cases and exceptions:**

- **Strict locators.** If `getByRole("button", { name: /^Pay/ })` matches two buttons (the sheet and a hidden desktop copy), Playwright fails with a strict mode error. It does not guess. This is good: fix the page or narrow the locator.
- **Cookie banners and overlays** make clicks wait until time runs out, because the button does not receive events. Put the consent in the storage state. Do not click the banner in every test.
- **Saved sign-ins expire.** The fixture uses the `.auth` files again across local runs. When sessions expire, failed sign-ins look like flaky tests. Delete the files or give them a short life.

### 11. A flaky-test policy

A **flaky test** passes and fails on the same code.

"I just run it again until it's green," says Rohan. "Everybody does."

"And when it's red for a real reason?" asks Swati. "How will you know?"

**The everyday analogy:** a fire alarm that rings at random. After the third false alarm, people stop leaving the building. Flaky tests teach a team to ignore red. That is exactly how a real checkout failure got `test.skip`.

**A real-life worked example.** Before the rebuild, 9 Playwright tests were flaky. Say each one fails 5% of the time on good code (illustrative). Without retries, a whole run is green only 0.95^9 of the time, about **63%**. So more than one run in three goes red for no reason. With retries that quietly report "pass", real failures hide in the same noise.

| Cause | Example | Fix |
|---|---|---|
| Timing | `waitForTimeout(3000)` | Checks that retry |
| Shared data | All workers use one account's cart | One account for each worker, data created for each test |
| Test order | Test B needs what test A left behind | Every test creates what it needs |
| Animations | Clicking a sliding sheet | Auto-waiting; reduced motion in test runs |
| Other companies' services | The video CDN is slow | `page.route` to block or fake it |
| Environment | Fonts, time zones, locales | Fix `locale` and `timezoneId` in config |

Swati's rules:

1. A test that passes only on retry is **flaky**. CI reports it on the pull request.
2. A flaky test gets the `@quarantine` tag (set aside), an owner and a ticket. Quarantined tests still run every night but do not block merges.
3. Fix it within **14 days**, or delete it and write a better one.
4. **Tests tagged `@critical` can never be quarantined**: checkout, sign-in and buying in a Drop. A flaky critical test blocks the release until it is fixed.

This is the same policy as the life of a test:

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

"Fourteen days, and then you delete a test?" asks Meera. "That sounds dangerous."

"A test that nobody believes protects nobody," says Swati. "And look at rule 4."

Rule 4 alone would have saved the Winter Capsule Drop.

> **Boundary check:** quarantine is a waiting room, not a bin. A quarantined test still runs every night and still has an owner. After 14 days it leaves, one way or the other. Also, a retry that "fixes" a test can hide a real race (two things that run in an unsafe order), like the countdown bug in the war stories.

**Edge cases and exceptions:**

- **A flaky test that is actually right.** Some flaky results are real bugs that only appear under load or at certain timing. Read the trace before you blame the test.

### 12. Accessibility, visual and contract tests

**In plain English:** three cheap checks for things that behaviour tests miss:

- can everyone use it (accessibility);
- does it still look right (visual);
- do the front end and the API still agree on the shape of the data (contract).

**The everyday analogy:** a contract test is like a standard for electric plugs. Amit's team makes the socket and PulseStream Web makes the plug. Both are tested against the same written shape, so they fit before anyone tries them in the wall.

**Accessibility.** Component tests use role queries and axe-core (Chapter 13). Playwright runs `@axe-core/playwright` on the top pages in each locale. It also runs keyboard paths: the size picker with arrow keys, and focus returning when a dialog closes.

**Visual regression** (the screen looks different than before). `await expect(page).toHaveScreenshot()` compares pixels with a saved image (the baseline). Operating systems and fonts draw differently.

So CI creates and compares images inside the same container image (a packaged environment). Hide changing parts such as countdown timers and viewer counts, and turn off animations. Services built on Storybook do the same for each component; check their docs.

**Contract testing with the .NET API.** MSW handlers are only as true as their test data. Amit's team renamed `totalMinor` to `amountMinor`. Every web test still passed, and staging (the test copy of the site) broke.

"We only changed a name," says Amit.

"And our fake server never heard about it," says Swati.

The options:

- **Consumer-driven contracts** with Pact: the web tests record the requests and responses they need. The ASP.NET Core build checks that the API still gives them (check the Pact docs for the .NET checker).
- **Schema-first:** ASP.NET Core publishes an OpenAPI document (a description of the API). The web build creates TypeScript types or Zod schemas from it. MSW test data is typed with `satisfies` against those types, so a renamed field fails `tsc` (the type check). A small set of `@smoke` Playwright tests (quick basic checks) also runs against staging.

PulseStream chose schema-first, because it reuses tools that both teams already have. In the pipeline, the `totalMinor` rename now fails the build instead of breaking staging:

```mermaid
flowchart LR
  api["ASP.NET Core API<br/>Amit's team"] --> oas["OpenAPI document"]
  oas --> gen["Web build generates<br/>TypeScript types or Zod schemas"]
  gen --> fx["MSW fixtures<br/>typed with satisfies"]
  fx --> tsc{"tsc passes?"}
  tsc -->|"a field was renamed"| red["Build fails before merge"]
  tsc -->|"types match"| ok["Integration tests run<br/>on honest fixtures"]
  smoke["Small smoke set<br/>in Playwright"] -.->|"runs against staging"| api
```

> **Boundary check:** each check catches one kind of bug. Automatic accessibility rules find only part of WCAG, so a person must still test with the keyboard and a screen reader ([Chapter 13 · Testing accessibility](#react-a11y-design-system/h-13-testing-accessibility)). Types catch a renamed field, not a changed meaning.

**Edge cases and exceptions:**

- **Same shape, different meaning.** Say the API keeps `amountMinor` but changes it from paise to rupees. Every type still matches, but every price is 100 times too small. So keep a few real example responses from the API's own tests, not only types.
- **Baseline images are for one platform.** An image made on a Mac draws fonts differently from Linux CI. Make and compare images only inside the same container image.

### 13. Why snapshot tests mostly hurt

**The everyday analogy:** checking a contract by holding a copy over the original against the light. You see every change, but not whether a sentence makes sense. After the hundredth harmless change you stop looking.

A snapshot test turns the output into text and fails on **any** change. That sounds safe. In practice:

- It checks **HTML**, not behaviour. A button that does not work gives a perfect snapshot.
- Big changes get approved with `-u` without anyone reading them.
- Every harmless code change makes it fail, which teaches the team to ignore red.

Keep snapshots small, written inside the test and about **data**: an error turned into text, a created URL, a price table. Use `toMatchInlineSnapshot()`, so reviewers see the expected value in the test. PulseStream deleted 1,100 snapshot tests and rewrote the 40 useful ones as normal checks.

**Mutation testing** checks the tests themselves. A tool such as StrykerJS makes small changes to your code (changes `<` to `<=`, deletes a line) and runs the tests again. If they still pass, that "mutant survived", so your checks are too weak. It is slow. So PulseStream runs it every night on price and checkout logic only. Check the StrykerJS docs for its Vitest support.

**A real-life worked example** (illustrative). Free delivery starts at ₹999. StrykerJS changes `subtotal >= FREE_DELIVERY_FROM` to `>`. The tests only check baskets of ₹500 and ₹1,500. Both still pass, so the mutant survives. The report shows the gap: nobody tested exactly ₹999, the edge where customers notice.

> **Boundary check:** a snapshot is fine when the output **is** the promise and is small enough to read. Examples are a created URL or an error as text. It is wrong when you care about behaviour.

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
| Snapshot | A snapshot of 600 lines | Approved with `-u` | Deleted |
| "Unit" test | `fireEvent.submit(form)`, with sheet and hook faked | Never clicked the button; the sheet never rendered | An integration test clicks Pay by role at **phone and desktop widths**. Only the action is faked. |
| End-to-end | Checkout test skipped; desktop only | Flaky because of `waitForTimeout` and a shared account | An account for each worker, role locators, phone settings. `@critical` cannot be skipped. |
| Monitoring | An alert 2.5 hours after the release | It was a quiet evening, and the average over all devices hid the phone problem | Checkout alerts for each device type, and a fake test checkout every few minutes ([Chapter 16](#react-azure-deploy)) |

The fix itself was one attribute: `form={formId}` on the button. It connects the button to the form wherever the portal puts it.

> **Boundary check:** the `form` attribute links by ID inside one document. It works for a portal into `document.body`. It would not work for a portal into an iframe. A repeated ID would tie the button to the wrong form. `useId` keeps the ID unique.

> **Mini-challenge:** This test passes. Name three ways it can be wrong.

```tsx
render(<LikeButton postId="42" />);
fireEvent.click(screen.getByTestId("like-btn"));
expect(mockUseLike).toHaveBeenCalledWith("42");
```

<details><summary>Answer</summary>

1. `getByTestId` passes even if the button has no accessible name, so screen reader users cannot find it.
2. `fireEvent.click` skips focus. It does not care if another element covers the button or if it has `pointer-events: none`. `user.click` checks these.
3. Faking `useLike` means the test only checks that a function was called, not that the like happened. The network call, the optimistic update (showing the result early), error handling and the heart turning red are all untested.

A better test renders it with MSW, clicks the button by role and name (`"Like"`), and checks `aria-pressed="true"` and the request that MSW received.

</details>

## Trade-offs and anti-patterns

Real is slow, and fake is quick. Every table here is about the same question: how much of the real thing do you need for this check?

### Where tests run

"Playwright is the closest to real use," says Rajesh. "So why don't we test everything there?"

"Because you'd wait for the answer until tomorrow," says Swati. "We do that for about 40 paths."

| Option | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| jsdom | Fast DOM in Node | Most component and integration tests | Layout, scrolling, real CSS | Well tested, complete | No layout; needs fakes |
| happy-dom | Faster DOM | Large test sets that pass on it | When it behaves differently from browsers | Speed | Less complete |
| Vitest Browser Mode | Real browser engine | Components that depend on layout | Before you check its status for your version | Real events and CSS | Slower; newer |
| Playwright | Real app, real browsers | Important user paths, accessibility, visual checks | Every small case | Closest to real use | Slowest; needs environments |

### What to mock

| Approach | Advice | Why |
|---|---|---|
| MSW at the edge of the network | **Default** | Everything above the network runs for real |
| `vi.mock` of another company's SDK or a server-only module | Fine, but rarely | When there is no network point to fake (`server-only`, the session) |
| Faking your own hooks or child components | Avoid | You stop testing the connections, which is where bugs are |
| A real backend in component tests | Avoid | Slow, shared data, flaky. Keep it for E2E. |

> **Mini-challenge:** you test PulseBoard's "Schedule Drop" form. Which of these would you fake: the `fetch` to `/api/drops`, the `useCreateDrop` hook, the Zod schema, the date picker child component, `Date.now()`?

<details><summary>Answer</summary>

Fake the **network** (MSW for `/api/drops`) and **time**. For `Date.now()`, use fake timers or a clock you pass in. Without that, "tomorrow" breaks after 18:30 UTC. Keep the hook, the schema and the date picker real. The hook's connections and the picker's keyboard behaviour are exactly what the test must check.

</details>

### Tools, old and new

> **Legacy vs modern:** Enzyme's `shallow()` rendering, `wrapper.state()` and `instance()` tested implementation details on purpose. Enzyme never got an official adapter for React 18. `react-test-renderer` is deprecated in React 19. `@testing-library/react-hooks` became part of RTL as `renderHook`. `act` moved from `react-dom/test-utils` to `react`. The built-in Jest setup of Create React App (CRA) ended when CRA ended ([Chapter 17](#react-architecture)). Vitest uses your Vite config instead.

- **Jest vs Vitest.** Jest still works, but needs its own transform (code conversion) setup. Vitest shares Vite's setup. This removes many "works in the app, fails in tests" problems.
- **Cypress vs Playwright.** Both are good. PulseStream needs Playwright's support for several browsers (including WebKit), parallel workers, browser contexts and trace viewer.
- **Other frameworks.** The Angular track uses `TestBed` and Angular Testing Library. New Angular projects use Vitest by default. Karma still works in Angular, but the Karma project itself is deprecated. The trophy applies everywhere.

### Common mistakes

- Using test IDs or class names when a role and name exist; using `fireEvent` for user actions.
- Faking child components or your own hooks, then checking the props the fakes received.
- One `QueryClient` shared between tests, or retries left on.
- Actions inside `waitFor`, or `waitForTimeout` anywhere.
- Large snapshots, and using `-u` without thinking.
- E2E tests that share accounts, run on one screen size, or are skipped "for now".
- Making coverage the goal. It shows what never ran, not what is tested well.

> **How to choose:** Ask "what would the user notice?" and test that, at the cheapest layer that can see it.
>
> - Pure logic gets unit tests.
> - Anything with UI, state and network gets an integration test with RTL, user-event and MSW.
> - Anything that needs a real browser, real routing, a real server or a real layout gets Playwright, for important paths only.

## The production code

One test in here would have stopped the release on Thursday evening. Look for the test that taps Pay on a phone.

> [!TIP]
> Give each test its own new data cache and store. Then one test cannot change the result of another.

This is the new setup for PulseStream Web (Next.js 16.4.x, React 19.3). PulseBoard has the same `src/test` folder with its own handlers.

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
  await user.type(screen.getByLabelText("Full name"), "Raju");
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
    expect(screen.getByLabelText("Full name")).toHaveValue("Raju");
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

> **Watch out!** The declined payment test found a *second* bug on its first run. React 19 resets uncontrolled forms (forms where the browser holds the values) after an action. So Raju's address disappeared after every declined payment. The fix: the action sends the values back in its state.

> **Watch out!** In the double tap test, the first `toHaveBeenCalledTimes(1)` alone can mislead you. `useActionState` runs queued submissions one after another. So a second tap that got through would call `placeOrder` only **after** the first one finishes. The check at the end is what proves there is one order.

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
  const values = { name: "Raju", phone: "9000000000", address: "12 FC Road, Pune", pin: "411004", ...overrides };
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

    expect(state).toMatchObject({ status: "declined", values: { name: "Raju", pin: "411004" } });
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
    await this.page.getByLabel("Full name").fill("Raju");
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
    await expect(page.getByLabel("Full name")).toHaveValue("Raju");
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

The config runs every test file in three projects (setups). So the first test also runs on a Pixel 7 and an iPhone 14. That run would have failed at 18:30, before the release.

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

The CI pipeline (the chain of automatic steps):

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

Fix each action to its current major version. A nightly workflow runs the same tests with `RUN_QUARANTINE=1`, the `@visual` screenshot tests inside the official Playwright container image, and mutation testing on checkout logic.

### Production guardrails

"Which line comes from that Thursday?" asks Manoj.

"Count the ones that don't," says Swati. "It's quicker."

- [ ] Use role, label or text queries. A test ID needs a comment that says why.
- [ ] Use user-event for every action, always with `await`.
- [ ] MSW with `onUnhandledRequest: "error"`. Never fake your own hooks or child components.
- [ ] A new `QueryClient` for each test with retries off. Reset stores in `beforeEach`.
- [ ] Every layout that users get (phone and desktop) is rendered in an integration test.
- [ ] No snapshots over 20 lines.
- [ ] Server Actions are tested as functions, and their flows with Playwright.
- [ ] Playwright: role locators, checks that retry, no `waitForTimeout`, one account for each worker, desktop and phone projects.
- [ ] Flaky tests are quarantined with an owner and a 14-day limit. `@critical` tests are never quarantined or skipped.
- [ ] axe on the top pages in every locale. MSW test data typed against the API's OpenAPI types.
- [ ] Every bug fix comes with the test that would have caught it.

## War stories

A test can be green and still say nothing. In each story, ask what the test really looked at.

> **Production war story: the tests that tested their fakes.** This is common in large React codebases. A team fakes every child component and hook "for isolation". Coverage reaches 90%. Each test checks that a fake received certain props. Then someone changes how two real components talk. Every test passes, because no test renders them together. The fix: delete the fakes, render the real tree and fake only the network.

Here are the two styles side by side, showing where each one fakes things:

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

> **Production war story: green on retry.** Before Swati's rules, PulseStream's E2E tests ran with three retries and passed if any try passed. There was a real race in the Drop countdown: the Buy button became active one render too early. It failed about 1 run in 5, so every run passed in the end. With the new rules, the test was reported as flaky on its first day, and the race was fixed in one afternoon.

> **Production war story: the time zone that broke Tuesdays.** A PulseBoard test checked "Drop starts tomorrow". It passed in Pune. In CI it failed every night after 18:30 UTC (midnight in Pune). The CI computers use UTC, and the date had already changed in IST. The fix: set a fixed time zone (Playwright's `timezoneId`, and `TZ` for Vitest), and pass fake "now" values to date logic instead of reading the clock.

## Interview corner

"Do you want 100% coverage?" asks the interviewer.

"I want the Pay button to work," you say. "I'd start with a test for that."

Say for each question what you would test, and which customer it protects.

**Q: Why does the testing trophy prefer integration tests?**
They render real component trees with real state, routing and data libraries, and fake only the network. So they catch connection bugs, where most UI bugs are, and stay fast. Unit tests miss these connections. E2E tests are slower and more flaky, so keep them for important paths. More in [Tier 2](#react-interview-tier2).

**Q: What is wrong with `fireEvent` and test IDs?**
`fireEvent` sends a single event. It skips focus, disabled checks and default actions, so it can pass when a real click would fail. Test IDs pass even when an element has no accessible name. Use user-event and role queries. More in [Tier 1](#react-interview-tier1).

**Q: You see "not wrapped in act(...)" warnings. What do you do?**
Find the async work that finished after the test stopped watching. Wait for its visible result with `findBy` or `waitFor`. Do not wrap code in `act` only to hide the warning.

**Q: How do you test a Next.js Server Action and the Server Component that uses it?**
Keep logic in simple functions. Call the action directly in a Node test, with the request-only modules faked. Test the Client Component with a fake action. Cover the full flow with Playwright against a production build. More in [Tier 3](#react-interview-tier3).

**Q: The E2E tests are flaky and the team skips failing tests. What is your policy?**
Report "passed on retry" as flaky. Quarantine it with an owner and a deadline. Never quarantine important paths. Remove the causes: fixed waits, shared data and environments that are not fixed. Practise it in [Live coding and debugging](#react-interview-practical).

## Check your understanding

1. Which query should find the Pay button, and what does a failure tell you?

<details><summary>Answer</summary>

`getByRole("button", { name: /^pay/i })`. If it fails, screen readers and similar tools cannot find the button either. It is an accessibility bug, not a test bug.

</details>

2. What happens if two tests share one `QueryClient`?

<details><summary>Answer</summary>

The second test can read the first test's saved cart. Then it passes without making a request, or fails depending on test order. Make a client for each test, with retries off.

</details>

3. Why did `fireEvent.submit(form)` pass while the Pay button on phones did not work?

<details><summary>Answer</summary>

It submitted the form directly and never touched the button. So it could not notice that the portal button had no form. `user.click` on the button by role would have failed.

</details>

4. A Playwright test passes on its second retry. Is it green or red?

<details><summary>Answer</summary>

Neither. It is **flaky**: reported on the pull request and quarantined with an owner. If it is `@critical`, it blocks the release.

</details>

5. Amit's team renames `totalMinor` to `amountMinor`. Which layer should go red first?

<details><summary>Answer</summary>

`tsc` in the web build. The MSW test data is typed with `satisfies` against types made from the API's OpenAPI document.

</details>

6. You must test a bottom sheet that exists only on phones. Do you use a jsdom integration test, Vitest Browser Mode or Playwright?

<details><summary>Answer</summary>

Use an integration test at a phone width (with the fake `matchMedia`) for the behaviour, as the post-mortem test does. Add the Playwright phone projects for real layout and touch. Browser Mode fits components that depend on layout, once its status is good for your version.

</details>

## Key takeaways

1. **A test must fail when the user is harmed, and only then.** Test behaviour, not implementation details.
2. **Mostly integration tests:** real trees, user-event and role queries, with MSW at the edge of the network.
3. **New providers for each test:** a new `QueryClient` with retries off, and reset stores.
4. **Render every layout that users get.** jsdom needs a fake `matchMedia` that can act as a phone.
5. **Server Actions are functions.** Test their logic directly and their flows end to end.
6. **Playwright without flaky results:** role locators, auto-waiting, separate accounts, data for each test, traces, and a quarantine policy that never covers important paths.
7. **Snapshots are rarely worth it.** Contract checks and axe are.

## Next steps

- [Chapter 15 · Frontend security](#react-security)
- [Chapter 16 · Deploying React and Next.js to Azure](#react-azure-deploy)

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
