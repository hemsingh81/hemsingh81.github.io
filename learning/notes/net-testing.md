---
title: Ch 10 · Testing and quality gates for .NET services
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath went from 2,000 mocked unit tests that missed a double-booking and collation regression, and a pipeline where 8% of runs failed because of unreliable tests, to a set of tests built on real behaviour. Covers xUnit v3, MSTest and NUnit on Microsoft.Testing.Platform and the .NET 10 dotnet test, WebApplicationFactory, Testcontainers for SQL Server, Azurite and Redis set up to behave like Azure, Aspire closed-box tests, Pact contract tests, test data, TimeProvider, flaky-test quarantine and retries, coverage, mutation testing with Stryker.NET and quality gates in Azure DevOps.
---

"All 2,000 tests passed." The sentence was true. It stood on the screen in green, and everybody could check it. It just answered a different question from the one that mattered that evening. After this page, you can choose tests that ask the right question, clean up flaky ones, and build gates that nobody gets past by pressing "rerun".

## Learning objectives

After reading this page, you'll be able to:

- Explain why a mock can't show how a database behaves
- Choose the right kind of test for each risk
- Fix flaky tests with quarantine, owners and deadlines
- Set quality gates that a rerun can't get past

## In short

A set of tests is only as good as the real behaviour it checks against. ParcelPath had 2,000 unit tests for its delivery-slot booking service. Every one checked the code against a **mock**: a fake written by the developer, which behaves exactly as the developer believes the real thing behaves.

One change depended on how Azure SQL Database really compares strings and really handles two requests at once. The mocks agreed with the bug.

The answer is not "fewer unit tests". It is a **portfolio** (a planned mix): each kind of test catches a different kind of mistake, at a cost that you choose.

1. **Unit tests** check logic: rules, calculations, state machines. They are fast and run on every save. They must not pretend to be the database.
2. **Component tests** run the whole service in memory with **`WebApplicationFactory`**. They use **real dependencies in temporary containers** (**Testcontainers** for SQL Server, Azurite and Redis). Here you test collation (rules for comparing text), transactions, concurrency (things happening at the same time), serialisation (turning objects into JSON), middleware and DI.
3. **Contract tests** check that a consumer (caller) and a provider (service called) agree on the shape and meaning of the messages between them. This works without deploying both. **Pact** is the common tool in .NET.
4. **Aspire closed-box tests** start the whole local system from the app host and test it from outside.
5. **Smoke tests** (quick basic tests) in a deployed environment check what no container can: real Azure SQL, managed identity, networking and configuration.

Some things around the tests keep them honest:

- **Microsoft.Testing.Platform (MTP)** is the new test runner. Test projects become small programs. In the **.NET 10 SDK**, `dotnet test` has a built-in MTP mode that you turn on in `global.json`.
- **`TimeProvider`** (built in since .NET 8) and **`FakeTimeProvider`** let your code control time. So you can test cut-off times, expiry and clock changes.
- **Flaky tests** (tests that pass and fail with no code change) are quarantined (set aside) with an owner and a deadline. Retries are allowed only where they are reported as flakiness, never as silent passes.
- **Coverage** tells you what code your tests ran. **Mutation testing** (Stryker.NET) adds small bugs on purpose and tells you whether your tests would notice.
- **Quality gates** in Azure DevOps turn all of this into a pass or fail that nobody can get past by pressing "rerun".

ParcelPath's rule after this chapter: **anything that depends on how the database behaves is tested against a database that behaves like production**. That means SQL Server in a container, set up from the production database's own settings, plus a small smoke test set against real Azure SQL.

## Words you need

| Word | Simple meaning |
|---|---|
| Unit test | A fast test of one small piece of logic |
| Component test | A test of one whole service with real dependencies |
| Mock | A fake object that behaves as you told it to |
| Container | A packaged program you can start and throw away |
| Fixture | Shared setup that several tests use |
| Contract test | Checks that two services agree on their messages |
| Race condition | The result depends on which request gets there first |
| Collation | The database's rules for comparing and sorting text |
| Isolation level | How much one transaction can see of another |
| Flaky test | A test that passes and fails with no code change |
| Coverage | The share of code that the tests ran |
| Mutation testing | Adding small bugs to see if tests catch them |
| Quality gate | A rule that must pass before code can ship |
| Idempotency key | An ID that lets a repeated request be ignored |

## The booking that passed 2,000 tests

This story shows a small change that passed every test and still failed in production.

### Monday 7 December, 16:20: a kind change

At 16:20 on Monday 7 December, the pull request page for `booking-api` showed a row of green ticks and one orange dot. The merge button was already blue. "Nice tidy-up," the reviewer called across the desks, and meant it.

Nothing on that screen showed that by Tuesday breakfast 1,870 delivery slots would be too full, and 4,100 parcels would have no slot at all.

A developer on the booking team, a careful engineer with two years at ParcelPath, took a ticket from **Divya**, who looks after retailer integrations. A large clothing retailer was moving to ParcelPath's v2 booking API.

Its new integration did not send the `Idempotency-Key` header. The retailer repeated calls that timed out. So without a key, ParcelPath would create duplicate bookings.

The change to `booking-api` did two sensible things:

1. **A backup for idempotency.** If there is no `Idempotency-Key`, use the retailer's own order reference as the key. If a booking already exists for that retailer and order reference, return it instead of creating a second one.
2. **A tidier capacity check.** The old code called a stored procedure (code saved in the database) that nobody understood. The developer replaced it with readable EF Core: count the bookings in the slot, compare with the van's capacity, and insert if there is room.

The pull request had 31 new unit tests. All 2,000 unit tests passed in 41 seconds. The reviewer, a senior engineer, approved it with "lovely, much clearer than the proc".

One stage did fail: the old integration test set, 60 tests that ran against a shared development database, `sqldb-parcelpath-dev`. Its test `Booking_respects_capacity_under_load` failed. That test failed about one run in six anyway, because pipelines of other branches wrote to the same tables.

The developer pressed **Rerun failed jobs**, as everyone on the team did several times a week. It passed. The change was deployed at 17:05.

### Monday evening: the surge

Between 19:00 and 23:00, retailers send most of the next day's bookings all together. On a December Monday that is hundreds of thousands of booking calls in four hours (illustrative). Two things happened that no test had seen. And nobody saw them that evening either: every call was quick, and every answer said "booked".

**The capacity check let slots become too full.** Two booking requests for the same slot arrived a few milliseconds apart. Both counted 11 bookings with a capacity of 12. Both inserted.

The slot now had 13. By default, Azure SQL Database runs `READ COMMITTED` with row versioning (RCSI): readers see the last saved version of a row instead of waiting. So neither request blocked the other.

Each read a count that was consistent and committed, but out of date.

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

*Check-then-act: two steps that look correct, with a gap between them. In a unit test that runs one thing at a time, the gap never opens.*

**The backup key joined different orders.** The clothing retailer's order references are case-sensitive: `kx7Qp2` and `KX7QP2` are orders of two different customers. ParcelPath's `Bookings` table uses the database's default collation, `SQL_Latin1_General_CP1_CI_AS`, where **CI** means case-insensitive (upper and lower case are the same).

To Azure SQL, those two references are equal. The second order was treated as a repeat of the first. The API returned the first order's booking reference, and the second parcel never got a slot.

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

At 06:30 the route planner found 1,870 slots over capacity. At 07:40 depot managers raised the alarm: vans loaded for Tuesday had up to a fifth more stops than drivers could make. At 09:15 Divya got a call from the clothing retailer: 4,100 orders showed "booked" in their system but were on no van's delivery list.

**Manoj** deployed the previous release again at 10:30 through the pipeline. That took less time than the discussion about whether to do it.

**Sanjay** checked the responses for the joined orders for personal data. The API had returned only the other order's booking reference and slot time, with no names or addresses. So it was recorded and closed as a data quality incident, not a data breach.

Wednesday 9 December was already booked for the twice-peak load test and the go/no-go decision for the tracking API's delivery time feature, from week 1. `booking-api` took part on its previous release, and the test passed.

It would have passed on the new release too. A load test measures speed and error rates, and an overbooked slot returns `201 Created` as quickly as any other. As the go/no-go meeting ended, **Vikram** asked you one question: "How did a change that broke two things pass two thousand tests?"

### Why 2,000 tests said yes

You spent Wednesday afternoon and Thursday with **Deepak**, who leads testing and quality. You read the tests instead of counting them.

The unit tests faked `IBookingRepository` with Moq (a mocking library). The fake for "find booking by order reference" was a C# lambda over a `List<Booking>`, using `==`. C# compares strings exactly, including upper and lower case. So the fake said `kx7Qp2` and `KX7QP2` were different. The test was right about C#, and wrong about the database.

The tests for the capacity check ran one booking at a time. A race needs two things happening at once. A test that never runs two things at once cannot fail because of one.

About 200 tests used the EF Core in-memory provider (a fake database) "for realism". It has no transactions, no isolation levels, no collations and no constraints, and it runs queries as C#. It agreed with the mocks.

Deepak said it clearly: "We have two thousand tests that check our code agrees with our assumptions. We had none that checked our assumptions agree with Azure SQL."

> **Aha!** A mock is a statement of belief: "the database will behave like this". A test that uses it can only find mistakes in code that sits *on top of* that belief. Collation, isolation, constraints, transactions, turning queries into SQL and time zones are all beliefs about something outside your code. So they need a test against the real thing.

### The other half: 8% red for no reason

Manoj brought the second chart. Over the last 30 days, **8% of pipeline runs on `booking-api` and its neighbours failed and then passed when run again, with no code change**. Teams had learned the lesson that such a chart teaches: a failed integration stage means "press rerun".

**The everyday analogy:** a smoke alarm that sounds whenever someone makes toast. Within a week, the family's habit is to wave a cloth at it, not to look for a fire. On the night of a real fire, the cloth still comes out first. "Rerun failed jobs" was ParcelPath's cloth.

That habit turned a real failure into a green tick on Monday. `Booking_respects_capacity_under_load` was the one test that ran two bookings at once against a real database. On this pull request it failed for the real reason, and the rerun passed by luck of timing.

The developer did exactly what the pipeline had taught everyone to do. Nobody in the review blamed them, and Vikram said so in writing. **Neha** had been through the same thing in week 1.

On Thursday she sat with the developer and wrote the parallel booking test with them. She was already building the load test gate on the `tracking-api` pipeline, and added a booking case to it.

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

*Most "flakiness" came from tests sharing things that they should not share: a database, a clock, static state or the internet.*

### What you agreed on Friday

On Friday 11 December, four days before peak week starts on 15 December, the target was agreed. You, Deepak, Manoj and **Kavita** (whose tracking API reads bookings) agreed it. The pull request stage changes were merged that afternoon. The rest is planned for January, after the peak change freeze.

- **No mocks for the database.** Test data access and query code against SQL Server in a container. Set it up from the production database's collation, compatibility level and isolation settings.
- **Component tests for every API**: `WebApplicationFactory` plus Testcontainers, where each test creates its own data.
- **Concurrency is a requirement**, so it gets tests. Every check-then-act on shared data has a parallel test that fails on the old code.
- **Contract tests** between `booking-api` and the services that call it, starting with `tracking-api`.
- **Time is passed in** through `TimeProvider`. `DateTime.UtcNow` in business code makes the build fail.
- **Flaky tests are quarantined within a day**, with an owner and a deadline of ten working days. "Rerun failed jobs" stays available. But a test that passes only on rerun is recorded as flaky, and cannot make a quarantined test count as passing.
- **Gates that mean something**: no failing tests outside quarantine, and a minimum number of tests. Also coverage on changed lines (diff coverage), and a minimum mutation score for the booking business rules.

