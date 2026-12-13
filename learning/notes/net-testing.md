---
title: Ch 10 · Testing and quality gates for .NET services
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath went from 2,000 mocked unit tests that missed a double-booking and collation regression, and a pipeline where 8% of runs failed on flaky tests, to a test portfolio built on real behaviour, covering xUnit v3, MSTest and NUnit on Microsoft.Testing.Platform and the .NET 10 dotnet test, WebApplicationFactory, Testcontainers for SQL Server, Azurite and Redis made to behave like Azure, Aspire closed-box tests, Pact contract tests, test data, TimeProvider, flaky-test quarantine and retries, coverage, mutation testing with Stryker.NET and quality gates in Azure DevOps.
---

## In short

A test suite is only as good as the reality it checks against. ParcelPath had 2,000 unit tests for its delivery-slot booking service, and every one of them checked the code against a **mock**: a stand-in the developer wrote, which behaves exactly as the developer believes the real thing behaves. When a change relied on how Azure SQL Database really compares strings and really handles two requests at once, the mocks agreed with the bug.

The fix isn't "fewer unit tests". It's a **portfolio**: each kind of test is there to catch a different kind of mistake, at a cost you've chosen.

1. **Unit tests** check logic: rules, calculations, state machines. They're fast and run on every save. They must not pretend to be the database.
2. **Component tests** run the whole service in memory with **`WebApplicationFactory`**, against **real dependencies in throwaway containers** (**Testcontainers** for SQL Server, Azurite and Redis). This is where collation, transactions, concurrency, serialisation, middleware and DI get tested.
3. **Contract tests** check that a consumer and a provider agree on the shape and meaning of the messages between them, without deploying both. **Pact** is the common tool in .NET.
4. **Aspire closed-box tests** start the whole local system from the app host and test it from the outside.
5. **Smoke tests** in a deployed environment check what no container can: real Azure SQL, managed identity, networking and configuration.

Around the tests sit the things that keep them honest:

- **Microsoft.Testing.Platform (MTP)** is the new test runner. Test projects become small executables. In the **.NET 10 SDK**, `dotnet test` has a native MTP mode that you switch on in `global.json`.
- **`TimeProvider`** (in the box since .NET 8) and **`FakeTimeProvider`** make time a dependency you control, so cut-offs, expiries and clock changes are testable.
- **Flaky tests** are quarantined with an owner and a deadline. Retries are allowed only where they're reported as flakiness, never as silent passes.
- **Coverage** tells you what your tests ran. **Mutation testing** (Stryker.NET) tells you whether they would have noticed a bug.
- **Quality gates** in Azure DevOps turn all of this into a pass or fail that nobody can wave through by pressing "rerun".

ParcelPath's rule after this chapter: **anything that depends on the database's behaviour is tested against a database that behaves like production**. That means SQL Server in a container, configured from the production database's own settings, plus a thin smoke suite against real Azure SQL.

## The booking that passed 2,000 tests

### Monday 7 December, 16:20: a kind change

At 16:20 on Monday 7 December the pull request page for `booking-api` showed a column of green ticks and one amber dot. The merge button was already blue. "Nice tidy-up," the reviewer said across the desks, and meant it. Nothing on that screen hinted that by Tuesday breakfast 1,870 delivery slots would be overfull and 4,100 parcels would have no slot at all.

A developer on the booking team, a careful engineer with two years at ParcelPath, picked up a ticket from **Devika Menon**, who looks after retailer integrations. A large fashion retailer was moving to ParcelPath's v2 booking API, and its new integration didn't send the `Idempotency-Key` header. The retailer retried timed-out calls, so without a key ParcelPath would create duplicate bookings.

The change to `booking-api` did two sensible things:

1. **A fallback for idempotency.** If there's no `Idempotency-Key`, treat the retailer's own order reference as the key. If a booking already exists for that retailer and order reference, return it instead of creating a second one.
2. **A tidier capacity check.** The old code called a stored procedure that nobody understood. The developer replaced it with readable EF Core: count the bookings in the slot, compare with the van's capacity, insert if there's room.

The pull request had 31 new unit tests. All 2,000 unit tests passed in 41 seconds. The reviewer, a senior engineer, approved it with "lovely, much clearer than the proc".

One stage did fail: the old integration suite, 60 tests that ran against a shared development database, `sqldb-parcelpath-dev`. Its test `Booking_respects_capacity_under_load` went red. That test went red on about one run in six anyway, because other branches' pipelines wrote to the same tables. The developer pressed **Rerun failed jobs**, as everyone on the team did several times a week. It passed. The change was deployed at 17:05.

### Monday evening: the surge

Between 19:00 and 23:00, retailers send most of the next day's bookings in bulk. On a December Monday that's hundreds of thousands of booking calls in four hours (illustrative). Two things happened that no test had seen.

**The capacity check let slots overfill.** Two booking requests for the same slot arrived a few milliseconds apart. Both counted 11 bookings against a capacity of 12. Both inserted. The slot now had 13. Azure SQL Database runs `READ COMMITTED` with row versioning (RCSI) by default, so neither request blocked the other: each read a consistent, committed, and out-of-date count.

```mermaid
sequenceDiagram
  participant A as Booking request A
  participant B as Booking request B
  participant DB as Azure SQL Database
  A->>DB: SELECT COUNT for slot S-0812
  B->>DB: SELECT COUNT for slot S-0812
  DB-->>A: 11 booked, capacity 12
  DB-->>B: 11 booked, capacity 12
  Note over A,B: Both decide there is room
  A->>DB: INSERT booking, commit
  B->>DB: INSERT booking, commit
  Note over DB: Slot S-0812 now holds 13 bookings
```

*Check-then-act: two correct-looking steps with a gap between them. In a single-threaded unit test the gap never opens.*

**The fallback merged different orders.** The fashion retailer's order references are case-sensitive: `kx7Qp2` and `KX7QP2` are two different customers' orders. ParcelPath's `Bookings` table uses the database's default collation, `SQL_Latin1_General_CP1_CI_AS`, where **CI** means case-insensitive. To Azure SQL, those two references are equal. The second order was treated as a retry of the first: the API returned the first order's booking reference, and the second parcel was never given a slot.

### Tuesday 8 December: the depots notice first

```mermaid
timeline
  title booking-api, 7 to 11 December 2026
  section Monday 7
    16.20 : PR merged, 2000 unit tests green, flaky stage rerun
    17.05 : Deployed to production
    19.00 to 23.00 : Retailer bulk booking surge
  section Tuesday 8
    06.30 : Route planning finds 1870 slots over capacity
    07.40 : Depot managers escalate overloaded vans
    09.15 : Retailer reports 4100 booked orders missing from manifests
    10.30 : Previous release redeployed
  section Wednesday 9
    Load test : Twice-peak load test and go/no-go run on the previous release
  section Thursday 10
    Repair : Overfilled slots rebalanced, unbooked customers offered new slots
  section Friday 11
    Review : Test portfolio and quality gates agreed before peak week
```

*All numbers on this page are illustrative.*

At 06:30 the route planner found 1,870 slots over capacity. At 07:40 depot managers escalated: vans loaded for Tuesday had up to a fifth more drops than drivers could make. At 09:15 Devika took a call from the fashion retailer: 4,100 orders showed "booked" in their system but appeared on no van manifest. **Tushar Jadhav** redeployed the previous release at 10:30 through the pipeline, which took less time than the arguments about whether to.

**Harshad Vyas** checked the merged-order responses for personal data. The API had returned only the other order's booking reference and slot window, with no names or addresses, so it was logged and closed as a data-quality incident, not a breach.

Wednesday 9 December was already booked for the twice-peak load test and go/no-go of the tracking API's delivery-window feature, from week 1. `booking-api` took part on its previous release, and the test passed. It would have passed on the new release too: a load test measures speed and error rates, and an overbooked slot returns `201 Created` as quickly as any other. **Shirish Kamble** asked you one question as the go/no-go meeting closed: "How did a change that broke two things pass two thousand tests?"

### Why 2,000 tests said yes

You spent Wednesday afternoon and Thursday with **Yatin Shirodkar**, who leads test and quality, reading the tests rather than counting them.

The unit tests mocked `IBookingRepository` with Moq. The mock that stood in for "find booking by order reference" was a C# lambda over a `List<Booking>`, using `==`. C# string equality is ordinal and case-sensitive, so the mock said `kx7Qp2` and `KX7QP2` were different. The test was correct about C#, and wrong about the database.

The tests for the capacity check ran one booking at a time. A race needs two things happening at once; a test that never runs two things at once can't fail on one.

About 200 tests used the EF Core in-memory provider "for realism". It has no transactions, no isolation levels, no collations and no constraints, and it evaluates queries as C#. It agreed with the mocks.

Yatin put it plainly: "We have two thousand tests that check our code agrees with our assumptions. We had none that checked our assumptions agree with Azure SQL."

> **Aha!** A mock is a statement of belief: "the database will behave like this". A test that uses it can only catch mistakes in code that sits *on top of* that belief. Collation, isolation, constraints, transactions, query translation and time zones are all beliefs about something outside your code, so they need a test against the real thing.

### The other half: 8% red for no reason

Tushar brought the second chart. Over the last 30 days, **8% of pipeline runs on `booking-api` and its neighbours failed and then passed on rerun with no code change**. Teams had learned the lesson that chart teaches: a red integration stage means "press rerun".

**The everyday analogy:** a smoke alarm that goes off whenever someone makes toast. Within a week the household's reflex is to wave a tea towel at it, not to look for fire. On the night there really is a fire, the tea towel still comes out first. "Rerun failed jobs" was ParcelPath's tea towel.

That habit is what turned a real failure into a green tick on Monday. `Booking_respects_capacity_under_load` was the one test that exercised two bookings at once against a real database. It failed on the PR for the real reason, and the rerun passed by luck of timing. The developer did exactly what the pipeline had taught everyone to do. Nobody in the review blamed them, and Shirish said so in writing. **Prachi Naik**, who had been through the same thing in week 1, sat with the developer on Thursday and wrote the parallel booking test with them; she was already building the load-test gate on `tracking-api`'s pipeline, and added a booking scenario to it.

```mermaid
pie title Flaky failures over 30 days by cause, illustrative
  "Shared dev database state" : 38
  "Time, time zones and timers" : 17
  "Test order and shared static state" : 14
  "Sleeps and fixed waits in async code" : 12
  "Container or port start-up" : 9
  "Real calls to external sandboxes" : 6
  "Other" : 4
```

*Most "flakiness" was the tests sharing things they shouldn't: a database, a clock, static state or the internet.*

### What you agreed on Friday

On Friday 11 December, four days before peak week starts on 15 December, you, Yatin, Tushar and **Sumedha Bhosle** (whose tracking API reads bookings) agreed this target. The PR-stage changes were merged that afternoon; the rest is scheduled for January, after the peak change freeze.

- **No mocks for the database.** Repository and query code is tested against SQL Server in a container, configured from the production database's collation, compatibility level and isolation settings.
- **Component tests for every API**: `WebApplicationFactory` plus Testcontainers, with each test creating its own data.
- **Concurrency is a requirement**, so it gets tests: any check-then-act on shared state has a parallel test that fails on the old code.
- **Contract tests** between `booking-api` and its consumers, starting with `tracking-api`.
- **Time is injected** through `TimeProvider`. `DateTime.UtcNow` in domain code fails the build.
- **Flaky tests are quarantined within a day**, with an owner and a ten-working-day deadline. "Rerun failed jobs" stays available, but a test that passes only on rerun is recorded as flaky and can't make a quarantined test count as green.
- **Gates that mean something**: no failing tests outside quarantine, a minimum test count, diff coverage on changed lines, and a mutation-score floor for the booking domain.

> **Mini-challenge:** Shirish asks for one rule from that list, the one that would on its own have stopped Monday's deployment. Which do you give him?

<details><summary>Answer</summary>

None of them, honestly, and that's the useful answer. "No mocks for the database" puts the collation where a test *can* see it, but someone still has to write a test that sends `kx7Qp2` and then `KX7QP2`. "Concurrency gets tests" catches the overbooking only once a parallel test exists. The flaky-test rule makes a rerun leave a trace, but doesn't write the missing test either. Rules change *where* tests can look; people still decide *what* they look for.

</details>

## How it works under the hood

### A portfolio, not a pyramid poster

**In plain English:** different tests look at different things. A portfolio means you decide, for each kind of mistake your service can make, which kind of test is there to catch it, and how much speed and upkeep you're willing to pay for that.

