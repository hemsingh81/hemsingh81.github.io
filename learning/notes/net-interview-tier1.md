---
title: Interview · Tier 1, C#, async, ASP.NET Core and EF Core basics
track: .NET & Azure
date: 2026-12-12
summary: Eighteen foundation .NET questions, from value types, records, nullable reference types and LINQ deferred execution to async/await, DI lifetimes, middleware, minimal APIs, configuration, EF Core tracking, N+1 and migrations, HttpClient and the .NET support lifecycle, each with a ParcelPath answer, red flags and realistic interviewer follow-ups.
---

## In short

This is part 1 of the .NET & Azure interview bank: **Q1–Q18, the foundations**. Every .NET interview for a senior, lead or architect role still opens with some of these. Interviewers ask them because they are cheap to ask and very revealing: a candidate who says "structs live on the stack" or "async makes the request faster" has told the panel a lot in one sentence.

Each question gives you:

- a **short answer** you can say in about 20 seconds;
- a **full answer** anchored in ParcelPath, the UK parcel-tracking platform you joined as principal engineer on 1 December 2026;
- **what great candidates add**, the extra layer that separates a principal from a senior;
- **red flags** that interviewers listen for;
- two or three **interviewer follow-ups**, with answers.

The questions cover:

- C# itself: value and reference types, records, nullable reference types, LINQ deferred execution, and `IDisposable` with `IAsyncDisposable`;
- async basics: what `await` really does, sync-over-async and thread pool starvation, cancellation and `ValueTask`;
- ASP.NET Core building blocks: DI lifetimes, the middleware pipeline, minimal APIs vs controllers, configuration and the options pattern;
- EF Core basics: change tracking, the N+1 problem and migrations;
- calling other services: `HttpClient` and `IHttpClientFactory`;
- the platform: the .NET support lifecycle, and what is new in .NET 10 and C# 14.

> **Aha!** Tier 1 questions are not easy questions. They are *floor* questions. ParcelPath's week-one incidents were all Tier 1 mistakes: a blocking call on an async path, a scoped `DbContext` captured by a singleton, a page that ran 120 queries per request, and an `HttpClient` that was created per call. None of them needed exotic knowledge to prevent. They needed someone who owned the basics.

## How to use this bank

### How answers are scored