> **Mini-challenge:** Vikram asks for one rule from that list, the one that would alone have stopped Monday's deployment. Which do you give him?

<details><summary>Answer</summary>

None of them, honestly, and that is the useful answer. "No mocks for the database" puts the collation where a test *can* see it. But someone still has to write a test that sends `kx7Qp2` and then `KX7QP2`.

"Concurrency gets tests" finds the overbooking only after a parallel test exists. The flaky test rule makes a rerun leave a record, but does not write the missing test either. Rules change *where* tests can look. People still decide *what* they look for.

</details>

## How it works under the hood

You start with a mix of test kinds. Then you meet the tools: real dependencies in containers, contracts, time control and gates.

> [!IMPORTANT]
> Test anything the database decides against a real engine, not a mock.

### A portfolio, not a pyramid poster

**In plain English:** different tests look at different things. A portfolio means that you decide, for each kind of mistake your service can make, which kind of test should find it. You also decide how much speed and upkeep you will pay for that. For example, a booking window that closes an hour late is a sum, and a unit test finds it in milliseconds. A 13th parcel in a slot for 12 needs a real database.

The test pyramid says: many unit tests, fewer integration tests, very few end-to-end tests. It is a good start and a weak rule. The Angular track's [The pyramid and the trophy](#ng-testing/h-the-pyramid-and-the-trophy) explains the two shapes.

A .NET API is mostly the connecting code between HTTP, business rules and a database. So most of the risk is in that connecting code, and the middle of the portfolio matters more than the pyramid suggests.

Think of it like checking a new delivery van:

- **Unit tests** check each part on the workbench: the brakes grip, the lights turn on.
- **Component tests** drive the built van around the yard, with a real load, on a real road surface.
- **Contract tests** check that the van fits the loading area at every depot, without driving to each one.
- **Closed-box system tests** are a full test route with every depot open.
- **Smoke tests** in an environment are the first real delivery on the morning route.

Each finds mistakes that the others cannot. A van that passes every workbench check can still fail to fit the loading area. Where the analogy fails: a van is checked once before it starts work.

Your service changes every day, so every check runs again on every change, and you pay its cost hundreds of times a week. That repeated cost is why the cheap layers exist at all.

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

*ParcelPath's test portfolio. The pull request stage must stay fast enough that nobody wants to skip it.*

What each layer is for, and what it cannot see:

| Layer | Finds | Cannot find | Typical speed |
|---|---|---|---|
| Unit | Wrong rules, unusual cases, maths, changes of state | Anything about the database, HTTP, DI, serialisation | Milliseconds for each test |
| Component | Query translation, collation, constraints, transactions, races, middleware order, access rules, JSON shape | The real behaviour of other services. Features that only Azure has | Tens to hundreds of ms for each test, plus container start-up once |
| Contract | A provider change that breaks what a consumer expects | Behaviour that the consumer never asked about | Seconds |
| Aspire closed-box | Connections between services, settings, start-up order | Azure networking, managed identity, large scale | Minutes |
| Smoke in environment | Real Azure SQL, identity, DNS, private endpoints, settings | Most business logic | Minutes |

#### Worked example: which layer could have seen Monday's bugs?

Take the two bugs and ask each layer, honestly, whether it would have failed:

| Layer | Too-full slot (race) | Joined orders (collation) |
|---|---|---|
| Unit test with a fake repository | No: one request at a time | No: the fake compares like C# |
| Component test, SQL Server container | Yes, if a parallel test exists | Yes, if a test sends two references that differ only in case |
| Contract test with `tracking-api` | No: the response shape was fine | No |
| Aspire closed-box test | Unlikely: one booking in each case | Unlikely |
| Smoke test in Azure | No: one write for each deployment | No |
| Twice-peak load test | No: an overbooking returns `201` quickly | No |

Only one row says yes, and only with a test that someone thought to write. For an API that works mostly with data, the component layer is the cheapest place where the database's real behaviour is visible.

> **Where this stops:** a portfolio is a budget, not a promise. Every layer has a blind spot. Together they still miss behaviour that appears only with production amounts of data or real Azure failures. Canaries, telemetry and the smoke tests cover that. Also, the right shape depends on the service. A pricing engine that is mostly rules needs a classic pyramid. A thin API over Azure SQL needs a large middle layer.

**Special cases:**

- **A shared library, not a service.** A NuGet package used by 40 services has no database or HTTP edge. So unit tests really are most of its portfolio. Add one compatibility test that builds the oldest consumer against the new version.
- **Logic that lives in SQL.** Unit tests cannot see stored procedures, views and triggers. The old capacity procedure was logic in the database. So "nobody understood it" also meant "nobody tested it". Only a component test can record its behaviour before you replace it.

> **Mini-challenge:** Kavita wants the tracking page to show "Slot changed" when a booking's slot moved in the last 24 hours. `tracking-api` reads the time of the move from `booking-api`. Where does each part of the testing go?

<details><summary>Answer</summary>

The 24-hour rule is pure logic: a unit test with `FakeTimeProvider`, including both clock-change weekends. The field crosses between two services. So the consumer's pact (contract file) gets a `movedAt` field with an ISO 8601 UTC format rule, which `booking-api` verifies.

Inside `booking-api`, one component test proves that the value comes back from SQL in UTC. No screen test is needed for the rule.

</details>

> **Interview tip:** When asked "unit or integration tests?", do not choose a side. Say what each finds, where your risk really is, and what you would measure to judge the mix (bugs that reach users, by cause; flaky rate; pipeline time).

### What a mock can't tell you: the Azure SQL behaviours that bit

**In plain English:** a mock answers the way you told it to. A database answers the way it was built to. When the two disagree, only a test against the real database engine can tell you which one your code depends on.

**The everyday analogy:** practising a wedding speech on a friend who has promised to laugh at every joke. They never mishear a name and never interrupt you. The real room has an aunt who cannot hear well and a best man who shouts comments. Where the analogy fails: you know that your friend is being kind. But a mock can be wrong in a way that looks exactly like being right.

ParcelPath's two bugs came from behaviour inside the database engine. The Databases track covers it in depth. Here is what it means for tests.

**Collation.** A collation decides how text is compared and sorted. `SQL_Latin1_General_CP1_CI_AS` ignores upper and lower case (`CI`) and notices accents (`AS`). It is the default for a new Azure SQL database.

In Azure SQL Database, each database has its own data collation and a catalog collation for metadata (data about the data), with no server collation. A C# mock will not copy these effects:

- `WHERE RetailerOrderRef = 'KX7QP2'` matches `kx7Qp2`.
- A unique index on a CI column rejects `kx7Qp2` if `KX7QP2` exists.
- SQL Server ignores spaces at the end when comparing with `=`, so `'ABC'` equals `'ABC '`. C# does not.
- `ORDER BY` follows the collation's rules, not `string.CompareOrdinal`.

**Isolation.** Azure SQL Database has `READ_COMMITTED_SNAPSHOT` **on** by default. So normal `READ COMMITTED` reads see the last committed version of each row and do not wait for writers. SQL Server and Azure SQL Managed Instance have it **off** by default, where readers take shared locks.

The T-SQL is the same, but the timing is different. Snapshot isolation (`ALLOW_SNAPSHOT_ISOLATION`) is also on by default in Azure SQL Database and off in SQL Server. How they work, and the problems they allow, are in [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) and [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow).

**Check-then-act.** "Read the count, decide, write" is a race under any isolation level lower than `SERIALIZABLE`, unless the write itself checks the condition again. With RCSI it happens more easily, because nobody blocks. The fixes are:

- one guarded statement (`UPDATE … WHERE BookedCount < Capacity`);
- an optimistic concurrency token (a version number that must still match);
- a lock that you take on purpose.