The test pyramid says: many unit tests, fewer integration tests, very few end-to-end tests. It's a good starting point and a poor rule. The Angular track's [The pyramid and the trophy](#ng-testing/h-the-pyramid-and-the-trophy) explains the two shapes. For a .NET API that is mostly glue between HTTP, business rules and a database, most of the risk sits in the glue, so the middle of the portfolio carries more weight than the pyramid suggests.

Think of it like checking a new delivery van:

- **Unit tests** are checking each part on the bench: the brakes grip, the lights light.
- **Component tests** are driving the assembled van round the yard, with a real load, on a real surface.
- **Contract tests** are checking the van fits the loading bay at every depot, without driving it to each one.
- **Closed-box system tests** are a full test route with every depot open.
- **Smoke tests** in an environment are the first real drop on the morning route.

Each catches mistakes the others can't. A van that passes every bench check can still fail to fit the loading bay. Where the analogy breaks: a van is checked once before it goes into service, while your service changes every day, so every check runs again on every change and its cost is paid hundreds of times a week. That repeated cost is why the cheap layers exist at all.

```mermaid
flowchart TB
  subgraph PR["Every pull request, under 10 minutes"]
    U["Unit tests<br/>rules, calculations, state machines"]
    C["Component tests<br/>WebApplicationFactory plus Testcontainers"]
    K["Contract tests<br/>Pact consumer and provider"]
  end
  subgraph NIGHT["Nightly and before release"]
    A["Aspire closed-box tests<br/>whole local system"]
    M["Mutation testing<br/>booking domain"]
  end
  subgraph ENV["After each deployment"]
    S["Smoke tests<br/>real Azure SQL, identity, network"]
  end
  U --> C --> K --> A
  A --> M
  K --> S
```

*ParcelPath's test portfolio. The PR stage must stay fast enough that nobody is tempted to skip it.*

What each layer is for, and what it can't see:

| Layer | Catches | Can't catch | Typical speed |
|---|---|---|---|
| Unit | Wrong rules, edge cases, arithmetic, state transitions | Anything about the database, HTTP, DI, serialisation | Milliseconds per test |
| Component | Query translation, collation, constraints, transactions, races, middleware order, auth policies, JSON shape | Other services' real behaviour; Azure-only features | Tens to hundreds of ms per test, plus container start-up once |
| Contract | A provider change that breaks a consumer's expectation | Behaviour the consumer never asked about | Seconds |
| Aspire closed-box | Wiring between services, configuration, start-up order | Azure networking, managed identity, scale | Minutes |
| Smoke in environment | Real Azure SQL, identity, DNS, private endpoints, configuration | Most business logic | Minutes |

#### Worked example: which layer could have seen Monday's bugs?

Take the two regressions and ask each layer, honestly, whether it would have gone red:

| Layer | Overfilled slot (race) | Merged orders (collation) |
|---|---|---|
| Unit test with a mocked repository | No: one request at a time | No: the mock compares like C# |
| Component test, SQL Server container | Yes, if a parallel test exists | Yes, if a test sends two references differing by case |
| Contract test with `tracking-api` | No: the response shape was fine | No |
| Aspire closed-box test | Unlikely: one booking per scenario | Unlikely |
| Smoke test in Azure | No: one write per deployment | No |
| Twice-peak load test | No: an overbooking returns `201` quickly | No |

Only one row says yes, and only with a test someone thought to write. For a data-heavy API, the component layer is the cheapest place where the database's real behaviour is visible.

> **Boundary check:** a portfolio is a budget, not a guarantee. Every layer has a blind spot, and together they still miss behaviour that only appears at production data volumes or under real Azure faults; canaries, telemetry and the smoke suite cover that. And the right shape depends on the service: a pricing engine that is mostly rules deserves a classic pyramid, while a thin API over Azure SQL deserves a fat middle.

**Edge cases and exceptions:**

- **A shared library, not a service.** A NuGet package used by 40 services has no database or HTTP edge, so unit tests really are most of its portfolio. Add one compatibility test that builds the oldest consumer against the new version.
- **Logic that lives in SQL.** Stored procedures, views and triggers are invisible to unit tests. The old capacity procedure was logic in the database, so "nobody understood it" also meant "nobody tested it". Only a component test can pin its behaviour before you replace it.

> **Mini-challenge:** Sumedha wants the tracking page to show "Slot changed" when a booking's slot moved in the last 24 hours. `tracking-api` reads the moved-at time from `booking-api`. Where does each part of the testing go?

<details><summary>Answer</summary>

The 24-hour rule is pure logic: a unit test with `FakeTimeProvider`, including both clock-change weekends. The field crosses a service boundary, so the consumer's pact gains a `movedAt` field with an ISO 8601 UTC matcher, verified by `booking-api`. Inside `booking-api`, one component test proves the value comes back from SQL in UTC. No UI test is needed for the rule.

</details>

> **Interview tip:** When asked "unit or integration tests?", don't pick a side. Say what each catches, where your risk actually sits, and what you'd measure (escaped defects by cause, flaky rate, pipeline duration) to decide whether the mix is right.

### What a mock can't tell you: the Azure SQL behaviours that bit

**In plain English:** a mock answers the way you told it to. A database answers the way it was built to. When those two disagree, only a test against the real engine can tell you which one your code depends on.

**The everyday analogy:** rehearsing a wedding speech to a friend who has promised to laugh at every joke. They never mishear a name and never talk over you. The real room has an aunt who is hard of hearing and a best man who heckles. Where the analogy breaks: you at least know your friend is being kind, while a mock can be wrong in a way that looks exactly like being right.

ParcelPath's two regressions came from behaviours that live inside the database engine. The Databases track covers them in depth; here's what they mean for tests.

**Collation.** A collation decides how strings are compared and sorted. `SQL_Latin1_General_CP1_CI_AS` is case-insensitive (`CI`) and accent-sensitive (`AS`). It's the default for a new Azure SQL database, and in Azure SQL Database each database has its own data collation and a catalog collation for metadata, with no server collation. Consequences a C# mock won't reproduce:

- `WHERE RetailerOrderRef = 'KX7QP2'` matches `kx7Qp2`.
- A unique index on a CI column rejects `kx7Qp2` if `KX7QP2` exists.
- SQL Server ignores trailing spaces when comparing with `=`, so `'ABC'` equals `'ABC '`. C# doesn't.
- `ORDER BY` follows the collation's rules, not `string.CompareOrdinal`.

**Isolation.** Azure SQL Database has `READ_COMMITTED_SNAPSHOT` **on** by default, so ordinary `READ COMMITTED` reads see the last committed version of each row and don't wait for writers. SQL Server and Azure SQL Managed Instance default it to **off**, where readers take shared locks. Same T-SQL, different timing. Snapshot isolation (`ALLOW_SNAPSHOT_ISOLATION`) is also on by default in Azure SQL Database and off in SQL Server. The mechanics and anomalies are in [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) and [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow).

**Check-then-act.** "Read the count, decide, write" is a race under any isolation level below `SERIALIZABLE`, unless the write itself re-checks the condition. Under RCSI it's easier to hit because nobody blocks. The fixes are a single guarded statement (`UPDATE … WHERE BookedCount < Capacity`), an optimistic concurrency token, or a lock you take on purpose. The general pattern is in [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates); the EF Core side is in [Ch 4 · EF Core 10 data access and performance](#net-efcore).

**Query translation.** EF Core turns LINQ into SQL. Some LINQ can't be translated and throws at runtime; some translates into SQL with different semantics from the C# you'd expect, such as null comparison and string functions under a collation. The in-memory provider runs the C# version and never tells you.

#### Worked example: one lookup, two answers

Here's the fallback lookup from Monday, followed through the mock and through Azure SQL:

| Step | Mock: a `List<Booking>` with `==` | Azure SQL, `SQL_Latin1_General_CP1_CI_AS` |
|---|---|---|
| Stored already | Booking for `kx7Qp2` | Booking for `kx7Qp2` |
| A new request arrives with `KX7QP2` | Look up `KX7QP2` | Look up `KX7QP2` |
| Does the lookup find a row? | No: ordinal comparison | Yes: case-insensitive comparison |
| What the API does | Creates a second booking, `201 Created` | Replays the first order's booking |
| Test "a different order gets its own booking" | Passes | Fails |

Same code in both columns; only the thing it talked to changed.

> **Boundary check:** a real engine in a test proves behaviour, not performance or operations. It won't show a plan regression at production volumes, a failover mid-transaction or throttling at peak. And it only tests what the test asks: a container with production's collation still passes if no test sends two references that differ only by case.

**Edge cases and exceptions:**

- **Case-insensitive C# that won't translate.** `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` inside a LINQ query isn't translated by EF Core, so it throws against SQL Server and passes against a mock. Comparisons follow the column's collation; for a one-off use `EF.Functions.Collate`.
- **`datetime` rounds.** A `datetime` column stores time in steps of .000, .003 or .007 seconds, while a C# `DateTime` has 100-nanosecond ticks. An equality check on a round-tripped timestamp passes against a mock and fails against the engine. Use `datetime2` and compare with a tolerance.

> **Watch out!** Microsoft's own guidance on choosing a testing strategy for EF Core warns against the in-memory provider as a database fake, and the ASP.NET Core integration-testing docs recommend SQLite over it for in-memory testing. For ParcelPath even SQLite is the wrong cousin: it has different collation, locking and type rules from Azure SQL. If production is Azure SQL, test against SQL Server.

> **Mini-challenge:** to "make the lookup forgiving", someone proposes `.Where(b => b.RetailerOrderRef.ToUpper() == orderRef.ToUpper())`. Which test goes red, and what does the change cost that no test reports?

<details><summary>Answer</summary>

The case-sensitivity test in section 6 goes red, because the change puts Monday's bug back on purpose: `kx7Qp2` and `KX7QP2` become the same order again, now in code rather than in the collation. That's the test earning its keep. The silent cost is performance: wrapping the column in a function stops SQL Server using the unique index on `(RetailerId, RetailerOrderRef)` for a seek, so every lookup reads far more rows than it needs to, which you only notice at peak volume. Tests check answers, not query plans.

</details>

### The test frameworks in 2026: xUnit v3, MSTest and NUnit

**In plain English:** a test framework is the vocabulary you write tests in: how you mark a test, share set-up, feed it data and run tests side by side. The three .NET frameworks say the same things with different words.

**The everyday analogy:** three brands of kitchen scales. They all weigh flour, and arguing over which is best costs more than the flour; what matters is that the whole kitchen uses one. Where the analogy breaks: two behaviours do change results, not just labels: how long a test class instance lives, and what runs in parallel by default.

All three mainstream frameworks are healthy and all three run on Microsoft.Testing.Platform. Pick one for the organisation and stop debating it.

| | xUnit v3 | MSTest 4 | NUnit 4 |
|---|---|---|---|
| Current line | `xunit.v3` 4.0.x (4.0.4, 4 December 2026) | MSTest 4.x (`MSTest.Sdk` 4.4.0) | NUnit 4.x with `NUnit3TestAdapter` |
| Test instance | New class instance per test | One instance per test by default | One instance per fixture by default |
| Set-up | Constructor and `IAsyncLifetime` | `[TestInitialize]`, `[ClassInitialize]`, `[AssemblyInitialize]` | `[SetUp]`, `[OneTimeSetUp]` |
| Shared expensive things | Class, collection and **assembly fixtures** | Class and assembly initialise methods | `[OneTimeSetUp]`, `[SetUpFixture]` |
| Data-driven | `[Theory]` with `[InlineData]`, `[MemberData]`, `MatrixTheoryData` | `[DataRow]`, `[DynamicData]` | `[TestCase]`, `[TestCaseSource]` |
| Built-in retry | No | `[Retry]` | `[Retry]` |
| Runner | MTP v2 by default from 4.0 | MTP by default with `MSTest.Sdk` | MTP via `EnableNUnitRunner` |

What changed for xUnit users, because most ParcelPath services were on xUnit v2:

- **v3 test projects are executables.** You can `dotnet run` a test project, and it hosts its own runner.
- **`TestContext.Current`** gives the running test its metadata and a **cancellation token** that fires when the run is cancelled or times out. Pass it into every async call in a test.
- **Assembly fixtures** (`[assembly: AssemblyFixture(typeof(...))]`) share one expensive object, such as a set of containers, across every test class in the assembly.
- **Dynamic skip** (`Assert.Skip`, and `SkipUnless`/`SkipWhen` on `[Fact]`), **explicit tests** that run only when asked for, and `MatrixTheoryData` for combinations.
- **v3 4.0 (August 2026)** dropped MTP v1 for MTP v2, added Native AOT support, opt-in full parallelisation (down to method level) and class and method orderers. It's a major version, so custom orderers and some parallelisation settings break; read the release notes before upgrading.
- **xUnit v2 is legacy.** It doesn't run in the new `dotnet test` MTP mode, so it blocks the switch.

#### Worked example: moving `Booking.UnitTests` from xUnit v2 to v3

Here's what actually changed in the first project Yatin's team migrated:

| Before, xUnit v2 | After, xUnit v3 | Why it matters |
|---|---|---|
| `xunit` package and a VSTest adapter | `xunit.v3` package | v2 can't run in the MTP mode of `dotnet test` |
| Class library | Executable (`OutputType` is `Exe`) | The project hosts its own runner |
| `IAsyncLifetime` returning `Task` | `IAsyncLifetime` returning `ValueTask` | Every fixture's signature changes, a mechanical edit |
| A collection fixture for the containers | An assembly fixture | One set of containers for every class, not per collection |

The unit project moved in an afternoon; the component project took two days, nearly all of it fixtures.

> **Boundary check:** one framework standardises the vocabulary, not the quality. Badly isolated tests are flaky in all three. And a migration is only cheap if your fixtures are simple: custom orderers and parallelisation settings are exactly what xUnit v3 4.0 changed.

**Edge cases and exceptions:**

- **Parallel defaults differ.** xUnit runs test classes in parallel by default and the tests within a class one at a time. MSTest and NUnit run serially unless you opt in (`[assembly: Parallelize]`, `[Parallelizable]`). A suite moved from MSTest to xUnit can start flaking on day one, because tests that shared data never ran at the same moment before. Fix the data sharing first, then switch parallelism on.
- **A new instance per test hides shared state, until it's static.** In xUnit a field set in one test is gone by the next, but a `static` field, a static cache or a static `HttpClient` lives for the whole process and leaks across tests. Treat every `static` in test code as a review question.

> **Interview tip:** If a panel asks "xUnit or MSTest?", the principal-level answer is "one framework across the estate, on MTP, chosen by what the teams already know, because the expensive part is fixtures, data and environments, not attribute names". Then say what you'd standardise: fixture patterns, naming, traits for categories and how quarantine works.

### Microsoft.Testing.Platform and the new dotnet test

**In plain English:** with MTP, each test project becomes its own small program that knows how to run its tests. `dotnet test` turns into a coordinator: it builds those programs, starts them and gathers what they report.

**The everyday analogy:** VSTest was a theatre with a resident stage crew, and every touring company's script went through the theatre's own adapter. MTP turns each test project into a touring company that brings its own stage, lights and crew, so it can perform anywhere, even in a field (`dotnet run`). `dotnet test` is the festival organiser who books the slots and collects the reviews. Where the analogy breaks: each company brings different kit, which is why command-line options differ per framework and extension.

For fifteen years, `dotnet test` drove **VSTest**: an external host (`vstest.console`) loaded your test DLL through an adapter. **Microsoft.Testing.Platform (MTP)** turns that inside out. The test framework and the runner are compiled into your test project, which becomes a small executable. Features such as TRX reports, code coverage, retries and hang dumps are **extensions**: NuGet packages you reference, which add command-line options.

```mermaid
flowchart LR
  CLI["dotnet test<br/>MTP mode in .NET 10 SDK"] --> P1["Booking.UnitTests<br/>executable"]
  CLI --> P2["Booking.ComponentTests<br/>executable"]
  subgraph INSIDE["Inside each test executable"]
    FW["Test framework<br/>xUnit v3"]
    EXT["Extensions<br/>TRX, coverage, retry, hang dump"]
    PLAT["Microsoft.Testing.Platform<br/>host and command line"]
  end
  P2 --- PLAT
  PLAT --- FW
  PLAT --- EXT
  P1 --> R["TRX, coverage and logs<br/>results directory"]
  P2 --> R
```

*Every test project carries its own runner. `dotnet test` builds them, starts them and gathers their results.*

What the **.NET 10 SDK** changed:

- `dotnet test` now has **two modes**. **VSTest mode** is still the default. **MTP mode** is new in the .NET 10 SDK and runs only MTP test projects.
- You switch a repository to MTP mode in `global.json`, with `"test": { "runner": "Microsoft.Testing.Platform" }`. From .NET 11 the `DOTNET_TEST_RUNNER` environment variable can do the same.
- In MTP mode you name what to test with `--project`, `--solution` or `--test-modules` (which takes globs), and you pass MTP options such as `--report-trx` directly. The extra `--` becomes optional.
- The old bridge (running MTP projects in VSTest mode with `TestingPlatformDotnetTestSupport`) is now legacy, and with MTP v2 on the .NET 10 SDK it's no longer supported. Remove that property, and `TestingPlatformCaptureOutput` and `TestingPlatformShowTestsFailure`, when you migrate.
- A project that supports only VSTest **errors** in MTP mode. That's how you find the stragglers.

> **Watch out!** Options are per framework and per extension. xUnit filters with `--filter-trait`, MSTest with `--filter`, and an option such as `--hangdump` only exists in projects that reference the hang-dump extension. A solution that mixes frameworks fails with "invalid command-line arguments" when you pass one framework's option to all of them. Route options with the `TestingPlatformCommandLineArguments` MSBuild property and conditions, or, better, use one framework.

Extensions ParcelPath uses, all real packages:

| Need | Package | Option |
|---|---|---|
| TRX for Azure DevOps | `Microsoft.Testing.Extensions.TrxReport` | `--report-trx` |
| Coverage | `Microsoft.Testing.Extensions.CodeCoverage` | `--coverage`, `--coverage-output-format cobertura` |
| Retries for integration tests | `Microsoft.Testing.Extensions.Retry` | `--retry-failed-tests 2` |
| Dumps when a test hangs or crashes | `Microsoft.Testing.Extensions.HangDump`, `…CrashDump` | `--hangdump`, `--crashdump` |
| Guard against "0 tests ran" | Built in | `--minimum-expected-tests` |

When the projects use `Microsoft.Testing.Platform.MSBuild` (the MSTest, NUnit and xUnit runners bring it in), installing an extension package registers it automatically.

#### Worked example: switching the booking repository

Tushar switched `booking-api`'s repository on Friday afternoon. In order:

1. Added the `"test"` section to `global.json` and ran `dotnet test --solution ParcelPath.Booking.slnx` locally.
2. One project errored at once: an old xUnit v2 project of migration tests. That error is the feature: MTP mode refuses to guess.
3. Migrated it to xUnit v3 and removed `TestingPlatformDotnetTestSupport` from `Directory.Build.props`.
4. Added `--minimum-expected-tests`. It failed one project whose trait filter had a typo and matched nothing: "passing" with zero tests for a month.

> **Boundary check:** MTP mode is switched on for a whole directory tree through `global.json`, so every test project under it must be an MTP project. And MTP changes the runner, not the tests: a flaky test is just as flaky as an executable.

**Edge cases and exceptions:**

- **Zero tests is a failure.** An MTP test application exits with a non-zero code when no tests ran (exit code 8 in the documented table), which surprises a team whose filter legitimately excludes everything in one project. Use `--ignore-exit-code 8` only for that project, and check the exit-code table for the versions you pin.
- **Running the executable directly skips the build.** `dotnet run` builds, but starting the compiled test executable from `bin` after switching branches runs yesterday's tests. In pipelines, always go through `dotnet test`.

> **Mini-challenge:** in MTP mode, a pipeline runs `dotnet test --solution ParcelPath.Booking.slnx --filter-trait "Category=Concurrency"`. The solution has three xUnit v3 projects and one MSTest project. What happens?

<details><summary>Answer</summary>

The run fails. The MSTest project doesn't know `--filter-trait` (MSTest filters with `--filter`), so it rejects the command line as invalid. Even if it accepted it, the xUnit projects with no concurrency tests would run zero tests and exit non-zero. Route the option with `TestingPlatformCommandLineArguments` and conditions in each project, put the concurrency tests in their own project as ParcelPath did, or, simplest, standardise on one framework.

</details>

### WebApplicationFactory: the whole service, in memory

**In plain English:** `WebApplicationFactory` starts your real API inside the test process, so a test can send it HTTP requests without a network. Everything from routing to the database call is real, unless you deliberately swap it.

**The everyday analogy:** a full dress rehearsal on the real stage, with the real set, lights and cues, but no audience and no box office. Where the analogy breaks: some real problems live at the box office. `TestServer` has no sockets, no TLS and no ingress, so anything about the network is outside the rehearsal.

`WebApplicationFactory<TEntryPoint>`, from `Microsoft.AspNetCore.Mvc.Testing`, starts your real `Program` (its DI container, configuration, middleware pipeline and endpoints) on an in-memory **`TestServer`**. `CreateClient()` returns an `HttpClient` wired straight into that server: no ports, no sockets, but every byte goes through your real pipeline.

```mermaid
sequenceDiagram
  participant T as Test
  participant F as WebApplicationFactory
  participant H as TestServer and real Program
  participant DB as SQL Server container
  T->>F: CreateClient
  F->>H: Build host with test overrides
  T->>H: POST /v1/bookings
  H->>H: Middleware, auth, validation, endpoint
  H->>DB: Real EF Core SQL
  DB-->>H: Rows, constraints, collation rules
  H-->>T: 201 Created with JSON body
  T->>DB: Assert final state directly
```

*A component test exercises the real pipeline and the real database, and checks both the response and the data.*

You change only the edges:

- **`ConfigureWebHost`** in a subclass sets the environment, configuration (such as the container's connection string) and services.
- **`ConfigureTestServices`** replaces registrations after the app's own, so a test can swap `TimeProvider` for a `FakeTimeProvider`, or add a test authentication scheme.
- **`WithWebHostBuilder`** makes a one-off variation for a single test.

What changed in .NET 10:

- **No more `public partial class Program`.** Top-level statements generate an `internal` `Program`, so test projects used to need that line. In .NET 10 a source generator adds it, and an analyser suggests removing your explicit one.
- **`UseKestrel()`** on the factory runs the app on real Kestrel instead of `TestServer`, for tests that need a real socket, such as a browser driven by Playwright or a Pact provider verifier. Pass port 0 for a dynamic port and read the bound address back. It arrived with the .NET 10 testing package, as far as we can tell; check the current docs.

> **Watch out!** Replacing the database with a fake inside `ConfigureTestServices` is the move that recreated ParcelPath's blind spot. Keep the real `DbContext` registration and point its connection string at a real engine instead. Replace only things that are genuinely outside the service: other services' HTTP APIs, the clock and authentication.

#### Worked example: what's real in a `booking-api` component test

| Part of the service | In a component test |
|---|---|
| Routing, middleware order, validation, problem details | Real |
| DI container and lifetimes | Real, except the two swaps below |
| EF Core, migrations and SQL | Real, against the SQL Server container |
| Redis cache and blob storage | Real, in containers |
| Clock | Swapped: `FakeTimeProvider` |
| Authentication | Swapped: a test scheme that issues a retailer principal |
| Network, TLS, Container Apps ingress, managed identity | Absent |

The last row is why the smoke suite exists.

> **Boundary check:** a factory test proves the service's insides work together. It doesn't prove the service starts in Azure: configuration from App Configuration and Key Vault, managed identity and health probes behind Container Apps ingress are all outside the box.

**Edge cases and exceptions:**

- **Hosted services start too.** A `BackgroundService` that drains a Service Bus queue starts with the factory and tries to connect. Remove it in `ConfigureTestServices`, or point it at the Service Bus emulator container on purpose.
- **Configuration read early.** Values read in `Program.cs` before `builder.Build()` may not see overrides added through `ConfigureAppConfiguration`. `UseSetting`, which ParcelPath uses, applies earlier. If a setting "won't override", check when `Program` reads it.

> **Mini-challenge:** which of these would a `booking-api` component test catch? (a) Middleware order puts the rate limiter before authentication, so anonymous callers use up a retailer's quota. (b) A proxy rule in front of the service drops the `Idempotency-Key` header. (c) A serializer option change renames `slotStart` to `SlotStart` in the JSON.

<details><summary>Answer</summary>

(a) and (c): middleware order and JSON shape are inside the real pipeline that `TestServer` runs. (b) is outside the process, so it belongs to the smoke suite, which should send a retried booking with a key and check it replays.

</details>

### Testcontainers: real dependencies you throw away

**In plain English:** Testcontainers lets a test start a real database or cache in Docker, use it, and throw it away. Every run begins from a clean, known version of the real thing.

**The everyday analogy:** hiring a fresh, fully equipped kitchen for the afternoon instead of sharing the office kitchenette. Nobody else's pans, nothing mysterious in the fridge, and when you hand back the keys it's cleaned for you. Where the analogy breaks: hiring takes a while, so you hire one kitchen per test assembly and give each cook their own shelf ("isolate by data" below).

**Testcontainers for .NET** starts Docker containers from test code, waits until they're ready, hands you a connection string and removes them afterwards. Current packages are in the 4.x line (`Testcontainers` 4.17.0 in November 2026), with modules including:

| Dependency at ParcelPath | Module package | Image to pin |
|---|---|---|
| Azure SQL Database | `Testcontainers.MsSql` | `mcr.microsoft.com/mssql/server`, a 2022 or 2025 tag |
| Blob storage for label PDFs | `Testcontainers.Azurite` | `mcr.microsoft.com/azure-storage/azurite` |
| Azure Managed Redis | `Testcontainers.Redis` | `redis`, matching your engine version |
| Service Bus | `Testcontainers.ServiceBus` | Service Bus emulator image |

The pattern that keeps them fast:

1. **Start once per test assembly**, not per test. In xUnit v3 that's an assembly fixture; in MSTest an `[AssemblyInitialize]`; in NUnit a `[SetUpFixture]`. Start-up is seconds; a test should be milliseconds.
2. **Isolate by data, not by container.** Each test creates its own retailer, slot and order references with unique values, so tests can run in parallel against one database.
3. **Pin image tags.** `latest` changes under you; a new SQL Server cumulative update is a change you want to choose.
4. **Build agents need a container runtime.** Microsoft-hosted Ubuntu agents have Docker. Managed DevOps Pools and self-hosted agents need it in the image; [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) covers the pools.

#### Worked example: why "once per assembly" matters

Illustrative numbers for `Booking.ComponentTests`, with 600 tests in 40 classes and about 12 seconds to start SQL Server, Azurite and Redis together:

| Containers started | Start-up cost | Plus the tests themselves |
|---|---|---|
| Per test | 600 × 12 s = 2 hours | Nobody waits for this |
| Per class | 40 × 12 s = 8 minutes | Already over the PR budget |
| Per assembly | 12 s once | About 4 minutes in parallel |

Same tests, same containers: two hours or four minutes, decided by one design choice.

> **Boundary check:** a container gives you the engine, not the service around it: no Azure SQL tiers, no Entra, no geo-replicas, no throttling. And it needs a container runtime wherever tests run, which rules out some locked-down agents and laptops.

**Edge cases and exceptions:**

- **Started isn't ready.** The SQL Server module waits until the engine accepts queries. A generic container or a custom image needs its own wait strategy, or the first test meets a half-started engine. That's the "container or port start-up" slice of the flaky pie chart.
- **The clean-up helper.** Testcontainers starts a small "Ryuk" container that removes leftovers if the test process crashes. Some locked-down environments block it; turning it off (`TESTCONTAINERS_RYUK_DISABLED`) means crashed runs leave containers running, so the agent needs its own clean-up step.

### Making the container behave like Azure SQL

**In plain English:** SQL Server in a container is the same engine family as Azure SQL Database, but with different defaults. You make it production-like by copying production's settings into it, and you write down the differences you can't remove.

**The everyday analogy:** an understudy who has learned the lead's lines, moves and costume. Close enough to rehearse every scene with. Still a different person, and nobody confuses them on opening night. Where the analogy breaks: you can't change an understudy's voice, but you can change most of a container's settings, so the job is to find out which ones matter and copy them.

A SQL Server container is a close cousin of Azure SQL Database, not a twin. Close the gaps you can, and know the ones you can't.

**Copy, don't guess.** Read the production database's settings and apply them to the test database. Collation and compatibility level are per database; RCSI and snapshot isolation are database options.

```sql
-- Run against production (read-only) to capture the settings to copy
SELECT name, collation_name, compatibility_level,
       is_read_committed_snapshot_on, snapshot_isolation_state_desc
FROM sys.databases
WHERE name = DB_NAME();
```

Then create the test database with the same values (the full fixture is in section 3 of the implementation):

```sql
CREATE DATABASE slots COLLATE SQL_Latin1_General_CP1_CI_AS;
ALTER DATABASE slots SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE slots SET ALLOW_SNAPSHOT_ISOLATION ON;
ALTER DATABASE slots SET COMPATIBILITY_LEVEL = 160; -- use production's value
```

#### Worked example: same T-SQL, two sets of defaults

| Setting | Fresh SQL Server container | Azure SQL Database | What goes wrong in tests if you don't copy it |
|---|---|---|---|
| `READ_COMMITTED_SNAPSHOT` | Off | On | Readers block behind writers, so races hit at different rates and new waits appear |
| `ALLOW_SNAPSHOT_ISOLATION` | Off | On | A transaction at `IsolationLevel.Snapshot` fails in the container and works in Azure |
| Compatibility level | The image's newest | Whatever production chose | Query plans and some T-SQL behaviour differ |

Gaps a container can't close, which the smoke suite in the test environment covers:

- **Microsoft Entra authentication and managed identity.** The container uses SQL logins. [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity) covers the real thing.
- **Transient faults, failovers and throttling.** Azure SQL drops connections during reconfiguration; your retry policy is only exercised for real in Azure, or with deliberate fault injection.
- **Azure-only features**, such as serverless auto-pause, Hyperscale behaviour and geo-replicas. Whether a given SQL Server image matches Azure SQL's newer engine features, such as optimized locking, depends on the version; check the current docs before relying on it.
- **Performance.** A container on a build agent tells you nothing about query plans under production data volumes.

The same thinking applies to the other containers. Azurite implements the Blob, Queue and Table APIs but not every feature or error of a real storage account. A Redis container is open-source Redis, while Azure Managed Redis has its own clustering policy and modules; test your cache logic in the container and your connection and cluster behaviour in the environment.

> **Boundary check:** copying settings closes the gaps you can name. It can't close the ones that live in the platform, so anything the smoke suite doesn't exercise in Azure is still a belief.

**Edge cases and exceptions:**

- **The compatibility ceiling.** SQL Server 2022 supports levels up to 160, and SQL Server 2025 adds 170. If production moves to 170 while the pinned image is 2022, the fixture's `ALTER DATABASE` fails loudly, which is what you want. Upgrade the image in the same PR as the recorded value.
- **Temp tables and the server collation.** Temp tables take tempdb's collation, which in a container is the server's. If production's database collation differs from the container's server default, a join between a temp table and a real table can hit a collation conflict in one environment and not the other. Set the container's server collation with the `MSSQL_COLLATION` environment variable, and check how Azure SQL treats temp tables in the current docs.

> **Mini-challenge:** by mistake, the fixture leaves RCSI off. You run the parallel capacity test against the *old* check-then-act code. Compared with an Azure-like database, do you expect more overbookings or fewer, and why does that matter?

<details><summary>Answer</summary>

Usually fewer. With RCSI off, the `COUNT` takes shared locks and can wait behind another request's uncommitted insert, narrowing the gap between read and write. The race hits less often, so the test may pass on buggy code: the dangerous direction, and the reason section 3 guards the RCSI setting.

</details>

> **Try this yourself:** In a scratch test, create two databases in one SQL Server container, one with RCSI on and one with it off. Run the same "count then insert" code from 20 parallel tasks against each. Count the overbookings, and notice the difference in how often the race hits and how the timing changes.

### Aspire testing: the closed box

**In plain English:** Aspire testing starts your whole local system, every service and its dependencies as the app host describes them, and lets a test use it from the outside, the way a caller would.

**The everyday analogy:** a fire drill for the whole building. Everyone leaves by the real stairs and gathers at the real assembly point, so you learn whether the doors, signs and alarms work together. You don't learn whether a particular extinguisher works; that's a separate check on the extinguisher.

`booking-api` doesn't work alone. It publishes `BookingConfirmed` to Service Bus, `label-print`, the Azure Functions app, renders a PDF into Blob storage, and `tracking-api` shows the slot to the customer. [Ch 8 · Aspire for local development and deployment](#net-aspire) introduced ParcelPath's Aspire app host, which starts all of that locally.

`Aspire.Hosting.Testing` (version 17.0.1 at the time of writing, targeting .NET 10 and 11) starts that same app host from a test with `DistributedApplicationTestingBuilder.CreateAsync<Projects.ParcelPath_AppHost>()`. The builder disables the dashboard and randomises ports. You get an `HttpClient` for a named resource with `app.CreateHttpClient("booking-api")`, and wait for it with `app.ResourceNotifications.WaitForResourceHealthyAsync(...)`. There are templates for xUnit, MSTest and NUnit (`aspire-xunit`, `aspire-mstest`, `aspire-nunit`).

Know what it is and isn't:

- **It's closed-box.** Services run as separate processes. You can't replace a service's DI registrations or reach inside it; you influence it only through configuration and environment variables. Aspire's docs say so plainly.
- **It's wiring, not logic.** Use it for "a booking made through the API reaches the tracking page and produces a label", not for capacity edge cases.
- **It's slow-ish.** Starting a dozen resources takes minutes, so ParcelPath runs it nightly and before release, not on every PR.

> **Aha!** `WebApplicationFactory` and Aspire testing aren't rivals. The factory opens one service and lets you swap its insides. Aspire starts many services and won't let you touch their insides. Use the factory for depth, Aspire for breadth.

#### Worked example: the wiring bug only the closed box sees

Suppose a PR renames the Service Bus topic in `booking-api`'s configuration and forgets `label-print`. `booking-api`'s component tests pass: they check a message is published. `label-print`'s tests pass: they feed it a message directly. The pact is about HTTP, so it passes too. The nightly Aspire test books a slot, waits for a label PDF and times out after three minutes: one red test, caused by a name in two config files.

> **Boundary check:** closed-box tests prove things are connected, not that each thing is right, and they run against local containers and emulators, not Azure. A green nightly run says "the parts talk to each other here", nothing about private endpoints, identity or scale.

**Edge cases and exceptions:**

- **"Healthy" isn't "ready for my scenario".** A resource can report healthy before its consumer has subscribed, so the first message is missed. Wait for the outcome you care about (poll for the label or the tracking view, with a deadline), never for a fixed number of seconds.
- **Leftover state.** Data volumes and long-lived containers configured in the app host for local development can carry yesterday's data into today's test, so a test passes only because the data is already there. Check how your app host's container lifetimes and volumes apply under the testing builder, and create fresh data per test.

### Contract tests between services

`tracking-api` calls `booking-api` for the booked slot on every tracking page view. At peak that's millions of calls an hour. If the slots team renames `slotStart` to `windowStart`, both services' own tests pass and the tracking page breaks.

**The everyday analogy:** a plug and a socket made in different factories. Each factory checks its part against the same published standard, so they fit the first time they meet. Where the analogy breaks: plug standards last decades, while a pact changes whenever a consumer needs something new, which is why it needs versions and a broker.

A **contract test** catches this without deploying both. In **consumer-driven contract testing** with Pact:

1. The **consumer** (`tracking-api`) writes a test against a Pact mock server, saying "when I send this request, I need a response with at least these fields of these types". Running it produces a **pact file**: the contract.
2. The pact file is published to a **broker** (the open-source Pact Broker or a hosted one).
3. The **provider** (`booking-api`) runs a **verifier** in its own pipeline that replays every consumer's requests against the real provider and checks the responses. Provider states ("booking BK-1001 exists") are set up through a test-only endpoint.
4. Before deploying either side, a **can-i-deploy** check asks the broker whether this version is compatible with what's deployed in the target environment.

```mermaid
sequenceDiagram
  participant Cons as tracking-api pipeline
  participant Brk as Pact Broker
  participant Prov as booking-api pipeline
  Cons->>Cons: Consumer test against Pact mock server
  Cons->>Brk: Publish pact for tracking-api version
  Prov->>Brk: Fetch pacts for deployed and main consumers
  Prov->>Prov: Verify pacts against real provider
  Prov->>Brk: Publish verification result
  Cons->>Brk: can-i-deploy to production
  Brk-->>Cons: Yes, verified by deployed provider
```

*The contract travels through the broker, so neither team has to run the other's service.*

`PactNet` is the .NET implementation. Version 5 added Pact Specification v4 and combined HTTP and message pacts in one file; 5.1.0 is current at the time of writing. Messages matter for ParcelPath too, because `BookingConfirmed` is a contract with `label-print`. The Messaging track's [Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) covers schema-based contracts for events, and the Angular track's [Contract tests with the .NET API](#ng-testing/h-contract-tests-with-the-net-api) shows the same idea from the front end.

The same applies in the other direction at `carrier-gateway`, which consumes carriers' APIs. Carriers won't run your verifier, so the gateway's tests replay recorded carrier responses, and a nightly job checks those recordings against each carrier's sandbox. When a recording no longer matches, the contract has moved and someone reads the carrier's change notes.

For the **public** retailer API, consumer-driven contracts don't work: you don't control the retailers' code, and you can't ask each of them to publish a pact. There, the contract is your OpenAPI document. Generate it at build time, diff it against the version on `main`, and fail the PR on breaking changes (a removed field, a new required field, a narrowed type) unless the API version changes. Devika's team owns the decision when a break is deliberate.

> **Watch out!** Contract tests check shape and agreed meaning, not behaviour. A pact that says "`slotStart` is a string" passes when `slotStart` is in the wrong time zone. Put the meaning in the contract with matchers (an ISO 8601 UTC pattern) and in the provider's own component tests.

> **Boundary check:** consumer-driven contracts protect only consumers that publish pacts. A team that calls `booking-api` without one is invisible to the verifier, so "all pacts verified" means "all *known* consumers are safe".

**Edge cases and exceptions:**

- **Over-specified consumers.** A pact that demands exact values (`"bookingId": "BK-1001"`) instead of type matchers breaks on every harmless provider change, and teams soon stop trusting it. Match types and formats; pin exact values only where the meaning depends on them.
- **A new expectation breaking the provider's build.** When a consumer publishes a pact for a field that doesn't exist yet, the provider's PR goes red for work it hasn't been asked to do. Pact's "pending pacts" feature reports such a pact without failing the provider build until it has passed once; check your broker's docs.

### Test data: builders, ownership and no production copies

**The everyday analogy:** labelled shelves in a shared office fridge. Everyone uses the same fridge, but you only eat from your own shelf, so nobody's lunch disappears and nobody has to empty the fridge between lunches.

Most flaky tests at ParcelPath came from shared data. The rules now:

- **Each test owns its data.** It creates the retailer, slot and booking it needs, with unique identifiers (a GUID suffix or a per-test sequence), and asserts only on its own rows. Tests can then run in parallel against one database without cleaning up between them.
- **Builders, not fixtures files.** A `SlotBuilder` with sensible defaults (`capacity 12, tomorrow 08:00–10:00 London`) lets a test state only what matters to it: `new SlotBuilder().WithCapacity(1).Build()`.
- **Reference data is seeded once**, by the same EF Core migrations production uses, so the schema under test is the schema you ship. Migrations themselves get a test: apply them to an empty database and to a copy of the previous schema. The expand-and-contract rules are in [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases).
- **Random data uses a fixed, printed seed.** If you use a fake-data generator, log the seed so a failure can be replayed exactly.
- **Never copy production data into tests.** Harshad's rule, and UK GDPR's: synthetic data only, including names and postcodes. If a production bug needs a reproduction, rebuild its shape synthetically.
- **Reset only when you must.** For suites that can't avoid shared tables, a reset tool (such as Respawn) deleting rows between test classes is faster than recreating the database, but it forces those classes to run serially.

> **Boundary check:** per-test data isolates rows, not the database. Database options and reference tables a test edits are still shared; such tests need their own database or a serial collection.

**Edge cases and exceptions:**

- **Whole-table assertions.** "There are 12 bookings today" passes alone and fails when 30 other tests run in parallel. Assert on your own slot's rows, filtered by your unique suffix.
- **Identity values.** Never assert that a new row gets ID 1, or the next number: identity caches and parallel inserts make the sequence unpredictable. Read back the ID you were given.

### Time as a dependency: TimeProvider

ParcelPath's booking rules are full of time: a slot can be booked until 22:00 London time the day before; a held slot is released after ten minutes; a retailer's rate limit resets hourly. Code that calls `DateTime.UtcNow` can't be tested at 21:59 on the night the clocks change.

**The everyday analogy:** the clock on a theatre set. The stage manager can wind it to 21:59 for the last scene, or jump it forward an hour, and the actors play to whatever it says. `TimeProvider` is that clock for your code; `FakeTimeProvider` hands the key to the test.

`System.TimeProvider` (built into .NET 8 and later, and available as `Microsoft.Bcl.TimeProvider` for older targets) is the abstraction:

- `GetUtcNow()` and `GetLocalNow()` for wall-clock time, and `LocalTimeZone`.
- `GetTimestamp()` and `GetElapsedTime()` for measuring durations.
- `CreateTimer(...)` for timers, returning an `ITimer`.
- `Task.Delay(TimeSpan, TimeProvider)`, `Task.WaitAsync(TimeSpan, TimeProvider)` and `new CancellationTokenSource(TimeSpan, TimeProvider)` all accept one.

In production you register `TimeProvider.System` as a singleton. In tests, **`FakeTimeProvider`** from the `Microsoft.Extensions.TimeProvider.Testing` package lets you set the time, advance it manually, or advance it automatically on every read. Advancing it fires due timers and completes due delays, so a ten-minute hold expiry runs in microseconds.

> **Watch out!** UK time isn't UTC for half the year. British Summer Time in 2026 ran from Sunday 29 March to Sunday 25 October. A cut-off coded as "22:00 UTC" is 23:00 in London all summer. Convert with `TimeZoneInfo.FindSystemTimeZoneById("Europe/London")` and test both sides of both clock changes. The Systems Design track explains why clocks across machines can't be trusted at all in [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust).

> **Boundary check:** `TimeProvider` controls only code that asks it. A `SYSUTCDATETIME()` default in SQL, a third-party library's timer, an SDK's retry delay or a plain `Task.Delay(ttl, ct)` all still run on real time.

**Edge cases and exceptions:**

- **Times that happen twice or never.** On 25 October 2026, 01:30 London time happened twice; on 29 March 2026 it never happened. Converting such a local time to UTC needs a rule, so check `TimeZoneInfo.IsAmbiguousTime` and `IsInvalidTime`, and put both dates in the tests.
- **Missing time zone data.** Minimal Linux images can lack the time zone database, so `FindSystemTimeZoneById("Europe/London")` throws in the container and works on a laptop. Install the zone data in the image, or check what your base image ships.

> **Mini-challenge:** `SlotHolds.ReleaseAfterAsync` is "simplified" to `await Task.Delay(ttl, ct)`. The hold test advances the fake clock by ten minutes. What happens?

<details><summary>Answer</summary>

The test hangs. That overload of `Task.Delay` uses the real clock, so it waits ten real minutes, whatever the fake says. The run stalls until the test's cancellation fires or the hang-dump timeout produces a dump. Passing `time` to `Task.Delay` is what connects the delay to the fake clock.

</details>

### Flaky tests: causes, quarantine and retries

A **flaky test** gives different results without any change to the code or environment. One flaky test is a nuisance. Many make the whole suite untrustworthy, because people learn that red means nothing.

The maths is unkind. If a suite has *n* tests and each fails spuriously with probability *p*, a run fails spuriously with probability 1 − (1 − *p*)^*n*. ParcelPath's 60 shared-database tests failing 8% of runs means each flaked about once in 720 runs. No single test looked bad; together they made one run in twelve red.

How you control it:

1. **Detect.** A test that fails and then passes on retry, with no change, is flaky. Azure DevOps **flaky test management** (Project settings, Test management) can detect this, either by its system detection (reruns inside the VSTest task, or "rerun failed jobs") or by your own logic through its REST API. MTP's retry extension (from MTP 2.4) reports flaky and retried counts separately.
2. **Quarantine fast.** Move the test out of the gating run within a day: tag it, keep running it in a non-gating job so you still see whether it passes, and open a work item with an owner.
3. **Fix or delete within a deadline.** ParcelPath's deadline is ten working days. A test nobody will fix is deleted, and the risk it covered is written down so someone decides whether it needs a better test.
4. **Fix causes, not symptoms.** Shared state gets per-test data. `Thread.Sleep` and fixed waits become waits on a condition with a timeout. `DateTime.UtcNow` becomes `TimeProvider`. Calls to external sandboxes become contract tests or local fakes.

```mermaid
stateDiagram-v2
  [*] --> Gating
  Gating --> Suspect: fails then passes on retry
  Suspect --> Quarantined: confirmed flaky, ticket and owner
  Suspect --> Gating: real failure, code fixed
  Quarantined --> Fixed: root cause removed
  Quarantined --> Deleted: deadline passed, risk recorded
  Fixed --> Gating: 50 clean runs in quarantine job
  Deleted --> [*]
```

*A flaky test has a lifecycle with an exit. "Quarantined forever" isn't one of the states.*

**Retries are a tool with a sharp edge.** The MTP retry extension (`Microsoft.Testing.Extensions.Retry`) reruns failed tests in a new process, up to a limit, and can stop retrying when too many tests fail (`--retry-failed-tests-max-percentage` or `--retry-failed-tests-max-tests`), which is what you want when the build is genuinely broken. MSTest and NUnit also have in-process `[Retry]` attributes. ParcelPath's rules:

- **Never retry unit tests.** A unit test that flakes has a bug: shared static state, real time or test order.
- **Retry component tests at most twice**, with the max-tests cap, and publish every retry-pass as flaky, so it appears in the quarantine report rather than disappearing.
- **A retry can't hide a race.** A concurrency test that fails once in three is reporting a one-in-three race. Retries would make it green two times in three. Those tests are excluded from retries by category.

The Angular track's [Retries and the flaky-test quarantine policy](#ng-testing/h-retries-and-the-flaky-test-quarantine-policy) and the Agentic track's [Flaky tests and quarantine](#agentic-testing-review/h-flaky-tests-and-quarantine) apply the same policy to browser tests and to AI agents that fix builds.

> **Boundary check:** quarantine is a holding pen, not a fix. It keeps the gate trustworthy, and hides whatever the test was guarding until it's back, which is why some test kinds are never quarantined.

**Edge cases and exceptions:**

- **The flake that's a real bug.** A test that fails one run in ten may be telling the truth about a race in production code. Before quarantining, ask whether the failure could be real; for anything touching shared state, assume it is.
- **Agent-specific flakes.** A test that formats `4.99` passes on a UK agent and fails on one whose culture writes `4,99`. Set `CultureInfo.InvariantCulture` explicitly in code and tests, as the booking-window test does.

> **Mini-challenge:** a concurrency test fails one run in three because of a real race. Someone adds two retries. How often does the pipeline now go green?

<details><summary>Answer</summary>

It goes red only if all three attempts fail: (1/3)³ = 1/27. So it's green about 96% of the time, and the race ships. That's the arithmetic behind "concurrency tests are excluded from retries".

</details>

### Coverage and mutation testing: measuring the tests

**Code coverage** tells you which lines and branches ran during the tests. It's a good way to find code with no tests at all, and a poor measure of whether tests are good: a test that calls a method and asserts nothing covers it completely. `booking-api` had 86% line coverage on Monday.

With MTP, `Microsoft.Testing.Extensions.CodeCoverage` collects coverage with `--coverage` and writes `coverage`, `xml` or `cobertura` format. Its `IncludeTestAssembly` default is `false` (VSTest's was `true`), so test projects no longer inflate the numbers. `coverlet.MTP` is the Coverlet equivalent, with `--coverlet`. From MTP 2.4, compatible collectors can publish coverage thresholds, and a failed threshold makes the run exit with code 14.

**The everyday analogy:** coverage is a building inspector confirming they walked through every room. Mutation testing is the fire officer who lights a small, controlled fire in each room to see whether the alarm goes off.

**Mutation testing** measures whether the tests would notice a bug. A tool makes small changes to your code (a **mutant**: `<` becomes `<=`, `&&` becomes `||`, a `return true` becomes `return false`), runs the tests against each one, and reports which mutants **survived**, meaning no test failed. The **mutation score** is killed mutants divided by total.

**Stryker.NET** (`dotnet stryker`) is the .NET tool. Its thresholds default to high 80, low 60 and break 0; `break-at` makes it exit non-zero below a score, which turns it into a gate. `--since` mutates only code changed against a target branch, which makes it affordable on PRs. Its runner defaults to VSTest; an MTP runner exists in preview.

When Yatin ran Stryker on the booking domain, the score was 41% against 86% line coverage. One surviving mutant told the whole story: changing `bookedCount < capacity` to `bookedCount <= capacity` failed no test. Not one of 2,000 tests booked the last place in a slot and then tried one more.

> **Boundary check:** mutation testing judges your tests against the code you wrote, not against what the code should do. It would never have found Monday's collation bug: the C# was "correct", and the wrong belief was about the database.

**Edge cases and exceptions:**

- **Equivalent mutants.** Some mutants don't change behaviour (say, a mutated condition that's never reachable), so no test can kill them. A score of 100% is unreachable by design; review survivors and ignore the equivalent ones rather than chasing the number.
- **Generated code inflates coverage.** Source-generated code, including the generated `Program`, counts as lines unless excluded. Exclude it, so the number describes code people wrote.

```mermaid
quadrantChart
  title Test types by cost and by realism, ParcelPath view
  x-axis Cheap to run --> Expensive to run
  y-axis Checks assumptions --> Checks reality
  quadrant-1 Use for wiring and release
  quadrant-2 Best value for a data-heavy API
  quadrant-3 Fast feedback on logic
  quadrant-4 Avoid
  Unit with mocks: [0.1, 0.15]
  EF in-memory provider: [0.2, 0.2]
  Component with Testcontainers: [0.4, 0.75]
  Contract with Pact: [0.3, 0.55]
  Aspire closed box: [0.7, 0.8]
  Smoke in Azure: [0.8, 0.95]
  Shared dev database suite: [0.65, 0.35]
  Mutation testing: [0.75, 0.5]
```

*The shared development database was the worst of both: slow, flaky, and still not quite production.*

### Quality gates in the pipeline

**The everyday analogy:** airport security. The scanner beeps the same way for everyone, and the only ways through are to remove the metal or to be searched by a person who writes down why. A scanner that lets you through if you walk past it twice isn't security.

A **quality gate** is a pass or fail check that a change must clear before it moves on. A gate is only worth having if it's trusted, so it must be deterministic: no flaky tests inside it, and no way to turn red into green except changing the code or a recorded decision.

ParcelPath's gates on a pull request to `main`:

| Gate | Rule | Why |
|---|---|---|
| Build | Warnings as errors in domain projects, analysers on | Cheap, catches `DateTime.UtcNow` and async mistakes |
| Unit and component tests | Zero failures outside quarantine | The core signal |
| Minimum tests | Each project runs at least its expected count | Stops "0 tests ran" passing after a filter or discovery mistake |
| Contract | Provider verifies all pacts for deployed and `main` consumers | Stops breaking `tracking-api` |
| OpenAPI diff | No breaking change to the public retailer API without a new version | Retailers can't redeploy in peak |
| Diff coverage | Changed lines covered, 70% target, advisory at first | Points at untested new code |
| Mutation score | Booking domain changed code: break below 60 | Tests must detect bugs, not just run code |
| Load test | Twice-peak scenario on hot paths before release, owned by Prachi | Speed and errors under load; it can't see wrong answers, so it complements correctness tests. See [Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) |
| Security checks | Secret scanning, dependency and code scanning | Covered in [The secure SDLC gates, and what each one actually catches](#sec-devsecops/h-the-secure-sdlc-gates-and-what-each-one-actually-catches) |

Then, per environment, the deployment pipeline from [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) runs the smoke suite after each deployment, and environment checks block promotion until it passes.

```mermaid
flowchart LR
  PR["Pull request"] --> B["Build and analysers"]
  B --> UT["Unit tests"]
  UT --> CT["Component tests<br/>Testcontainers"]
  CT --> PV["Pact provider verification"]
  PV --> G{"All gates pass?"}
  G -->|"no"| FIX["Fix the code<br/>or quarantine with a ticket"]
  G -->|"yes"| MAIN["Merge to main"]
  MAIN --> DEV["Deploy to test environment"]
  DEV --> SM["Smoke tests<br/>real Azure SQL and identity"]
  SM --> PROD["Promote with approval"]
```

*Red can only become green by changing the code, or by a recorded quarantine decision with an owner.*

> **Watch out!** "Rerun failed jobs" can't be removed from Azure Pipelines, and you shouldn't try. Make it harmless instead: tests that flake are out of the gating run, and a test that passes only on a rerun is marked flaky in the test results, so the rerun leaves a trace.

#### Worked example: Monday's PR, replayed through the new gates

Yatin replayed the original PR against the new pipeline on Friday. Build and unit tests passed, as before. The component stage went red twice, on the case test (section 6) and the parallel test (section 5), and the concurrency project has no retries, so no lucky second attempt. The mutation job flagged the surviving `<=` mutant. Three independent reds, any one enough to block the merge.

> **Boundary check:** a gate measures exactly what it measures. Set a target on a number, such as coverage, and people learn to move the number; gates work best on outcomes nobody can fake cheaply, like "these tests fail on the buggy code".

**Edge cases and exceptions:**

- **Path filters that skip the gate.** A pipeline triggered only by changes under `src/Booking` doesn't run when someone edits `Directory.Packages.props` at the root, which can change every dependency. Include shared build files in the path filters.
- **A gate nobody can pass.** If a gate stays red for reasons outside the team's control, people find a way round it. Every gate in the register has a named exception route for that reason.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Unit tests** for anything with rules: capacity maths, booking windows, pricing, state machines, parsers. Keep them free of I/O, time and randomness, so they're fast and never flaky.
- **Component tests with real containers** for every endpoint and every repository or query, and for anything where the database's behaviour matters: uniqueness, collation, transactions, concurrency, migrations.
- **A parallel concurrency test** for every check-then-act on shared state: capacity, stock, quotas, idempotency keys, "first one wins" logic.
- **Consumer-driven contract tests** between services you own on both sides, such as `tracking-api` and `booking-api`.
- **OpenAPI diffing** for public APIs whose consumers you don't control.
- **Aspire closed-box tests** for wiring across services, nightly and before release.
- **Smoke tests in a deployed environment** for identity, networking, configuration and the real Azure SQL.
- **Mutation testing** on the few domains where a silent bug is expensive (booking, billing), incrementally on PRs and in full nightly.

### When NOT to use it

- **Mocks of the database, `DbContext` or `DbSet`.** They encode your beliefs, not the engine's behaviour. Mock at the edge of the service (other services' HTTP APIs), not inside it.
- **The EF Core in-memory provider as a database stand-in.** No transactions, no constraints, no collation, no translation errors.
- **A shared, long-lived test database** that several pipelines write to. It's the single largest source of ParcelPath's flakiness.
- **End-to-end UI tests for business rules.** A browser test that books the 13th place in a 12-place slot takes a minute and breaks when a button moves. Test the rule in a unit test and the endpoint in a component test.
- **Contract tests as a substitute for provider tests.** A pact checks the fields a consumer uses, not whether the provider computes them correctly.
- **Retries on unit tests or concurrency tests.** They hide bugs that are real.
- **Coverage targets as goals.** A team told to reach 90% writes tests that execute code without asserting anything. Use diff coverage to point at untested changes and mutation score to judge quality.
- **Aspire tests on every PR** when they take ten minutes. Keep the PR stage fast enough that nobody argues for skipping it.

### Hard boundaries and costs

- **A container isn't Azure.** SQL Server in Docker doesn't do Entra authentication, Azure SQL's transient faults, failover or throttling. Keep a smoke suite against the real thing.
- **Container start-up costs seconds to tens of seconds**, so share containers per test assembly and isolate tests by data.
- **Agents need a container runtime.** Microsoft-hosted Ubuntu agents have Docker; Windows agents and many self-hosted images don't run Linux containers.
- **Concurrency tests are probabilistic.** A test that fires 40 parallel requests may pass on buggy code once in a while. Prove each one fails against the old code many times in a row before trusting it.
- **MTP options differ by framework and extension.** A solution that mixes frameworks needs routed arguments, so standardise.
- **xUnit v2 projects can't run in MTP mode.** Migrate them before switching `global.json`.
- **Pact needs a broker** and a little discipline (versions, branches, environments recorded) before `can-i-deploy` means anything.
- **Mutation testing is expensive.** A full Stryker run on a large project can take longer than the whole pipeline. Use `--since` on PRs and a nightly full run.
- **Diff coverage in Azure Repos is advisory by default**, and the PR status check is tied to specific coverage formats and the Publish Code Coverage Results v2 task. Check the current docs before making it a required policy.
- **Flaky test management in Azure DevOps** updates the test summary only for the Visual Studio Test and Publish Test Results tasks, and switching detection modes erases history.

> **Mini-challenge:** a team running a new service on Azure SQL wants SQLite in-memory for its repository tests, "because containers are slow on our agents". What do you say?

<details><summary>Answer</summary>

Not for anything the database decides. SQLite has different collation, locking and type rules from Azure SQL, so it would recreate ParcelPath's blind spot with better start-up times. Fix the speed instead: one SQL Server container per assembly, data per test, and parallel classes. Agents that can't run containers are a platform problem for Tushar's team.

</details>

> **How to choose:** test rules with fast unit tests that never touch I/O; test everything the database decides against a containerised engine configured from production's own settings; test every check-then-act with parallel requests; test agreements between your own services with Pact and your public API with OpenAPI diffs; test wiring with Aspire nightly; and test the Azure-only parts with a smoke suite after each deployment. Gate only on deterministic results, and treat a test that passes on retry as a defect with an owner.

## Templates, formulas and commands

### Template 1: the service test portfolio

Every ParcelPath service keeps this table in its README. Yatin reviews it when a service's escaped defects or flaky rate rise.

| Layer | Project | Runs when | Budget | Owner | Must cover |
|---|---|---|---|---|---|
| Unit | `Booking.UnitTests` | Every PR, locally on save | Under 60 s | Service team | Booking window, capacity rules, state transitions, mapping |
| Component | `Booking.ComponentTests` | Every PR | Under 6 min | Service team | Every endpoint; repository queries; uniqueness and collation; concurrency on capacity and idempotency; auth policies; problem details |
| Contract, provider | `Booking.ContractTests` | Every PR, and when a consumer publishes a new pact | Under 2 min | Service team | All pacts from deployed and `main` consumers |
| Contract, public | OpenAPI diff step | Every PR | Under 30 s | Devika's team decides on breaks | `/v2` retailer API |
| Closed box | `ParcelPath.SystemTests` (Aspire) | Nightly, before release | Under 15 min | Platform | Booking reaches tracking page and `label-print` |
| Smoke | `Booking.SmokeTests` | After each deployment | Under 3 min | Service team | Managed identity to Azure SQL, Service Bus send, health, one read and one write in a test tenant |
| Mutation | Stryker on `Booking.Domain` | Nightly full, `--since` on PRs | Nightly under 40 min | Service team | Break below 60 on changed code |

### Template 2: the flaky-test policy (one page)

1. **Definition.** A test that fails and then passes with no change to code, configuration or data, in the pipeline or locally.
2. **Detection.** Azure DevOps flaky test management is on for every project. MTP retry results are published, and every retry-pass is reported as flaky.
3. **Quarantine within one working day.** Add `[Trait("Category", "Quarantined")]` and `[Trait("QuarantineTicket", "<work item>")]`. The gating run excludes the category; a non-gating quarantine job runs it on every build.
4. **Owner and deadline.** The work item has an owner and a due date ten working days away. The weekly quality review lists every quarantined test by age.
5. **Exit.** Fixed tests return to the gate after 50 consecutive clean runs in the quarantine job. Tests past the deadline are deleted, and the risk they covered is recorded on the service's risk list.
6. **Limits.** No service may have more than five quarantined tests or more than 2% of its tests quarantined. Past that, the team's next sprint starts with fixing them.
7. **Never quarantined:** concurrency tests, security tests (such as the forged-token tests in [Forged-token tests in CI](#sec-tokens/h-7-forged-token-tests-in-ci)) and migration tests. If those flake, the build stays red until they're fixed.
8. **Retries.** Component tests may retry twice, capped with `--retry-failed-tests-max-tests 5`. Unit, concurrency and security tests never retry.

### Template 3: the quality gate register

| Gate | Stage | Blocks merge? | Blocks deploy? | Exception route |
|---|---|---|---|---|
| Build and analysers | PR | Yes | Yes | None |
| Unit and component tests, minimum count | PR | Yes | Yes | Quarantine per Template 2 |
| Pact provider verification | PR | Yes | Yes | Consumer and provider leads agree in the PR |
| `can-i-deploy` | Before each environment | n/a | Yes | None |
| OpenAPI breaking-change diff | PR | Yes | Yes | Devika approves a new API version |
| Diff coverage 70% | PR | Advisory for one quarter, then yes for booking | No | Reviewer comment |
| Mutation score below 60 on changed booking code | PR | Yes | No | Yatin approves with a ticket |
| Smoke tests | After each deployment | n/a | Yes, blocks promotion | None |

### Formulas

**Spurious run failure rate.** For *n* tests that each flake independently with probability *p*:

P(run fails spuriously) = 1 − (1 − *p*)^*n*

ParcelPath's shared-database suite: 60 tests, 8% of runs red with no change, so (1 − *p*)^60 = 0.92, giving *p* ≈ 0.0014 per test per run, or about one flake in 720 runs per test. Halving the number of flaky tests barely moves the run rate; removing the shared database removes the cause.

**Mutation score.** Killed mutants ÷ (total mutants − mutants with no coverage excluded by your settings). Report it per project, not per solution, so a well-tested library doesn't hide a weak domain.

**Concurrency test confidence.** If a buggy race shows up in a single run with probability *q*, then *k* consecutive green runs on the old code happen with probability (1 − *q*)^*k*. Before trusting a concurrency test, run it 50 times against the buggy commit: it should fail every time, or nearly.

### Commands

```bash
# Switch the repo to the .NET 10 dotnet test MTP mode (global.json shown in section 9)
dotnet test --solution ParcelPath.Booking.slnx --report-trx --results-directory ./artifacts/tests

# One project, only component tests (xUnit v3 trait filter), with coverage
dotnet test --project tests/Booking.ComponentTests \
  --filter-not-trait "Category=Quarantined" \
  --coverage --coverage-output-format cobertura

# Run a single test executable directly, list its tests
dotnet run --project tests/Booking.UnitTests -- --list-tests

# Hang dump if a test run stalls for more than 10 minutes
dotnet test --project tests/Booking.ComponentTests --hangdump --hangdump-timeout 10m

# Mutation testing on changed code only
dotnet stryker --since:main --break-at 60
```

Option names come from the MTP, xUnit v3 and Stryker.NET docs; check them against the versions you pin, because each extension adds its own options.

## Azure and code implementation

### 1. The fix: an atomic booking with EF Core 10

Two changes in `booking-api`: the capacity check became a single guarded `UPDATE`, and order references became case-sensitive with a unique index. Devika checked 90 days of request logs first: no retailer had ever retried with a reference in a different case, so making references exact was safe. Every retailer was told in the v2 API notes.

```csharp
// Booking.Infrastructure/SlotsDbContext.cs (model configuration excerpt)
protected override void OnModelCreating(ModelBuilder modelBuilder)
{
    modelBuilder.Entity<Booking>(b =>
    {
        b.Property(x => x.RetailerOrderRef)
         .HasMaxLength(64)
         .UseCollation("Latin1_General_100_BIN2");   // exact, case-sensitive match
        b.HasIndex(x => new { x.RetailerId, x.RetailerOrderRef }).IsUnique();
    });

    modelBuilder.Entity<Slot>(s =>
    {
        s.ToTable(t => t.HasCheckConstraint(
            "CK_Slot_BookedCount", "[BookedCount] >= 0 AND [BookedCount] <= [Capacity]"));
    });
}
```

The check constraint is a belt-and-braces rule: even a future bug can't store an overfull slot. Changing the collation of an indexed column means dropping and recreating the index, so the migration followed the expand-and-contract steps rather than one `ALTER`.

```csharp
// Booking.Application/BookingService.cs
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

public sealed class BookingService(SlotsDbContext db, BookingWindow window, TimeProvider time)
{
    public async Task<BookingResult> BookAsync(BookSlot cmd, CancellationToken ct)
    {
        if (!window.IsOpenFor(cmd.SlotDate))
            return BookingResult.Closed(cmd.SlotId);

        // EnableRetryOnFailure is on, so an explicit transaction must run
        // inside the execution strategy, and the whole unit is retried together.
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var existing = await FindAsync(cmd.RetailerId, cmd.RetailerOrderRef, ct);
            if (existing is not null)
                return BookingResult.Replayed(existing);

            // One statement: the WHERE clause re-checks capacity at write time.
            var claimed = await db.Slots
                .Where(s => s.Id == cmd.SlotId && s.BookedCount < s.Capacity)
                .ExecuteUpdateAsync(u => u.SetProperty(s => s.BookedCount, s => s.BookedCount + 1), ct);
            if (claimed == 0)
                return BookingResult.Full(cmd.SlotId);

            var booking = new Booking
            {
                Id = Guid.CreateVersion7(time.GetUtcNow()),
                SlotId = cmd.SlotId,
                RetailerId = cmd.RetailerId,
                RetailerOrderRef = cmd.RetailerOrderRef,
                CreatedAt = time.GetUtcNow(),
            };
            db.Bookings.Add(booking);

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.IsUniqueKeyViolation())
            {
                // A concurrent duplicate won the unique index. Roll back our capacity claim.
                await tx.RollbackAsync(ct);
                db.ChangeTracker.Clear();
                var winner = await FindAsync(cmd.RetailerId, cmd.RetailerOrderRef, ct);
                if (winner is null) throw;
                return BookingResult.Replayed(winner);
            }

            await tx.CommitAsync(ct);
            return BookingResult.Created(booking.Id, booking.SlotId);
        });
    }

    private Task<BookingSummary?> FindAsync(string retailerId, string orderRef, CancellationToken ct) =>
        db.Bookings
          .Where(b => b.RetailerId == retailerId && b.RetailerOrderRef == orderRef)
          .Select(b => new BookingSummary(b.Id, b.SlotId))
          .FirstOrDefaultAsync(ct);
}

internal static class DbUpdateExceptionExtensions
{
    // 2601: duplicate key in a unique index. 2627: unique constraint violation.
    public static bool IsUniqueKeyViolation(this DbUpdateException ex) =>
        ex.InnerException is SqlException { Number: 2601 or 2627 };
}
```

Two notes for reviewers:

- **Trailing spaces.** SQL Server pads strings before comparing with `=`, whatever the collation, so `'KX7QP2'` and `'KX7QP2 '` are still equal. The API now rejects order references with leading or trailing whitespace in validation, and a component test proves it.
- **Retries and transactions.** The execution-strategy wrapper is the documented way to combine `EnableRetryOnFailure` with an explicit transaction; the trap it avoids is in [Q462. Retrying strategy rejects explicit transactions](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions). A commit whose outcome is unknown can still be retried and replayed, which is exactly what the idempotency lookup handles. The general pattern is in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

> **Boundary check:** the guarded `UPDATE` makes one slot's capacity correct, and it also makes every booking for that slot queue on one row. Fine at a few bookings a second per slot; a "hot slot" with thousands of simultaneous requests would need a different shape and its own load test. The EF Core mechanics are in [ExecuteUpdate and ExecuteDelete](#net-efcore/h-executeupdate-and-executedelete).

**Edge cases and exceptions:**

- **The counter can drift from the rows.** `BookedCount` is a second copy of the truth. A cancellation path that deletes a booking without decrementing leaves a slot that looks fuller than it is. Every path that changes bookings needs a component test checking that both numbers agree, as the concurrency test does.
- **`ExecuteUpdate` bypasses the change tracker.** It doesn't touch tracked entities or concurrency tokens, which is why the code clears the tracker before starting each attempt.

> **Mini-challenge:** a reviewer deletes `db.ChangeTracker.Clear()` at the top of the execution-strategy lambda as "noise". A transient fault hits during the first attempt's commit, and the strategy retries. What goes wrong?

<details><summary>Answer</summary>

If the first commit didn't land, its `Booking` is still tracked as Added. The retry adds a second `Booking` for the same order, `SaveChangesAsync` tries to insert both, and the unique index rejects the batch, so the request fails on exactly the fault the strategy was meant to absorb. Clearing the tracker makes every attempt start clean.

</details>

### 2. Unit tests: the booking window with FakeTimeProvider

```csharp
// Booking.Domain/BookingWindow.cs
public sealed class BookingWindow(TimeProvider time)
{
    private static readonly TimeZoneInfo London =
        TimeZoneInfo.FindSystemTimeZoneById("Europe/London");

    // A slot can be booked until 22:00 London time on the day before.
    public bool IsOpenFor(DateOnly slotDate)
    {
        var local = TimeZoneInfo.ConvertTime(time.GetUtcNow(), London);
        var today = DateOnly.FromDateTime(local.DateTime);
        var dayBefore = slotDate.AddDays(-1);
        return today < dayBefore || (today == dayBefore && local.Hour < 22);
    }
}
```

```csharp
// Booking.UnitTests/BookingWindowTests.cs (xUnit v3)
using System.Globalization;
using Microsoft.Extensions.Time.Testing;

public sealed class BookingWindowTests
{
    [Theory]
    // British Summer Time, UTC+1: 21:30 UTC is 22:30 in London, so closed
    [InlineData("2026-10-24T21:30:00Z", "2026-10-25", false)]
    [InlineData("2026-10-24T20:59:00Z", "2026-10-25", true)]
    // Greenwich Mean Time: 21:30 UTC is 21:30 in London, so open
    [InlineData("2026-11-28T21:30:00Z", "2026-11-29", true)]
    [InlineData("2026-11-28T22:00:00Z", "2026-11-29", false)]
    // The night before the clocks go forward is still GMT
    [InlineData("2026-03-28T21:59:00Z", "2026-03-29", true)]
    public void Cut_off_is_22_00_London_time_the_day_before(
        string utcNow, string slotDate, bool expected)
    {
        var clock = new FakeTimeProvider(
            DateTimeOffset.Parse(utcNow, CultureInfo.InvariantCulture));
        var window = new BookingWindow(clock);

        var open = window.IsOpenFor(DateOnly.Parse(slotDate, CultureInfo.InvariantCulture));

        Assert.Equal(expected, open);
    }
}
```

The old code compared `DateTime.UtcNow.Hour < 22`. The first test case fails on it, which is the point: write the test, watch it fail on the old code, then fix.

Timers and delays follow the same pattern. A slot hold is released after ten minutes:

```csharp
// Booking.Domain/SlotHolds.cs
public sealed class SlotHolds(TimeProvider time)
{
    private readonly ConcurrentDictionary<string, DateTimeOffset> _expiry = new();

    public void Place(string slotId, TimeSpan ttl) =>
        _expiry[slotId] = time.GetUtcNow() + ttl;

    public bool IsHeld(string slotId) =>
        _expiry.TryGetValue(slotId, out var until) && time.GetUtcNow() < until;

    public async Task ReleaseAfterAsync(string slotId, TimeSpan ttl, CancellationToken ct)
    {
        await Task.Delay(ttl, time, ct);   // completes when the fake clock is advanced
        _expiry.TryRemove(slotId, out _);
    }
}

// Booking.UnitTests/SlotHoldsTests.cs
public sealed class SlotHoldsTests
{
    [Fact]
    public async Task Hold_is_released_after_ten_minutes()
    {
        var ct = TestContext.Current.CancellationToken;
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 12, 14, 9, 0, 0, TimeSpan.Zero));
        var holds = new SlotHolds(clock);

        holds.Place("S-0812", TimeSpan.FromMinutes(10));
        var release = holds.ReleaseAfterAsync("S-0812", TimeSpan.FromMinutes(10), ct);

        clock.Advance(TimeSpan.FromMinutes(9));
        Assert.True(holds.IsHeld("S-0812"));

        clock.Advance(TimeSpan.FromMinutes(1));
        await release;
        Assert.False(holds.IsHeld("S-0812"));
    }
}
```

To stop `DateTime.UtcNow` creeping back in, the domain projects reference `Microsoft.CodeAnalysis.BannedApiAnalyzers` with a `BannedSymbols.txt`:

```text
P:System.DateTime.Now;Use TimeProvider
P:System.DateTime.UtcNow;Use TimeProvider
P:System.DateTimeOffset.Now;Use TimeProvider
P:System.DateTimeOffset.UtcNow;Use TimeProvider
```

### 3. The shared fixture: SQL Server, Azurite and Redis in containers

```csharp
// Booking.ComponentTests/Infra.cs (xUnit v3 assembly fixture)
// Builder overloads are shape only: check each Testcontainers module's docs.
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Testcontainers.Azurite;
using Testcontainers.MsSql;
using Testcontainers.Redis;

[assembly: AssemblyFixture(typeof(Booking.ComponentTests.Infra))]

namespace Booking.ComponentTests;

public sealed class Infra : IAsyncLifetime
{
    // Pin tags you have tested. Upgrading an image is a change you choose.
    public MsSqlContainer Sql { get; } =
        new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-CU9-ubuntu-22.04").Build();
    public AzuriteContainer Blobs { get; } =
        new AzuriteBuilder("mcr.microsoft.com/azure-storage/azurite:3.38.0").Build();
    public RedisContainer Redis { get; } =
        new RedisBuilder("redis:7.4").Build();

    public FakeTimeProvider Clock { get; } =
        new(new DateTimeOffset(2026, 12, 14, 9, 0, 0, TimeSpan.Zero));

    public string SlotsConnectionString { get; private set; } = "";

    public async ValueTask InitializeAsync()
    {
        await Task.WhenAll(Sql.StartAsync(), Blobs.StartAsync(), Redis.StartAsync());

        await using (var master = new SqlConnection(Sql.GetConnectionString()))
        {
            await master.OpenAsync();
            foreach (var statement in AzureLikeDatabase.Script("slots"))
            {
                await using var cmd = new SqlCommand(statement, master);
                await cmd.ExecuteNonQueryAsync();
            }
        }

        SlotsConnectionString = new SqlConnectionStringBuilder(Sql.GetConnectionString())
        {
            InitialCatalog = "slots",
        }.ConnectionString;

        // The same migrations production runs, so the schema under test is the one you ship.
        var options = new DbContextOptionsBuilder<SlotsDbContext>()
            .UseSqlServer(SlotsConnectionString).Options;
        await using var db = new SlotsDbContext(options);
        await db.Database.MigrateAsync();
    }

    public async ValueTask DisposeAsync()
    {
        await Sql.DisposeAsync();
        await Blobs.DisposeAsync();
        await Redis.DisposeAsync();
    }
}

internal static class AzureLikeDatabase
{
    // Values copied from production's sys.databases, not guessed.
    public static IEnumerable<string> Script(string name) =>
    [
        $"CREATE DATABASE [{name}] COLLATE SQL_Latin1_General_CP1_CI_AS",
        $"ALTER DATABASE [{name}] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE",
        $"ALTER DATABASE [{name}] SET ALLOW_SNAPSHOT_ISOLATION ON",
        $"ALTER DATABASE [{name}] SET COMPATIBILITY_LEVEL = 160",
    ];
}
```

A one-off test guards the guard: it reads `sys.databases` in the container and fails if RCSI is off or the collation differs from the value recorded from production. When someone changes production, the recorded value and this test change in the same PR.

### 4. WebApplicationFactory pointed at the containers

```csharp
// Booking.ComponentTests/BookingApiFactory.cs
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

public sealed class BookingApiFactory(Infra infra) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("ComponentTest");
        builder.UseSetting("ConnectionStrings:slots", infra.SlotsConnectionString);
        builder.UseSetting("ConnectionStrings:labels", infra.Blobs.GetConnectionString());
        builder.UseSetting("ConnectionStrings:cache", infra.Redis.GetConnectionString());

        builder.ConfigureTestServices(services =>
        {
            // Replace only what is outside the service: the clock and the identity provider.
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(infra.Clock);

            services.AddAuthentication(TestAuthHandler.Scheme)
                    .AddScheme<AuthenticationSchemeOptions, TestAuthHandler>(
                        TestAuthHandler.Scheme, _ => { });
        });
    }
}
```

There's no `public partial class Program` in `booking-api`: on .NET 10 the source generator provides it. The test authentication handler issues a principal with the retailer's claims; real token validation is covered by the security tests in the API's own suite.

### 5. The concurrency test that would have caught it

```csharp
// Booking.ComponentTests/CapacityTests.cs
public sealed class CapacityTests(Infra infra)
{
    [Fact]
    [Trait("Category", "Concurrency")]   // excluded from retries
    public async Task Never_books_more_than_capacity_under_parallel_requests()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new BookingApiFactory(infra);
        var data = new TestData(infra.SlotsConnectionString);
        var slot = await data.CreateSlotAsync(capacity: 12, ct);
        using var client = factory.CreateClient();

        var requests = Enumerable.Range(0, 40).Select(i =>
            client.PostAsJsonAsync("/v2/bookings", new
            {
                slotId = slot.Id,
                slotDate = slot.Date,
                retailerId = slot.RetailerId,
                retailerOrderRef = $"ORD-{slot.Suffix}-{i}",
            }, ct));
        var responses = await Task.WhenAll(requests);

        Assert.Equal(12, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(28, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        Assert.Equal(12, await data.CountBookingsAsync(slot.Id, ct));
        Assert.Equal(12, await data.BookedCountAsync(slot.Id, ct));
    }
}
```

The assembly fixture `Infra` is injected through the constructor, as xUnit v3 allows. Creating a factory per test keeps the example short; in the real suite each test class shares one factory. The test was run 50 times against the original commit and failed all 50; against the fix it passed 500 times in a row. That's the evidence the test is worth gating on. Proving it on the old commit matters here more than anywhere: 40 requests through `TestServer` overlap less than 40 real retailers do, so the test's power is something you measure, not something you assume.

### 6. The collation and whitespace tests

```csharp
// Booking.ComponentTests/OrderReferenceTests.cs
public sealed class OrderReferenceTests(Infra infra)
{
    [Fact]
    public async Task References_that_differ_only_by_case_are_different_orders()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new BookingApiFactory(infra);
        var data = new TestData(infra.SlotsConnectionString);
        var slot = await data.CreateSlotAsync(capacity: 12, ct);
        using var client = factory.CreateClient();

        var first = await client.PostAsJsonAsync("/v2/bookings",
            data.BookingFor(slot, orderRef: "kx7Qp2"), ct);
        var second = await client.PostAsJsonAsync("/v2/bookings",
            data.BookingFor(slot, orderRef: "KX7QP2"), ct);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        var a = await first.Content.ReadFromJsonAsync<BookingResponse>(ct);
        var b = await second.Content.ReadFromJsonAsync<BookingResponse>(ct);
        Assert.NotEqual(a!.BookingId, b!.BookingId);
    }

    [Theory]
    [InlineData("KX7QP2 ")]
    [InlineData(" KX7QP2")]
    public async Task References_with_surrounding_whitespace_are_rejected(string orderRef)
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new BookingApiFactory(infra);
        var data = new TestData(infra.SlotsConnectionString);
        var slot = await data.CreateSlotAsync(capacity: 12, ct);
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v2/bookings",
            data.BookingFor(slot, orderRef), ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
```

The first test is the one that would have failed on Monday 7 December. Against the mock, it passed. Against the container with production's collation, it fails on the old code and passes on the fix.

### 7. A consumer contract test with PactNet

`tracking-api` is the consumer. Shape only: check the current PactNet 5 docs for exact method names.

```csharp
// Tracking.ContractTests/BookingApiConsumerTests.cs
using PactNet;
using PactNet.Matchers;

public sealed class BookingApiConsumerTests
{
    private readonly IPactBuilderV4 _pact = Pact
        .V4("tracking-api", "booking-api", new PactConfig { PactDir = "../../../pacts" })
        .WithHttpInteractions();

    [Fact]
    public async Task Gets_the_booked_slot_for_a_parcel()
    {
        _pact.UponReceiving("a booked-slot lookup for a known parcel")
             .Given("parcel P-42 has booking BK-1001")
             .WithRequest(HttpMethod.Get, "/v2/parcels/P-42/booking")
             .WillRespond()
             .WithStatus(HttpStatusCode.OK)
             .WithJsonBody(new
             {
                 bookingId = Match.Type("BK-1001"),
                 slotStart = Match.Regex("2026-12-16T08:00:00Z",
                     @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$"),
                 slotEnd = Match.Regex("2026-12-16T10:00:00Z",
                     @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$"),
             });

        await _pact.VerifyAsync(async ctx =>
        {
            var client = new BookingApiClient(new HttpClient { BaseAddress = ctx.MockServerUri });
            var slot = await client.GetBookedSlotAsync("P-42", TestContext.Current.CancellationToken);
            Assert.Equal("BK-1001", slot!.BookingId);
        });
    }
}
```

The regex matchers put meaning in the contract: times are UTC with a `Z`, so a provider that starts returning London local time breaks the pact. On the provider side, `booking-api`'s contract test project starts the API with `WebApplicationFactory` on real Kestrel (`UseKestrel` with port 0), points the PactNet verifier at it, and sets provider states through an endpoint that exists only in the `ComponentTest` environment.

### 8. An Aspire closed-box test

```csharp
// ParcelPath.SystemTests/BookingFlowTests.cs (runs nightly)
using Aspire.Hosting.Testing;

public sealed class BookingFlowTests
{
    private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(3);

    [Fact]
    public async Task A_booking_appears_on_the_tracking_page()
    {
        var ct = TestContext.Current.CancellationToken;
        var appHost = await DistributedApplicationTestingBuilder
            .CreateAsync<Projects.ParcelPath_AppHost>(ct);
        await using var app = await appHost.BuildAsync(ct).WaitAsync(Timeout, ct);
        await app.StartAsync(ct).WaitAsync(Timeout, ct);

        await app.ResourceNotifications
            .WaitForResourceHealthyAsync("booking-api", ct).WaitAsync(Timeout, ct);
        await app.ResourceNotifications
            .WaitForResourceHealthyAsync("tracking-api", ct).WaitAsync(Timeout, ct);

        using var booking = app.CreateHttpClient("booking-api");
        using var tracking = app.CreateHttpClient("tracking-api");

        var created = await booking.PostAsJsonAsync("/v2/bookings", SystemTestData.NewBooking(), ct);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var body = await created.Content.ReadFromJsonAsync<BookingResponse>(ct);

        var page = await tracking.GetFromJsonAsync<TrackingView>(
            $"/v1/parcels/{body!.ParcelId}", ct);
        Assert.Equal(body.SlotStart, page!.DeliveryWindow.Start);
    }
}
```

This test can't swap the clock or the database inside `booking-api`. It doesn't need to: it checks that the services, Service Bus and configuration are wired together, which no single-service test can.

### 9. Azure DevOps: the test stages and gates

The repository opts into the .NET 10 `dotnet test` MTP mode:

```json
{
  "sdk": { "version": "10.0.100", "rollForward": "latestFeature" },
  "test": { "runner": "Microsoft.Testing.Platform" }
}
```

The test part of `booking-api`'s pipeline (the deployment stages, environments and approvals are in [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops)). Task inputs are shape only; check the task reference for the versions you use.

```yaml
# azure-pipelines.yml (test stages excerpt)
stages:
- stage: Verify
  jobs:
  - job: Tests
    pool:
      vmImage: ubuntu-latest          # Docker is available for Testcontainers
    steps:
    - task: UseDotNet@2
      inputs:
        useGlobalJson: true

    - script: >
        dotnet test --solution ParcelPath.Booking.slnx
        --filter-not-trait "Category=Quarantined"
        --report-trx
        --coverage --coverage-output-format cobertura
        --minimum-expected-tests 50
        --results-directory $(Agent.TempDirectory)/tests
      displayName: Unit, component and contract tests

    - task: PublishTestResults@2
      condition: always()
      inputs:
        testResultsFormat: VSTest
        testResultsFiles: '$(Agent.TempDirectory)/tests/**/*.trx'
        failTaskOnFailedTests: true

    - task: PublishCodeCoverageResults@2
      condition: always()
      inputs:
        summaryFileLocation: '$(Agent.TempDirectory)/tests/**/*.cobertura.xml'

  - job: Quarantine
    displayName: Quarantined tests, non-gating
    pool:
      vmImage: ubuntu-latest
    steps:
    - task: UseDotNet@2
      inputs:
        useGlobalJson: true
    - script: >
        dotnet test --solution ParcelPath.Booking.slnx
        --filter-trait "Category=Quarantined"
        --report-trx --results-directory $(Agent.TempDirectory)/quarantine
      continueOnError: true
    - task: PublishTestResults@2
      condition: always()
      inputs:
        testResultsFormat: VSTest
        testResultsFiles: '$(Agent.TempDirectory)/quarantine/**/*.trx'
        testRunTitle: Quarantine

  - job: Mutation
    displayName: Stryker on changed booking code
    condition: eq(variables['Build.Reason'], 'PullRequest')
    pool:
      vmImage: ubuntu-latest
    steps:
    - task: UseDotNet@2
      inputs:
        useGlobalJson: true
    - script: |
        dotnet tool restore
        cd tests/Booking.UnitTests
        dotnet stryker --since:origin/main --break-at 60
      displayName: Mutation score gate
```

Notes for Tushar's template library:

- **`--minimum-expected-tests` is per test application**, so set it per project with `TestingPlatformCommandLineArguments` in each test project if the counts differ widely. A filter that silently matches nothing then fails the build.
- **The component tests run the retry extension** through their project's `TestingPlatformCommandLineArguments` (`--retry-failed-tests 2 --retry-failed-tests-max-tests 5`), and the concurrency category is excluded from retries by running it in its own test project.
- **Diff coverage** is configured by `azurepipelines-coverage.yml` at the repository root. Azure Repos posts the status advisory-only until a branch policy requires it. The docs' FAQ still says PR validation uses the Visual Studio `.coverage` format, so confirm your format works before making the policy required.
- **Flaky test management** is on in Project settings, Test management, with flaky tests excluded from the pass percentage only after they're quarantined, so a new flake still fails the build once and gets noticed.

The repository-level coverage settings:

```yaml
# azurepipelines-coverage.yml
coverage:
  status:
    comments: on
    diff:
      target: 70%
```

### 10. Stryker.NET configuration for the booking domain

```json
{
  "stryker-config": {
    "project": "Booking.Domain.csproj",
    "mutation-level": "Standard",
    "thresholds": { "high": 80, "low": 65, "break": 60 },
    "reporters": [ "progress", "html", "json" ],
    "since": { "enabled": false, "target": "main" }
  }
}
```

The nightly job runs this in full; PRs override with `--since`. Stryker's default runner is VSTest, and its MTP runner (`"test-runner": "mtp"`) is in preview. Because ParcelPath's xUnit v3 projects run on MTP, Yatin's team keeps a small spike open to choose between the preview MTP runner and keeping a VSTest adapter reference just for Stryker; check the current Stryker.NET docs before copying either.

The first nightly report's surviving mutant, `BookedCount < Capacity` mutated to `<=`, now has a unit test: book the last place, then one more, and expect `Full`.

### Production checklist

- [ ] Every test project is on xUnit v3 (or the organisation's one framework) and runs in the .NET 10 `dotnet test` MTP mode.
- [ ] No mocks of `DbContext`, `DbSet` or repositories in tests of data access; no EF Core in-memory provider.
- [ ] The component-test database is created from production's recorded collation, compatibility level, RCSI and snapshot settings, with a test that checks them.
- [ ] Container image tags are pinned and upgraded deliberately.
- [ ] Each test creates its own data; nothing depends on test order.
- [ ] Every check-then-act on shared state has a parallel test proven to fail on buggy code.
- [ ] `TimeProvider` is injected everywhere; `DateTime.UtcNow` is banned in domain code; clock-change dates are in the tests.
- [ ] Pacts exist for every internal consumer; `can-i-deploy` runs before each environment.
- [ ] The public API's OpenAPI document is diffed on every PR.
- [ ] Flaky tests are quarantined within a day, with an owner and a ten-working-day deadline; quarantine limits are enforced.
- [ ] Retries are only on component tests, capped, and reported as flaky.
- [ ] `--minimum-expected-tests` is set for every test project.
- [ ] Coverage and mutation reports are published; mutation break threshold is set for the booking domain.
- [ ] Smoke tests run after each deployment against real Azure SQL with managed identity.
- [ ] No production data in any test, fixture or seed.

## War stories

> **War story:** *Two thousand green ticks.* ParcelPath's own. A careful developer refactored a capacity check and an idempotency lookup. 2,000 mocked unit tests passed, because the mocks compared strings like C# and ran one request at a time. Azure SQL compared case-insensitively and ran two requests at once. The one test that could have caught it ran on a shared database, flaked one run in six, and was rerun by habit. **Lesson:** test database behaviour against a database that behaves like production, and make reruns visible, so flakiness can't hide a real failure.

> **War story:** *The retry that taught a race to hide.* A team added "retry failed tests three times" to every test project to calm a noisy pipeline. Months later, a genuine race in a cache-refresh path began failing one run in four. With three retries, the chance of all four attempts failing was well under 1%, so the pipeline stayed green and the race shipped. It appeared in production as occasional stale prices. **Lesson:** retries need a cap, a scope (never unit or concurrency tests) and reporting. A retry-pass is a flaky result, not a pass. Two races of the same family are analysed in [Q995. Duplicate welcome invoices from a GetOrAdd race](#sa-m20/h-q995-duplicate-welcome-invoices-from-a-getoradd-race) and [Q996. Check-then-upload race overwrites another firm's document](#sa-m20/h-q996-check-then-upload-race-overwrites-another-firm-s-document).

> **War story:** *The provider that agreed with everyone.* A service's repository tests used the EF Core in-memory provider. A new filter called a helper method inside a LINQ `Where`. In memory, it ran as C# and passed. Against SQL Server, EF Core couldn't translate the helper and the endpoint threw on its first real request after deployment. **Lesson:** query translation is database behaviour. A component test against a real engine fails the PR instead of the first customer. A related trap, where tests ran in a different mode from production, is [Q479. Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed).

> **War story:** *The clock-change Sunday.* A delivery scheduler computed "tomorrow" from `DateTime.UtcNow.Date`. Its tests set times in UTC and passed all year. On the last Sunday of October, every job scheduled between midnight and 01:00 local time ran for the wrong day. **Lesson:** inject `TimeProvider`, convert to the business's time zone explicitly, and keep the clock-change dates in your test data permanently.

## Interview corner

**Q1. A change passed thousands of unit tests and still broke production. How do you respond as the principal engineer?**

First, I'd read the tests, not count them. Usually they mock the thing that actually broke: here, Azure SQL's collation and concurrency. A mock can only check code against the developer's belief about a dependency. So I'd change the portfolio, not add more of the same: unit tests for pure rules; component tests with `WebApplicationFactory` and Testcontainers for anything the database decides, with the container configured from production's collation, compatibility level and RCSI setting; a parallel test for every check-then-act; and a smoke suite in Azure for identity and Azure-only behaviour. I'd also look at the pipeline's flaky rate, because a suite where red often means nothing teaches people to rerun real failures. And I'd make the review blameless: the developer did what the system rewarded.

**Q2. What is Microsoft.Testing.Platform and what changed in `dotnet test` with .NET 10?**

MTP replaces the external VSTest host with a runner compiled into each test project, so test projects are small executables and features like TRX, coverage, retry and hang dumps are extensions you reference. The .NET 10 SDK added a native MTP mode to `dotnet test`, enabled in `global.json` with `"test": { "runner": "Microsoft.Testing.Platform" }`, with `--project`, `--solution` and `--test-modules` to choose what runs, and MTP options passed directly. VSTest mode is still the default, the old `TestingPlatformDotnetTestSupport` bridge is legacy, and a VSTest-only project errors in MTP mode, so you migrate stragglers (xUnit v2, for example) first. In a mixed-framework solution, options differ per framework, which is one more reason to standardise on one.

**Q3. When would you use `WebApplicationFactory`, Testcontainers and Aspire testing, and how do they fit together?**

`WebApplicationFactory` runs one service's real pipeline in memory and lets me replace what's outside it, such as the clock or authentication. Testcontainers gives that service real dependencies: SQL Server, Azurite, Redis, each started once per test assembly, with tests isolated by data. Together they're the component-test layer, and for a data-heavy API that's where most of the confidence comes from. Aspire's `DistributedApplicationTestingBuilder` starts the whole app host and tests it from outside; it can't replace services' internals, so it's for wiring, run nightly. None of them replaces a smoke test in Azure for managed identity, networking and Azure SQL's own behaviour.

**Q4. Your pipeline fails 8% of the time on flaky tests. What's your plan?**

Measure first: which tests, which causes. The formula 1 − (1 − p)^n shows how a suite of individually rare flakes makes many runs red. Then: turn on flaky detection; quarantine confirmed flakes within a day into a non-gating job with an owner and a deadline; fix causes rather than symptoms (shared database state becomes per-test data, sleeps become condition waits, `DateTime.UtcNow` becomes `TimeProvider`, external sandboxes become contract tests); allow capped retries only on integration tests, reported as flaky; never retry unit, security or concurrency tests. Track the flaky rate weekly. The aim isn't zero reruns; it's that red reliably means "something is wrong".

**Q5. Is 85% code coverage good?**

It says 85% of lines ran, not that any bug would be noticed. I'd use coverage to find untested code and diff coverage on PRs to point at untested changes, and I'd use mutation testing on the domains where silent bugs are expensive. At ParcelPath, the booking domain had 86% line coverage and a 41% mutation score; the surviving mutant `<` to `<=` on the capacity check showed nobody had tested booking the last place. I'd set a mutation-score floor on changed code in that domain, not a coverage target across the estate.

## Check your understanding

1. **Why did 2,000 unit tests pass a change that overfilled slots?**

<details><summary>Answer</summary>

They ran one request at a time against a mock. A race needs two requests at once against a real engine.

</details>

2. **Azure SQL Database and a fresh SQL Server container run the same check-then-act code. Name one default that makes them behave differently.**

<details><summary>Answer</summary>

`READ_COMMITTED_SNAPSHOT`: on in Azure SQL Database, off in SQL Server. Readers don't block writers in Azure, so the race hits at a different rate. Snapshot isolation differs the same way.

</details>

3. **What happens if a component test replaces the `DbContext` with an in-memory fake in `ConfigureTestServices`?**

<details><summary>Answer</summary>

It loses transactions, constraints, collation and query translation: exactly the blind spot that hid Monday's bugs. Replace only what's outside the service.

</details>

4. **A suite of 200 tests each flakes once in 1,000 runs. Roughly how often is a run spuriously red?**

<details><summary>Answer</summary>

1 − 0.999²⁰⁰, about 18%: nearly one run in five, though no single test looks bad.

</details>

5. **`tracking-api` and the public retailer API both consume `booking-api`'s data. Which contract technique fits each?**

<details><summary>Answer</summary>

Pact for `tracking-api`, because ParcelPath owns both sides; an OpenAPI diff for the retailer API, because retailers won't publish pacts.

</details>

6. **The booking domain has 86% line coverage and a 41% mutation score. Which number would you put a gate on, and where?**

<details><summary>Answer</summary>

The mutation score, on changed code in the booking domain, with a break threshold (60 at ParcelPath). Coverage stays a pointer to untested code, not a target.

</details>

## Key takeaways

1. **A mock is a belief.** Test anything the database decides (collation, isolation, constraints, translation) against a real engine.
2. **Copy production's database settings into the container**: collation, compatibility level, RCSI and snapshot isolation. Azure SQL Database has RCSI on by default; SQL Server doesn't.
3. **Every check-then-act gets a parallel test**, proven to fail on the buggy code before it's trusted.
4. **Component tests carry the weight** for a data-heavy API: `WebApplicationFactory` plus Testcontainers, containers per assembly, data per test.
5. **One framework, on MTP.** xUnit v3 (4.0), MSTest 4 and NUnit 4 all work; the .NET 10 SDK's `dotnet test` has a native MTP mode set in `global.json`.
6. **Contracts between your services with Pact; contracts with the outside world with OpenAPI diffs.**
7. **Inject `TimeProvider`** and test both clock changes. UK time isn't UTC for half the year.
8. **Flaky tests are defects with owners**: quarantine in a day, fix or delete in ten working days, retries capped and reported.
9. **Coverage finds untested code; mutation testing finds weak tests.**
10. **A gate is only as good as its determinism.** Make reruns visible, and let red turn green only by changing code or by a recorded decision.

## Sources

- Microsoft Learn: [Testing with dotnet test](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test) (VSTest and MTP modes, `global.json` opt-in, migration steps)
- Microsoft Learn: [Microsoft.Testing.Platform retry](https://learn.microsoft.com/en-us/dotnet/core/testing/microsoft-testing-platform-retry) and [code coverage](https://learn.microsoft.com/en-us/dotnet/core/testing/microsoft-testing-platform-code-coverage)
- Microsoft Learn: [MSTest SDK overview](https://learn.microsoft.com/dotnet/core/testing/unit-testing-mstest-sdk) and [Migrate from MSTest v3 to v4](https://learn.microsoft.com/dotnet/core/testing/unit-testing-mstest-migration-v3-v4)
- xUnit.net: [What's new in v3](https://xunit.net/docs/getting-started/v3/whats-new), [release notes for 4.0.0](https://xunit.net/releases/v3/4.0.0) and [4.0.4](https://xunit.net/releases/v3/4.0.4)
- Microsoft Learn: [Integration tests in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests) and [What's new in ASP.NET Core 10](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0) (generated `Program` class)
- Microsoft Learn: [WebApplicationFactory UseKestrel method](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.mvc.testing.webapplicationfactory-1.usekestrel)
- Microsoft Learn: [Choosing a testing strategy for EF Core](https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy)
- Microsoft Learn: [What is the TimeProvider class](https://learn.microsoft.com/en-us/dotnet/standard/datetime/timeprovider-overview)
- Testcontainers for .NET: [Modules](https://dotnet.testcontainers.org/modules/) and [Microsoft SQL Server module](https://dotnet.testcontainers.org/modules/mssql/)
- Aspire: [Testing overview](https://aspire.dev/testing/overview/) and [Write your first test](https://aspire.dev/testing/write-your-first-test/)
- Microsoft Learn: [Transaction locking and row versioning guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide) (RCSI and snapshot defaults in Azure SQL Database)
- Microsoft Learn: [CREATE DATABASE for Azure SQL Database](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-database-transact-sql?view=azuresqldb-current) (default collation) and [Collation and Unicode support](https://learn.microsoft.com/en-us/sql/relational-databases/collations/collation-and-unicode-support)
- Pact: [PactNet on NuGet](https://www.nuget.org/packages/PactNet) and [Pact documentation](https://docs.pact.io/)
- Stryker.NET: [Configuration](https://stryker-mutator.io/docs/stryker-net/configuration/)
- Microsoft Learn: [Manage flaky tests](https://learn.microsoft.com/en-us/azure/devops/pipelines/test/flaky-test-management) and [Review and configure code coverage results](https://learn.microsoft.com/en-us/azure/devops/pipelines/test/review-code-coverage-results)