Interviewers at this level are rarely checking whether you know a definition. They are checking five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first, then go deeper only when asked. |
| **Mechanism** | You can say what the compiler, runtime or framework actually does, not just name the feature. |
| **Failure thinking** | You volunteer how it breaks in production, and how you would notice. |
| **Proportion** | You know when the feature matters and when it is noise next to a database round trip. |
| **Platform currency** | You talk about .NET 10 and C# 14, not .NET Framework 4.8, and you know which versions are still supported. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  D["1 · Define<br/>One sentence, no jargon"]
  M["2 · Mechanism<br/>What the compiler, runtime or framework does"]
  F["3 · Failure<br/>How it breaks in production"]
  P["4 · Practice<br/>The code, setting or check you would use"]
  S["5 · Story<br/>Where it bit ParcelPath, and what changed"]
  D --> M --> F --> P --> S
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | C#, async, ASP.NET Core and EF Core foundations |
| [Tier 2](#net-interview-tier2) | Q19–Q38 | Performance, resilience, identity and pipelines |
| [Tier 3](#net-interview-tier3) | Q39–Q56 | Principal scenarios on .NET at scale |

```mermaid
mindmap
  root((Tier 1 foundations))
    C# language
      Value and reference types
      Records
      Nullable reference types
      LINQ deferred execution
      Disposal
    Async
      What await does
      Sync over async
      Cancellation and ValueTask
    ASP.NET Core
      DI lifetimes
      Middleware order
      Minimal APIs and controllers
      Configuration and options
    EF Core
      Change tracking
      N plus 1
      Migrations
    Platform
      HttpClient
      Support lifecycle
      .NET 10 and C# 14
```

Keep the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) open while you practise. For the story behind every answer, start with [the ParcelPath story](#net-story).

> **Try this yourself:** cover the full answer, read only the question, and say your answer out loud with a timer running. Aim for 30 seconds on the short version and 3 minutes on the full one. Then answer the follow-ups before you read them. That is the real interview.

---

## C# fundamentals

### Q1. What is the real difference between value types and reference types, and where do they live in memory?

**Short answer:** A variable of a **value type** (`struct`, `enum`, `int`, `DateTime`, a `record struct`) holds the data itself, so assignment copies the data. A variable of a **reference type** (`class`, `record`, `string`, arrays, delegates) holds a reference to an object on the managed heap, so assignment copies the reference and both variables see the same object. "Value types live on the stack" is a half-truth: a local value type usually does, but a struct inside a class, inside an array, boxed, or captured by a lambda or an async method lives on the heap.

**Full answer:**

The analogy: a value type is a sticky note with the number written on it. Copy it and you have two notes. A reference type is a sticky note with a locker number on it. Copy it and you have two notes that open the same locker.

The real difference is **copy semantics and identity**, not location. Here is what ParcelPath's tracking API holds while it builds one response:

```mermaid
flowchart LR
  subgraph stack["Stack frame of GetTrackingAsync"]
    G["point: GeoPoint struct<br/>51.50, -0.12 stored inline"]
    R["parcel: reference"]
    C["count: int 7"]
  end
  subgraph heap["Managed heap"]
    P["Parcel object<br/>Id, Status, LastSeen GeoPoint inline"]
    E["TrackingEvent array<br/>7 references"]
    B["Boxed GeoPoint<br/>created by a cast to object"]
  end
  R --> P
  P --> E
```

Three things to notice:

1. `GeoPoint` is a struct, yet the copy inside `Parcel` lives on the heap, **inline in the object**. Location follows the container.
2. Casting a struct to `object` or to an interface **boxes** it: the runtime allocates a heap object and copies the value in. Boxing in a hot loop is a classic hidden allocation.
3. Locals that the compiler hoists into a closure or an async state machine also move to the heap. In an `async` method, a "stack" local that lives across an `await` is a field on a heap object once the method actually suspends.

```csharp
public readonly record struct GeoPoint(double Latitude, double Longitude); // 16 bytes, immutable

public sealed class Parcel
{
    public required string Id { get; init; }
    public ParcelStatus Status { get; set; }
    public GeoPoint LastSeen { get; set; }   // stored inline in the Parcel object
}

GeoPoint a = new(51.50, -0.12);
GeoPoint b = a;          // copies 16 bytes; changing b never changes a
object boxed = a;        // allocates on the heap: boxing
```

**When to choose a struct:** small (Microsoft's design guidelines say under about 16 bytes), logically a single value, immutable, and created often. `GeoPoint`, `Postcode`, `ParcelId` are good candidates. A `Parcel` with ten properties and a lifecycle is not.

**The mutable-struct trap:** properties and indexers return **copies** of structs. `parcels[0].LastSeen.Latitude = 52` either fails to compile or silently changes a copy, depending on how you reach it. Make structs `readonly` and the trap disappears.

> 🔗 **Deep dive:** the runtime side (generations, the large object heap, GC modes in containers) is in [Ch 2 · Async, threads and memory](#net-async-memory) and the encyclopedia's [GC modes and container limits answers](#sa-m09/h-gc-modes-generations-loh-poh-and-container-memory-limits-q426-q435).

**What great candidates add:**
- Eric Lippert's line that the stack is an implementation detail: what you can rely on is copy semantics and lifetime, not location.
- `ValueType.Equals` on a struct that does not override equality can fall back to reflection, which is slow; implement `IEquatable<T>` or use a `record struct` and you get generated, fast equality.
- `in` parameters and `ref readonly` avoid copying large structs, and `ref struct` types like `Span<T>` are **guaranteed** never to reach the heap, which is why they cannot cross an `await`.
- The JIT in recent .NET versions can do escape analysis and put some small objects that never escape a method on the stack. It is an optimisation, not something to design around (check the current runtime release notes for what it covers).

**Red flags:**
- "Structs are always on the stack, classes are always on the heap."
- "Use structs for performance" with no mention of copy cost or boxing.
- Mutable public fields on a struct.

**Interviewer follow-up:** *Is `string` a value type?*

**Answer:** No. `string` is a reference type, but it behaves like a value: it is immutable, and `==` and `Equals` compare contents, not references. Assigning a string copies the reference, which is safe precisely because nobody can change the characters. That is why "modifying" a string in a loop allocates a new string every time, and why `StringBuilder` or interpolated string handlers exist.

**Interviewer follow-up:** *You put a struct in a `List<T>`. Is it boxed?*

**Answer:** No. `List<T>` is generic, so the runtime stores the structs inline in its backing array with no boxing. Boxing happened in the old non-generic `ArrayList`. The catch is the indexer: `list[3]` returns a copy, so you cannot mutate an element in place through it. `CollectionsMarshal.AsSpan(list)` gives you a span over the backing array if you really need in-place updates on a hot path.

**Interviewer follow-up:** *Where does the `GeoPoint` local live after an `await` in an async method?*

**Answer:** If the method completes synchronously, it may never leave the stack. If the method actually suspends, the compiler-generated state machine is boxed to the heap, and every local that is used after the `await` becomes a field on it. So "stack or heap" depends on runtime behaviour, which is exactly why the question is a trap.

---

### Q2. What are records, and when would you use a `record`, a `record struct` or a plain class?

**Short answer:** A **record** is a type where the compiler generates **value-based equality**, `GetHashCode`, a readable `ToString`, deconstruction for positional records, and support for `with` expressions (non-destructive mutation). `record` (or `record class`, C# 9) is a reference type; `record struct` (C# 10) is a value type, and `readonly record struct` makes it immutable. Use records for data that is defined by its values: API contracts, messages, value objects. Use classes for things with identity and a lifecycle, such as EF Core entities and services.

**Full answer:**

Two `Parcel` entities with the same field values are still two different parcels. Two `TrackingResponse` DTOs with the same field values **are** the same response. That is the whole decision.

```csharp
// API contract returned to retailers' tracking pages
public sealed record TrackingResponse(
    string ParcelId,
    ParcelStatus Status,
    DateTimeOffset LastUpdated,
    IReadOnlyList<TrackingEventDto> Events);

// Message on Service Bus when a parcel changes state
public sealed record ParcelStatusChanged(string ParcelId, ParcelStatus From, ParcelStatus To, DateTimeOffset At);

// Value object: small, immutable, compared by value
public readonly record struct Postcode(string Value);

var a = new Postcode("SW1A 1AA");
var b = new Postcode("SW1A 1AA");
Console.WriteLine(a == b);                       // True: value equality

var delivered = changed with { To = ParcelStatus.Delivered }; // copy with one change
```

**What the compiler generates for a positional record class:** a primary constructor, `init`-only properties, `Equals(object)`, `Equals(TrackingResponse)`, `==` and `!=`, `GetHashCode`, `ToString` (which prints every property), `Deconstruct`, and a protected copy constructor used by `with`. It also generates an `EqualityContract` property, so a derived record is never equal to its base, even with the same values.

**The traps interviewers probe:**

| Trap | What happens | Fix |
|---|---|---|
| Collections inside records | `IReadOnlyList<T>` compares by **reference**, so two responses with equal lists are not equal | Accept it for DTOs, or write a custom `Equals` for real value objects |
| `with` is shallow | The copy shares the same list instance as the original | Treat inner collections as immutable |
| Mutable records | `public string Name { get; set; }` on a record changes its hash code; it gets "lost" in a `HashSet` or dictionary | Keep records immutable |
| `ToString` prints everything | A record with a token or personal data leaks it into logs | Override `PrintMembers` or keep secrets out of records |
| Records as EF Core entities | Value equality clashes with the change tracker's identity map | Keep entities as classes; use records for DTOs |

**ParcelPath in practice.** Devika Menon's retailer integrations team publishes contracts for 40-odd retailers. Moving the contracts to `sealed record` types made tests simpler (assert equality on the whole object), and `System.Text.Json` deserialises positional records through their constructor. One gotcha surfaced: a record that carried a retailer's webhook secret printed it in a log line through the generated `ToString`. Harshad Vyas now reviews any record that holds a credential-shaped property.

**What great candidates add:**
- Records are about **semantics**, not performance. A `record struct` avoids allocations, a `record class` does not.
- Positional `record struct` properties are **mutable** by default; you need `readonly record struct` for immutability, unlike `record class`, whose positional properties are `init`-only.
- C# 12 primary constructors on ordinary classes are not the same thing: they give you constructor parameters in scope, not properties or value equality.
- C# 15, which shipped with .NET 11 in November 2026, adds **union types** and **closed hierarchies**, which pair naturally with records for "one of these shapes" messages (see Q18).

**Red flags:**
- "Records are immutable classes" with no mention of equality.
- Using records for EF Core entities without knowing why that is awkward.
- Not knowing that `with` is a shallow copy.

**Interviewer follow-up:** *When is a `record struct` better than a `record class`?*

**Answer:** When the type is small, short-lived and created in large numbers, such as an identifier, a coordinate or a money amount, so avoiding a heap allocation per instance matters. Make it `readonly record struct`. For anything larger than a few fields, or anything passed around a lot, the copy cost of a struct starts to beat the allocation cost of a class, and a `record class` is simpler.

**Interviewer follow-up:** *Two `TrackingResponse` objects have identical data, but `Assert.Equal` fails. Why?*

**Answer:** Because one of the properties is a collection, and collection types compare by reference. The generated `Equals` calls `EqualityComparer<T>.Default` on each property, which for a list is reference equality. Either compare with an assertion library's structural equivalence, or, for a true value object, override `Equals` to use `SequenceEqual`.

---

### Q3. What do nullable reference types actually guarantee, and how would you switch them on in an old codebase?

**Short answer:** Nullable reference types (C# 8) are a **compile-time** annotation and flow-analysis feature. With `<Nullable>enable</Nullable>`, `string` means "should never be null" and `string?` means "may be null", and the compiler warns when you might dereference null or assign null to a non-nullable. There is **no runtime enforcement**: JSON, reflection, EF Core materialisation, default struct fields and older libraries can still hand you nulls. Turn it on file by file or project by project, and make nullable warnings errors once a project is clean.

**Full answer:**

The analogy: nullable reference types are a building's floor plan with "no step here" marked on it. They help you design safe routes. They don't stop someone carrying a box through a door you labelled "never used".

**What the compiler does.** It tracks a *null state* (maybe-null or not-null) for every reference through each method. `if (parcel is null) return;` makes `parcel` not-null afterwards. Attributes extend the analysis across method boundaries: `[NotNullWhen(true)]` on a `TryGet` method's `out` parameter, `[MemberNotNull]` on an initialiser method, `[return: NotNullIfNotNull]` on a converter.

**What it does not do.** Nothing stops this at run time:

```csharp
public sealed class RetailerWebhook
{
    public string ReferenceNumber { get; set; } = "";   // "never null"
}

// A retailer posts {"referenceNumber": null}
var hook = JsonSerializer.Deserialize<RetailerWebhook>(json)!;
hook.ReferenceNumber.Trim();   // NullReferenceException, despite the annotation
```

Since .NET 9, `System.Text.Json` can honour the annotations if you opt in with `JsonSerializerOptions.RespectNullableAnnotations = true`, and `required` members (C# 11) force a value to be present. ASP.NET Core's validation (`[Required]`, or the built-in minimal API validation in .NET 10) is still the real guard at the boundary.

**The EF Core surprise.** EF Core reads the annotations. With nullable enabled, a non-nullable `string` property becomes a `NOT NULL` column. Switching nullable on in a project with a `DbContext` can therefore generate a migration that alters dozens of columns. Always run `dotnet ef migrations add` after enabling it and read the result before anyone ships it.

**Rolling it out at ParcelPath.** New templates have had `<Nullable>enable</Nullable>` since .NET 6, but four of ParcelPath's older services predate that. The plan you agreed with Sumedha Bhosle:

1. Set `<Nullable>warnings</Nullable>` first: the compiler warns about dereferences without asking you to annotate anything.
2. Annotate the boundary types (API contracts, messages, options classes) and turn on `enable` per project, leaves first, so dependencies are annotated before their consumers.
3. Add `<WarningsAsErrors>nullable</WarningsAsErrors>` once a project is clean, so it stays clean.
4. Ban the null-forgiving operator `!` in review unless there is a comment saying why the compiler is wrong.

**What great candidates add:**
- The difference between `required` (the caller must set it at construction) and non-nullable (it must not be null): they are complementary, not the same thing.
- Generic constraints: `where T : notnull`, and the `T?` meaning for unconstrained generics.
- Arrays and `default` are blind spots: `new string[10]` is full of nulls the compiler calls non-nullable.

**Red flags:**
- "Nullable reference types stop `NullReferenceException`."
- Sprinkling `!` to silence warnings.
- Enabling it in a data project without checking the migration it produces.

**Interviewer follow-up:** *Why did turning on nullable produce a 40-column migration?*

**Answer:** Because EF Core uses nullability to decide whether a column is required. Before, every `string` property was treated as nullable; after, the non-nullable ones became `NOT NULL`. Either annotate properties that really are optional as `string?`, or accept the change deliberately, with a data check first, because an `ALTER COLUMN ... NOT NULL` fails on existing nulls and can lock a large table.

**Interviewer follow-up:** *A library you depend on is not annotated. What does the compiler assume?*

**Answer:** It treats the library's references as **oblivious**: neither nullable nor non-nullable, so it doesn't warn either way. You have to be defensive at that boundary, wrap the library in your own annotated adapter, or check the library for a newer, annotated version.

---

### Q4. What is deferred execution in LINQ, and how does `IEnumerable` differ from `IQueryable`?

**Short answer:** Most LINQ operators don't run when you call them. They build a **description** of the query, and the work happens only when something **enumerates** it: `foreach`, `ToList`, `Count`, `First`, `Any`. Every enumeration runs the query again. `IEnumerable<T>` runs in memory, through C# delegates. `IQueryable<T>` carries an **expression tree** that a provider, such as EF Core, translates into SQL when you enumerate. Crossing from `IQueryable` to `IEnumerable` too early moves the rest of the query into your process.

**Full answer:**

The analogy: a LINQ query is a recipe, not a meal. Writing the recipe costs nothing. Every time someone asks to eat, you cook the whole thing again.

```csharp
var lateParcels = parcels.Where(p => p.DueBy < now);  // nothing has run yet
now = now.AddHours(1);                                 // the lambda captured the variable
var count = lateParcels.Count();                       // runs now, with the new 'now'
var list  = lateParcels.ToList();                      // runs again, a second full pass
```

Three consequences interviewers like:

1. **Captured variables are read at enumeration time**, not at query-building time.
2. **Multiple enumeration** repeats the work, and for a database query, repeats the round trip. Analyzers warn about it (CA1851).
3. **Exceptions surface late**, at the `foreach`, not where you wrote the `Where`.

**`IQueryable` and EF Core.** With `IQueryable<Parcel>`, `Where`, `Select` and `OrderBy` add nodes to an expression tree. When you call `ToListAsync`, EF Core translates the whole tree to one SQL statement.

```mermaid
sequenceDiagram
  participant Code as Tracking API code
  participant Q as IQueryable expression tree
  participant EF as EF Core provider
  participant DB as Azure SQL Database
  Code->>Q: Where RetailerId equals 42
  Code->>Q: Select ParcelId and Status
  Note over Q: Nothing has run, only a tree has grown
  Code->>EF: ToListAsync
  EF->>EF: Translate the tree to one SELECT with a WHERE
  EF->>DB: One round trip
  DB-->>EF: Only matching rows, only two columns
  EF-->>Code: List of results
```

**The ParcelPath bug.** A repository in booking-api exposed `IEnumerable<Parcel> GetAll()` and returned `_db.Parcels`. Callers then wrote `repo.GetAll().Where(p => p.RetailerId == id)`. Because the static type was `IEnumerable`, the `Where` bound to the **in-memory** `Enumerable.Where`, so EF Core ran `SELECT * FROM Parcels` and streamed every parcel into the process to filter it in C#. It worked in tests with 200 rows. In December, with tens of millions of rows, it did not. The fix was to return `IQueryable<Parcel>` from a narrow query method, or better, to expose purpose-built methods that return DTOs.

**What great candidates add:**
- Some operators are **immediate** (`ToList`, `ToArray`, `ToDictionary`, `Count`, `First`, `Sum`), and some are deferred but **buffering** (`OrderBy` and `GroupBy` read the whole source before yielding the first item).
- `yield return` is how you write your own deferred iterator; the method body doesn't run until the first `MoveNext`.
- EF Core (since 3.0) throws when it can't translate part of a query instead of silently evaluating it in memory, except in the final projection. `AsEnumerable()` is the explicit "from here on, run in memory" switch.
- `Any()` is cheaper than `Count() > 0` on both sides: it stops at the first match, and on EF Core it becomes `EXISTS`.

**Red flags:**
- "LINQ is slow" as a blanket statement.
- Not knowing why a query ran twice.
- Returning `IEnumerable<T>` from a data method and filtering afterwards.

**Interviewer follow-up:** *When should you call `ToList` in a pipeline?*

**Answer:** When you need the results more than once, when you must stop the query from running against a resource that will be gone (a disposed `DbContext`), or when you deliberately want to materialise a database result before doing in-memory work that EF Core can't translate. Not "always, just in case": calling `ToList` mid-pipeline on an `IQueryable` pulls everything so far into memory.

**Interviewer follow-up:** *Does `Select` on an `IQueryable` change what SQL runs?*

**Answer:** Yes, and it is the single best tool for EF Core performance. Projecting to a DTO with only the columns you need means EF Core selects only those columns, doesn't track entities, and can't trigger lazy loading. ParcelPath's tracking page reads five columns from three tables; projecting cut the payload from the database by most of its size.

---

### Q5. What are `IDisposable` and `IAsyncDisposable` for, and who is responsible for disposing what?

**Short answer:** The garbage collector reclaims **memory**, not **resources**. `IDisposable.Dispose()` releases resources deterministically: connections, sockets, file handles, timers, linked cancellation sources. `IAsyncDisposable.DisposeAsync()` does the same when cleanup involves I/O, such as flushing a buffer or closing an AMQP link. Use `using` and `await using`. The rule of ownership: **whoever creates it disposes it**. If the DI container created a service, the container disposes it, so never dispose an injected dependency yourself.

**Full answer:**

The analogy: the garbage collector is the cleaner who empties the bins at night. `Dispose` is handing your hotel key card back at checkout. The cleaner will not do that for you, and the hotel has a limited number of cards.

```csharp
// Synchronous resource
using var stream = File.OpenRead(path);

// Asynchronous cleanup: the sender flushes and closes its link
await using var sender = client.CreateSender("parcel-status");
await sender.SendMessageAsync(new ServiceBusMessage(body), ct);
```

**How the DI container handles disposal:**

| Registration | Who disposes | When |
|---|---|---|
| Scoped, created by the container | The scope | At the end of the request |
| Transient, resolved from a request scope | The scope | At the end of the request |
| Transient, resolved from the **root** provider | The root | Only at app shutdown: a memory leak if done repeatedly |
| Singleton created by the container | The root | At app shutdown |
| Singleton registered as an **instance** (`AddSingleton(myObject)`) | Nobody | You own it |

Two sharp edges:

1. If a scope holds a service that implements **only** `IAsyncDisposable`, disposing the scope **synchronously** throws an `InvalidOperationException`. ASP.NET Core disposes request scopes asynchronously, but a hand-written `using var scope = factory.CreateScope();` in a background job does not; use `await using var scope = factory.CreateAsyncScope();`.
2. Resolving disposable transients from the root provider, for example inside a singleton, keeps every instance alive until shutdown. The memory graph grows quietly.

**ParcelPath's label-print leak.** The label-print Azure Functions app created a linked `CancellationTokenSource` per label to combine the host's shutdown token with a 10-second timeout, and never disposed it. Each one registered a callback on the long-lived shutdown token. Memory climbed by a few megabytes an hour until the worker recycled. Adding `using` to one line fixed it. The encyclopedia has the same pattern at scale in [linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed).

**The full dispose pattern.** You only need a finaliser (`~Type()`) when your class directly owns an **unmanaged** handle, and even then prefer wrapping it in a `SafeHandle`. For most classes: make them `sealed`, implement `Dispose` (or `DisposeAsync`) that disposes what you own, and call nothing else.

**What great candidates add:**
- A class that implements `IAsyncDisposable` should usually implement `IDisposable` too, so callers that can't await still clean up; `DbContext` implements both.
- `HttpClient` is disposable but must **not** be created and disposed per request (see Q16): "disposable" does not always mean "short-lived".
- Analyzer CA2000 (dispose objects before losing scope) and CA2213 (disposable fields should be disposed) catch most leaks at build time.
- The encyclopedia covers the sync and async mismatch in [an async-only writer behind a sync scope](#sa-m09/h-q424-async-only-writer-behind-a-sync-scope).

**Red flags:**
- "The GC will dispose it eventually."
- Calling `Dispose()` on an injected service.
- Adding finalisers to classes that own only managed objects.

**Interviewer follow-up:** *Your singleton needs a `DbContext`. Do you inject it?*

**Answer:** No. The `DbContext` is scoped, so a singleton that receives one keeps it forever (a captive dependency, Q9) and it will never be disposed by a request scope. Inject `IDbContextFactory<ParcelDbContext>` or `IServiceScopeFactory`, create a context or scope per unit of work, and dispose it with `await using`.

**Interviewer follow-up:** *What happens if you forget to dispose a `SqlConnection`?*

**Answer:** The connection is not returned to the pool until the finaliser eventually runs, which may be much later. Under load, the pool's default maximum of 100 connections runs out, and new requests wait for a connection until they time out. The symptom is "timeout expired while obtaining a connection from the pool" with a database that is mostly idle.

---
## Async basics

### Q6. What does `async`/`await` actually do, and why doesn't it create a thread?

**Short answer:** The compiler rewrites an `async` method into a **state machine**. At each `await` on an incomplete task, the method registers the rest of itself as a **continuation** and returns, giving its thread back to the thread pool. When the I/O completes, the operating system signals the runtime, and a pool thread picks up the continuation. No thread sits waiting during the I/O. The benefit is **scalability** (the same threads serve many more concurrent requests), not making a single request faster.

**Full answer:**

The analogy: a restaurant waiter takes your order to the kitchen and goes to serve other tables. The waiter does not stand at the kitchen door until your food is cooked. When it's ready, whichever waiter is free brings it out. Threads are the waiters, I/O is the kitchen.

Here is one tracking lookup at ParcelPath:

```mermaid
sequenceDiagram
  participant K as Kestrel
  participant T1 as Pool thread 1
  participant H as Tracking endpoint
  participant DB as Azure SQL Database
  participant T2 as Pool thread 2
  K->>T1: Request for parcel PP123
  T1->>H: Run until the first await
  H->>DB: Send query, register continuation
  H-->>T1: Return an incomplete task
  Note over T1: Thread 1 goes back to the pool and serves other requests
  DB-->>T2: Rows arrive, I/O completion queues the continuation
  T2->>H: Resume after the await
  H-->>K: Write the JSON response
```

**What the compiler generates.** Roughly: a struct implementing `IAsyncStateMachine` with a `state` field, one field per local that lives across an `await`, and a `MoveNext` method containing your code cut into pieces at each `await`. If every awaited task is already complete (a cache hit, say), the method runs straight through synchronously and the state machine never moves to the heap.

**Where it runs after `await`.** In ASP.NET Core there is **no `SynchronizationContext`**, so continuations run on any pool thread. That is why the classic UI and old ASP.NET deadlock (`.Result` waiting for a continuation that needs the blocked thread) doesn't happen in ASP.NET Core. It starves instead (Q7). `ConfigureAwait(false)` is therefore unnecessary in ASP.NET Core application code, but still good practice in **libraries**, which may be called from a UI or legacy context.

**Rules that keep it simple:**

1. Async all the way down: if you call an async API, your method is async too.
2. No `async void`, except event handlers. An exception in `async void` can't be caught by the caller and can take the process down.
3. Don't wrap I/O in `Task.Run` in a web app. It just moves the same blocking or waiting to another pool thread. `Task.Run` is for CPU-bound work you deliberately want off the current thread, mostly in UI apps.
4. Return the task directly (no `async`/`await`) only in trivial pass-through methods with no `using` or `try`; otherwise keep `await` so exceptions and disposal behave.

> 🔗 **Deep dive:** [Ch 2 · Async, threads and memory](#net-async-memory) takes this down to the thread pool's queues and hill-climbing algorithm.

**What great candidates add:**
- Stephen Cleary's phrase "there is no thread": during true asynchronous I/O, no thread is blocked anywhere, not even a hidden one.
- Async adds a small overhead per call. For a CPU-bound method that never waits, making it async only adds cost.
- `ExecutionContext` flows across awaits (that is how `AsyncLocal<T>`, `Activity.Current` and the logging scope survive), while `[ThreadStatic]` does not, which is a classic bug: see [ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits).

**Red flags:**
- "`await` starts a new thread."
- "Async makes my endpoint faster."
- `async void` in a web app.

**Interviewer follow-up:** *If async doesn't make a request faster, why did ParcelPath's latency improve after removing blocking calls?*

**Answer:** Because under load, latency is mostly **queueing**. With blocking calls, every in-flight request holds a thread while it waits, so at peak the pool runs out and new requests queue. Free the threads and requests stop queueing behind each other. A single request in an idle system takes the same time either way.

**Interviewer follow-up:** *What does `await Task.WhenAll(a, b)` buy you?*

**Answer:** Concurrency without threads: both I/O operations are in flight at once, so the total time is close to the slower one rather than the sum. ParcelPath's tracking endpoint fetches the parcel from Azure SQL and the live van position from Redis together. The caveat: don't run two queries concurrently on the **same** `DbContext`; it isn't thread-safe.

---

### Q7. What is sync-over-async, and why does `.Result` hurt an ASP.NET Core service at peak?

**Short answer:** Sync-over-async is blocking a thread on an asynchronous operation with `.Result`, `.Wait()` or `.GetAwaiter().GetResult()`. The blocked thread waits for a continuation that needs **another** pool thread to run. Under load, every request blocks a thread, the pool runs out, and it only adds new threads slowly. Requests queue, latency explodes, and CPU stays low. This is **thread pool starvation**. The fix is async all the way through, not more threads.

**Full answer:**

The analogy: every waiter is now standing at the kitchen door waiting for their own order, and the chef needs a waiter to carry the food out. The restaurant hires one extra waiter every so often. The queue at the door grows faster than that.

**The ParcelPath opening incident.** In your first week, a small change of Prachi Naik's put a blocking call on an async path in the tracking API: a carrier-status lookup that returned a `Task` was read with `.Result` inside a synchronous helper. The code review passed, the tests passed, and nothing in the pipeline looked for the pattern. At the evening peak, p99 latency on the tracking API reached **14 seconds** against a **300 ms** target, while CPU sat at about 20%. The system allowed the change; the fix was in the system as much as in the line of code.

```mermaid
flowchart TB
  A["Burst of tracking requests"]
  B["Each request blocks a pool thread<br/>on .Result"]
  C["Continuations that would unblock them<br/>wait in the pool queue"]
  D["No free threads to run continuations"]
  E["Pool injects new threads slowly"]
  F["Queue grows, p99 reaches 14 s,<br/>CPU stays low"]
  A --> B --> C --> D --> E --> F
  F --> B
```

**How you recognise it:**

| Signal | Where | Starvation looks like |
|---|---|---|
| Thread pool queue length | `dotnet-counters`, System.Runtime meter | Climbing steadily |
| Thread count | Same | Rising in steps while latency is bad |
| CPU | Container Apps metrics | Low or moderate, not saturated |
| Latency | Application Insights | Long tail, every endpoint slow, not just one |
| A memory dump | `dotnet-dump`, `clrstack` | Many threads parked in `Task.Wait` or `GetResult` |

```bash
# Inside a tracking-api replica, where the app is usually PID 1 (.NET 9+ meter names)
dotnet-counters monitor -p 1 --counters System.Runtime
# look at dotnet.thread_pool.queue.length and dotnet.thread_pool.thread.count
```

**The fix, in order:**

1. Make the call chain async: `await carrierClient.GetStatusAsync(id, ct)`, which makes the helper `async`, which makes its caller `async`.
2. If a synchronous interface really can't change (a third-party callback), isolate the blocking to a small, bounded place, and plan its removal.
3. Raising the minimum thread count (`ThreadPool.SetMinThreads`) is a **tourniquet**, not a fix: it buys time during an incident and hides the problem afterwards.
4. Prevent recurrence: analyzers that flag `.Result` and `.Wait()` in async code (for example the VS threading analyzers), a code review checklist item, and a load test in the pipeline that would have shown the queue length climb.

> 🔗 **Deep dive:** the encyclopedia's [sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) and [one SDK that deadlocks on Framework and starves on Core](#sa-m09/h-q403-one-sdk-that-deadlocks-on-framework-and-starves-on-core) go into dumps and fixes. ParcelPath's full incident is in [Ch 2](#net-async-memory).

**What great candidates add:**
- On .NET Framework with a `SynchronizationContext`, the same code **deadlocks**; on ASP.NET Core it **starves**. Same bug, different symptom.
- The thread pool's injection rate is deliberately conservative, so a burst can wait seconds for threads. Newer runtimes compensate faster when they detect some blocking waits, but you shouldn't design around that (check the current runtime docs).
- `Task.Run(() => SomethingAsync()).Result` is still sync-over-async; it just blocks a different thread.

**Red flags:**
- "Just increase the thread pool size."
- "We use `.GetAwaiter().GetResult()`, so it's fine." It gives a better exception, not a better thread.
- Diagnosing it as a database problem because "the database is slow", without looking at the queue.

**Interviewer follow-up:** *Why is CPU low when the service is falling over?*

**Answer:** Because the threads aren't working, they're waiting. Blocked threads use no CPU. The bottleneck is the number of available threads, not processor time. That mismatch, high latency with low CPU, is the fingerprint of starvation (or of waiting on an exhausted connection pool, which you rule out by checking the pool metrics).

**Interviewer follow-up:** *A constructor needs data from an async call. What do you do instead of `.Result`?*

**Answer:** Don't do I/O in constructors. Use an async factory method (`static async Task<TrackingCache> CreateAsync()`), load the data in a hosted service at startup, or load it lazily on first use with an async method. For start-up warm-up, a `BackgroundService` or `IHostedLifecycleService` keeps the work out of the request path.

---

### Q8. How should cancellation flow through an API, and when would you use `ValueTask` instead of `Task`?

**Short answer:** Accept a `CancellationToken` in every async method that does I/O and pass it all the way down: to EF Core, `HttpClient`, Redis and Service Bus. In ASP.NET Core, a `CancellationToken` parameter on an endpoint is bound to `HttpContext.RequestAborted`, so a retailer's page closing cancels the database query. Cancellation is **cooperative**: code must check it or pass it on. Use `ValueTask` only when a method **usually completes synchronously** on a hot path, such as a cache hit, and follow its rules: await it once, never concurrently. Default to `Task`.

**Full answer:**

**Cancellation, end to end.**

```csharp
app.MapGet("/v1/parcels/{id}", async (string id, ITrackingService tracking, CancellationToken ct) =>
{
    var result = await tracking.GetAsync(id, ct);         // bound to RequestAborted
    return result is null ? Results.NotFound() : Results.Ok(result);
});

public async Task<TrackingResponse?> GetAsync(string id, CancellationToken ct)
{
    using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
    cts.CancelAfter(TimeSpan.FromMilliseconds(800));       // our own budget for the carrier call

    var parcel = await _db.Parcels
        .Where(p => p.Id == id)
        .Select(p => new { p.Id, p.Status, p.CarrierRef })
        .SingleOrDefaultAsync(ct);                         // stops the SQL command if the client leaves

    if (parcel is null) return null;
    var live = await _carrier.GetStatusAsync(parcel.CarrierRef, cts.Token);
    return Map(parcel, live);
}
```

What happens when a token is cancelled depends on who receives it: EF Core cancels the SQL command, `HttpClient` aborts the request, and your own loops should call `ct.ThrowIfCancellationRequested()` between steps. An `OperationCanceledException` is the expected outcome, not an error to log at error level.

**Where cancellation should stop.** Don't pass the request token into work that must complete once started, such as publishing the `ParcelStatusChanged` event after a database commit. For that, use an outbox, or a separate token with its own timeout. Abandoning half of a two-step write is worse than finishing it for a user who left.

**`ValueTask` in one table:**

| | `Task<T>` | `ValueTask<T>` |
|---|---|---|
| Allocation when the result is already available | Usually one (some results are cached) | None |
| Can be awaited more than once | Yes | **No** |
| Can be awaited concurrently, or stored for later | Yes | **No** |
| `.Result` before completion | Blocks (bad) | Undefined behaviour |
| Default choice | **Yes** | Only for measured hot paths |

ParcelPath's tracking cache wrapper is a fair `ValueTask` case: about nine lookups in ten hit an in-memory cache and return synchronously, at millions of calls an hour. Everything else uses `Task`.

**What great candidates add:**
- `CancellationTokenSource` with a timeout must be **disposed**, or its timer lingers (Q5).
- `Task.WhenAny(task, Task.Delay(timeout))` is a timeout that **doesn't cancel** the work; the losing task carries on. Use a linked token instead. The encyclopedia has this exact bug in [WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call).
- ASP.NET Core has request timeout middleware (`AddRequestTimeouts`, `[RequestTimeout]`) that cancels `RequestAborted` after a budget, which is cleaner than hand-rolled timers in every endpoint.
- Changing a public API from `Task` to `ValueTask` is a breaking contract change for callers who await twice: [reviewing a blanket Task to ValueTask switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch).

**Red flags:**
- Methods that accept a `CancellationToken` and then ignore it.
- Logging every `OperationCanceledException` as an error and paging someone.
- "`ValueTask` is always faster, so use it everywhere."

**Interviewer follow-up:** *A retailer's tracking page times out after 5 seconds. What should the tracking API do?*

**Answer:** Stop work as soon as the client disconnects (that is `RequestAborted`), and, more usefully, never take 5 seconds in the first place: give each downstream call its own timeout inside the 300 ms p99 target, and return a degraded response (last known status, without the live van position) rather than nothing. Timeouts and fallbacks are Tier 2 material in [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**Interviewer follow-up:** *Why can't you await a `ValueTask` twice?*

**Answer:** Because a `ValueTask` may wrap a pooled `IValueTaskSource` object that is reused for another operation after the first await completes. Awaiting it again could observe a different operation's result. If you need to await twice or store it, call `.AsTask()` once and use the `Task`.

---

## ASP.NET Core building blocks

### Q9. Explain singleton, scoped and transient lifetimes. What is a captive dependency?

**Short answer:** **Singleton**: one instance for the app's lifetime. **Scoped**: one instance per scope, which in ASP.NET Core means per HTTP request. **Transient**: a new instance every time it's resolved. A **captive dependency** is a longer-lived service holding a shorter-lived one, most dangerously a singleton holding a scoped `DbContext`: the "per-request" object now lives forever and is shared by every request. ASP.NET Core catches this at start-up **in Development only** by default; turn scope validation on everywhere.

**Full answer:**

The analogy: a singleton is the office building, scoped is a meeting room booked for one meeting, transient is a paper cup. If the building keeps a permanent reference to one meeting room's whiteboard, every meeting sees the last meeting's notes.

**ParcelPath's captive `DbContext`.** A `RetailerRulesCache` was registered as a singleton to keep retailer rules in memory. Its constructor took `ParcelDbContext`, which is scoped. In Development, the app refused to start with "Cannot consume scoped service from singleton". In the production configuration, scope validation was off, so the container quietly handed the singleton one `DbContext` from the root provider and it was kept for the process lifetime. Two things then went wrong at peak: concurrent requests used the same context and failed with "A second operation was started on this context instance before a previous operation completed", and the context's change tracker kept entities from earlier requests, so one retailer briefly saw stale rule values loaded for another. That incident is the opening of [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

```mermaid
flowchart LR
  subgraph root["Root provider, lives for the process"]
    S["RetailerRulesCache<br/>singleton"]
    X["ParcelDbContext<br/>captured, never disposed"]
  end
  subgraph req1["Request scope 1"]
    R1["Tracking handler"]
  end
  subgraph req2["Request scope 2"]
    R2["Booking handler"]
  end
  S --> X
  R1 --> S
  R2 --> S
```

**The fixes:**

```csharp
// 1. Validate scopes and the whole graph in every environment, not just Development
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});

// 2. A singleton that needs data access creates a short-lived context per unit of work
builder.Services.AddDbContextFactory<ParcelDbContext>(o => o.UseSqlServer(connectionString));

public sealed class RetailerRulesCache(IDbContextFactory<ParcelDbContext> factory)
{
    public async Task RefreshAsync(CancellationToken ct)
    {
        await using var db = await factory.CreateDbContextAsync(ct);
        _rules = await db.RetailerRules.AsNoTracking().ToDictionaryAsync(r => r.RetailerId, ct);
    }
}
```

In a `BackgroundService`, which is a singleton, the same rule applies: create a scope per message or per batch with `IServiceScopeFactory.CreateAsyncScope()`.

**Choosing a lifetime:**

| Lifetime | Good for | Must be |
|---|---|---|
| Singleton | Caches, clients that pool connections (`ServiceBusClient`, Azure SDK clients), options monitors | Thread-safe; no scoped dependencies |
| Scoped | `DbContext`, unit of work, the current user or tenant | Not shared across requests or threads |
| Transient | Lightweight, stateless helpers | Cheap to create; careful with disposables (Q5) |

**What great candidates add:**
- **Keyed services** (.NET 8+): `AddKeyedSingleton<ICarrierClient, CarrierAClient>("carrier-a")` and `[FromKeyedServices("carrier-a")]` replace hand-written factories for "one implementation per carrier".
- `ValidateOnBuild` checks that every registered service **can** be constructed at start-up, which catches missing registrations before the first request instead of at 3 a.m.
- Pooled contexts (`AddDbContextPool`) reset state between uses but can keep anything you add to the context yourself, such as a tenant field: see [pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant).
- Yatin Shirodkar's team added a test that builds the production service provider with validation on, so the build fails if anyone reintroduces a captive dependency.

**Red flags:**
- "Make the `DbContext` a singleton for performance."
- Not knowing that scope validation is environment-dependent.
- Calling `BuildServiceProvider()` inside `ConfigureServices` or `Program.cs` to resolve something early, which creates a second container with its own singletons.

**Interviewer follow-up:** *Is it ever fine for a singleton to depend on a transient?*

**Answer:** Yes, if the transient is stateless and thread-safe, because it simply becomes a singleton in practice. The danger is when the transient is disposable or holds per-use state, or when someone later changes it to depend on a scoped service. Validation catches the second case, not the first.

**Interviewer follow-up:** *Why is a `DbContext` scoped by default?*

**Answer:** Because it is a unit of work with a change tracker and an open connection while a query runs. It isn't thread-safe, and its tracked entities should reflect one business operation. One per request matches that, and the scope disposes it at the end, returning the connection to the pool.

**Interviewer follow-up:** *How do you get the current user into a singleton service?*

**Answer:** You don't store it. Inject `IHttpContextAccessor` (itself a singleton that reads an `AsyncLocal`) and read the user at call time, or, better, pass the user or tenant explicitly as a method argument from the scoped caller. Storing "the current user" in a singleton field is a data-leak bug waiting to happen.

---

### Q10. How does the ASP.NET Core middleware pipeline work, and why does order matter?

**Short answer:** Middleware are components chained in the order you register them in `Program.cs`. Each one gets the `HttpContext` and a `next` delegate; it can do work before calling `next`, after `next` returns, or **short-circuit** by not calling `next`. The request flows in through the chain and the response flows back out in reverse, like nested dolls. Order matters because each middleware only sees what earlier ones did: authentication must run before authorisation, the exception handler must wrap everything it should catch, and a rate limiter partitioned by retailer must run after authentication has identified the retailer.

**Full answer:**

```mermaid
sequenceDiagram
  participant C as Retailer page
  participant EX as Exception handler
  participant AU as Authentication
  participant RL as Rate limiter
  participant AZ as Authorisation
  participant EP as Tracking endpoint
  C->>EX: GET /v1/parcels/PP123
  EX->>AU: next
  AU->>RL: next, with the retailer identity set
  RL->>AZ: next, within the retailer quota
  AZ->>EP: next, policy satisfied
  EP-->>AZ: 200 with JSON
  AZ-->>RL: response passes back out
  RL-->>AU: response
  AU-->>EX: response
  EX-->>C: response, or problem details if anything threw
```

ParcelPath's tracking API pipeline, with the reason for each position:

```csharp
var app = builder.Build();

app.UseExceptionHandler();        // first: catches anything thrown below, returns problem details
app.UseHsts();
app.UseHttpsRedirection();
app.UseRouting();                 // optional in .NET 6+, explicit here so the order is visible
app.UseCors();                    // after routing, before auth: browsers send preflight without tokens
app.UseAuthentication();          // who is calling
app.UseRateLimiter();             // after authentication: partitions by retailer claim
app.UseAuthorization();           // may they call this endpoint
app.UseOutputCache();             // after authorisation, so cached responses are not served to anyone
app.MapTrackingEndpoints();       // endpoints run at the end of the pipeline
app.Run();
```

**What `UseRouting` does.** Routing picks the endpoint early and stores it on the `HttpContext`; middleware after it (CORS, authorisation, rate limiting, output caching) can read the endpoint's metadata, such as `[Authorize]` or a named rate-limiting policy. The endpoint itself runs at the end. `WebApplication` adds `UseRouting` at the start and the endpoint middleware at the end automatically if you don't call them, which is convenient and also how people get the order wrong without noticing.

**Writing middleware.** Conventional middleware classes are constructed **once**, at start-up, so they behave like singletons. Inject scoped services into `InvokeAsync` parameters, not the constructor:

```csharp
public sealed class CorrelationMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, ITenantContext tenant) // scoped: resolved per request
    {
        var id = context.Request.Headers["x-correlation-id"].FirstOrDefault() ?? context.TraceIdentifier;
        context.Response.Headers["x-correlation-id"] = id;
        await next(context);
    }
}
```

**Middleware, endpoint filters or MVC filters?** Middleware sees every request, before routing has chosen anything meaningful. **Endpoint filters** (minimal APIs) and **action filters** (controllers) run only for matched endpoints and can see the bound arguments. Cross-cutting concerns for all traffic, like correlation and exception handling, go in middleware; per-endpoint concerns, like validating a parcel ID format, go in filters.

**What great candidates add:**
- Once the response has started (`context.Response.HasStarted`), you can't change the status code or headers; an exception after that point can only abort the connection.
- `app.UseExceptionHandler()` with `builder.Services.AddProblemDetails()` gives RFC 9457 problem details responses with no custom code.
- Branching: `app.UseWhen(...)` and `app.Map("/health", ...)` build sub-pipelines.
- `IMiddleware` implementations are resolved from DI per request, which suits middleware that needs scoped dependencies in its constructor.

**Red flags:**
- `UseAuthorization` before `UseAuthentication`.
- Catching exceptions in every endpoint instead of once in the exception handler.
- Constructor-injecting a scoped service into conventional middleware.

**Interviewer follow-up:** *ParcelPath's output cache served one retailer's parcel list to another. Which line was in the wrong place?*

**Answer:** The cache itself is a suspect before its position: by default output caching doesn't cache authenticated requests, so someone had configured a policy that did, without varying the cache key by retailer. The fix is a policy that varies by the retailer claim (or doesn't cache per-retailer data at all) and placing `UseOutputCache` after authentication and authorisation. Caching per-tenant data is covered in [Ch 5](#net-http-resilience).

**Interviewer follow-up:** *Where does `UseRateLimiter` go, and why?*

**Answer:** After `UseRouting` when you use endpoint-specific policies, because the limiter reads the endpoint's policy metadata, and after `UseAuthentication` when you partition by an identity claim, so the partition key comes from a validated token rather than a header the caller controls. A limiter keyed on a client-supplied header lets one caller exhaust another's quota.

---

### Q11. Minimal APIs or controllers: how do you choose in .NET 10?

**Short answer:** Both run on the same routing, model binding, authentication and DI underneath. **Minimal APIs** map endpoints to lambdas or methods with less ceremony, use route groups and endpoint filters, return `TypedResults`, support Native AOT, and in .NET 10 gain built-in validation. **Controllers** bring MVC conventions: `[ApiController]` automatic 400 responses, action filters, model binders, content negotiation and a familiar structure for large teams. Pick minimal APIs for new, focused services; keep working controller code where it is. The raw speed difference is rarely what decides it.

**Full answer:**

```csharp
// Minimal API: ParcelPath tracking endpoints, grouped and secured once
var parcels = app.MapGroup("/v1/parcels")
    .RequireAuthorization("retailer")
    .WithTags("Tracking");

parcels.MapGet("/{id}", async Task<Results<Ok<TrackingResponse>, NotFound>> (
        string id, ITrackingService tracking, CancellationToken ct) =>
    await tracking.GetAsync(id, ct) is { } r ? TypedResults.Ok(r) : TypedResults.NotFound());

// Controller: the older booking API, which stays as it is
[ApiController]
[Route("v1/bookings")]
public sealed class BookingsController(IBookingService bookings) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<BookingDto>> Create(CreateBookingRequest request, CancellationToken ct)
        => CreatedAtAction(nameof(Get), new { id = (await bookings.CreateAsync(request, ct)).Id }, null);

    [HttpGet("{id}")]
    public async Task<ActionResult<BookingDto>> Get(string id, CancellationToken ct)
        => await bookings.GetAsync(id, ct) is { } b ? b : NotFound();
}
```

**How they compare:**

| | Minimal APIs | Controllers |
|---|---|---|
| Structure | Route groups, extension methods per feature | Classes and conventions |
| Validation | Built in from .NET 10 (`AddValidation`), or a filter | `[ApiController]` returns 400 with validation problem details automatically |
| Cross-cutting | Endpoint filters, group conventions | Action, result, exception and authorisation filters |
| OpenAPI | `Microsoft.AspNetCore.OpenApi`, OpenAPI 3.1 by default in .NET 10; `TypedResults` describe responses | Same generator; attributes describe responses |
| Native AOT | Supported (with the request delegate generator) | Not supported |
| Team fit | Small services, vertical slices | Large codebases with established MVC conventions |

**ParcelPath's choice.** The tracking API, the hottest service, was rebuilt on minimal APIs because it has six endpoints, benefits from smaller and faster-starting containers at peak (see [Ch 7](#net-hosting-aot)), and may move to Native AOT. The older booking API on App Service has 80 controller actions with custom model binders and filters, and works. Rewriting it would buy nothing a retailer would notice. The encyclopedia makes the same argument at scale in [moving 600 controller actions to minimal APIs for speed](#sa-m10/h-q477-moving-600-controller-actions-to-minimal-apis-for-speed).

**What great candidates add:**
- You can mix both in one app: `builder.Services.AddControllers()` plus `app.MapControllers()` alongside `MapGroup` endpoints.
- A route group's `RequireAuthorization` applies only to endpoints in that group; an endpoint mapped outside it is anonymous unless a **fallback policy** requires authentication. That exact mistake is in [six endpoints outside the group ship anonymous](#sa-m10/h-q478-six-endpoints-outside-the-group-ship-anonymous).
- `TypedResults` (rather than `Results`) give compile-time-checked return types and accurate OpenAPI metadata.
- .NET 10 adds server-sent events results for minimal APIs (`TypedResults.ServerSentEvents`), handy for a live tracking feed (shape only, check the current docs).

**Red flags:**
- "Minimal APIs are only for demos."
- "Rewrite everything to minimal APIs for performance" with no measurement.
- Not knowing that controllers don't work with Native AOT.

**Interviewer follow-up:** *How do you stop `Program.cs` turning into a 2,000-line file with minimal APIs?*

**Answer:** One static class per feature with an extension method, such as `MapTrackingEndpoints(this IEndpointRouteBuilder app)`, which creates its route group and maps its handlers to named static methods rather than inline lambdas. `Program.cs` then reads like a table of contents, and handlers are unit-testable as ordinary methods.

**Interviewer follow-up:** *What does `[ApiController]` actually do?*

**Answer:** It requires attribute routing, returns a 400 with validation problem details automatically when model state is invalid, infers binding sources (complex types from the body, simple types from the route or query), and turns error status codes into problem details. Without it, you must check `ModelState.IsValid` yourself, and people forget.

---

### Q12. How does configuration work in ASP.NET Core, and what does the options pattern add?

**Short answer:** Configuration is a stack of **providers** merged into key-value pairs. For `WebApplication.CreateBuilder`, the defaults are, from lowest to highest priority: `appsettings.json`, `appsettings.{Environment}.json`, user secrets (Development only), environment variables, then command-line arguments; later providers win. Azure App Configuration and Key Vault providers add layers on top. The **options pattern** binds a section to a typed class and adds **validation** and **reload** semantics: `IOptions<T>` (read once, singleton), `IOptionsSnapshot<T>` (re-read per request, scoped) and `IOptionsMonitor<T>` (current value plus change notifications, singleton). Validate at start-up so a bad value fails the deployment, not the first request.

**Full answer:**

```mermaid
flowchart BT
  A["appsettings.json<br/>defaults for every environment"]
  B["appsettings.Production.json<br/>environment overrides"]
  C["Environment variables<br/>Carriers__Primary__TimeoutMs"]
  D["Command-line arguments"]
  E["Azure App Configuration<br/>shared settings and feature flags"]
  F["IConfiguration<br/>one merged view, last writer wins"]
  A --> B --> C --> D --> E --> F
```

The exact position of App Configuration in the stack depends on where you call `AddAzureAppConfiguration`; providers added later override earlier ones. Keys are hierarchical with `:` (`Carriers:Primary:TimeoutMs`), and environment variables use `__` because `:` isn't portable in variable names.

**Options with validation:**

```csharp
public sealed class CarrierOptions
{
    public const string Section = "Carriers:Primary";

    [Required, Url] public required string BaseUrl { get; init; }
    [Range(50, 5000)] public int TimeoutMs { get; init; }   // no default: a missing value binds as 0 and fails
}

builder.Services.AddOptions<CarrierOptions>()
    .BindConfiguration(CarrierOptions.Section)
    .ValidateDataAnnotations()
    .ValidateOnStart();            // a bad value stops the app at start-up

public sealed class CarrierClient(HttpClient http, IOptionsMonitor<CarrierOptions> options)
{
    public Task<CarrierStatus?> GetStatusAsync(string reference, CancellationToken ct)
    {
        var timeout = TimeSpan.FromMilliseconds(options.CurrentValue.TimeoutMs); // picks up changes
        // ...
    }
}
```

**Which interface to inject:**

| Interface | Lifetime | Sees changes | Use when |
|---|---|---|---|
| `IOptions<T>` | Singleton | No, first value only | Settings that never change at run time |
| `IOptionsSnapshot<T>` | Scoped | Yes, once per request | Per-request consistency in scoped services |
| `IOptionsMonitor<T>` | Singleton | Yes, `CurrentValue` and `OnChange` | Singletons that must follow changes; named options |

**The ParcelPath near-miss.** A Container Apps revision set `Carrier__Primary__TimeoutMs` to 300, to tighten the carrier budget before peak. The key is missing an `s` in `Carriers`, so it bound to nothing, the 800 ms default silently applied, and nobody noticed until the carrier slowed down. (Keys are case-insensitive, so casing would not have mattered; spelling does.) `ValidateOnStart` can't catch a missing value that has a default, so the team removed the default in code and set the value explicitly per environment. A missing or misspelt key now binds as 0, fails the `[Range]` check, and `ValidateOnStart` stops the revision from starting instead of changing behaviour quietly.

**Secrets don't belong here.** Connection strings with passwords and API keys in `appsettings.json` or plain environment variables are how secrets leak. ParcelPath uses managed identity for Azure SQL, Service Bus and Redis, so there is no secret, and Key Vault references for the few third-party API keys that remain. The recap: a managed identity is an Entra identity the platform manages for your app, so your code asks for a token instead of holding a password. The full treatment is in [Managed identities and Key Vault](#sec-managed-identity) and, from the .NET side, [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity).

**What great candidates add:**
- The options validation **source generator** (`[OptionsValidator]` on a partial class) avoids reflection and works with Native AOT.
- `IOptionsSnapshot<T>` can't be injected into a singleton (captive dependency, Q9).
- Reloading configuration is not free: a singleton that copied a value in its constructor never sees the change. Read `CurrentValue` at use time.
- Shared configuration and feature flags across 40 services belong in Azure App Configuration with a sentinel key for refresh: [Azure App Configuration alongside Key Vault](#azs-interview-tier1/h-q13-what-is-azure-app-configuration-and-how-does-it-fit-alongside-key-vault), and the general pattern in [External Configuration Store](#dp-ops-security/h-pattern-external-configuration-store).

**Red flags:**
- `configuration["Carriers:Primary:TimeoutMs"]` string lookups scattered through business code.
- Secrets in `appsettings.json`, even "just for dev".
- No validation, so a typo becomes a production default.

**Interviewer follow-up:** *An environment variable and `appsettings.Production.json` both set the same key. Which wins?*

**Answer:** The environment variable, with the default builder, because environment variables are added after the JSON files. Command-line arguments beat both. That ordering is what lets Container Apps or App Service settings override what is baked into the image.

**Interviewer follow-up:** *How would you change the carrier timeout at peak without a redeploy?*

**Answer:** Put it in Azure App Configuration, have the service refresh on a sentinel key, and read it through `IOptionsMonitor<CarrierOptions>.CurrentValue` at call time. Then the change applies within the refresh interval across every replica. Record the change in the change log, because a config change is a production change.

---
## EF Core basics

### Q13. What is change tracking in EF Core, and when do you turn it off?

**Short answer:** A `DbContext` is a **unit of work** with an **identity map**. When a tracking query loads entities, EF Core keeps a snapshot of each one; `SaveChanges` compares current values with the snapshots, works out what changed, and writes only those `INSERT`, `UPDATE` and `DELETE` statements in a transaction. Tracking costs memory and CPU per entity, so for read-only work use `AsNoTracking()`, project to DTOs with `Select` (projections of non-entity types aren't tracked), or set the context's default to no-tracking. For set-based changes, `ExecuteUpdateAsync` and `ExecuteDeleteAsync` skip the tracker entirely.

**Full answer:**

The analogy: change tracking is a stock-taker who photographs every shelf when you open the shop. At closing, they compare the shelves with the photos and write down only what moved. Photographing ten thousand shelves to sell one item is wasteful.

Every tracked entity has a state:

```mermaid
stateDiagram-v2
  [*] --> Detached
  Detached --> Unchanged: loaded by a tracking query or Attach
  Detached --> Added: Add
  Unchanged --> Modified: a property value changes
  Unchanged --> Deleted: Remove
  Added --> Unchanged: SaveChanges inserts
  Modified --> Unchanged: SaveChanges updates
  Deleted --> Detached: SaveChanges deletes
  Unchanged --> Detached: context disposed
```

**Three ways ParcelPath reads and writes parcels:**

```csharp
// 1. Read path: the tracking page. Projection, no entities, nothing tracked.
var view = await db.Parcels
    .Where(p => p.Id == id)
    .Select(p => new ParcelView(p.Id, p.Status, p.Events.OrderByDescending(e => e.At).Take(10)
        .Select(e => new EventView(e.At, e.Description)).ToList()))
    .SingleOrDefaultAsync(ct);

// 2. Business change with rules: load tracked, change, save. EF writes one UPDATE for Status.
var parcel = await db.Parcels.SingleAsync(p => p.Id == id, ct);
parcel.MarkOutForDelivery(vanId, clock.UtcNow);
await db.SaveChangesAsync(ct);

// 3. Set-based change: no tracking, one statement.
await db.Parcels
    .Where(p => p.Status == ParcelStatus.AwaitingCollection && p.CreatedAt < cutoff)
    .ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, ParcelStatus.Expired), ct);
```

**When to turn tracking off:**

| Situation | Choice |
|---|---|
| Read-only API responses | `Select` into a DTO, or `AsNoTracking()` |
| A read-mostly context (a query service) | `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)` at registration, `AsTracking()` where needed |
| Read-only, but the same entity appears many times in the graph | `AsNoTrackingWithIdentityResolution()` |
| Updating thousands of rows by a rule | `ExecuteUpdateAsync` or `ExecuteDeleteAsync` |
| Loading, changing and saving a few aggregates | Tracking: this is what it is for |

**The cost, made concrete.** A ParcelPath batch job built daily retailer reports by loading 50,000 tracked parcels with their events into one context, then mapping them to DTOs. The context held 50,000 snapshots plus the identity map, and every `DetectChanges` scan walked them all. Switching to a projection halved the run time and cut the memory peak dramatically. The encyclopedia's version: [fifty thousand tracked entities to build DTOs](#sa-m10/h-q454-fifty-thousand-tracked-entities-to-build-dtos).

**What great candidates add:**
- `ExecuteUpdateAsync` bypasses the change tracker, so entities already loaded in the same context are **stale** afterwards, and interceptors or `SaveChanges` overrides (audit columns, domain events) don't run.
- `SaveChanges` wraps its statements in a transaction and, on SQL Server, batches them into fewer round trips.
- Concurrency tokens (`rowversion` on SQL Server) make an `UPDATE` fail with `DbUpdateConcurrencyException` when someone else changed the row first. That is how you stop two depot scanners overwriting each other's status, and it's covered in [Ch 4 · EF Core 10 data access and performance](#net-efcore).
- A `DbContext` should be short-lived. A long-lived context accumulates tracked entities, gets slower and returns stale data.

**Red flags:**
- `AsNoTracking()` on a query whose entities are then modified and saved ("why didn't it save?").
- Reusing one context across a whole batch of thousands of operations.
- Loading entities only to map them to DTOs.

**Interviewer follow-up:** *You load a parcel with `AsNoTracking`, change its status, and call `SaveChanges`. What happens?*

**Answer:** Nothing is written. The entity isn't tracked, so the context has no snapshot to compare and no idea it exists. You'd need `db.Update(parcel)` (which marks every property modified and writes them all) or `Attach` and mark only the changed property. Usually, the right answer is to load it tracked in the first place.

**Interviewer follow-up:** *Is `AsNoTracking` always faster?*

**Answer:** For reads, nearly always, and by a margin that grows with the number of entities. But without identity resolution, the same related entity appearing in several rows is materialised several times, so a no-tracking query with many duplicate references can allocate more. Measure the hot queries; for most read endpoints, a `Select` projection beats both.

---

### Q14. What is the N+1 query problem in EF Core, and how do you find and fix it?

**Short answer:** N+1 is one query to load a list, then **one more query per item** to load something related, usually triggered by **lazy loading** or by a query inside a loop. It looks fine with 5 rows in development and collapses with 100 rows in production. Find it by logging SQL commands, counting queries per request in traces or tests, and looking for repeated identical statements. Fix it by **projecting** what the page needs in one query with `Select`, by `Include` for eager loading, and by `AsSplitQuery` when several collection includes cause a cartesian explosion.

**Full answer:**

**The ParcelPath tracking page.** The retailer-facing tracking page for a multi-parcel order showed each parcel, its latest events and its depot. In week one, a single page view for a 40-parcel order fired **120 queries** and more: one for the order, then for each parcel one query for its events, one for its depot and one for its latest scan, all through lazy-loading proxies that had been switched on years earlier for convenience.

```mermaid
sequenceDiagram
  participant API as Tracking API
  participant DB as Azure SQL Database
  API->>DB: SELECT order and its parcels
  DB-->>API: 40 parcels
  loop For each of the 40 parcels
    API->>DB: SELECT events for this parcel
    API->>DB: SELECT depot for this parcel
    API->>DB: SELECT latest scan for this parcel
  end
  Note over API,DB: 1 plus 3 times 40, so 121 round trips for one page view
```

Each query took a couple of milliseconds. More than a hundred round trips, each waiting on the network, turned a 20 ms page into several hundred milliseconds, and at peak the extra load on Azure SQL slowed everything else too.

**Finding it:**

- **Logs**: `optionsBuilder.LogTo(Console.WriteLine, LogLevel.Information)` in development, or the `Microsoft.EntityFrameworkCore.Database.Command` log category, shows every statement.
- **Traces**: the SQL client instrumentation in OpenTelemetry shows one span per command; a request with 120 child database spans is obvious in the end-to-end transaction view. The tracing setup itself is covered in [OpenTelemetry end to end](#sre-otel).
- **Tests**: Yatin Shirodkar's team added a `DbCommandInterceptor` in integration tests that counts commands, and a test that fails if the tracking page issues more than three. The fix below took the page from 120 queries to 3.

**Fixing it:**

```csharp
// One query: project exactly what the page shows
var page = await db.Orders
    .Where(o => o.Id == orderId)
    .Select(o => new OrderTrackingView(
        o.Id,
        o.Parcels.Select(p => new ParcelLine(
            p.Id,
            p.Status,
            p.Depot.Name,
            p.Events.OrderByDescending(e => e.At).Take(3).Select(e => e.Description).ToList()
        )).ToList()))
    .SingleOrDefaultAsync(ct);

// If you need entities: eager load, and split when several collections are included
var order = await db.Orders
    .Include(o => o.Parcels).ThenInclude(p => p.Events)
    .Include(o => o.Parcels).ThenInclude(p => p.Depot)
    .AsSplitQuery()
    .SingleAsync(o => o.Id == orderId, ct);
```

**The cartesian explosion.** A single query that joins two **collections** (parcels × events × status history) returns one row per combination: 40 parcels × 30 events × 10 history rows is 12,000 rows to build 40 objects. `AsSplitQuery()` sends one query per collection instead. The trade-off: split queries are separate round trips and, without a transaction at the right isolation level, can see data change between them. The encyclopedia covers both sides: [five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion) and [split queries tear order totals](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale).

**What great candidates add:**
- Turning off lazy loading (or never adding the proxies package) makes N+1 impossible to trigger by accident; missing data shows up as a null in tests instead of a hidden query in production.
- A projection can't trigger lazy loading and doesn't track, so it fixes N+1 and tracking overhead together.
- N+1 also happens outside EF Core: an API that calls another service once per item is the same bug over HTTP. Batch endpoints fix it.
- [Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries) is the extreme version.

**Red flags:**
- "Add `Include` everywhere" without thinking about cartesian explosion.
- "The database is fast, so many small queries are fine."
- Diagnosing only by looking at the C# code, never at the SQL.

**Interviewer follow-up:** *When would you choose a single query over a split query?*

**Answer:** When there is at most one collection include, or the collections are small, so the duplication is cheap, and when consistency matters: a single statement sees one consistent snapshot. Choose split queries when several large collections multiply the row count. You can set split as the default for a context and opt back into single queries per query, or the reverse.

**Interviewer follow-up:** *The tracking page now runs three queries, but it still makes 40 calls to the carrier API. What is that?*

**Answer:** The same N+1 shape, over HTTP. Ask the carrier for a batch status endpoint, or cache carrier statuses keyed by parcel and refresh them from webhooks or a background job, so the page reads from the cache. Calling an external API in a loop on a hot path also multiplies your exposure to that API's latency, which is exactly what went wrong later in the week ([Ch 5](#net-http-resilience)).

---

### Q15. How do EF Core migrations work, and how should they reach production?

**Short answer:** A migration is a C# class generated by `dotnet ef migrations add` that describes schema changes (`Up` and `Down`), computed by comparing the current model with the **model snapshot** from the previous migration. The database records applied migrations in `__EFMigrationsHistory`. In production, don't apply migrations from application start-up across many replicas. Generate an **idempotent SQL script** or a **migration bundle** in CI, review it, and run it as its own pipeline step with its own identity, before the new code rolls out. Make every change backward compatible with the running version (expand, then contract).

**Full answer:**

**The mechanics.**

```bash
dotnet ef migrations add AddParcelDeliveryWindow    # generates the migration and updates the snapshot
dotnet ef migrations script --idempotent -o migrate.sql   # SQL that checks the history table first
dotnet ef migrations bundle --self-contained -r linux-x64 -o efbundle   # one executable that applies migrations
```

**Why not `Database.Migrate()` at start-up?** It's convenient in development. In production at ParcelPath scale it couples three things that should be separate:

1. **Concurrency.** Twenty replicas starting together all try to migrate. EF Core 9 and later take a database lock while applying migrations, which prevents corruption, but replicas still queue behind it, and a slow migration becomes a slow, failing start-up across the fleet: see [start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).
2. **Permissions.** The app's identity would need DDL rights (`ALTER`, `CREATE`) on the production database all the time, which Harshad Vyas rightly refuses.
3. **Review.** Nobody sees the SQL before it runs.

Since EF Core 9, `Migrate` and `dotnet ef database update` also **throw** if the model has changes that have no migration, which catches a forgotten `migrations add` before it reaches a database.

**ParcelPath's pipeline**, owned by Tushar Jadhav:

```mermaid
flowchart LR
  A["Build stage<br/>compile, test, create efbundle"]
  B["Publish artefacts<br/>image and efbundle"]
  C["Migrate stage<br/>run efbundle with the migration identity"]
  D["Approval and checks<br/>for production"]
  E["Deploy stage<br/>new Container Apps revision"]
  F["Azure SQL Database"]
  A --> B --> D --> C --> E
  C --> F
```

The bundle connects with `Authentication=Active Directory Default` in its connection string, using the pipeline's workload identity federation service connection, so no database password exists anywhere. The same artefact runs in test, staging and production, so what was tested is what runs. The pipeline details are in [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

**Backward compatibility.** The migration runs **before** the new code is live, so the old code must keep working against the new schema. Renaming `DeliveryDate` to `DeliveryWindowStart` in one step breaks the running version. The safe path is **expand and contract**: add the new column, deploy code that writes both and reads the new one, backfill, then drop the old column in a later release. That pattern is taught fully in [Zero-downtime schema changes](#db-schema-migrations/h-expand-and-contract-the-four-phases), with an EF Core 10 section in [EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations).

**What great candidates add:**
- Always read the generated migration: EF Core may turn a property rename into a drop and an add, which loses data. Fix it by hand to `RenameColumn` (and then use expand and contract anyway).
- Large table changes (adding an index, altering a column) can lock tables; use online index options and run heavy data backfills as batched jobs, not inside the migration.
- `Down` methods are rarely used in production; rollback is "roll forward with a fix", because data written by new code may not fit the old schema.
- Squash or reset old migrations occasionally in long-lived services so the history stays manageable, but only when every environment is at the same version.

**Red flags:**
- "We call `Migrate()` in `Program.cs`" for a multi-replica production service, with no discussion of locking or permissions.
- Renaming or dropping a column in the same release as the code change.
- Running migrations with a shared admin password from a variable group.

**Interviewer follow-up:** *Idempotent script or migration bundle?*

**Answer:** Both work. A script is plain SQL that a DBA can read and run with any tool, and it's easy to review in a pull request. A bundle is a self-contained executable that includes the migrations and the EF Core logic (including any C# you put in a migration), and runs anywhere without the .NET SDK or source code. ParcelPath uses bundles in pipelines and publishes the idempotent script next to them as the human-readable review artefact.

**Interviewer follow-up:** *A migration failed halfway in production. What state is the database in?*

**Answer:** It depends on the version and provider. SQL Server supports transactional DDL for most operations, and EF Core wraps each migration in a transaction by default (EF Core 9 briefly applied all pending migrations in one transaction; EF Core 10 went back to one per migration, so check the docs for your version). Operations that can't run in a transaction, such as some full-text index changes, can leave partial state. Check `__EFMigrationsHistory` and the schema, fix forward with a new migration, and never edit an applied migration.

---

## Calling other services

### Q16. Why shouldn't you create a new `HttpClient` per request, and what does `IHttpClientFactory` fix?

**Short answer:** Each `HttpClient` you create and dispose has its own connection pool. Disposing it closes its connections, which leave sockets in `TIME_WAIT`, so creating one per request under load exhausts local ports and, on Azure, outbound SNAT ports. The opposite mistake, one static `HttpClient` forever, keeps connections open indefinitely, so it never notices **DNS changes**. `IHttpClientFactory` fixes both: it pools and reuses `HttpMessageHandler` instances and recycles them (every 2 minutes by default), and it gives you named or typed clients with central configuration, logging and resilience handlers. A long-lived `HttpClient` with `SocketsHttpHandler.PooledConnectionLifetime` set is the alternative where DI isn't available.

**Full answer:**

The analogy: per-request `HttpClient` is hiring a new taxi for every street and paying it to idle at the kerb for four minutes after each trip. A static client forever is keeping one taxi that still drives to your old office after you moved.

```mermaid
flowchart TB
  subgraph bad1["new HttpClient per call"]
    A1["Request 1 opens a connection"]
    A2["Dispose closes it, socket in TIME_WAIT"]
    A3["At peak: thousands of sockets waiting,<br/>SNAT ports exhausted"]
    A1 --> A2 --> A3
  end
  subgraph bad2["static HttpClient forever"]
    B1["Connections pooled indefinitely"]
    B2["Carrier moves to a new IP"]
    B3["Old connections keep the old address"]
    B1 --> B2 --> B3
  end
  subgraph good["IHttpClientFactory"]
    C1["Pooled handlers reused across requests"]
    C2["Handlers recycled every 2 minutes,<br/>DNS respected"]
    C1 --> C2
  end
```

**The ParcelPath version.** carrier-gateway, one of the older services, called a carrier's status API with `using var client = new HttpClient();` inside the method. It had run for years at normal volumes. In December the carrier slowed down, the service's retry loop multiplied the calls, and the container ran out of outbound ports: requests started failing with `SocketException` before they even left the box. That is the opening of [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**The fix, as a typed client:**

```csharp
builder.Services.AddHttpClient<CarrierClient>(client =>
    {
        client.BaseAddress = new Uri(builder.Configuration["Carriers:Primary:BaseUrl"]!);
        client.Timeout = TimeSpan.FromSeconds(10);       // the default is 100 seconds
    })
    .AddStandardResilienceHandler();                      // Microsoft.Extensions.Http.Resilience

public sealed class CarrierClient(HttpClient http)
{
    public Task<CarrierStatus?> GetStatusAsync(string reference, CancellationToken ct) =>
        http.GetFromJsonAsync<CarrierStatus>($"/v2/status/{Uri.EscapeDataString(reference)}", ct);
}
```

Where DI isn't available, such as a console tool or a library:

```csharp
private static readonly HttpClient Http = new(new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(2)   // recycle connections so DNS changes apply
});
```

**What great candidates add:**
- Typed clients are registered as **transient**. Injecting one into a singleton captures one handler forever and defeats the rotation; inject `IHttpClientFactory` into singletons instead, or configure `PooledConnectionLifetime` on the primary handler.
- The 100-second default timeout is far longer than any sensible budget behind a 300 ms p99 target. Timeouts per attempt and overall, retries with jitter, and circuit breakers come from the resilience handler, which is Tier 2 material; the patterns themselves are in [Circuit breaker, bulkhead, timeout and retry](#dp-resilience).
- Fixing socket churn in code doesn't raise the platform's SNAT allowance. High fan-out services may also need a NAT gateway, as in [SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).
- The DNS side is covered from the networking angle in [HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns), and the encyclopedia has both failure modes: [HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary).

**Red flags:**
- "`HttpClient` is `IDisposable`, so I wrap it in `using`."
- "One static `HttpClient` solves everything."
- Leaving the 100-second default timeout in a latency-sensitive service.

**Interviewer follow-up:** *Named client or typed client?*

**Answer:** A typed client wraps the `HttpClient` in a class with intention-revealing methods (`GetStatusAsync`), so callers never build URLs or parse JSON; it is easier to test and to find usages. A named client is fine when you only need configuration and will call `CreateClient("carrier-a")` in a few places. ParcelPath uses typed clients per external partner, plus keyed registration when several carriers implement one interface.

**Interviewer follow-up:** *What does `TIME_WAIT` have to do with it?*

**Answer:** The side that closes a TCP connection keeps the socket in `TIME_WAIT` for a few minutes so late packets don't confuse a new connection on the same port pair. Each per-request `HttpClient` closes its connection, so each request leaves a socket waiting. At hundreds of requests per second to one destination, the waiting sockets use up the available ports long before they expire.

---

## The platform and its lifecycle

### Q17. Explain the .NET support lifecycle. What do LTS and STS mean for ParcelPath?

**Short answer:** A new major .NET version ships every **November**. Even-numbered releases are **LTS** (Long Term Support, three years); odd-numbered releases are **STS** (Standard Term Support, now two years, extended from 18 months starting with .NET 9). Each supported version gets monthly patches, and you're only supported if you're on the **latest patch**. As of December 2026: **.NET 10** (LTS, November 2025) and **.NET 11** (STS, November 2026) are supported until **14 November 2028**; **.NET 8 and .NET 9 reached end of support on 10 November 2026**. ParcelPath's 29 services on .NET 10 are fine; the 11 still on .NET 8 are running without security fixes and must move, to .NET 10 by default.

**Full answer:**

```mermaid
gantt
  title .NET support windows, as of December 2026
  dateFormat YYYY-MM-DD
  axisFormat %Y
  section LTS
  .NET 8 LTS         :done, n8, 2023-11-14, 2026-11-10
  .NET 10 LTS        :active, n10, 2025-11-11, 2028-11-14
  section STS
  .NET 9 STS         :done, n9, 2024-11-12, 2026-11-10
  .NET 11 STS        :active, n11, 2026-11-10, 2028-11-14
```

| Version | Type | Released | End of support |
|---|---|---|---|
| .NET 8 | LTS | 14 November 2023 | **10 November 2026** (ended) |
| .NET 9 | STS | 12 November 2024 | **10 November 2026** (ended) |
| .NET 10 | LTS | 11 November 2025 | 14 November 2028 |
| .NET 11 | STS | 10 November 2026 | 14 November 2028 |

**What "end of support" means in practice.** No more security patches. The next vulnerability in Kestrel, `System.Text.Json` or the TLS stack stays open on those 11 services. Auditors and retailers' security questionnaires ask about it. Base images for the old version stop receiving fixes, so even rebuilding the container doesn't help.

**The plan you gave Shirish Kamble:**

1. **Target .NET 10 LTS** for the fleet. It's supported for nearly two more years and is what the other 29 services already run.
2. **Order by risk**: internet-facing services first, then internal workers. Do them in small batches with Tushar Jadhav's pipelines, one service per pull request.
3. **Freeze before peak**: you joined on 1 December and peak week starts on 15 December. Upgrades that aren't done by about 10 December wait until January, behind compensating controls (WAF rules, tighter network exposure).
4. **Stay patched**: the monthly patch is a rebuild on a new base image tag; automate it so "supported" stays true.

**.NET 11 or .NET 10?** Because STS is now 24 months, .NET 11 happens to end support on the **same day** as .NET 10. So the choice is no longer about support length. It's about maturity and ecosystem: .NET 10 has a year of patches behind it, every library and Azure hosting option supports it, and the next LTS (.NET 12, expected November 2027) will be the natural next hop. Choose .NET 11 for a specific service only if it needs a specific .NET 11 or C# 15 feature, and check that your hosting platform supports it first.

> 🔗 **Deep dive:** the upgrade itself (breaking changes, analyzers, what you gain) is [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet).

**What great candidates add:**
- Pin the SDK with `global.json` (and a `rollForward` policy) so builds are reproducible, and pin base images by digest with automated update pull requests.
- The runtime version and the language version are different things: C# 14 is the default for `net10.0`, C# 15 for `net11.0`. Library authors multi-target (`net8.0;net10.0`) to serve old and new consumers, as Microsoft.Identity.Web does.
- .NET Framework 4.8.x follows the Windows support lifecycle, not this one, which is why "we're on .NET Framework so we're fine" is a different conversation.
- Azure platforms (App Service, Functions, Container Apps base images) publish their own support timelines for each runtime; check them alongside the .NET policy.

**Red flags:**
- "LTS is supported for five years."
- Not knowing that .NET 8 is already out of support.
- "We'll upgrade when something breaks."

**Interviewer follow-up:** *Is a service on .NET 10.0.3 supported?*

**Answer:** Not if newer patches exist. The policy says you must be on the latest patch for the version to be supported. As of 8 December 2026, the latest .NET 10 patch was 10.0.16. Patches are cumulative and designed to be safe to apply, so the right process is to rebuild and redeploy on every monthly release automatically.

**Interviewer follow-up:** *How do you upgrade 11 services two weeks before peak without risking peak?*

**Answer:** Make each upgrade small and reversible: retarget, update packages, fix analyzer warnings and known breaking changes, run the full test suite and a load test, then roll out through the normal pipeline with a canary revision in Container Apps and a quick rollback path. Stop when the risk budget runs out. Anything left goes behind compensating controls and gets a date in January. Saying "we stop" is part of a principal-level answer.

---

### Q18. What is new in C# 14 and .NET 10 that you would actually mention in an interview?

**Short answer:** C# 14 (with .NET 10, November 2025) adds **extension members** (extension properties and static extensions, not just methods), the **`field` keyword** for property accessors, **null-conditional assignment** (`parcel?.Status = ...`), `nameof` on unbound generics, more implicit **span conversions**, modifiers on simple lambda parameters, partial constructors and events, and user-defined compound assignment operators. Around it, .NET 10 brings JIT and GC performance work, ASP.NET Core 10 minimal API validation and OpenAPI 3.1, and EF Core 10 named query filters and `LeftJoin`. Mention two or three you would use and **why**, not a list.

**Full answer:**

```csharp
// field keyword: validation without a hand-written backing field
public sealed class Parcel
{
    public string Postcode
    {
        get;
        set => field = value?.Trim().ToUpperInvariant() ?? throw new ArgumentNullException(nameof(value));
    }
}

// Null-conditional assignment: the right side runs only if the left side isn't null
parcel?.LastScan = scan;            // before: if (parcel is not null) parcel.LastScan = scan;

// Extension members: an extension property on a type you don't own
public static class ParcelStatusExtensions
{
    extension(ParcelStatus status)
    {
        public bool IsTerminal => status is ParcelStatus.Delivered or ParcelStatus.Returned;
    }
}

if (parcel.Status.IsTerminal) { /* stop polling the carrier */ }
```

**The ones worth naming, by audience:**

| Area | Feature | Why ParcelPath cares |
|---|---|---|
| C# 14 | `field` keyword | Removes boilerplate in options and entity classes that validate on set |
| C# 14 | Extension members | Domain helpers like `IsTerminal` read as properties; static extensions on types you don't own |
| C# 14 | Null-conditional assignment | Shorter, safer update code in event handlers |
| C# 14 | Implicit span conversions | Faster parsing code with fewer explicit `AsSpan()` calls |
| ASP.NET Core 10 | Minimal API validation, OpenAPI 3.1 by default | The tracking API drops a hand-written validation filter |
| EF Core 10 | Named query filters | Separate "soft delete" and "retailer" filters that can be disabled independently |
| EF Core 10 | `LeftJoin` and `RightJoin` operators | Readable outer joins instead of `GroupJoin` and `DefaultIfEmpty` |
| SDK | File-based apps (`dotnet run app.cs`) | One-file operational scripts without a project |

Exact API shapes for the ASP.NET Core and EF Core items are worth checking in the current docs before you quote them in code.

**And .NET 11.** Since 10 November 2026, .NET 11 is out as an STS release with **C# 15**, whose headline features are **union types** (`union Pet(Cat, Dog, Bird)`) with exhaustive `switch` checking, and **closed hierarchies** (`closed` classes that can only be derived from in their own assembly). A sentence on these shows you're current; most interviewers won't expect more at Tier 1.

```mermaid
timeline
  title C# and .NET releases an interviewer may ask about
  2023 November : .NET 8 LTS and C# 12, primary constructors and collection expressions
  2024 November : .NET 9 STS and C# 13, params collections and the new Lock type
  2025 November : .NET 10 LTS and C# 14, extension members and the field keyword
  2026 November : .NET 11 STS and C# 15, union types and closed hierarchies
```

**What great candidates add:**
- They connect a feature to a problem: "`field` let us delete 300 lines of backing fields in options classes" beats "C# 14 has the `field` keyword".
- They know a new keyword can clash: a type with a member actually named `field` needs `@field` or `this.field` after upgrading.
- They know language features are a compiler matter and mostly work wherever the compiler does, while runtime and library features need the new runtime.
- They mention how they'd adopt: analyzers and code fixes in the IDE, not a big-bang rewrite.

**Red flags:**
- Listing features from a blog post with no idea when they'd help.
- Talking about C# 8 features as "new".
- Confusing the C# version with the .NET version.

**Interviewer follow-up:** *Can you use C# 14 features in a project that targets .NET 8?*

**Answer:** Some, technically, by setting `<LangVersion>14</LangVersion>` with a .NET 10 SDK, but it's unsupported: the compiler's default language version is tied to the target framework for a reason, and features that need runtime or library support (such as some span conversions) may not work or may behave differently. Since .NET 8 is out of support anyway, the honest answer at ParcelPath is "upgrade the target framework".

**Interviewer follow-up:** *Which .NET 10 change would you measure before claiming a win?*

**Answer:** Any runtime performance claim. .NET 10's JIT and GC improvements are real on Microsoft's benchmarks, but the tracking API's latency is dominated by Azure SQL and Redis round trips. Run the load test before and after on the same infrastructure and compare p99 and CPU per request. The likely, honest result: a modest CPU reduction, a small memory change, and no change to the database-bound tail.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Where does a struct field inside a class live? | On the heap, inline in the object. |
| What does boxing do? | Allocates a heap object and copies a value type into it. |
| `record` vs `record struct`? | Reference type vs value type; both get value equality. |
| Does `with` deep-copy? | No, it's a shallow copy. |
| Do nullable reference types check at run time? | No, compile time only. |
| When does a LINQ query run? | When it's enumerated, and again on every enumeration. |
| `IQueryable` vs `IEnumerable`? | Translated by a provider vs run in memory with delegates. |
| Who disposes an injected service? | The container that created it, never you. |
| Does `await` create a thread? | No: it frees one until the I/O completes. |
| Do you need `ConfigureAwait(false)` in ASP.NET Core app code? | No; there is no `SynchronizationContext`. Still use it in libraries. |
| Low CPU, huge latency, growing thread count? | Thread pool starvation, usually sync-over-async. |
| When to use `ValueTask`? | Hot paths that usually complete synchronously; await once only. |
| What is a captive dependency? | A longer-lived service holding a shorter-lived one, such as a singleton holding a `DbContext`. |
| Scope validation on by default? | Only in Development. |
| Authentication or authorisation first? | Authentication, then authorisation. |
| Controllers with Native AOT? | Not supported; minimal APIs are. |
| Which configuration source wins by default? | Command line, then environment variables, then JSON files. |
| `IOptions`, `IOptionsSnapshot`, `IOptionsMonitor` lifetimes? | Singleton, scoped, singleton. |
| Read-only EF Core query? | Project with `Select`, or `AsNoTracking()`. |
| Fix for N+1? | Project in one query, `Include`, and `AsSplitQuery` for several collections. |
| Apply migrations at start-up in production? | No: a bundle or script in its own pipeline step. |
| `IHttpClientFactory` default handler lifetime? | 2 minutes. |
| `HttpClient.Timeout` default? | 100 seconds. |
| LTS and STS support lengths? | Three years and two years. |
| .NET 8 end of support? | 10 November 2026, the same day as .NET 9. |
| .NET 10 and .NET 11 end of support? | Both 14 November 2028. |
| C# 14 headline features? | Extension members, `field`, null-conditional assignment. |

## Where to go next

- [Tier 2](#net-interview-tier2): performance, resilience, identity and pipelines (Q19–Q38).
- [Tier 3](#net-interview-tier3): principal scenarios on .NET at scale (Q39–Q56).
- [The ParcelPath story and cross-link map](#net-story) and the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore), [EF Core 10](#net-efcore), [HttpClient, resilience and caching](#net-http-resilience), [the Azure SDK and passwordless identity](#net-azure-sdk-identity), [containers and Native AOT](#net-hosting-aot), [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing and quality gates](#net-testing).
- Related tracks: [Managed identities and Key Vault](#sec-managed-identity), [Zero-downtime schema changes](#db-schema-migrations), [Distributed caching](#sd-caching), [Circuit breaker, bulkhead, timeout and retry](#dp-resilience), and the Solution Architect encyclopedia's [.NET runtime and concurrency answers](#sa-m09) and [.NET web APIs and data access answers](#sa-m10).

## Sources

- .NET and .NET Core support policy (release dates, LTS and STS lengths, latest patches): https://dotnet.microsoft.com/platform/support/policy/dotnet-core
- What's new in C# 14: https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14
- What's new in C# 15: https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-15
- What's new in .NET 10: https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/overview
- What's new in .NET 11: https://learn.microsoft.com/dotnet/core/whats-new/dotnet-11/overview
- Value types and reference types: https://learn.microsoft.com/dotnet/csharp/language-reference/builtin-types/value-types
- Choosing between class and struct (framework design guidelines): https://learn.microsoft.com/dotnet/standard/design-guidelines/choosing-between-class-and-struct
- Records: https://learn.microsoft.com/dotnet/csharp/language-reference/builtin-types/record
- Nullable reference types: https://learn.microsoft.com/dotnet/csharp/nullable-references
- Respect nullable annotations in System.Text.Json: https://learn.microsoft.com/dotnet/standard/serialization/system-text-json/nullable-annotations
- LINQ deferred execution: https://learn.microsoft.com/dotnet/csharp/linq/get-started/introduction-to-linq-queries
- Implementing Dispose and DisposeAsync: https://learn.microsoft.com/dotnet/standard/garbage-collection/implementing-dispose and https://learn.microsoft.com/dotnet/standard/garbage-collection/implementing-disposeasync
- Asynchronous programming with async and await: https://learn.microsoft.com/dotnet/csharp/asynchronous-programming/
- Debug thread pool starvation: https://learn.microsoft.com/dotnet/core/diagnostics/debug-threadpool-starvation
- .NET built-in metrics (System.Runtime): https://learn.microsoft.com/dotnet/core/diagnostics/built-in-metrics-runtime
- Stephen Cleary, "There Is No Thread": https://blog.stephencleary.com/2013/11/there-is-no-thread.html
- Stephen Toub, "Understanding the Whys, Whats, and Whens of ValueTask": https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/
- Dependency injection in ASP.NET Core and service lifetimes: https://learn.microsoft.com/aspnet/core/fundamentals/dependency-injection
- ASP.NET Core middleware and middleware order: https://learn.microsoft.com/aspnet/core/fundamentals/middleware/
- Minimal APIs overview and choosing between controllers and minimal APIs: https://learn.microsoft.com/aspnet/core/fundamentals/apis
- What's new in ASP.NET Core 10: https://learn.microsoft.com/aspnet/core/release-notes/aspnetcore-10.0
- Configuration in ASP.NET Core: https://learn.microsoft.com/aspnet/core/fundamentals/configuration/
- Options pattern: https://learn.microsoft.com/aspnet/core/fundamentals/configuration/options
- EF Core change tracking and tracking vs no-tracking queries: https://learn.microsoft.com/ef/core/change-tracking/ and https://learn.microsoft.com/ef/core/querying/tracking
- EF Core single vs split queries: https://learn.microsoft.com/ef/core/querying/single-split-queries
- EF Core ExecuteUpdate and ExecuteDelete: https://learn.microsoft.com/ef/core/saving/execute-insert-update-delete
- Applying EF Core migrations (scripts, bundles, migration locking): https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying
- Breaking changes in EF Core 9 (pending model changes, migration transactions): https://learn.microsoft.com/ef/core/what-is-new/ef-core-9.0/breaking-changes
- What's new in EF Core 10: https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew
- Use IHttpClientFactory to implement resilient HTTP requests: https://learn.microsoft.com/dotnet/core/extensions/httpclient-factory
- HttpClient guidelines for .NET: https://learn.microsoft.com/dotnet/fundamentals/networking/http/httpclient-guidelines
- Build resilient HTTP apps (Microsoft.Extensions.Http.Resilience): https://learn.microsoft.com/dotnet/core/resilience/http-resilience

**Next:** [Interview · Tier 2, performance, resilience, identity and pipelines](#net-interview-tier2) (Q19–Q38).