The general pattern is in [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates). The EF Core side is in [Ch 4 · EF Core 10 data access and performance](#net-efcore).

**Query translation.** EF Core turns LINQ into SQL. Some LINQ cannot be turned into SQL and throws an error while running. Some turns into SQL that means something different from the C# you expect, for example comparing with null, or string functions under a collation.

The in-memory provider runs the C# version and never tells you.

#### Worked example: one lookup, two answers

Here is Monday's backup lookup, followed through the mock and through Azure SQL:

| Step | Mock: a `List<Booking>` with `==` | Azure SQL, `SQL_Latin1_General_CP1_CI_AS` |
|---|---|---|
| Already stored | Booking for `kx7Qp2` | Booking for `kx7Qp2` |
| A new request arrives with `KX7QP2` | Look up `KX7QP2` | Look up `KX7QP2` |
| Does the lookup find a row? | No: exact comparison | Yes: comparison ignores case |
| What the API does | Creates a second booking, `201 Created` | Returns the first order's booking again |
| Test "a different order gets its own booking" | Passes | Fails |

"So my test is right, and the answer is still wrong?" Neha asked. "Your test is right about C#," Deepak said. The code is the same in both columns. Only the thing it talked to changed.

> **Where this stops:** a real database engine in a test proves behaviour, not speed or operations. It will not show a slower query plan at production data sizes, a failover in the middle of a transaction or throttling at peak. It also tests only what the test asks. A container with production's collation still passes if no test sends two references that differ only in case.

**Special cases:**

- **C# that ignores case but cannot become SQL.** EF Core does not translate `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` inside a LINQ query. So it throws an error against SQL Server and passes against a mock. Comparisons follow the column's collation. For a single query, use `EF.Functions.Collate`.
- **`datetime` rounds.** A `datetime` column stores time in steps of .000, .003 or .007 seconds. A C# `DateTime` counts in 100-nanosecond steps. A test that saves a time, reads it back and checks for equality passes with a mock and fails with the real engine. Use `datetime2` and allow a small difference.

> **Watch out!** Microsoft's own guidance on choosing a testing strategy for EF Core warns against using the in-memory provider as a fake database. The ASP.NET Core integration testing docs recommend SQLite over it for in-memory testing. For ParcelPath even SQLite is the wrong choice: its collation, locking and type rules differ from Azure SQL. If production is Azure SQL, test against SQL Server.

> **Mini-challenge:** to "make the lookup more forgiving", someone suggests `.Where(b => b.RetailerOrderRef.ToUpper() == orderRef.ToUpper())`. Which test fails, and what cost does the change have that no test reports?

<details><summary>Answer</summary>

The case sensitivity test in section 6 fails, because the change brings back Monday's bug on purpose. `kx7Qp2` and `KX7QP2` become the same order again, now in code instead of in the collation. That is the test doing its job.

The hidden cost is speed. Putting a function around the column stops SQL Server from using the unique index on `(RetailerId, RetailerOrderRef)` to jump to the row (a seek). So every lookup reads far more rows than it needs, and you notice only at peak volume. Tests check answers, not query plans.

</details>

### The test frameworks in 2026: xUnit v3, MSTest and NUnit

**In plain English:** a test framework is the set of words you write tests with: how you mark a test and share setup. Also how you give it data and run tests at the same time. The three .NET frameworks say the same things with different words.

**The everyday analogy:** three brands of kitchen scales. All of them weigh flour. Arguing about which is best costs more than the flour. What matters is that the whole kitchen uses one. Where the analogy fails: two behaviours change results, not only names. These are how long a test class object lives, and what runs at the same time by default.

All three main frameworks are healthy, and all three run on Microsoft.Testing.Platform. Choose one for the whole company and stop discussing it.

| | xUnit v3 | MSTest 4 | NUnit 4 |
|---|---|---|---|
| Current version | `xunit.v3` 4.0.x (4.0.4, 4 December 2026) | MSTest 4.x (`MSTest.Sdk` 4.4.0) | NUnit 4.x with `NUnit3TestAdapter` |
| Test class object | A new object for each test | One object for each test by default | One object for each fixture by default |
| Setup | Constructor and `IAsyncLifetime` | `[TestInitialize]`, `[ClassInitialize]`, `[AssemblyInitialize]` | `[SetUp]`, `[OneTimeSetUp]` |
| Shared expensive things | Class, collection and **assembly fixtures** | Class and assembly initialise methods | `[OneTimeSetUp]`, `[SetUpFixture]` |
| Tests with many data sets | `[Theory]` with `[InlineData]`, `[MemberData]`, `MatrixTheoryData` | `[DataRow]`, `[DynamicData]` | `[TestCase]`, `[TestCaseSource]` |
| Built-in retry | No | `[Retry]` | `[Retry]` |
| Runner | MTP v2 by default from 4.0 | MTP by default with `MSTest.Sdk` | MTP via `EnableNUnitRunner` |

What changed for xUnit users (most ParcelPath services were on xUnit v2):

- **v3 test projects are programs.** You can `dotnet run` a test project, and it contains its own runner.
- **`TestContext.Current`** gives the running test its details and a **cancellation token** (a "stop now" signal). It fires when the run is cancelled or takes too long. Pass it to every async call in a test.
- **Assembly fixtures** (`[assembly: AssemblyFixture(typeof(...))]`) share one expensive object, such as a set of containers, with every test class in the assembly.
- **Dynamic skip** (`Assert.Skip`, and `SkipUnless`/`SkipWhen` on `[Fact]`), **explicit tests** that run only when you ask, and `MatrixTheoryData` for combinations.
- **v3 4.0 (August 2026)** replaced MTP v1 with MTP v2 and added Native AOT support. It added optional full parallel running (down to single methods) and ordering of classes and methods. It is a major version, so custom orderers and some parallel settings break. Read the release notes before you upgrade.
- **xUnit v2 is old.** It does not run in the new `dotnet test` MTP mode, so it blocks the change.

#### Worked example: moving `Booking.UnitTests` from xUnit v2 to v3

Here is what really changed in the first project that Deepak's team moved:

| Before, xUnit v2 | After, xUnit v3 | Why it matters |
|---|---|---|
| `xunit` package and a VSTest adapter | `xunit.v3` package | v2 cannot run in the MTP mode of `dotnet test` |
| Class library | Program (`OutputType` is `Exe`) | The project contains its own runner |
| `IAsyncLifetime` returning `Task` | `IAsyncLifetime` returning `ValueTask` | Every fixture's method form changes, a simple edit |
| A collection fixture for the containers | An assembly fixture | One set of containers for every class, not for each collection |

The unit test project moved in an afternoon. The component test project took two days, almost all of it on fixtures.

> **Where this stops:** one framework makes the words the same, not the quality. Tests that are not separated from each other are flaky in all three. Also, moving is cheap only if your fixtures are simple. Custom orderers and parallel settings are exactly what xUnit v3 4.0 changed.

**Special cases:**

- **Parallel defaults differ.** xUnit runs test classes at the same time by default, and the tests inside one class one at a time. MSTest and NUnit run one after another unless you turn parallel on (`[assembly: Parallelize]`, `[Parallelizable]`). A test set moved from MSTest to xUnit can become flaky on day one, because of shared data. Tests that shared data never ran at the same moment before. First fix the data sharing, then turn parallel running on.
- **A new object for each test hides shared state, until it is static.** In xUnit, a field set in one test is gone in the next. But a `static` field, a static cache or a static `HttpClient` lives as long as the process and leaks between tests. Ask a question in review about every `static` in test code.

> **Interview tip:** Interviewers may ask "xUnit or MSTest?" A principal engineer's answer is: "one framework for the whole company, on MTP, chosen by what the teams already know. This is because the expensive part is fixtures, data and environments, not attribute names". Then say what you would make standard. This is fixture patterns, naming, traits (labels) for categories and how quarantine works.

### Microsoft.Testing.Platform and the new dotnet test

**In plain English:** with MTP, each test project becomes its own small program that knows how to run its tests. `dotnet test` becomes an organiser. It builds those programs, starts them and collects their reports.

**The everyday analogy:** VSTest was like a theatre with its own stage crew. Every visiting group's script had to pass through the theatre's own adapter. MTP turns each test project into a travelling group that brings its own stage, lights and crew. So it can perform anywhere, even in a field (`dotnet run`). `dotnet test` is the festival organiser who books the times and collects the reviews. Where the analogy fails: each group brings different equipment. That is why command-line options differ between frameworks and extensions.

For fifteen years, `dotnet test` used **VSTest**. An external program (`vstest.console`) loaded your test DLL through an adapter. **Microsoft.Testing.Platform (MTP)** turns this around.

The test framework and the runner are compiled into your test project, which becomes a small program. Features such as TRX reports, code coverage, retries and hang dumps are **extensions**: NuGet packages that you reference, which add command-line options.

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

*Every test project carries its own runner. `dotnet test` builds them, starts them and collects their results.*

What the **.NET 10 SDK** changed:

- `dotnet test` now has **two modes**. **VSTest mode** is still the default. **MTP mode** is new in the .NET 10 SDK and runs only MTP test projects.
- You move a repository to MTP mode in `global.json`, with `"test": { "runner": "Microsoft.Testing.Platform" }`. From .NET 11 the `DOTNET_TEST_RUNNER` environment variable can do the same.
- In MTP mode you name what to test with `--project`, `--solution` or `--test-modules` (which takes file patterns). You pass MTP options such as `--report-trx` directly. The extra `--` becomes optional.
- The old bridge (running MTP projects in VSTest mode with `TestingPlatformDotnetTestSupport`) is now old. With MTP v2 on the .NET 10 SDK it is no longer supported. Remove that property, and `TestingPlatformCaptureOutput` and `TestingPlatformShowTestsFailure`, when you move.
- A project that supports only VSTest **gives an error** in MTP mode. That is how you find the projects that were left behind.

> **Watch out!** Options belong to each framework and each extension. xUnit filters with `--filter-trait` and MSTest with `--filter`. An option such as `--hangdump` exists only in projects that reference the hang dump extension. A solution that mixes frameworks fails with "invalid command-line arguments" when you pass one framework's option to all of them. Send options to the right projects with the `TestingPlatformCommandLineArguments` MSBuild property and conditions. Or, better, use one framework.

Extensions that ParcelPath uses, all real packages:

| Need | Package | Option |
|---|---|---|
| TRX for Azure DevOps | `Microsoft.Testing.Extensions.TrxReport` | `--report-trx` |
| Coverage | `Microsoft.Testing.Extensions.CodeCoverage` | `--coverage`, `--coverage-output-format cobertura` |
| Retries for integration tests | `Microsoft.Testing.Extensions.Retry` | `--retry-failed-tests 2` |
| Memory dumps when a test hangs or crashes | `Microsoft.Testing.Extensions.HangDump`, `…CrashDump` | `--hangdump`, `--crashdump` |
| Protection against "0 tests ran" | Built in | `--minimum-expected-tests` |

When the projects use `Microsoft.Testing.Platform.MSBuild` (the MSTest, NUnit and xUnit runners bring it in), installing an extension package registers it automatically.

#### Worked example: switching the booking repository

Manoj moved the `booking-api` repository on Friday afternoon. In order:

1. Added the `"test"` section to `global.json` and ran `dotnet test --solution ParcelPath.Booking.slnx` on his machine.
2. One project failed at once: an old xUnit v2 project of migration tests. That error is a good thing: MTP mode does not guess.
3. Moved it to xUnit v3 and removed `TestingPlatformDotnetTestSupport` from `Directory.Build.props`.
4. Added `--minimum-expected-tests`. It failed one project whose trait filter had a typing mistake and matched nothing. It had been "passing" with zero tests for a month.

> **Where this stops:** MTP mode is turned on for a whole folder tree through `global.json`, so every test project under it must be an MTP project. Also, MTP changes the runner, not the tests. A flaky test is just as flaky as a program.

**Special cases:**

- **Zero tests is a failure.** An MTP test program ends with a non-zero code (failure) when no tests ran (exit code 8 in the documented table). This surprises a team whose filter correctly excludes everything in one project. Use `--ignore-exit-code 8` only for that project, and check the exit code table for the versions you use.
- **Running the test program directly skips the build.** `dotnet run` builds. But starting the compiled test program from `bin` after changing branches runs yesterday's tests. In pipelines, always use `dotnet test`.

> **Mini-challenge:** in MTP mode, a pipeline runs `dotnet test --solution ParcelPath.Booking.slnx --filter-trait "Category=Concurrency"`. The solution has three xUnit v3 projects and one MSTest project. What happens?

<details><summary>Answer</summary>

The run fails. The MSTest project does not know `--filter-trait` (MSTest filters with `--filter`), so it rejects the command line as invalid. Even if it accepted it, xUnit projects with no concurrency tests would run zero tests and end with a failure code. You have three fixes:

- send the option to the right projects with `TestingPlatformCommandLineArguments` and conditions;
- put the concurrency tests in their own project, as ParcelPath did;
- or, simplest, use one framework everywhere.

</details>

### WebApplicationFactory: the whole service, in memory

**In plain English:** `WebApplicationFactory` starts your real API inside the test process. So a test can send it HTTP requests without a network. Everything from routing to the database call is real, unless you replace it on purpose.

**The everyday analogy:** a full last practice on the real stage, with the real set, lights and signals, but no audience and no ticket office. Where the analogy fails: some real problems happen at the ticket office. `TestServer` has no network sockets, no TLS and no ingress. So anything about the network is outside the practice.

`WebApplicationFactory<TEntryPoint>`, from `Microsoft.AspNetCore.Mvc.Testing`, starts your real `Program` (its DI container, configuration, middleware pipeline and endpoints) on a **`TestServer`** in memory. `CreateClient()` returns an `HttpClient` connected straight to that server. There are no ports or sockets, but every byte goes through your real pipeline.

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

*A component test uses the real pipeline and the real database, and checks both the response and the data.*

You change only the edges:

- **`ConfigureWebHost`** in a subclass sets the environment, settings (such as the container's connection string) and services.
- **`ConfigureTestServices`** replaces registrations after the app's own. So a test can swap `TimeProvider` for a `FakeTimeProvider`, or add a test authentication scheme (sign-in method).
- **`WithWebHostBuilder`** makes a one-time variation for a single test.

What changed in .NET 10:

- **No more `public partial class Program`.** Top-level statements create an `internal` `Program`, so test projects needed that line before. In .NET 10 a source generator adds it, and an analyser suggests removing your own line.
- **`UseKestrel()`** on the factory runs the app on the real Kestrel web server instead of `TestServer`. Use it for tests that need a real socket, such as a browser driven by Playwright or a Pact provider verifier. Pass port 0 to get a free port, and read the chosen address back. It arrived with the .NET 10 testing package, as far as we can tell; check the current docs.

> **Watch out!** Replacing the database with a fake inside `ConfigureTestServices` is what created ParcelPath's blind spot. Keep the real `DbContext` registration and point its connection string at a real database engine. Replace only things that are really outside the service: the HTTP APIs of other services, the clock and authentication.

#### Worked example: what's real in a `booking-api` component test

| Part of the service | In a component test |
|---|---|
| Routing, middleware order, validation, problem details | Real |
| DI container and lifetimes | Real, except the two swaps below |
| EF Core, migrations and SQL | Real, against the SQL Server container |
| Redis cache and blob storage | Real, in containers |
| Clock | Swapped: `FakeTimeProvider` |
| Authentication | Swapped: a test scheme that signs in as a test retailer |
| Network, TLS, Container Apps ingress, managed identity | Not there |

The last row is why the smoke tests exist.

> **Where this stops:** a factory test proves that the inside parts of the service work together. It does not prove that the service starts in Azure. Settings from App Configuration and Key Vault, managed identity and health probes behind the Container Apps ingress are all outside the test.

**Special cases:**

- **Hosted services start too.** A `BackgroundService` that reads a Service Bus queue starts with the factory and tries to connect. Remove it in `ConfigureTestServices`, or point it at the Service Bus emulator container on purpose.
- **Settings read early.** Values read in `Program.cs` before `builder.Build()` may not see changes added through `ConfigureAppConfiguration`. `UseSetting`, which ParcelPath uses, applies earlier. If a setting "won't change", check when `Program` reads it.

> **Mini-challenge:** which of these would a `booking-api` component test find? (a) The middleware order puts the rate limiter before authentication, so unknown callers use up a retailer's quota. (b) A proxy rule in front of the service removes the `Idempotency-Key` header. (c) A change to a serialiser setting renames `slotStart` to `SlotStart` in the JSON.

<details><summary>Answer</summary>

(a) and (c): middleware order and JSON shape are inside the real pipeline that `TestServer` runs. (b) is outside the process, so it belongs to the smoke tests. They should send a repeated booking with a key and check that the first answer comes back.

</details>

### Testcontainers: real dependencies you throw away

**In plain English:** Testcontainers lets a test start a real database or cache in Docker, use it, and throw it away. Every run starts from a clean, known version of the real thing.

**The everyday analogy:** renting a clean, fully equipped kitchen for the afternoon instead of sharing the small office kitchen. Nobody else's pans, nothing strange in the fridge, and when you return the keys it is cleaned for you. Where the analogy fails: renting takes a while. So you rent one kitchen for each test assembly, and give each cook their own shelf (see "isolate by data" below).

**Testcontainers for .NET** starts Docker containers from test code, waits until they are ready, gives you a connection string and removes them afterwards. The current packages are version 4.x (`Testcontainers` 4.17.0 in November 2026), with modules including:

| Dependency at ParcelPath | Module package | Image to fix |
|---|---|---|
| Azure SQL Database | `Testcontainers.MsSql` | `mcr.microsoft.com/mssql/server`, a 2022 or 2025 tag |
| Blob storage for label PDFs | `Testcontainers.Azurite` | `mcr.microsoft.com/azure-storage/azurite` |
| Azure Managed Redis | `Testcontainers.Redis` | `redis`, matching your engine version |
| Service Bus | `Testcontainers.ServiceBus` | Service Bus emulator image |

The pattern that keeps them fast:

1. **Start once for each test assembly**, not for each test. In xUnit v3 use an assembly fixture, in MSTest an `[AssemblyInitialize]`, in NUnit a `[SetUpFixture]`. Start-up takes seconds. A test should take milliseconds.
2. **Separate tests by data, not by container.** Each test creates its own retailer, slot and order references with unique values. So tests can run at the same time against one database.
3. **Fix the image tags.** `latest` changes without warning. A new SQL Server cumulative update (patch bundle) is a change that you should choose.
4. **Build machines need a container runtime.** Microsoft-hosted Ubuntu agents have Docker. Managed DevOps Pools and self-hosted agents need it in the image. [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) covers the pools.

#### Worked example: why "once per assembly" matters

Illustrative numbers for `Booking.ComponentTests`, with 600 tests in 40 classes and about 12 seconds to start SQL Server, Azurite and Redis together:

| Containers started | Start-up cost | Plus the tests themselves |
|---|---|---|
| For each test | 600 × 12 s = 2 hours | Nobody waits for this |
| For each class | 40 × 12 s = 8 minutes | Already over the pull request time budget |
| For each assembly | 12 s once | About 4 minutes in parallel |

The same tests and the same containers: two hours or four minutes, decided by one design choice.

> **Where this stops:** a container gives you the database engine, not the service around it: no Azure SQL price levels and no Entra. It also has no copies in other regions and no throttling. It also needs a container runtime wherever tests run. That rules out some locked-down agents and laptops.

**Special cases:**

- **Started is not the same as ready.** The SQL Server module waits until the database accepts queries. A general container or a custom image needs its own wait rule, or the first test meets a half-started database. That is the "container or port start-up" slice of the flaky pie chart.
- **The clean-up helper.** Testcontainers starts a small "Ryuk" container that removes leftovers if the test process crashes. Some locked-down environments block it. If you turn it off (`TESTCONTAINERS_RYUK_DISABLED`), crashed runs leave containers running, so the agent needs its own clean-up step.

### Making the container behave like Azure SQL

**In plain English:** SQL Server in a container is the same engine family as Azure SQL Database, but its default settings differ. You make it like production by copying production's settings into it. You write down the differences that you cannot remove.

**The everyday analogy:** a backup actor who has learned the main actor's lines, moves and costume. Close enough to practise every scene with. Still a different person, and nobody mixes them up on the first night. Where the analogy fails: you cannot change a backup actor's voice. But you can change most settings of a container. So the job is to find which settings matter and copy them.

A SQL Server container is a close relative of Azure SQL Database, not a twin. Close the gaps that you can, and know the ones that you cannot.

**Copy, do not guess.** Read the production database's settings and apply them to the test database. Collation and compatibility level are set for each database. RCSI and snapshot isolation are database options.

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

| Setting | New SQL Server container | Azure SQL Database | What goes wrong in tests if you do not copy it |
|---|---|---|---|
| `READ_COMMITTED_SNAPSHOT` | Off | On | Readers wait for writers, so races happen at different rates and new waits appear |
| `ALLOW_SNAPSHOT_ISOLATION` | Off | On | A transaction at `IsolationLevel.Snapshot` fails in the container and works in Azure |
| Compatibility level | The newest the image has | Whatever production chose | Query plans and some T-SQL behaviour differ |

Gaps that a container cannot close. The smoke tests in the test environment cover them:

- **Microsoft Entra authentication and managed identity.** The container uses SQL user names and passwords. [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity) covers the real thing.
- **Short faults, failovers and throttling.** Azure SQL drops connections when it reconfigures. Your retry rule is really tested only in Azure, or by adding faults on purpose (fault injection).
- **Features that only Azure has**, such as serverless auto-pause, Hyperscale behaviour and copies in other regions. Whether a SQL Server image matches Azure SQL's newer engine features, such as optimized locking, depends on the version. Check the current docs before you depend on it.
- **Speed.** A container on a build agent tells you nothing about query plans with production amounts of data.

The same thinking applies to the other containers. Azurite supports the Blob, Queue and Table APIs, but not every feature or error of a real storage account. A Redis container is open-source Redis.

Azure Managed Redis has its own clustering rules and modules. So test your cache logic in the container, and your connection and cluster behaviour in the environment.

> **Where this stops:** copying settings closes the gaps that you can name. It cannot close the ones that live in the platform. So anything that the smoke tests do not check in Azure is still only a belief.

**Special cases:**

- **The highest compatibility level.** SQL Server 2022 supports levels up to 160, and SQL Server 2025 adds 170. If production moves to 170 while the fixed image is 2022, the fixture's `ALTER DATABASE` fails with a clear error. That is what you want. Upgrade the image in the same pull request as the recorded value.
- **Temporary tables and the server collation.** Temporary tables use the collation of tempdb, which in a container is the server's collation. Suppose production's database collation differs from the container's server default. Then a join between a temporary table and a real table can have a collation conflict in one environment and not in the other. Set the container's server collation with the `MSSQL_COLLATION` environment variable, and check in the current docs how Azure SQL treats temporary tables.

> **Mini-challenge:** by mistake, the fixture leaves RCSI off. You run the parallel capacity test against the *old* check-then-act code. Compared with a database like Azure, do you expect more overbookings or fewer, and why does that matter?

<details><summary>Answer</summary>

Usually fewer. With RCSI off, the `COUNT` takes shared locks and can wait behind another request's insert that is not yet committed. This makes the gap between read and write smaller.

The race happens less often, so the test may pass with code that has a bug. That is the dangerous direction, and the reason section 3 checks the RCSI setting.

</details>

> **Try this yourself:** In a practice test, create two databases in one SQL Server container, one with RCSI on and one with it off. Run the same "count then insert" code from 20 parallel tasks against each. Count the overbookings. Notice how often the race happens in each, and how the timing changes.

### Aspire testing: the closed box

**In plain English:** Aspire testing starts your whole local system, every service and its dependencies as the app host describes them. Then it lets a test use it from outside, the way a caller would.

**The everyday analogy:** a fire drill for the whole building. Everyone leaves by the real stairs and meets at the real meeting point. So you learn whether the doors, signs and alarms work together. You do not learn whether one fire extinguisher works. That is a separate check of the extinguisher.

`booking-api` does not work alone. It publishes `BookingConfirmed` to Service Bus. `label-print`, the Azure Functions app, creates a PDF in Blob storage. `tracking-api` shows the slot to the customer. [Ch 8 · Aspire for local development and deployment](#net-aspire) introduced ParcelPath's Aspire app host, which starts all of that on a laptop.

`Aspire.Hosting.Testing` (version 17.0.2 at the time of writing, for .NET 10 and 11) starts that same app host from a test with `DistributedApplicationTestingBuilder.CreateAsync<Projects.ParcelPath_AppHost>()`. The builder turns off the dashboard and uses random ports. You get an `HttpClient` for a named resource with `app.CreateHttpClient("booking-api")`, and wait for it with `app.ResourceNotifications.WaitForResourceHealthyAsync(...)`. There are templates for xUnit, MSTest and NUnit (`aspire-xunit`, `aspire-mstest`, `aspire-nunit`).

Know what it is and what it is not:

- **It is closed-box.** Services run as separate processes. You cannot replace a service's DI registrations or reach inside it. You can change its behaviour only through settings and environment variables. Aspire's docs say so clearly.
- **It tests connections, not logic.** Use it for "a booking made through the API reaches the tracking page and creates a label", not for unusual capacity cases.
- **It is rather slow.** Starting a dozen resources takes minutes. So ParcelPath runs it every night and before release, not on every pull request.

> **Aha!** `WebApplicationFactory` and Aspire testing are not rivals. The factory opens one service and lets you replace its inside parts. Aspire starts many services and does not let you touch their inside parts. Use the factory for depth and Aspire for width.

#### Worked example: the wiring bug only the closed box sees

Suppose a pull request renames the Service Bus topic in the settings of `booking-api` and forgets `label-print`.

- `booking-api`'s component tests pass: they check that a message is published.
- `label-print`'s tests pass: they give it a message directly.
- The pact is about HTTP, so it passes too.
- The nightly Aspire test books a slot, waits for a label PDF and gives up after three minutes.

One test fails, and the cause is a name in two settings files.

> **Where this stops:** closed-box tests prove that things are connected, not that each thing is correct. They run against local containers and emulators, not Azure. A passing nightly run says "the parts talk to each other here". It says nothing about private endpoints, identity or scale.

**Special cases:**

- **"Healthy" is not the same as "ready for my test".** A resource can report healthy before its consumer has subscribed, so the first message is missed. Wait for the result that you care about (check again and again for the label or the tracking view, with a time limit). Never wait a fixed number of seconds.
- **Old data left behind.** Data volumes and long-running containers set up in the app host for local development can carry yesterday's data into today's test. Then a test passes only because the data is already there. Check how your app host's container lifetimes and volumes behave under the testing builder, and create new data for each test.

### Contract tests between services

`tracking-api` calls `booking-api` for the booked slot on every tracking page view. At peak that is millions of calls an hour. If the slots team renames `slotStart` to `windowStart`, both services' own tests pass, and the tracking page breaks.

**The everyday analogy:** a plug and a socket made in different factories. Each factory checks its part against the same published standard, so they fit the first time they meet. Where the analogy fails: plug standards last for decades. A pact changes whenever a consumer needs something new. That is why it needs versions and a broker.

A **contract test** finds this problem without deploying both. In **consumer-driven contract testing** (the caller writes the contract) with Pact:

1. The **consumer** (`tracking-api`) writes a test against a fake Pact server. The test says "when I send this request, I need a response with at least these fields of these types". Running it creates a **pact file**: the contract.
2. The pact file is published to a **broker** (a server that stores contracts: the open-source Pact Broker or a hosted one).
3. The **provider** (`booking-api`) runs a **verifier** in its own pipeline. It sends every consumer's requests to the real provider and checks the responses. Provider states (setup such as "booking BK-1001 exists") are created through an endpoint used only for tests.
4. Before deploying either side, a **can-i-deploy** check asks the broker whether this version works with what is deployed in the target environment.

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

`PactNet` is the .NET version of Pact. Version 5 added Pact Specification v4 and put HTTP and message pacts into one file. 5.1.0 is current at the time of writing. Messages matter for ParcelPath too, because `BookingConfirmed` is a contract with `label-print`.

The Messaging track's [Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) covers contracts for events based on schemas. The Angular track's [Contract tests with the .NET API](#ng-testing/h-contract-tests-with-the-net-api) shows the same idea from the front end.

The same applies in the other direction at `carrier-gateway`, which calls the carriers' APIs. Carriers will not run your verifier. So the gateway's tests replay recorded carrier responses, and a nightly job checks those recordings against each carrier's test system (sandbox).

When a recording no longer matches, the contract has changed, and someone reads the carrier's change notes.

For the **public** retailer API, consumer-driven contracts do not work. You do not control the retailers' code, and you cannot ask each of them to publish a pact. There, the contract is your OpenAPI document.

Create it at build time, and compare it with the version on `main`. Fail the pull request on breaking changes unless the API version changes. Breaking changes are a removed field, a new required field or a narrower type. Divya's team decides when a break is on purpose.

> **Watch out!** Contract tests check shape and agreed meaning, not behaviour. A pact that says "`slotStart` is a string" passes when `slotStart` is in the wrong time zone. Put the meaning into the contract with matchers (format rules, such as an ISO 8601 UTC pattern) and into the provider's own component tests.

> **Where this stops:** consumer-driven contracts protect only consumers that publish pacts. The verifier cannot see a team that calls `booking-api` without one. So "all pacts verified" means "all *known* consumers are safe".

**Special cases:**

- **Consumers that ask for too much.** Some pacts demand exact values (`"bookingId": "BK-1001"`), not type rules. Such a pact breaks on every harmless provider change, and teams soon stop trusting it. Match types and formats. Fix exact values only where the meaning depends on them.
- **A new expectation that breaks the provider's build.** When a consumer publishes a pact for a field that does not exist yet, the provider is stuck. Its pull request fails for work it has not been asked to do. Pact's "pending pacts" feature reports such a pact without failing the provider build until it has passed once. Check your broker's docs.

### Test data: builders, ownership and no production copies

**The everyday analogy:** labelled shelves in a shared office fridge. Everyone uses the same fridge, but you eat only from your own shelf. So nobody's lunch disappears, and nobody has to empty the fridge between lunches.

Most flaky tests at ParcelPath came from shared data. The rules now:

- **Each test owns its data.** It creates the retailer, slot and booking that it needs, with unique IDs (a GUID ending or a counter for each test). It checks only its own rows. Then tests can run at the same time against one database without cleaning up between them.
- **Builders, not fixture files.** A `SlotBuilder` (code that creates test data) has sensible defaults (`capacity 12, tomorrow 08:00–10:00 London`). It lets a test state only what matters to it: `new SlotBuilder().WithCapacity(1).Build()`.
- **Reference data is loaded once**, by the same EF Core migrations that production uses. So the schema you test is the schema you ship. Migrations get a test too: apply them to an empty database and to a copy of the previous schema. The expand-and-contract rules are in [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases).
- **Random data uses a fixed, printed seed** (a starting number). If you use a fake data generator, log the seed, so a failure can be repeated exactly.
- **Never copy production data into tests.** This is Sanjay's rule, and UK GDPR's (the data protection law): only made-up data, including names and postcodes. If you need to repeat a production bug, rebuild its shape with made-up data.
- **Reset only when you must.** For test sets that must share tables, a reset tool (such as Respawn) that deletes rows between test classes helps. It is faster than creating the database again. But then those classes must run one after another.

> **Where this stops:** data for each test separates rows, not the database. Database options and reference tables that a test edits are still shared. Such tests need their own database, or a group that runs one at a time.

**Special cases:**

- **Checks on a whole table.** "There are 12 bookings today" passes alone and fails when 30 other tests run at the same time. Check the rows of your own slot, filtered by your unique ending.
- **Identity values** (numbers the database assigns). Never check that a new row gets ID 1, or the next number. Identity caches and parallel inserts make the order impossible to predict. Read back the ID that you were given.

### Time as a dependency: TimeProvider

ParcelPath's booking rules are full of time. A slot can be booked until 22:00 London time the day before. A held slot is released after ten minutes. A retailer's rate limit starts again every hour. Code that calls `DateTime.UtcNow` cannot be tested at 21:59 on the night the clocks change.

**The everyday analogy:** the clock on a theatre stage. The stage manager can set it to 21:59 for the last scene, or move it forward an hour, and the actors follow whatever it says. `TimeProvider` is that clock for your code. `FakeTimeProvider` lets the test control it.

`System.TimeProvider` (built into .NET 8 and later, and available as `Microsoft.Bcl.TimeProvider` for older targets) is the interface for time:

- `GetUtcNow()` and `GetLocalNow()` for clock time, and `LocalTimeZone`.
- `GetTimestamp()` and `GetElapsedTime()` for measuring how long something takes.
- `CreateTimer(...)` for timers, which returns an `ITimer`.
- `Task.Delay(TimeSpan, TimeProvider)`, `Task.WaitAsync(TimeSpan, TimeProvider)` and `new CancellationTokenSource(TimeSpan, TimeProvider)` all accept one.

In production you register `TimeProvider.System` as a singleton. In tests, **`FakeTimeProvider`** from the `Microsoft.Extensions.TimeProvider.Testing` package lets you set the time, move it forward by hand, or move it forward automatically on every read. Moving it forward runs due timers and finishes due delays. So a ten-minute hold expiry runs in microseconds.

> **Watch out!** For half the year, UK time is not UTC. British Summer Time in 2026 ran from Sunday 29 March to Sunday 25 October. A cut-off written in code as "22:00 UTC" is 23:00 in London all summer. Convert with `TimeZoneInfo.FindSystemTimeZoneById("Europe/London")` and test both sides of both clock changes. The Systems Design track explains why clocks on different machines cannot be trusted at all, in [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust).

> **Where this stops:** `TimeProvider` controls only code that asks it for the time. A `SYSUTCDATETIME()` default in SQL, a timer in another company's library, an SDK's retry delay or a plain `Task.Delay(ttl, ct)` all still use real time.

**Special cases:**

- **Times that happen twice or never.** On 25 October 2026, 01:30 London time happened twice. On 29 March 2026 it never happened. Converting such a local time to UTC needs a rule. So check `TimeZoneInfo.IsAmbiguousTime` and `IsInvalidTime`, and put both dates into the tests.
- **Missing time zone data.** Very small Linux images may not have the time zone database. Then `FindSystemTimeZoneById("Europe/London")` throws an error in the container and works on a laptop. Install the zone data in the image, or check what your base image contains.

> **Mini-challenge:** `SlotHolds.ReleaseAfterAsync` is "made simpler" to `await Task.Delay(ttl, ct)`. The hold test moves the fake clock forward by ten minutes. What happens?

<details><summary>Answer</summary>

The test hangs (never finishes). That form of `Task.Delay` uses the real clock, so it waits ten real minutes, whatever the fake clock says. The run is stuck until the test's cancellation fires, or the hang dump timeout creates a dump. Passing `time` to `Task.Delay` is what connects the delay to the fake clock.

</details>

### Flaky tests: causes, quarantine and retries

A **flaky test** gives different results with no change to the code or environment. One flaky test is annoying. Many make the whole test set impossible to trust, because people learn that a red result means nothing.

The maths is harsh. Suppose a test set has *n* tests and each fails by chance with probability *p*. Then a run fails by chance with probability 1 − (1 − *p*)^*n*.

ParcelPath's 60 shared database tests failed 8% of runs. That means each test was flaky about once in 720 runs. No single test looked bad. Together they made one run in twelve fail.

How you control it:

1. **Detect.** A test that fails and then passes on retry, with no change, is flaky. Azure DevOps **flaky test management** (Project settings, Test management) can detect this. It uses its own system detection (reruns inside the VSTest task, or "rerun failed jobs") or your own logic through its REST API. MTP's retry extension (from MTP 2.4) reports flaky and retried counts separately.
2. **Quarantine fast.** Within a day, move the test out of the run that blocks merging. Tag it, and keep running it in a job that does not block. Then you still see whether it passes. Open a task with an owner.
3. **Fix or delete before a deadline.** ParcelPath's deadline is ten working days. A test that nobody will fix is deleted. The risk that it covered is written down, so someone decides whether it needs a better test.
4. **Fix causes, not signs.** Shared data becomes data for each test. `Thread.Sleep` and fixed waits become waits for a condition with a time limit. `DateTime.UtcNow` becomes `TimeProvider`. Calls to other companies' test systems become contract tests or local fakes.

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

*A flaky test has a life cycle with a way out. "Quarantined for ever" is not one of the states.*

**Retries are a tool that can hurt you.** The MTP retry extension (`Microsoft.Testing.Extensions.Retry`) runs failed tests again in a new process, up to a limit. It can stop retrying when too many tests fail (`--retry-failed-tests-max-percentage` or `--retry-failed-tests-max-tests`).

That is what you want when the build is really broken. MSTest and NUnit also have `[Retry]` attributes that run inside the same process. ParcelPath's rules:

- **Never retry unit tests.** A unit test that is flaky has a bug: shared static state, real time or test order.
- **Retry component tests at most twice**, with the maximum-tests limit. Publish every pass-on-retry as flaky, so it appears in the quarantine report instead of disappearing.
- **A retry must not hide a race.** A concurrency test that fails one time in three is reporting a one-in-three race. Retries would make it pass two times in three. These tests are excluded from retries by category.

The same rule applies to browser tests and to AI agents that fix builds. See the Angular track's [Retries and the flaky-test quarantine policy](#ng-testing/h-retries-and-the-flaky-test-quarantine-policy). Also see the Agentic track's [Flaky tests and quarantine](#agentic-testing-review/h-flaky-tests-and-quarantine).

> **Where this stops:** quarantine is a waiting room, not a fix. It keeps the gate trustworthy. It also hides whatever the test was guarding until the test comes back. That is why some kinds of test are never quarantined.

**Special cases:**

- **A flaky test that is a real bug.** A test that fails one run in ten may be telling the truth about a race in production code. Before quarantining, ask whether the failure could be real. For anything that touches shared data, assume it is.
- **Flakiness from the agent's settings.** A test that formats `4.99` passes on a UK agent and fails on one whose culture writes `4,99`. Set `CultureInfo.InvariantCulture` clearly in code and tests, as the booking window test does.

> **Mini-challenge:** a concurrency test fails one run in three because of a real race. Someone adds two retries. How often does the pipeline now pass?

<details><summary>Answer</summary>

It fails only if all three attempts fail: (1/3)³ = 1/27. So it passes about 96% of the time, and the race ships. That is the maths behind "concurrency tests are excluded from retries".

</details>

### Coverage and mutation testing: measuring the tests

**Code coverage** tells you which lines and branches ran during the tests. It is a good way to find code with no tests at all. It is a weak measure of whether tests are good: a test that calls a method and checks nothing covers it completely. For example, a test can book a slot, read nothing, and turn green. `booking-api` had 86% line coverage on Monday.

With MTP, `Microsoft.Testing.Extensions.CodeCoverage` collects coverage with `--coverage` and writes `coverage`, `xml` or `cobertura` format. Its `IncludeTestAssembly` default is `false` (VSTest's was `true`), so test projects no longer make the numbers look bigger. `coverlet.MTP` is the Coverlet version, with `--coverlet`.

From MTP 2.4, suitable collectors can publish minimum coverage limits, and a missed limit makes the run end with exit code 14.

**The everyday analogy:** coverage is a building inspector confirming that they walked through every room. Mutation testing is the fire officer who lights a small, safe fire in each room to see whether the alarm sounds.

**Mutation testing** measures whether the tests would notice a bug. A tool makes small changes to your code. Each changed copy is a **mutant**: `<` becomes `<=`, `&&` becomes `||`, a `return true` becomes `return false`. The tool runs the tests against each one and reports which mutants **survived**, which means no test failed. The **mutation score** is the number of mutants caught (killed) divided by the total.

**Stryker.NET** (`dotnet stryker`) is the .NET tool. Its default limits are high 80, low 60 and break 0. `break-at` makes it end with a failure below a score, which turns it into a gate.

`--since` changes only code that differs from a target branch, which makes it cheap enough for pull requests. Its default test runner is VSTest. An MTP runner exists in preview.

When Deepak ran Stryker on the booking business rules, the score was 41%, while line coverage was 86%. "Which of the two do I show the board?" Vikram asked. "The one that hurts," Deepak said. One surviving mutant told the whole story. Changing `bookedCount < capacity` to `bookedCount <= capacity` made no test fail. Not one of 2,000 tests booked the last place in a slot and then tried one more.

> **Where this stops:** mutation testing judges your tests against the code that you wrote, not against what the code should do. It would never have found Monday's collation bug. The C# was "correct", and the wrong belief was about the database.

**Special cases:**

- **Mutants that change nothing.** Some mutants do not change behaviour (for example, a changed condition that is never reached), so no test can catch them. So a score of 100% is impossible by design. Look at the survivors and ignore these ones instead of chasing the number.
- **Generated code raises coverage.** Code created by source generators, including the generated `Program`, counts as lines unless you exclude it. Exclude it, so the number describes code that people wrote.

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

*The shared development database was the worst of both: slow, flaky, and still not quite like production.*

### Quality gates in the pipeline

**The everyday analogy:** airport security. The scanner beeps in the same way for everyone. The only ways through are to remove the metal, or to be searched by a person who writes down why. A scanner that lets you through when you walk past it twice is not security.

A **quality gate** is a pass or fail check that a change must pass before it moves on. A gate is only worth having if people trust it. So it must be deterministic (the same input always gives the same result).

It must have no flaky tests in it. The only ways to turn red into green are changing the code or a recorded decision.

ParcelPath's gates on a pull request to `main`:

| Gate | Rule | Why |
|---|---|---|
| Build | Warnings are errors in business projects, analysers on | Cheap. Catches `DateTime.UtcNow` and async mistakes |
| Unit and component tests | No failures outside quarantine | The main signal |
| Minimum tests | Each project runs at least its expected number | Stops "0 tests ran" passing after a filter or discovery mistake |
| Contract | Provider verifies all pacts of deployed and `main` consumers | Stops breaking `tracking-api` |
| OpenAPI diff | No breaking change to the public retailer API without a new version | Retailers cannot redeploy during peak |
| Diff coverage | Changed lines covered, 70% target, only advice at first | Points at new code with no tests |
| Mutation score | Changed code in the booking business rules: fail below 60 | Tests must find bugs, not only run code |
| Load test | Twice-peak case on busy paths before release, owned by Neha | Speed and errors under load. It cannot see wrong answers, so it adds to correctness tests. See [Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) |
| Security checks | Secret scanning, dependency and code scanning | Covered in [The secure SDLC gates, and what each one actually catches](#sec-devsecops/h-the-secure-sdlc-gates-and-what-each-one-actually-catches) |

Then, for each environment, the deployment pipeline from [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) runs the smoke tests after each deployment. Environment checks block the next step until they pass.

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

*Red can become green only by changing the code, or by a recorded quarantine decision with an owner.*

> **Watch out!** You cannot remove "Rerun failed jobs" from Azure Pipelines, and you should not try. Make it harmless instead. Flaky tests are outside the run that blocks. A test that passes only on a rerun is marked flaky in the test results, so the rerun leaves a record.

#### Worked example: Monday's PR, replayed through the new gates

Deepak ran the original pull request again against the new pipeline on Friday. Build and unit tests passed, as before. The component stage failed twice: on the upper and lower case test (section 6) and on the parallel test (section 5). The concurrency project has no retries, so there was no lucky second attempt. The mutation job reported the surviving `<=` mutant. Three separate failures, and any one was enough to block the merge.

> **Where this stops:** a gate measures exactly what it measures. If you set a target on a number, such as coverage, people learn to move the number. For example, one extra test that calls ten methods and checks nothing helps the number, and nobody else. Gates work best on results that nobody can fake cheaply, like "these tests fail on the buggy code".

**Special cases:**

- **Path filters that skip the gate.** Say a pipeline starts only for changes under `src/Booking`. It does not run when someone edits `Directory.Packages.props` at the top of the repository. That file can change every dependency. Include the shared build files in the path filters.
- **A gate that nobody can pass.** If a gate stays red for reasons outside the team's control, people find a way around it. That is why every gate in the register has a named way to get an exception.

### Which test environment do you need, and when?

A test environment is useful only if it matches **what you want to prove**. So start with the question, not with the size.

Think of testing a bridge. To check a bolt you need a bolt and a tool. To check how it sways under traffic, you need the whole bridge.

| Question | What you need | How long it must exist |
|---|---|---|
| Is the logic right? | Unit and container tests | Minutes |
| Did a change make the code slower? | A small, stable setup, same every run | Minutes, on each change |
| Will it survive the busiest day? | Production-like size, data shape and limits | Days, before the peak |
| Does it recover from a failure? | The real topology, with faults added | A planned session |

So "keep it all year" and "delete it" aren't the only choices. Define the big environment as code (for example in Bicep), create it before a test, and remove it afterwards.

To agree this with finance, list the risks that each option leaves. A small environment can't show connection limits, partition hot spots or quota limits. Say that in plain words, with the cost of a failure at peak.

**Watch out for** data. A large test needs realistic volume and spread, but never a plain copy of customer data. Also rehearse building the environment. A setup that's created once a year will break on the day you need it.

## Boundaries, trade-offs and anti-patterns

Every test has a cost: somebody writes it, waits for it, and repairs it one day. So each kind must earn its place.

### When to use it

- **Unit tests** for anything with rules: capacity maths, booking windows, pricing, state machines, text parsers. Keep them free of input/output, time and randomness, so they are fast and never flaky.
- **Component tests with real containers** for every endpoint and every data access or query. Use them for anything where the database's behaviour matters: uniqueness, collation, transactions, concurrency, migrations.
- **A parallel concurrency test** for every check-then-act on shared data: capacity, stock, limits, idempotency keys, "first one wins" logic.
- **Consumer-driven contract tests** between services where you own both sides, such as `tracking-api` and `booking-api`.
- **Comparing OpenAPI documents** for public APIs whose consumers you do not control.
- **Aspire closed-box tests** for connections between services, every night and before release.
- **Smoke tests in a deployed environment** for identity, networking, settings and the real Azure SQL.
- **Mutation testing** on the few business areas where a silent bug is expensive (booking, billing). Run it on changed code in pull requests and in full every night.

### When NOT to use it

"So mocks are bad?" Neha asked.

"No," Deepak said. "I'd use one for the carrier's API every day. I wouldn't ask it what Azure SQL thinks."

The points below are the places where a test gives a comfortable answer:

- **Fakes of the database, `DbContext` or `DbSet`.** They record your beliefs, not the engine's behaviour. Fake at the edge of the service (other services' HTTP APIs), not inside it.
- **The EF Core in-memory provider as a fake database.** No transactions, no constraints, no collation, no translation errors.
- **A shared, long-lived test database** that several pipelines write to. It is the biggest single cause of ParcelPath's flaky tests.
- **End-to-end screen tests for business rules.** A browser test that books the 13th place in a 12-place slot takes a minute and breaks when a button moves. Test the rule in a unit test and the endpoint in a component test.
- **Contract tests instead of provider tests.** A pact checks the fields that a consumer uses, not whether the provider calculates them correctly.
- **Retries on unit tests or concurrency tests.** They hide real bugs. For example, on 7 December one lucky second run was enough.
- **Coverage targets as goals.** A team told to reach 90% writes tests that run code without checking anything. Use diff coverage to point at changes with no tests, and mutation score to judge quality.
- **Aspire tests on every pull request** when they take ten minutes. Keep the pull request stage fast enough that nobody asks to skip it.

### Hard boundaries and costs

Manoj had one worry about the plan: "More real tests means more waiting. If a pull request takes half an hour, people start to look for side doors." Keep that in mind for the slow kinds in this list.

- **A container is not Azure.** SQL Server in Docker does not do Entra sign-in, Azure SQL's short faults, failover or throttling. Keep smoke tests against the real thing.
- **Container start-up takes seconds to tens of seconds.** So share containers for each test assembly and separate tests by data.
- **Build machines need a container runtime.** Microsoft-hosted Ubuntu agents have Docker. Windows agents and many self-hosted images do not run Linux containers.
- **Concurrency tests depend on chance.** A test that sends 40 parallel requests may sometimes pass with buggy code. Before you trust one, show that it fails against the old code many times in a row.
- **MTP options differ between frameworks and extensions.** A solution that mixes frameworks needs options sent to the right projects, so choose one.
- **xUnit v2 projects cannot run in MTP mode.** Move them before you change `global.json`.
- **Pact needs a broker** and some discipline (versions, branches and environments recorded) before `can-i-deploy` means anything.
- **Mutation testing is expensive.** A full Stryker run on a large project can take longer than the whole pipeline. Use `--since` on pull requests and a full run every night.
- **Diff coverage in Azure Repos is only advice by default.** The pull request status check depends on two things. These are certain coverage formats and the Publish Code Coverage Results v2 task. Check the current docs before you make it a required rule.
- **Flaky test management in Azure DevOps** updates the test summary only for the Visual Studio Test and Publish Test Results tasks. Changing the detection mode deletes history.

> **Mini-challenge:** a team with a new service on Azure SQL wants in-memory SQLite for data access tests, "because containers are slow on our agents". What do you say?

<details><summary>Answer</summary>

Not for anything that the database decides. SQLite has different collation, locking and type rules from Azure SQL. So it would bring back ParcelPath's blind spot, only with faster start-up.

Fix the speed instead: one SQL Server container for each assembly, data for each test, and test classes in parallel. Agents that cannot run containers are a platform problem for Manoj's team.

</details>

> **How to choose:**
> - Test rules with fast unit tests that never touch input or output.
> - Test everything the database decides against a database engine in a container, set up from production's own settings.
> - Test every check-then-act with parallel requests.
> - Test agreements between your own services with Pact, and your public API by comparing OpenAPI documents.
> - Test connections with Aspire every night.
> - Test the parts that only Azure has with smoke tests after each deployment.
> - Gate only on deterministic results, and treat a test that passes on retry as a bug with an owner.

## Templates, formulas and commands

These help you plan a service's tests, handle flaky tests and record your quality gates.

### Template 1: the service test portfolio

Every ParcelPath service keeps this table in its README. Deepak reviews it when a service's bugs that reach users or its flaky rate go up. His first question is always about the last column: "Which of these would have seen your last bug?"

| Layer | Project | Runs when | Time budget | Owner | Must cover |
|---|---|---|---|---|---|
| Unit | `Booking.UnitTests` | Every pull request, and on save on your machine | Under 60 s | Service team | Booking window, capacity rules, changes of state, mapping |
| Component | `Booking.ComponentTests` | Every pull request | Under 6 min | Service team | Every endpoint. Data queries. Uniqueness and collation. Concurrency on capacity and idempotency. Access rules. Problem details |
| Contract, provider | `Booking.ContractTests` | Every pull request, and when a consumer publishes a new pact | Under 2 min | Service team | All pacts from deployed and `main` consumers |
| Contract, public | OpenAPI diff step | Every pull request | Under 30 s | Divya's team decides on breaking changes | `/v2` retailer API |
| Closed box | `ParcelPath.SystemTests` (Aspire) | Every night, before release | Under 15 min | Platform | A booking reaches the tracking page and `label-print` |
| Smoke | `Booking.SmokeTests` | After each deployment | Under 3 min | Service team | Managed identity to Azure SQL, Service Bus send, health, one read and one write in a test account |
| Mutation | Stryker on `Booking.Domain` | Full every night, `--since` on pull requests | Nightly under 40 min | Service team | Fail below 60 on changed code |

### Template 2: the flaky-test policy (one page)

1. **Definition.** A test that fails and then passes with no change to code, settings or data, in the pipeline or on your machine.
2. **Detection.** Azure DevOps flaky test management is on for every project. MTP retry results are published, and every pass-on-retry is reported as flaky.
3. **Quarantine within one working day.** Add `[Trait("Category", "Quarantined")]` and `[Trait("QuarantineTicket", "<work item>")]`. The blocking run excludes the category. A non-blocking quarantine job runs it on every build.
4. **Owner and deadline.** The task has an owner and a due date ten working days away. The weekly quality review lists every quarantined test by age.
5. **Exit.** Fixed tests return to the gate after 50 clean runs in a row in the quarantine job. Tests past the deadline are deleted, and the risk that they covered is recorded on the service's risk list.
6. **Limits.** No service may have more than five quarantined tests, or more than 2% of its tests quarantined. Over that, the team's next sprint starts by fixing them.
7. **Never quarantined:** concurrency tests, security tests (such as the fake-token tests in [Forged-token tests in CI](#sec-tokens/h-7-forged-token-tests-in-ci)) and migration tests. If those are flaky, the build stays red until they are fixed.
8. **Retries.** Component tests may retry twice, limited with `--retry-failed-tests-max-tests 5`. Unit, concurrency and security tests never retry.

### Template 3: the quality gate register

Look at the last column first. For example, a mutation score that is too low has a name next to it: Deepak. A gate without a name gets a side door sooner or later.

| Gate | Stage | Blocks merge? | Blocks deploy? | Exception route |
|---|---|---|---|---|
| Build and analysers | PR | Yes | Yes | None |
| Unit and component tests, minimum number | PR | Yes | Yes | Quarantine as in Template 2 |
| Pact provider verification | PR | Yes | Yes | Consumer and provider leads agree in the pull request |
| `can-i-deploy` | Before each environment | n/a | Yes | None |
| OpenAPI breaking-change diff | PR | Yes | Yes | Divya approves a new API version |
| Diff coverage 70% | PR | Advice only for one quarter, then yes for booking | No | Reviewer comment |
| Mutation score below 60 on changed booking code | PR | Yes | No | Deepak approves with a task |
| Smoke tests | After each deployment | n/a | Yes, blocks the next step | None |

### Formulas

**Rate of runs that fail by chance.** For *n* tests that each fail by chance, independently, with probability *p*:

P(run fails spuriously) = 1 − (1 − *p*)^*n*

ParcelPath's shared database tests: 60 tests, 8% of runs red with no change. So (1 − *p*)^60 = 0.92, which gives *p* ≈ 0.0014 for each test in each run, or about one flaky failure in 720 runs for each test.

"One failure in 720 runs? That test looks healthy," Divya said. "Alone, yes," Deepak said. "But 60 of them go in together."

Halving the number of flaky tests still leaves about 4% of runs red. Removing the shared database removes the cause.

**Mutation score.** Killed mutants ÷ (total mutants − mutants with no coverage that your settings exclude). Report it for each project, not for the whole solution, so a well-tested library does not hide a weak business area.

**How much to trust a concurrency test.** Suppose a buggy race shows up in one run with probability *q*. Then *k* passing runs in a row on the old code happen with probability (1 − *q*)^*k*.

Before you trust a concurrency test, run it 50 times against the buggy commit. It should fail every time, or nearly every time.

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

The option names come from the MTP, xUnit v3 and Stryker.NET docs. Check them against the versions that you use, because each extension adds its own options.

## Azure and code implementation

Here you see the booking bug fixed, and the tests that would have caught it, in code and pipelines.

> [!TIP]
> Run a new test against the buggy code first. You want to see it fail.

### 1. The fix: an atomic booking with EF Core 10

There are two changes in `booking-api`. The capacity check became one guarded `UPDATE`. Order references became case-sensitive, with a unique index.

"Could a retailer send the same order once in small letters and once in capitals?" Kavita asked. Divya checked 90 days of request logs: no retailer had ever done that. So making references exact was safe. Every retailer was told in the v2 API notes.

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

The check constraint is an extra safety rule: even a future bug cannot store a too-full slot. Changing the collation of an indexed column means removing the index and creating it again. So the migration followed the expand-and-contract steps instead of one `ALTER`.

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

- **Spaces at the end.** SQL Server pads strings with spaces before comparing with `=`, whatever the collation. So `'KX7QP2'` and `'KX7QP2 '` are still equal. The API now rejects order references with spaces at the start or end during validation, and a component test proves it.
- **Retries and transactions.** The execution strategy wrapper (EF Core's retry block) is the documented way to use `EnableRetryOnFailure` together with a transaction that you start yourself. The trap that it avoids is in [Q462. Retrying strategy rejects explicit transactions](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions). A commit whose result is unknown can still be retried and run again. The idempotency lookup handles exactly that. The general pattern is in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

> **Where this stops:** the guarded `UPDATE` keeps one slot's capacity correct. It also makes every booking for that slot wait in line on one row. That is fine at a few bookings a second for each slot. A "hot slot" with thousands of requests at once would need a different design and its own load test. The EF Core details are in [ExecuteUpdate and ExecuteDelete](#net-efcore/h-executeupdate-and-executedelete).

**Special cases:**

- **The counter can become different from the rows.** `BookedCount` is a second copy of the truth. A cancel action that deletes a booking without lowering the count leaves a slot that looks fuller than it is. Every action that changes bookings needs a component test which checks that both numbers agree, as the concurrency test does.
- **`ExecuteUpdate` skips the change tracker.** It does not touch tracked objects or concurrency tokens. That is why the code clears the tracker before starting each attempt.

> **Mini-challenge:** a reviewer deletes `db.ChangeTracker.Clear()` at the top of the execution strategy lambda as "noise". A short fault happens during the commit of the first attempt, and the strategy retries. What goes wrong?

<details><summary>Answer</summary>

If the first commit did not succeed, its `Booking` is still tracked as Added. The retry adds a second `Booking` for the same order. `SaveChangesAsync` tries to insert both, and the unique index rejects the whole batch.

So the request fails on exactly the fault that the strategy was meant to handle. Clearing the tracker makes every attempt start clean.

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

The old code compared `DateTime.UtcNow.Hour < 22`. The first test case fails with it, and that is the point: write the test, see it fail on the old code, then fix.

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

To stop `DateTime.UtcNow` from coming back, the business projects use `Microsoft.CodeAnalysis.BannedApiAnalyzers` with a `BannedSymbols.txt`:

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

One extra test checks the setup itself. It reads `sys.databases` in the container and fails if RCSI is off or the collation differs from the value recorded from production. When someone changes production, the recorded value and this test change in the same pull request.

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

There is no `public partial class Program` in `booking-api`: on .NET 10 the source generator adds it. The test authentication handler creates a user with the retailer's claims (facts about the user). Real token checking is covered by the security tests in the API's own test set.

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

The assembly fixture `Infra` is passed in through the constructor, which xUnit v3 allows. Creating a factory for each test keeps the example short. In the real test set each test class shares one factory.

The test was run 50 times against the original commit and failed all 50. Against the fix it passed 500 times in a row. That is the proof that the test is worth using as a gate.

Proving it on the old commit matters here more than anywhere. 40 requests through `TestServer` overlap less than 40 real retailers do. So you must measure the test's power, not assume it.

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

The first test is the one that would have failed on Monday 7 December. With the mock, it passed. With the container that has production's collation, it fails on the old code and passes on the fix.

### 7. A consumer contract test with PactNet

`tracking-api` is the consumer. This shows only the shape, so check the current PactNet 5 docs for exact method names.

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

The regex matchers (text pattern rules) put meaning into the contract. Times are UTC with a `Z`, so a provider that starts returning London local time breaks the pact. On the provider side, `booking-api`'s contract test project starts the API with `WebApplicationFactory` on real Kestrel (`UseKestrel` with port 0).

It points the PactNet verifier at it, and sets provider states through an endpoint that exists only in the `ComponentTest` environment.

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

This test cannot replace the clock or the database inside `booking-api`. It does not need to. It checks that the services, Service Bus and settings are connected, which no test of a single service can do.

### 9. Azure DevOps: the test stages and gates

The repository turns on the .NET 10 `dotnet test` MTP mode:

```json
{
  "sdk": { "version": "10.0.100", "rollForward": "latestFeature" },
  "test": { "runner": "Microsoft.Testing.Platform" }
}
```

Here is the test part of the `booking-api` pipeline. The deployment stages, environments and approvals are in [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops). The task inputs show only the shape, so check the task reference for the versions you use.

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

Notes for Manoj's template library:

- **`--minimum-expected-tests` applies to each test program.** So set it for each project with `TestingPlatformCommandLineArguments` in each test project if the numbers differ a lot. Then a filter that silently matches nothing fails the build.
- **The component tests use the retry extension** through their project's `TestingPlatformCommandLineArguments` (`--retry-failed-tests 2 --retry-failed-tests-max-tests 5`). The concurrency category is excluded from retries because it runs in its own test project.
- **Diff coverage** is set up by `azurepipelines-coverage.yml` at the top of the repository. Azure Repos shows the status only as advice until a branch policy requires it. The docs' FAQ still says that pull request checks use the Visual Studio `.coverage` format. So confirm that your format works before you make the policy required.
- **Flaky test management** is on in Project settings, Test management. Flaky tests are left out of the pass percentage only after they are quarantined. So a new flaky test still fails the build once and gets noticed.

The coverage settings for the whole repository:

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

The nightly job runs this in full. Pull requests add `--since`. Stryker's default runner is VSTest, and its MTP runner (`"test-runner": "mtp"`) is in preview.

ParcelPath's xUnit v3 projects run on MTP. So Deepak's team keeps a small trial open, to choose between the preview MTP runner and keeping a VSTest adapter reference only for Stryker. Check the current Stryker.NET docs before you copy either.

The mutant that survived in the first nightly report, `BookedCount < Capacity` changed to `<=`. It now has a unit test: book the last place, then one more, and expect `Full`.

### Production checklist

Don't start at the top. Start with the line about check-then-act, because it's the one that nobody notices when it's missing.

- [ ] Every test project is on xUnit v3 (or the company's one framework) and runs in the .NET 10 `dotnet test` MTP mode.
- [ ] No fakes of `DbContext`, `DbSet` or repositories in data access tests. No EF Core in-memory provider.
- [ ] The component test database is created from production's recorded collation, compatibility level, RCSI and snapshot settings, with a test that checks them.
- [ ] Container image tags are fixed and upgraded on purpose.
- [ ] Each test creates its own data. Nothing depends on test order.
- [ ] Every check-then-act on shared data has a parallel test that has been shown to fail on buggy code.
- [ ] `TimeProvider` is passed in everywhere. `DateTime.UtcNow` is banned in business code. Clock change dates are in the tests.
- [ ] Pacts exist for every internal consumer. `can-i-deploy` runs before each environment.
- [ ] The public API's OpenAPI document is compared on every pull request.
- [ ] Flaky tests are quarantined within a day, with an owner and a deadline of ten working days. Quarantine limits are enforced.
- [ ] Retries are only on component tests, limited, and reported as flaky.
- [ ] `--minimum-expected-tests` is set for every test project.
- [ ] Coverage and mutation reports are published. A minimum mutation score is set for the booking business rules.
- [ ] Smoke tests run after each deployment against real Azure SQL with managed identity.
- [ ] No production data in any test, fixture or starting data.

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *Two thousand green ticks.* This was ParcelPath's own. A careful developer rewrote a capacity check and an idempotency lookup. 2,000 mocked unit tests passed, because the mocks compared strings like C# and ran one request at a time. Azure SQL compared without caring about case, and ran two requests at once. The one test that could have found it ran on a shared database, was flaky in one run in six, and was rerun by habit. **Lesson:** test database behaviour against a database that behaves like production. Make reruns visible, so flakiness cannot hide a real failure.

> **War story:** *The retry that taught a race to hide.* A team added "retry failed tests three times" to every test project to calm a noisy pipeline. Months later, a real race in a cache refresh path began to fail one run in four. With three retries, the chance that all four attempts fail was well under 1%. So the pipeline stayed green and the race shipped. In production it appeared as old prices from time to time. **Lesson:** retries need a limit, a scope (never unit or concurrency tests) and reporting. A pass on retry is a flaky result, not a pass. Two races of the same kind are studied in [Q995. Duplicate welcome invoices from a GetOrAdd race](#sa-m20/h-q995-duplicate-welcome-invoices-from-a-getoradd-race) and [Q996. Check-then-upload race overwrites another firm's document](#sa-m20/h-q996-check-then-upload-race-overwrites-another-firm-s-document).

> **War story:** *The provider that agreed with everyone.* A service's data access tests used the EF Core in-memory provider. A new filter called a helper method inside a LINQ `Where`. In memory, it ran as C# and passed. Against SQL Server, EF Core could not translate the helper. The endpoint threw an error on its first real request after deployment. **Lesson:** turning queries into SQL is database behaviour. A component test against a real engine fails the pull request, instead of the first customer. A related trap, where tests ran in a different mode from production, is [Q479. Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed).

> **War story:** *The clock change Sunday.* A delivery scheduler worked out "tomorrow" from `DateTime.UtcNow.Date`. Its tests set times in UTC and passed all year. On the last Sunday of October, somebody checked the night's jobs and saw that every job scheduled between midnight and 01:00 local time had run for the wrong day. It had been like this all summer, because summer time is one hour ahead of UTC. **Lesson:** pass in `TimeProvider`, convert to the business's time zone clearly, and keep the clock change dates in your test data for ever.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. A change passed thousands of unit tests and still broke production. How do you respond as the principal engineer?**

First, I would read the tests, not count them. Usually they fake the thing that really broke: here, Azure SQL's collation and concurrency. A mock can only check code against the developer's belief about a dependency. So I would change the mix of tests, not add more of the same:

- unit tests for pure rules;
- component tests with `WebApplicationFactory` and Testcontainers for anything the database decides, with the container set up from production's collation, compatibility level and RCSI setting;
- a parallel test for every check-then-act;
- smoke tests in Azure for identity and behaviour that only Azure has.

I would also look at the pipeline's flaky rate. When red often means nothing, people learn to rerun real failures. And I would make the review blameless: the developer did what the system rewarded.

**Q2. What is Microsoft.Testing.Platform and what changed in `dotnet test` with .NET 10?**

MTP replaces the external VSTest program with a runner compiled into each test project. So test projects are small programs, and features like TRX, coverage, retry and hang dumps are extensions that you reference. The .NET 10 SDK added a built-in MTP mode to `dotnet test`, turned on in `global.json` with `"test": { "runner": "Microsoft.Testing.Platform" }`.

You use `--project`, `--solution` and `--test-modules` to choose what runs, and pass MTP options directly. VSTest mode is still the default. The old `TestingPlatformDotnetTestSupport` bridge is old.

A VSTest-only project gives an error in MTP mode, so first move the projects left behind (xUnit v2, for example). In a solution with mixed frameworks, options differ, which is one more reason to choose one.

**Q3. When would you use `WebApplicationFactory`, Testcontainers and Aspire testing, and how do they fit together?**

`WebApplicationFactory` runs one service's real pipeline in memory and lets me replace what is outside it, such as the clock or authentication. Testcontainers gives that service real dependencies: SQL Server, Azurite and Redis, each started once for each test assembly, with tests separated by data.

Together they are the component test layer. For an API that works mostly with data, most of the confidence comes from there. Aspire's `DistributedApplicationTestingBuilder` starts the whole app host and tests it from outside.

It cannot replace the insides of services, so it is for connections, run every night. None of them replaces a smoke test in Azure for managed identity, networking and Azure SQL's own behaviour.

**Q4. Your pipeline fails 8% of the time on flaky tests. What's your plan?**

Measure first: which tests, which causes. The formula 1 − (1 − p)^n shows how tests that are each rarely flaky make many runs fail. Then:

1. turn on flaky detection;
2. quarantine confirmed flaky tests within a day, in a job that does not block, with an owner and a deadline;
3. fix causes, not signs: shared database data becomes data for each test, and sleeps become waits for a condition. `DateTime.UtcNow` becomes `TimeProvider`, and external test systems become contract tests;
4. allow limited retries only on integration tests, reported as flaky;
5. never retry unit, security or concurrency tests.

Track the flaky rate every week. The aim is not zero reruns. The aim is that red always means "something is wrong".

**Q5. Is 85% code coverage good?**

It says that 85% of lines ran, not that any bug would be noticed. I would use coverage to find code with no tests, and diff coverage on pull requests to point at changes with no tests. I would use mutation testing on the business areas where silent bugs are expensive. At ParcelPath, the booking business rules had 86% line coverage and a 41% mutation score. The surviving change from `<` to `<=` in the capacity check showed that nobody had tested booking the last place. I would set a minimum mutation score on changed code in that area, not a coverage target for all services.

## Check your understanding

1. **Why did 2,000 unit tests pass a change that overfilled slots?**

<details><summary>Answer</summary>

They ran one request at a time against a mock. A race needs two requests at once against a real database engine.

</details>

2. **Azure SQL Database and a fresh SQL Server container run the same check-then-act code. Name one default that makes them behave differently.**

<details><summary>Answer</summary>

`READ_COMMITTED_SNAPSHOT`: on in Azure SQL Database, off in SQL Server. In Azure, readers do not block writers, so the race happens at a different rate. Snapshot isolation differs in the same way.

</details>

3. **What happens if a component test replaces the `DbContext` with an in-memory fake in `ConfigureTestServices`?**

<details><summary>Answer</summary>

It loses transactions, constraints, collation and query translation: exactly the blind spot that hid Monday's bugs. Replace only what is outside the service.

</details>

4. **A suite of 200 tests each flakes once in 1,000 runs. Roughly how often is a run spuriously red?**

<details><summary>Answer</summary>

1 − 0.999²⁰⁰, about 18%: nearly one run in five fails, although no single test looks bad.

</details>

5. **`tracking-api` and the public retailer API both consume `booking-api`'s data. Which contract technique fits each?**

<details><summary>Answer</summary>

Pact for `tracking-api`, because ParcelPath owns both sides. An OpenAPI diff for the retailer API, because retailers will not publish pacts.

</details>

6. **The booking domain has 86% line coverage and a 41% mutation score. Which number would you put a gate on, and where?**

<details><summary>Answer</summary>

The mutation score, on changed code in the booking business rules, with a limit that fails the build (60 at ParcelPath). Coverage stays a pointer to code with no tests, not a target.

</details>

## Key takeaways

1. **A mock is a belief.** Test anything that the database decides (collation, isolation, constraints, translation) against a real engine.
2. **Copy production's database settings into the container**: collation, compatibility level, RCSI and snapshot isolation. Azure SQL Database has RCSI on by default. SQL Server does not.
3. **Every check-then-act gets a parallel test**, shown to fail on the buggy code before you trust it.
4. **Component tests do most of the work** for an API that works mostly with data. Use `WebApplicationFactory` plus Testcontainers, containers for each assembly, data for each test.
5. **One framework, on MTP.** xUnit v3 (4.0), MSTest 4 and NUnit 4 all work. The .NET 10 SDK's `dotnet test` has a built-in MTP mode set in `global.json`.
6. **Contracts between your services with Pact. Contracts with the outside world with OpenAPI diffs.**
7. **Pass in `TimeProvider`** and test both clock changes. UK time is not UTC for half the year.
8. **Flaky tests are bugs with owners**: quarantine within a day, fix or delete in ten working days, retries limited and reported.
9. **Coverage finds code with no tests. Mutation testing finds weak tests.**
10. **A gate is only as good as its determinism.** Make reruns visible, and let red turn green only by changing code or by a recorded decision.

## Next steps

- [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops)
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet)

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
