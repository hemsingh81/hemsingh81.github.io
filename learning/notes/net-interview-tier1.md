---
title: Interview · Tier 1, C#, async, ASP.NET Core and EF Core basics
track: .NET & Azure
date: 2026-12-12
summary: Eighteen basic .NET questions, from value types, records, nullable reference types and LINQ deferred execution to async/await, DI lifetimes, middleware, minimal APIs, configuration, EF Core tracking, N+1 and migrations, HttpClient and the .NET support lifecycle. Each one has a ParcelPath answer, red flags and likely follow-up questions.
---

You type `await` many times a day. Then an interviewer asks what it does, and the only word that comes to you is "await". After this page, you can explain 18 basics like this one in a single sentence. You can also say how each of them breaks in production.

## Learning objectives

After reading this page, you'll be able to:

- Explain core C# ideas such as value types, records and nullable reference types
- Explain what `async` and `await` really do
- Choose the right DI lifetime and put middleware in the right order
- Find common EF Core and `HttpClient` mistakes

## In short

This is part 1 of the .NET & Azure interview questions: **Q1–Q18, the basics**. Interviews for senior, lead or architect roles still start with some of these.

Interviewers ask them because they are quick to ask and show a lot. A candidate (the person being interviewed) may say "structs live on the stack" or "async makes the request faster". That one sentence tells the panel (the interviewers) a lot.

Each question gives you:

- a **short answer** you can say in about 20 seconds;
- a **full answer** that uses examples from ParcelPath. This is a UK parcel-tracking platform. You joined it as principal engineer on 1 December 2026;
- **what great candidates add**, the extra points that show a principal and not only a senior;
- **red flags** (bad signs) that interviewers listen for;
- two or three **interviewer follow-ups**, with answers.

The questions cover:

- C# itself: value and reference types, records, nullable reference types, LINQ deferred execution, and `IDisposable` with `IAsyncDisposable`;
- async basics: what `await` really does, sync-over-async and thread pool starvation, cancellation and `ValueTask`;
- the main parts of ASP.NET Core: DI lifetimes, the middleware pipeline, minimal APIs vs controllers, configuration and the options pattern;
- EF Core basics: change tracking, the N+1 problem and migrations;
- calling other services: `HttpClient` and `IHttpClientFactory`;
- the platform: how long each .NET version is supported, and what is new in .NET 10 and C# 14.

> **Aha!** Tier 1 questions are not easy questions. They are *minimum* questions: you must pass them. ParcelPath had problems in its first week, and all were Tier 1 mistakes:
>
> - a blocking call (a call that makes a thread wait) on an async path;
> - a scoped `DbContext` that a singleton kept;
> - a page that ran 120 queries per request;
> - an `HttpClient` that was created for every call.
>
> Nobody needed rare knowledge to stop these. They needed someone who really knew the basics.

## How to use this bank

### How answers are scored

At this level, interviewers rarely check only if you know a definition. They check five things. For example, many people can say "scoped means one per request". The panel wants to hear what breaks when a singleton keeps one.

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first. You go deeper only when they ask. |
| **Mechanism** | You can say what the compiler, runtime or framework really does. You do not only name the feature. |
| **Failure thinking** | Without being asked, you say how it breaks in production (the live system) and how you would notice. |
| **Proportion** | You know when the feature matters. You know when it is tiny compared with one database round trip. |
| **Platform currency** | You talk about .NET 10 and C# 14, not .NET Framework 4.8. You know which versions are still supported. |

### The answer framework

Use the same five steps for almost every question:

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
| **Tier 1 (this page)** | Q1–Q18 | C#, async, ASP.NET Core and EF Core basics |
| [Tier 2](#net-interview-tier2) | Q19–Q38 | Performance, resilience, identity and pipelines |
| [Tier 3](#net-interview-tier3) | Q39–Q56 | Principal-level situations with .NET at large scale |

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

Keep the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) open while you practise. To read the story behind every answer, start with [the ParcelPath story](#net-story).

> **Try this yourself:** cover the full answer and read only the question. Start a timer and say your answer out loud. Aim for 30 seconds for the short version and 3 minutes for the full one. Then answer the follow-ups before you read them. That is like the real interview.

---

## C# fundamentals

### Q1. What is the real difference between value types and reference types, and where do they live in memory?

> **The idea:** A value type variable holds the data itself. A reference type variable holds the address of an object, so two variables can share it.

**Short answer:** A variable of a **value type** holds the data itself. Examples are `struct`, `enum`, `int`, `DateTime` and `record struct`. So when you assign it, you copy the data.

A variable of a **reference type** holds a reference (an address) to an object on the managed heap (the memory area that .NET cleans up). Examples are `class`, `record`, `string`, arrays and delegates. So when you assign it, you copy the reference. Both variables see the same object.

"Value types live on the stack" is only half true. A local value type usually does. But a struct lives on the heap when it is:

- inside a class or an array;
- boxed;
- captured by a lambda or an async method.

**Full answer:**

A simple comparison:

- A value type is a paper note with the number written on it. Copy it, and you have two separate notes.
- A reference type is a paper note with a locker number on it. Copy it, and you have two notes that open the same locker.

The real difference is **what a copy means and what identity means**, not where the data is stored. For example, copy a `GeoPoint` and change the copy: the first point stays where it was. Copy a reference to a `Parcel` and mark it as delivered: now both variables say "delivered". Here is what ParcelPath's tracking API holds while it builds one response:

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

1. `GeoPoint` is a struct. But the copy inside `Parcel` lives on the heap, **inside the object**. The location depends on the container.
2. If you cast a struct to `object` or to an interface, the runtime **boxes** it. It creates an object on the heap and copies the value into it. Boxing in a busy loop is a common hidden allocation (new memory use).
3. The compiler sometimes moves local variables into a closure or an async state machine. Then they also live on the heap. In an `async` method, a "stack" local that is still needed after an `await` becomes a field on a heap object, once the method really pauses.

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

**When to choose a struct:** choose it when the type is:

- small (Microsoft's design guidelines say under about 16 bytes);
- one single value in meaning;
- immutable (it cannot change);
- created often.

`GeoPoint`, `Postcode` and `ParcelId` are good choices. A `Parcel` with ten properties and a lifecycle is not.

**The mutable-struct trap:** properties and indexers return **copies** of structs. Look at `parcels[0].LastSeen.Latitude = 52`. It either fails to compile, or silently changes a copy. It depends on how you reach it. Make structs `readonly`, and the problem goes away.

> 🔗 **Deep dive:** for the runtime side (generations, the large object heap, GC modes in containers), see [Ch 2 · Async, threads and memory](#net-async-memory). Also see the encyclopedia's [GC modes and container limits answers](#sa-m09/h-gc-modes-generations-loh-poh-and-container-memory-limits-q426-q435).

**What great candidates add:**
- Eric Lippert said that the stack is an implementation detail. You can depend on copy behaviour and lifetime, not on location.
- A struct may not override equality. Then `ValueType.Equals` can fall back to reflection, which is slow. Implement `IEquatable<T>`, or use a `record struct`, which gives you generated, fast equality.
- `in` parameters and `ref readonly` avoid copying large structs. `ref struct` types like `Span<T>` are **guaranteed** never to reach the heap. This is why they cannot cross an `await`.
- The JIT (the compiler that runs while the app runs) in recent .NET versions can do escape analysis. It can put some small objects on the stack, if they never leave the method. This is a speed-up. Do not design around it (check the current runtime release notes for what it covers).

**Red flags:**
- "Structs are always on the stack, classes are always on the heap."
- "Use structs for performance", with no word about copy cost or boxing.
- Public fields that can change on a struct.

**Interviewer follow-up:** *Is `string` a value type?*

**Answer:** No. `string` is a reference type, but it behaves like a value. It is immutable.

`==` and `Equals` compare the text, not the references. Assigning a string copies the reference. This is safe because nobody can change the characters.

So "changing" a string in a loop creates a new string every time. That is why `StringBuilder` and interpolated string handlers exist.

**Interviewer follow-up:** *You put a struct in a `List<T>`. Is it boxed?*

**Answer:** No. `List<T>` is generic, so the runtime stores the structs directly inside its inner array, with no boxing. Boxing happened in the old non-generic `ArrayList`.

The catch is the indexer. `list[3]` returns a copy, so you cannot change an item in place through it. If you really need in-place updates on a busy path, `CollectionsMarshal.AsSpan(list)` gives you a span over the inner array.

**Interviewer follow-up:** *Where does the `GeoPoint` local live after an `await` in an async method?*

**Answer:** If the method finishes synchronously (without pausing), it may never leave the stack. If the method really pauses, the state machine that the compiler made is boxed to the heap. Every local that is used after the `await` becomes a field on it.

So "stack or heap" depends on what happens at run time. That is exactly why the question is a trap.

---

### Q2. What are records, and when would you use a `record`, a `record struct` or a plain class?

> **The idea:** A record is for data that is defined by its values. The compiler writes the equality code for you, so two records with equal values are equal.

**Short answer:** A **record** is a type where the compiler writes extra code for you:

- **value-based equality** (equal if the values are equal);
- `GetHashCode` and a readable `ToString`;
- deconstruction for positional records;
- support for `with` expressions (make a changed copy, keep the original).

`record` (or `record class`, C# 9) is a reference type. `record struct` (C# 10) is a value type, and `readonly record struct` makes it immutable.

Use records for data that is defined by its values: API contracts, messages, value objects. Use classes for things with identity and a lifecycle, such as EF Core entities and services.

**Full answer:**

Two `Parcel` entities with the same field values are still two different parcels. Two `TrackingResponse` DTOs (objects that only carry data) with the same field values **are** the same response. That is the whole decision.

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

**What the compiler creates for a positional record class:**

- a primary constructor and `init`-only properties;
- `Equals(object)`, `Equals(TrackingResponse)`, `==` and `!=`;
- `GetHashCode`, `ToString` (which prints every property) and `Deconstruct`;
- a protected copy constructor that `with` uses;
- an `EqualityContract` property. Because of it, a child record is never equal to its parent, even with the same values.

**The traps interviewers ask about:**

| Trap | What happens | Fix |
|---|---|---|
| Collections inside records | `IReadOnlyList<T>` compares by **reference**. So two responses with equal lists are not equal | Accept it for DTOs. For real value objects, write your own `Equals` |
| `with` is shallow | The copy shares the same list object as the original | Treat inner collections as if they cannot change |
| Mutable records | `public string Name { get; set; }` on a record changes its hash code when edited. The record gets "lost" in a `HashSet` or dictionary | Keep records immutable |
| `ToString` prints everything | A record with a token or personal data leaks it into logs | Override `PrintMembers`, or keep secrets out of records |
| Records as EF Core entities | Value equality conflicts with how the change tracker identifies objects | Keep entities as classes. Use records for DTOs |

**ParcelPath in practice.** Divya's retailer integrations team publishes contracts for 40-odd retailers. They changed the contracts to `sealed record` types. Tests became simpler, because you can compare the whole object. `System.Text.Json` reads positional records through their constructor.

One problem appeared. A record held a retailer's webhook secret. The generated `ToString` printed the secret in a log line. Now Sanjay reviews any record that holds a secret-like property.

**What great candidates add:**
- Records are about **meaning**, not speed. A `record struct` avoids allocations. A `record class` does not.
- Positional `record struct` properties are **mutable** by default. You need `readonly record struct` to make them immutable. `record class` is different: its positional properties are `init`-only.
- C# 12 primary constructors on normal classes are not the same thing. They give you constructor parameters you can use, not properties or value equality.
- C# 15 came with .NET 11 in November 2026. It adds **union types** and **closed hierarchies**. These work well with records for "one of these shapes" messages (see Q18).

**Red flags:**
- "Records are immutable classes", with no word about equality.
- Using records for EF Core entities without knowing why that causes problems.
- Not knowing that `with` makes a shallow copy.

**Interviewer follow-up:** *When is a `record struct` better than a `record class`?*

**Answer:** When the type is small, lives a short time and is created in large numbers. Examples are an ID, a map point or a money amount. Then it matters that you avoid one heap allocation for each object. Make it `readonly record struct`.

Sometimes the type has more than a few fields, or is passed around a lot. Then copying a struct costs more than creating a class, and a `record class` is simpler.

**Interviewer follow-up:** *Two `TrackingResponse` objects have identical data, but `Assert.Equal` fails. Why?*

**Answer:** Because one property is a collection, and collections compare by reference. The generated `Equals` calls `EqualityComparer<T>.Default` on each property. For a list, that only checks if it is the same object. You have two options:

- compare with a test library that checks the contents;
- for a true value object, override `Equals` to use `SequenceEqual`.

---

### Q3. What do nullable reference types actually guarantee, and how would you switch them on in an old codebase?

> **The idea:** Nullable reference types are a check the compiler makes for you. They warn you about nulls, but nothing enforces them while the app runs.

**Short answer:** Nullable reference types (C# 8) work only **when the code compiles**. They are marks plus a check of how values move through your code. With `<Nullable>enable</Nullable>`:

- `string` means "should never be null";
- `string?` means "may be null";
- the compiler warns when you might use a null, or put null into a non-nullable.

**Nothing enforces this at run time.** JSON, reflection, EF Core loading data, default struct fields and older libraries can still give you nulls. Turn it on file by file or project by project. When a project is clean, make nullable warnings into errors.

**Full answer:**

A simple comparison: nullable reference types are like a "no step here" mark on a building plan. The mark helps you plan safe paths. It does not stop someone carrying a box through a door you marked "never used".

**What the compiler does.** For every reference in each method, it tracks a *null state* (maybe-null or not-null). After `if (parcel is null) return;`, the compiler knows `parcel` is not null. Attributes carry this knowledge between methods:

- `[NotNullWhen(true)]` on the `out` parameter of a `TryGet` method;
- `[MemberNotNull]` on a setup method;
- `[return: NotNullIfNotNull]` on a converter.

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

Since .NET 9, `System.Text.Json` can respect these marks. You opt in with `JsonSerializerOptions.RespectNullableAnnotations = true`. `required` members (C# 11) force a value to be there. Still, the real guard at the entry point of your app is validation (`[Required]`, or the built-in minimal API validation in .NET 10).

**The EF Core surprise.** EF Core reads these marks. With nullable on, a non-nullable `string` property becomes a `NOT NULL` column. So turning nullable on in a project with a `DbContext` can create a migration that changes many columns.

After you turn it on, always run `dotnet ef migrations add`. Read the result before anyone releases it.

**Rolling it out at ParcelPath.** New templates have had `<Nullable>enable</Nullable>` since .NET 6. But four of ParcelPath's older services are older than that. The plan you agreed with Kavita:

1. First set `<Nullable>warnings</Nullable>`. The compiler warns about unsafe use of values, and you do not need to add any marks yet.
2. Add marks to the types at the edges (API contracts, messages, options classes). Turn on `enable` project by project. Start with projects that depend on no others, so each one is marked before the projects that use it.
3. When a project is clean, add `<WarningsAsErrors>nullable</WarningsAsErrors>`, so it stays clean.
4. In code review, do not allow the `!` operator (it tells the compiler "this is not null") unless a comment explains why the compiler is wrong.

**What great candidates add:**
- `required` and non-nullable are different. `required` means the caller must set it when creating the object. Non-nullable means it must not be null. You can use both together.
- Generic limits: `where T : notnull`, and what `T?` means for generics with no limits.
- Arrays and `default` are blind spots. `new string[10]` is full of nulls, but the compiler calls them non-nullable.

**Red flags:**
- "Nullable reference types stop `NullReferenceException`."
- Adding `!` everywhere to hide warnings.
- Turning it on in a data project without checking the migration it creates.

**Interviewer follow-up:** *Why did turning on nullable produce a 40-column migration?*

**Answer:** Because EF Core uses nullability to decide if a column is required. Before, it treated every `string` property as nullable. After, the non-nullable ones became `NOT NULL`. You have two options:

- mark properties that really are optional as `string?`;
- accept the change on purpose. Check the data first, because `ALTER COLUMN ... NOT NULL` fails if nulls already exist. It can also lock a large table.

**Interviewer follow-up:** *A library you depend on is not annotated. What does the compiler assume?*

**Answer:** It treats the library's references as **oblivious** (unknown). They are neither nullable nor non-nullable, so it gives no warning either way. You have to be careful at that point. Check values yourself, wrap the library in your own marked adapter, or look for a newer version that has the marks.

---

### Q4. What is deferred execution in LINQ, and how does `IEnumerable` differ from `IQueryable`?

> **The idea:** Writing a LINQ query usually only describes the work. The work happens when you read the results, and where it runs depends on the type.

**Short answer:** Most LINQ operators do not run when you call them. They only build a **description** of the query. The work happens when something **enumerates** it (reads the results): `foreach`, `ToList`, `Count`, `First`, `Any`. Each time you enumerate, the query runs again.

- `IEnumerable<T>` runs in memory, using C# delegates.
- `IQueryable<T>` carries an **expression tree** (your query stored as data). A provider, such as EF Core, turns it into SQL when you enumerate.

If you move from `IQueryable` to `IEnumerable` too early, the rest of the query runs inside your app.

**Full answer:**

A simple comparison: a LINQ query is a recipe, not a meal. Writing the recipe costs nothing. Every time someone wants to eat, you cook the whole thing again.

```csharp
var lateParcels = parcels.Where(p => p.DueBy < now);  // nothing has run yet
now = now.AddHours(1);                                 // the lambda captured the variable
var count = lateParcels.Count();                       // runs now, with the new 'now'
var list  = lateParcels.ToList();                      // runs again, a second full pass
```

Three results that interviewers like to hear:

1. **Captured variables are read when you enumerate**, not when you build the query.
2. **Enumerating many times** repeats the work. For a database query, it repeats the round trip. Code analysers warn about it (CA1851).
3. **Exceptions appear late**, at the `foreach`, not where you wrote the `Where`.

**`IQueryable` and EF Core.** With `IQueryable<Parcel>`, `Where`, `Select` and `OrderBy` add parts to an expression tree. When you call `ToListAsync`, EF Core turns the whole tree into one SQL statement.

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

**The ParcelPath bug.** A repository (data access class) in booking-api offered `IEnumerable<Parcel> GetAll()` and returned `_db.Parcels`. Callers then wrote `repo.GetAll().Where(p => p.RetailerId == id)`.

The declared type was `IEnumerable`, so the compiler used the **in-memory** `Enumerable.Where`. EF Core ran `SELECT * FROM Parcels` and sent every parcel into the app, to be filtered in C#. It worked in tests with 200 rows. In December, with tens of millions of rows, it did not.

In an interview, this story leads to a short exchange:

> **Interviewer:** "The tests were green. What did they miss?"
>
> **Candidate:** "The size. All 200 rows came into the app, and nobody noticed. All of December came too, and everybody noticed."

The fix was to return `IQueryable<Parcel>` from a narrow query method. Even better is to offer methods built for one purpose that return DTOs.

**What great candidates add:**
- Some operators run **at once** (`ToList`, `ToArray`, `ToDictionary`, `Count`, `First`, `Sum`). Some are deferred but **buffering**: `OrderBy` and `GroupBy` read the whole source before they return the first item.
- `yield return` is how you write your own deferred iterator. The method body does not run until the first `MoveNext`.
- Since 3.0, EF Core throws an error when it cannot turn part of a query into SQL. It does not silently run it in memory, except in the final projection (the last `Select`). `AsEnumerable()` is the clear switch that says "from here on, run in memory".
- `Any()` is cheaper than `Count() > 0` in both worlds. It stops at the first match, and in EF Core it becomes `EXISTS`.

**Red flags:**
- "LINQ is slow", said about everything.
- Not knowing why a query ran twice.
- Returning `IEnumerable<T>` from a data method and filtering after that.

**Interviewer follow-up:** *When should you call `ToList` in a pipeline?*

**Answer:** Call it:

- when you need the results more than once;
- when the query must run before something it needs is gone (a disposed `DbContext`);
- when you choose to load database results first, for in-memory work that EF Core cannot turn into SQL.

Do not call it "always, just in case". Calling `ToList` in the middle of an `IQueryable` chain loads everything so far into memory.

**Interviewer follow-up:** *Does `Select` on an `IQueryable` change what SQL runs?*

**Answer:** Yes, and it is the best single tool for EF Core speed. You project (select) into a DTO with only the columns you need. Then EF Core reads only those columns, does not track entities, and cannot start lazy loading.

ParcelPath's tracking page reads five columns from three tables. Projecting removed most of the data that came from the database.

---

### Q5. What are `IDisposable` and `IAsyncDisposable` for, and who is responsible for disposing what?

> **The idea:** The garbage collector frees memory, but not things such as connections and files. Disposing frees them, and whoever creates an object disposes it.

**Short answer:** The garbage collector (the automatic memory cleaner) frees **memory**, not **resources**. `IDisposable.Dispose()` frees resources at a moment you choose: connections, sockets, file handles, timers, linked cancellation sources. `IAsyncDisposable.DisposeAsync()` does the same when cleanup needs I/O (reading or writing), such as saving a buffer or closing an AMQP link. Use `using` and `await using`.

The rule of ownership: **whoever creates it disposes it**. If the DI container created a service, the container disposes it. So never dispose a dependency that was injected into you.

**Full answer:**

A simple comparison: the garbage collector is the cleaner who empties the bins at night. `Dispose` is giving back your hotel key card when you leave. The cleaner will not do that for you, and the hotel has only so many cards.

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
| Transient, resolved from the **root** provider | The root | Only when the app stops. This is a memory leak if it happens again and again |
| Singleton created by the container | The root | When the app stops |
| Singleton registered as an **instance** (`AddSingleton(myObject)`) | Nobody | You own it |

Two dangers:

1. A scope may hold a service that implements **only** `IAsyncDisposable`. Then disposing the scope **synchronously** throws an `InvalidOperationException`. ASP.NET Core disposes request scopes asynchronously. But `using var scope = factory.CreateScope();`, written by hand in a background job, does not. Use `await using var scope = factory.CreateAsyncScope();`.
2. You may resolve disposable transients from the root provider, for example inside a singleton. Then every object stays alive until the app stops. Memory use grows slowly, with no error.

**ParcelPath's label-print leak.** The label-print Azure Functions app created a linked `CancellationTokenSource` for every label. It joined the host's shutdown token with a 10-second timeout. The code never disposed it.

Each one added a callback to the long-lived shutdown token. Memory grew by a few megabytes an hour until the worker restarted. Adding `using` to one line fixed it.

The encyclopedia has the same pattern at larger scale in [linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed).

**The full dispose pattern.** You need a finaliser (`~Type()`) only when your class directly owns an **unmanaged** handle (a resource outside .NET's control). Even then, it is better to wrap it in a `SafeHandle`. For most classes: make them `sealed`, write `Dispose` (or `DisposeAsync`) that disposes what you own, and do nothing else.

**What great candidates add:**
- A class that implements `IAsyncDisposable` should usually also implement `IDisposable`. Then callers that cannot await can still clean up. `DbContext` implements both.
- `HttpClient` is disposable, but you must **not** create and dispose one per request (see Q16). "Disposable" does not always mean "short-lived".
- Analyser rules CA2000 (dispose objects before you lose them) and CA2213 (disposable fields should be disposed) catch most leaks at build time.
- The encyclopedia covers the sync and async mismatch in [an async-only writer behind a sync scope](#sa-m09/h-q424-async-only-writer-behind-a-sync-scope).

**Red flags:**
- "The GC will dispose it at some point."
- Calling `Dispose()` on an injected service.
- Adding finalisers to classes that own only managed objects.

**Interviewer follow-up:** *Your singleton needs a `DbContext`. Do you inject it?*

**Answer:** No. The `DbContext` is scoped. A singleton that receives one keeps it forever (a captive dependency, Q9), and no request scope will ever dispose it. Inject `IDbContextFactory<ParcelDbContext>` or `IServiceScopeFactory`. Create a context or scope for each unit of work, and dispose it with `await using`.

**Interviewer follow-up:** *What happens if you forget to dispose a `SqlConnection`?*

**Answer:** The connection does not go back to the pool (the shared set of connections) until the finaliser runs, which may be much later. Under load, the pool uses up its default maximum of 100 connections.

New requests wait for a connection until they time out. The sign is "timeout expired while obtaining a connection from the pool", while the database does very little.

---
## Async basics

### Q6. What does `async`/`await` actually do, and why doesn't it create a thread?

> **The idea:** `await` lets a method pause and give its thread back. It continues later, so no thread sits waiting for the input or output.

**Short answer:** The compiler rewrites an `async` method into a **state machine** (code that can pause and continue later). At each `await` on a task that is not finished:

- the method saves the rest of itself as a **continuation** (the code to run next);
- it returns, and gives its thread back to the thread pool (the shared set of threads).

When the I/O finishes, the operating system tells the runtime, and a pool thread runs the continuation. No thread sits and waits during the I/O.

The benefit is **scalability**: the same threads can serve many more requests at the same time. It does not make one request faster.

**Full answer:**

A simple comparison: a waiter takes your order to the kitchen and then serves other tables. The waiter does not stand at the kitchen door until your food is ready. When it is ready, any free waiter brings it. Threads are the waiters. I/O is the kitchen.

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

**What the compiler creates.** Roughly, it creates:

- a struct that implements `IAsyncStateMachine`;
- a `state` field;
- one field for each local that is still needed after an `await`;
- a `MoveNext` method with your code cut into pieces at each `await`.

If every awaited task is already complete (for example, a cache hit), the method runs straight through without pausing. The state machine never moves to the heap.

**Where it runs after `await`.** ASP.NET Core has **no `SynchronizationContext`**, so continuations run on any pool thread.

- In desktop UI apps and old ASP.NET, a classic deadlock happens: `.Result` waits for a continuation that needs the blocked thread. This does not happen in ASP.NET Core. Instead, ASP.NET Core runs out of threads (Q7).
- So you do not need `ConfigureAwait(false)` in ASP.NET Core application code. It is still good practice in **libraries**, because a UI or old-style app may call them.

**Rules that keep it simple:**

1. Async all the way up: if you call an async API, your method is async too.
2. No `async void`, except for event handlers. The caller cannot catch an exception from `async void`, and it can crash the process.
3. Do not wrap I/O in `Task.Run` in a web app. It only moves the same waiting to another pool thread. `Task.Run` is for CPU-heavy work that you want to move off the current thread, mostly in UI apps.
4. Return the task directly (no `async`/`await`) only in very small methods that just pass the call on, with no `using` or `try`. Otherwise keep `await`, so exceptions and disposal work correctly.

> 🔗 **Deep dive:** [Ch 2 · Async, threads and memory](#net-async-memory) goes down to the thread pool's queues. It also covers its hill-climbing algorithm (how it chooses the number of threads).

**What great candidates add:**
- Stephen Cleary says "there is no thread". During true async I/O, no thread is blocked anywhere, not even a hidden one.
- Async adds a small cost to each call. For a CPU-heavy method that never waits, making it async only adds cost.
- `ExecutionContext` travels across awaits. That is why `AsyncLocal<T>`, `Activity.Current` and the logging scope survive. `[ThreadStatic]` does not travel, which causes a classic bug: see [ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits).

**Red flags:**
- "`await` starts a new thread."
- "Async makes my endpoint faster."
- `async void` in a web app.

**Interviewer follow-up:** *If async doesn't make a request faster, why did ParcelPath's latency improve after removing blocking calls?*

**Answer:** Because under load, latency (response time) is mostly **waiting in a queue**. With blocking calls, every running request holds a thread while it waits. At the busiest time the pool runs out, and new requests wait in line.

When you free the threads, requests stop waiting behind each other. A single request on a quiet system takes the same time either way.

**Interviewer follow-up:** *What does `await Task.WhenAll(a, b)` buy you?*

**Answer:** You do two things at once without extra threads. Both I/O operations run at the same time, so the total time is close to the slower one, not the sum. ParcelPath's tracking endpoint gets the parcel from Azure SQL and the live van position from Redis together.

One warning: do not run two queries at the same time on the **same** `DbContext`. It is not thread-safe.

---

### Q7. What is sync-over-async, and why does `.Result` hurt an ASP.NET Core service at peak?

> **The idea:** Sync-over-async forces a thread to stop and wait for async work. Under load, the pool runs out of free threads.

**Short answer:** Sync-over-async means a thread stops and waits for an async operation. You see it as `.Result`, `.Wait()` or `.GetAwaiter().GetResult()`. The stuck thread waits for a continuation that needs **another** pool thread to run.

Under load:

- every request blocks a thread;
- the pool runs out, and it adds new threads only slowly;
- requests wait in a queue, latency becomes very high, and CPU stays low.

This is **thread pool starvation** (no free threads). The fix is async all the way through, not more threads.

**Full answer:**

A simple comparison: every waiter now stands at the kitchen door and waits for their own order. But the chef needs a waiter to carry the food out. The restaurant hires one extra waiter now and then. The queue at the door grows faster than that.

**The ParcelPath opening incident.** In your first week, Neha made a small change. It put a blocking call on an async path in the tracking API. A carrier-status lookup returned a `Task`. A synchronous helper read it with `.Result`.

- The code review passed. The tests passed. Nothing in the pipeline looked for this pattern.
- At 12:10, with lunchtime load, p99 latency (99 out of 100 requests are faster than this) on the tracking API reached **14 seconds**. The target was **300 ms**. CPU was at 18%.

The system allowed the change. So the fix was in the system as much as in that line of code.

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
| Thread pool queue length | `dotnet-counters`, System.Runtime meter | Growing steadily |
| Thread count | Same | Going up in steps while latency is bad |
| CPU | Container Apps metrics | Low or medium, not full |
| Latency | Application Insights | Many very slow requests. Every endpoint is slow, not only one |
| A memory dump | `dotnet-dump`, `clrstack` | Many threads stopped in `Task.Wait` or `GetResult` |

```bash
# Inside a tracking-api replica, where the app is usually PID 1 (.NET 9+ meter names)
dotnet-counters monitor -p 1 --counters System.Runtime
# look at dotnet.thread_pool.queue.length and dotnet.thread_pool.thread.count
```

**The fix, in order:**

1. Make the whole chain of calls async. Use `await carrierClient.GetStatusAsync(id, ct)`. This makes the helper `async`, and that makes its caller `async`.
2. Sometimes a synchronous interface really cannot change (a third-party callback). Then keep the blocking in one small, limited place, and plan to remove it.
3. Raising the minimum thread count (`ThreadPool.SetMinThreads`) is only **emergency first aid**, not a fix. It gives you time during an incident, and it hides the problem afterwards.
4. Stop it happening again:
   - use analysers that flag `.Result` and `.Wait()` in async code (for example the VS threading analysers);
   - add an item to the code review checklist;
   - add a load test to the pipeline. It would have shown the queue length growing.

> 🔗 **Deep dive:** the encyclopedia's [sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) and [one SDK that deadlocks on Framework and starves on Core](#sa-m09/h-q403-one-sdk-that-deadlocks-on-framework-and-starves-on-core) explain dumps and fixes. The full ParcelPath incident is in [Ch 2](#net-async-memory).

**What great candidates add:**
- On .NET Framework with a `SynchronizationContext`, the same code **deadlocks** (stops forever). On ASP.NET Core it **starves**. Same bug, different sign.
- The thread pool adds threads slowly on purpose. So after a sudden burst, work can wait seconds for a thread. Newer runtimes add threads faster when they notice some blocking waits. Do not design around that (check the current runtime docs).
- `Task.Run(() => SomethingAsync()).Result` is still sync-over-async. It only blocks a different thread.

**Red flags:**
- "Just increase the thread pool size."
- "We use `.GetAwaiter().GetResult()`, so it's fine." It gives a better exception, not a better use of threads.
- Calling it a database problem because "the database is slow", without looking at the queue.

**Interviewer follow-up:** *Why is CPU low when the service is falling over?*

**Answer:** Because the threads are not working. They are waiting. Blocked threads use no CPU.

The limit is the number of free threads, not processor time. High latency with low CPU is the typical sign of starvation. It can also be a connection pool that is used up. Check the pool metrics to rule that out.

**Interviewer follow-up:** *A constructor needs data from an async call. What do you do instead of `.Result`?*

**Answer:** Do not do I/O in constructors. Choose one of these:

- use an async factory method (`static async Task<TrackingCache> CreateAsync()`);
- load the data in a hosted service when the app starts;
- load it later, on first use, with an async method.

To prepare data at start-up, a `BackgroundService` or `IHostedLifecycleService` keeps this work out of the request path.

---

### Q8. How should cancellation flow through an API, and when would you use `ValueTask` instead of `Task`?

> **The idea:** Cancellation is a polite "please stop" that your code must pass on. `ValueTask` is only for busy methods that usually finish without waiting.

**Short answer:** Accept a `CancellationToken` (a "please stop" signal) in every async method that does I/O. Pass it all the way down: to EF Core, `HttpClient`, Redis and Service Bus. In ASP.NET Core, a `CancellationToken` parameter on an endpoint is connected to `HttpContext.RequestAborted`.

So when a retailer closes the page, the database query is cancelled. Cancellation is **cooperative**: code must check the token or pass it on.

Use `ValueTask` only when a method on a busy path **usually finishes without waiting**, such as a cache hit. Then follow its rules: await it once, and never from two places at once. By default, use `Task`.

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

What happens on cancel depends on who receives the token:

- EF Core cancels the SQL command;
- `HttpClient` stops the request;
- your own loops should call `ct.ThrowIfCancellationRequested()` between steps.

An `OperationCanceledException` is the expected result. It is not an error to log at error level.

**Where cancellation should stop.** Some work must finish once it has started. One example is publishing the `ParcelStatusChanged` event after a database commit (save). Do not pass the request token into that work.

Use an outbox, or a separate token with its own timeout. Leaving a two-step write half done is worse than finishing it for a user who has left.

**`ValueTask` in one table:**

| | `Task<T>` | `ValueTask<T>` |
|---|---|---|
| Allocation when the result is already available | Usually one (some results are cached) | None |
| Can be awaited more than once | Yes | **No** |
| Can be awaited concurrently, or stored for later | Yes | **No** |
| `.Result` before completion | Blocks (bad) | Undefined behaviour |
| Default choice | **Yes** | Only for busy paths that you have measured |

ParcelPath's tracking cache wrapper is a fair case for `ValueTask`. About nine lookups in ten find the value in memory and return at once. This happens millions of times an hour. Everything else uses `Task`.

**What great candidates add:**
- You must **dispose** a `CancellationTokenSource` that has a timeout. If not, its timer stays alive (Q5).
- `Task.WhenAny(task, Task.Delay(timeout))` is a timeout that **does not cancel** the work. The slower task keeps running. Use a linked token instead. The encyclopedia has this exact bug in [WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call).
- ASP.NET Core has request timeout middleware (`AddRequestTimeouts`, `[RequestTimeout]`). It cancels `RequestAborted` after a time limit. This is cleaner than your own timers in every endpoint.
- Changing a public API from `Task` to `ValueTask` breaks callers who await twice: [reviewing a blanket Task to ValueTask switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch).

**Red flags:**
- Methods that accept a `CancellationToken` and then ignore it.
- Logging every `OperationCanceledException` as an error and sending an alert to someone.
- "`ValueTask` is always faster, so use it everywhere."

**Interviewer follow-up:** *A retailer's tracking page times out after 5 seconds. What should the tracking API do?*

**Answer:** Stop work as soon as the client disconnects (that is `RequestAborted`). More important, never take 5 seconds at all. Give each call to another service its own timeout, inside the 300 ms p99 target.

Return a reduced response rather than nothing: the last known status, without the live van position. Timeouts and fallbacks are Tier 2 topics in [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**Interviewer follow-up:** *Why can't you await a `ValueTask` twice?*

**Answer:** Because a `ValueTask` may wrap a reused `IValueTaskSource` object. After the first await finishes, that object can serve a different operation. A second await could read that other operation's result. If you need to await twice, or store it, call `.AsTask()` once and use the `Task`.

---

## ASP.NET Core building blocks

### Q9. Explain singleton, scoped and transient lifetimes. What is a captive dependency?

> **The idea:** A lifetime says how long an object lives. Trouble starts when a long-lived service keeps a short-lived one.

**Short answer:**

- **Singleton**: one object for the whole life of the app.
- **Scoped**: one object per scope. In ASP.NET Core, that means per HTTP request.
- **Transient**: a new object every time someone asks for it.

A **captive dependency** is a long-lived service that holds a short-lived one. The most dangerous case is a singleton that holds a scoped `DbContext`. The "per-request" object now lives forever, and every request shares it. By default, ASP.NET Core catches this at start-up **only in Development**. Turn scope validation on everywhere.

**Full answer:**

A simple comparison: a singleton is the office building. Scoped is a meeting room booked for one meeting. Transient is a paper cup. If the building keeps one meeting room's whiteboard forever, every meeting sees the notes from the last meeting.

**ParcelPath's captive `DbContext`.** A `RetailerRulesCache` was registered as a singleton to keep retailer rules in memory. Its constructor asked for `ParcelDbContext`, which is scoped.

- In Development, the app refused to start, with "Cannot consume scoped service from singleton".
- In production, scope validation was off. So the container silently gave the singleton one `DbContext` from the root provider. It stayed alive as long as the app ran.

> **Interviewer:** "So it failed on the laptop and started in production. Which one was the good result?"
>
> **Candidate:** "The laptop. It said no before a retailer could see the problem."

Then two things went wrong at the busy time:

- requests running at the same time used the same context. They failed with "A second operation was started on this context instance before a previous operation completed";
- the context's change tracker kept entities from earlier requests. So one retailer saw, for a short time, old rule values that were loaded for another.

That incident starts [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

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

A `BackgroundService` is a singleton, so the same rule applies. Create a scope for each message or each batch with `IServiceScopeFactory.CreateAsyncScope()`.

**Choosing a lifetime:**

| Lifetime | Good for | Must be |
|---|---|---|
| Singleton | Caches, clients that share connections (`ServiceBusClient`, Azure SDK clients), options monitors | Thread-safe. No scoped dependencies |
| Scoped | `DbContext`, unit of work, the current user or tenant | Not shared across requests or threads |
| Transient | Small helpers that keep no data | Cheap to create. Be careful with disposables (Q5) |

**What great candidates add:**
- **Keyed services** (.NET 8+): `AddKeyedSingleton<ICarrierClient, CarrierAClient>("carrier-a")` and `[FromKeyedServices("carrier-a")]`. They replace your own factory code when you want "one class per carrier".
- `ValidateOnBuild` checks at start-up that every registered service **can** be created. You find missing registrations before the first request, not at 3 a.m.
- Pooled contexts (`AddDbContextPool`) reset their state between uses. But they can keep anything you add yourself, such as a tenant field: see [pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant).
- Deepak's team added a test. It builds the production service provider with validation on. The build fails if anyone adds a captive dependency again.

**Red flags:**
- "Make the `DbContext` a singleton for performance."
- Not knowing that scope validation depends on the environment.
- Calling `BuildServiceProvider()` inside `ConfigureServices` or `Program.cs` to get something early. This creates a second container with its own singletons.

**Interviewer follow-up:** *Is it ever fine for a singleton to depend on a transient?*

**Answer:** Yes, if the transient keeps no data and is thread-safe. In practice it just becomes a singleton. It is dangerous when:

- the transient is disposable, or keeps data for each use;
- someone later changes it to depend on a scoped service.

Validation catches the second case, not the first.

**Interviewer follow-up:** *Why is a `DbContext` scoped by default?*

**Answer:** Because it is a unit of work (one set of changes that belong together). It has a change tracker, and an open connection while a query runs. It is not thread-safe.

Its tracked entities should belong to one business operation. One context per request matches that. The scope disposes it at the end, and the connection goes back to the pool.

**Interviewer follow-up:** *How do you get the current user into a singleton service?*

**Answer:** You do not store it. Inject `IHttpContextAccessor` (also a singleton, which reads an `AsyncLocal`) and read the user when you need it. Even better, the scoped caller passes the user or tenant as a method argument. Storing "the current user" in a singleton field is a data leak that will happen sooner or later.

---

### Q10. How does the ASP.NET Core middleware pipeline work, and why does order matter?

> **The idea:** Middleware is a chain that each request passes through. Each step only sees what the earlier steps did, so order changes behaviour.

**Short answer:** Middleware are parts that each request passes through, in the order you register them in `Program.cs`. Each one gets the `HttpContext` and a `next` delegate (the call to the next part). It can:

- do work before calling `next`;
- do work after `next` returns;
- **short-circuit**: stop the request by not calling `next`.

The request goes in through the chain. The response comes back out in the reverse order, like nested dolls. Order matters because each middleware only sees what the earlier ones did:

- authentication (who are you) must run before authorisation (what may you do);
- the exception handler must be outside everything it should catch;
- a rate limiter that counts per retailer must run after authentication has found the retailer.

**Full answer:**

The last point is a favourite of interviewers:

> **Interviewer:** "You put the rate limiter first. Whom does it count?"
>
> **Candidate:** "The retailer."
>
> **Interviewer:** "And who told it which retailer this is?"
>
> **Candidate:** "Nobody yet. So it has to stand behind authentication."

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

**What `UseRouting` does.** Routing chooses the endpoint early and stores it on the `HttpContext`. Middleware after it (CORS, authorisation, rate limiting, output caching) can read the endpoint's metadata (extra settings), such as `[Authorize]` or a named rate-limiting policy. The endpoint itself runs at the end.

If you do not call them, `WebApplication` adds `UseRouting` at the start and the endpoint middleware at the end. This is handy. It is also how people get the order wrong without noticing.

**Writing middleware.** Normal middleware classes are created **once**, at start-up. So they behave like singletons. Inject scoped services as `InvokeAsync` parameters, not into the constructor:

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

**Middleware, endpoint filters or MVC filters?**

- Middleware sees every request, even before routing has chosen anything useful.
- **Endpoint filters** (minimal APIs) and **action filters** (controllers) run only for matched endpoints. They can see the bound arguments.

Put rules for all traffic, like correlation (an ID that links the logs) and exception handling, in middleware. Put rules for one endpoint, like checking a parcel ID format, in filters.

**What great candidates add:**
- Once the response has started (`context.Response.HasStarted`), you cannot change the status code or headers. An exception after that point can only cut the connection.
- `app.UseExceptionHandler()` with `builder.Services.AddProblemDetails()` gives RFC 9457 problem details responses (a standard error format) with no code of your own.
- Branching: `app.UseWhen(...)` and `app.Map("/health", ...)` build side pipelines.
- `IMiddleware` classes are created by DI for each request. This suits middleware that needs scoped services in its constructor.

**Red flags:**
- `UseAuthorization` before `UseAuthentication`.
- Catching exceptions in every endpoint instead of once in the exception handler.
- Injecting a scoped service into the constructor of normal middleware.

**Interviewer follow-up:** *ParcelPath's output cache served one retailer's parcel list to another. Which line was in the wrong place?*

**Answer:** First suspect the cache settings, not the position. By default, output caching does not cache requests from signed-in users. So someone had set a policy that did, without a separate cache key for each retailer. The fix:

- use a policy that varies by the retailer claim (the retailer ID in the sign-in token), or do not cache per-retailer data at all;
- put `UseOutputCache` after authentication and authorisation.

Caching data for each tenant (customer) is covered in [Ch 5](#net-http-resilience).

**Interviewer follow-up:** *Where does `UseRateLimiter` go, and why?*

**Answer:**

- After `UseRouting` when you use policies for particular endpoints, because the limiter reads the policy from the endpoint's metadata.
- After `UseAuthentication` when you count per user identity. Then the key comes from a checked token, not from a header that the caller controls.

A limiter keyed on a header that the client sends lets one caller use up another caller's limit.

---

### Q11. Minimal APIs or controllers: how do you choose in .NET 10?

> **The idea:** Both styles use the same engine underneath. The choice is mostly about which structure suits your team and service.

**Short answer:** Both use the same routing, model binding, authentication and DI underneath.

- **Minimal APIs** connect endpoints to lambdas or methods with less extra code. They use route groups and endpoint filters, return `TypedResults`, support Native AOT, and in .NET 10 get built-in validation.
- **Controllers** bring MVC conventions: automatic 400 responses with `[ApiController]`, action filters, model binders, content negotiation and a structure that large teams know well.

Choose minimal APIs for new, focused services. Keep working controller code as it is. Raw speed is rarely what decides.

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
| Structure | Route groups, extension methods for each feature | Classes and conventions |
| Validation | Built in from .NET 10 (`AddValidation`), or a filter | `[ApiController]` returns 400 with validation problem details by itself |
| Cross-cutting | Endpoint filters, group conventions | Action, result, exception and authorisation filters |
| OpenAPI | `Microsoft.AspNetCore.OpenApi`, OpenAPI 3.1 by default in .NET 10. `TypedResults` describe responses | Same generator. Attributes describe responses |
| Native AOT | Supported (with the request delegate generator) | Not supported |
| Team fit | Small services, vertical slices | Large codebases that already use MVC conventions |

**ParcelPath's choice.** The tracking API is the busiest service. It was rebuilt with minimal APIs because:

- it has six endpoints;
- it gains from smaller containers that start faster at busy times (see [Ch 7](#net-hosting-aot));
- it may move to Native AOT later.

The older booking API on App Service has 80 controller actions with custom model binders and filters, and it works. Rewriting it would give nothing that a retailer would notice. The encyclopedia makes the same point at larger scale in [moving 600 controller actions to minimal APIs for speed](#sa-m10/h-q477-moving-600-controller-actions-to-minimal-apis-for-speed).

**What great candidates add:**
- You can use both in one app: `builder.Services.AddControllers()` plus `app.MapControllers()`, next to `MapGroup` endpoints.
- A route group's `RequireAuthorization` applies only to endpoints in that group. An endpoint mapped outside it needs no sign-in, unless a **fallback policy** requires it. That exact mistake is in [six endpoints outside the group ship anonymous](#sa-m10/h-q478-six-endpoints-outside-the-group-ship-anonymous).
- `TypedResults` (not `Results`) give return types that the compiler checks, and correct OpenAPI metadata.
- .NET 10 adds server-sent events results for minimal APIs (`TypedResults.ServerSentEvents`). This is useful for a live tracking feed (shape only, check the current docs).

**Red flags:**
- "Minimal APIs are only for demos."
- "Rewrite everything to minimal APIs for performance", with no measurement.
- Not knowing that controllers do not work with Native AOT.

**Interviewer follow-up:** *How do you stop `Program.cs` turning into a 2,000-line file with minimal APIs?*

**Answer:** Write one static class per feature with an extension method, such as `MapTrackingEndpoints(this IEndpointRouteBuilder app)`. It creates its route group and maps its handlers to named static methods, not inline lambdas. Then `Program.cs` reads like a table of contents. You can also unit test the handlers as normal methods.

**Interviewer follow-up:** *What does `[ApiController]` actually do?*

**Answer:** It does these things:

- requires attribute routing;
- returns a 400 with validation problem details by itself when model state is invalid;
- guesses where values come from (complex types from the body, simple types from the route or query);
- turns error status codes into problem details.

Without it, you must check `ModelState.IsValid` yourself, and people forget.

---

### Q12. How does configuration work in ASP.NET Core, and what does the options pattern add?

> **The idea:** Configuration comes from layers of sources, and later ones win. The options pattern turns settings into a typed class that you can validate.

**Short answer:** Configuration is a stack of **providers** (sources of settings) that are merged into key-value pairs. For `WebApplication.CreateBuilder`, the default order is below, from lowest to highest priority. Later providers win.

1. `appsettings.json`
2. `appsettings.{Environment}.json`
3. user secrets (Development only)
4. environment variables
5. command-line arguments

Azure App Configuration and Key Vault providers add more layers on top.

The **options pattern** connects a section of settings to a typed class. It adds **validation** and **reload** (reading new values):

- `IOptions<T>`: read once, singleton;
- `IOptionsSnapshot<T>`: read again for each request, scoped;
- `IOptionsMonitor<T>`: current value plus change notices, singleton.

Check the values at start-up, so a bad value fails the deployment and not the first request.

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

Where App Configuration sits in the stack depends on where you call `AddAzureAppConfiguration`. Providers added later override earlier ones. Keys have levels separated by `:` (`Carriers:Primary:TimeoutMs`). Environment variables use `__` instead, because `:` does not work in variable names on every system.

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
| `IOptions<T>` | Singleton | No, first value only | Settings that never change while the app runs |
| `IOptionsSnapshot<T>` | Scoped | Yes, once per request | Scoped services that need one steady value per request |
| `IOptionsMonitor<T>` | Singleton | Yes, `CurrentValue` and `OnChange` | Singletons that must follow changes. Named options |

**The ParcelPath near-miss.** A Container Apps revision set `Carrier__Primary__TimeoutMs` to 300, to make the carrier time limit shorter before the peak.

- The key was missing an `s` in `Carriers`. So it connected to nothing.
- The 800 ms default applied silently. Nobody noticed until the carrier became slow.
- Keys ignore upper and lower case, so case would not have mattered. Spelling does.

`ValidateOnStart` cannot catch a missing value that has a default. So the team removed the default in code and set the value clearly for each environment. Now a missing or wrongly spelt key gives 0. That fails the `[Range]` check. `ValidateOnStart` then stops the revision from starting, so behaviour cannot change silently.

**Secrets don't belong here.** Secrets leak when connection strings with passwords, or API keys, sit in `appsettings.json` or plain environment variables. ParcelPath uses managed identity for Azure SQL, Service Bus and Redis, so there is no secret. The few third-party API keys that remain use Key Vault references.

A reminder: a managed identity is an Entra identity that the platform manages for your app. So your code asks for a token instead of holding a password. See [Managed identities and Key Vault](#sec-managed-identity) and, from the .NET side, [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity).

**What great candidates add:**
- The options validation **source generator** (`[OptionsValidator]` on a partial class) avoids reflection and works with Native AOT.
- You cannot inject `IOptionsSnapshot<T>` into a singleton (captive dependency, Q9).
- Reloading settings does not happen by magic. A singleton that copied a value in its constructor never sees the change. Read `CurrentValue` when you use it.
- Shared settings and feature flags for 40 services belong in Azure App Configuration, with a sentinel key (one key that signals "reload now") for refresh. See [Azure App Configuration alongside Key Vault](#azs-interview-tier1/h-q13-what-is-azure-app-configuration-and-how-does-it-fit-alongside-key-vault), and the general pattern in [External Configuration Store](#dp-ops-security/h-pattern-external-configuration-store).

**Red flags:**
- `configuration["Carriers:Primary:TimeoutMs"]` text lookups spread through business code.
- Secrets in `appsettings.json`, even "just for dev".
- No validation, so a typing mistake becomes a default in production.

**Interviewer follow-up:** *An environment variable and `appsettings.Production.json` both set the same key. Which wins?*

**Answer:** The environment variable, with the default builder, because environment variables are added after the JSON files. Command-line arguments beat both. This order lets Container Apps or App Service settings override what is built into the image.

**Interviewer follow-up:** *How would you change the carrier timeout at peak without a redeploy?*

**Answer:**

- Put it in Azure App Configuration.
- Make the service refresh on a sentinel key.
- Read it through `IOptionsMonitor<CarrierOptions>.CurrentValue` when you use it.

Then the change reaches every replica (running copy) within the refresh time. Write it in the change log, because a config change is a production change.

---
## EF Core basics

### Q13. What is change tracking in EF Core, and when do you turn it off?

> **The idea:** EF Core remembers the original values of the entities it loads. That is how it saves changes, and it costs memory when you only read.

**Short answer:** A `DbContext` is a **unit of work** with an **identity map** (one object for each database row).

- When a tracking query loads entities, EF Core keeps a snapshot (a copy of the values) of each one.
- `SaveChanges` compares current values with the snapshots. It finds what changed and writes only those `INSERT`, `UPDATE` and `DELETE` statements, in a transaction.

Tracking costs memory and CPU for each entity. So for read-only work:

- use `AsNoTracking()`;
- or select into DTOs with `Select` (results that are not entities are not tracked);
- or set the context's default to no-tracking.

To change many rows by a rule, `ExecuteUpdateAsync` and `ExecuteDeleteAsync` skip the tracker completely.

**Full answer:**

A simple comparison: change tracking is a stock checker who photographs every shelf when the shop opens. At closing, they compare the shelves with the photos and write down only what moved. Photographing ten thousand shelves to sell one item is wasteful.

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
| A context that mostly reads (a query service) | `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)` at registration, `AsTracking()` where needed |
| Read-only, but the same entity appears many times in the results | `AsNoTrackingWithIdentityResolution()` |
| Updating thousands of rows by a rule | `ExecuteUpdateAsync` or `ExecuteDeleteAsync` |
| Loading, changing and saving a few aggregates | Tracking: this is what it is for |

**The cost, with a real example.** A ParcelPath batch job built daily retailer reports. It loaded 50,000 tracked parcels with their events into one context, then mapped them to DTOs.

- The context held 50,000 snapshots plus the identity map.
- Every `DetectChanges` scan went through all of them.

Changing to a projection (a `Select`) halved the run time and cut the memory peak a lot. The encyclopedia's version: [fifty thousand tracked entities to build DTOs](#sa-m10/h-q454-fifty-thousand-tracked-entities-to-build-dtos).

**What great candidates add:**
- `ExecuteUpdateAsync` skips the change tracker. So entities already loaded in the same context are **out of date** afterwards. Interceptors and `SaveChanges` overrides (audit columns, domain events) do not run.
- `SaveChanges` puts its statements in a transaction. On SQL Server, it also sends them in fewer round trips.
- Concurrency tokens (`rowversion` on SQL Server) make an `UPDATE` fail with `DbUpdateConcurrencyException` when someone else changed the row first. This is how you stop two depot scanners from overwriting each other's status. See [Ch 4 · EF Core 10 data access and performance](#net-efcore).
- A `DbContext` should live a short time. A long-lived context collects tracked entities, gets slower and returns old data.

**Red flags:**
- `AsNoTracking()` on a query whose entities are later changed and saved ("why didn't it save?").
- Using one context for a whole batch of thousands of operations.
- Loading entities only to map them to DTOs.

**Interviewer follow-up:** *You load a parcel with `AsNoTracking`, change its status, and call `SaveChanges`. What happens?*

**Answer:** Nothing is written. The entity is not tracked. So the context has no snapshot to compare, and it does not know the entity exists. You have two options:

- `db.Update(parcel)`, which marks every property as changed and writes them all;
- `Attach`, then mark only the changed property.

Usually the right answer is to load it with tracking from the start.

**Interviewer follow-up:** *Is `AsNoTracking` always faster?*

**Answer:** For reads, nearly always. The gap grows with the number of entities. But without identity resolution, the same related entity in several rows is created several times. So a no-tracking query with many repeated references can use more memory. Measure the busy queries. For most read endpoints, a `Select` projection is better than both.

---

### Q14. What is the N+1 query problem in EF Core, and how do you find and fix it?

> **The idea:** N+1 means one query for a list, then one more for every item. It stays hidden with little data and hurts with real data.

**Short answer:** N+1 means one query to load a list, then **one more query for each item** to load related data. The usual causes are **lazy loading** (data loaded only when you first touch it) or a query inside a loop.

It looks fine with 5 rows in development and fails with 100 rows in production.

To find it:

- log the SQL commands;
- count the queries per request in traces or tests;
- look for the same statement repeated.

To fix it:

- **project** what the page needs in one query with `Select`;
- use `Include` for eager loading (load related data at once);
- use `AsSplitQuery` when several collection includes cause a cartesian explosion (a huge number of combined rows).

**Full answer:**

**The ParcelPath tracking page.** Retailers have a tracking page for an order with several parcels. It showed each parcel, its latest events and its depot. In week one, one view of a 40-parcel order ran **120 queries** and more:

- one query for the order;
- then, for each parcel, one for its events, one for its depot and one for its latest scan.

All of them came from lazy-loading proxies. Someone switched these on years earlier because they were easy.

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

Each query took a few milliseconds. But there were more than a hundred round trips, and each one waited on the network. A 20 ms page became several hundred milliseconds. At the busy time, the extra load on Azure SQL slowed everything else too.

**Finding it:**

- **Logs**: in development, `optionsBuilder.LogTo(Console.WriteLine, LogLevel.Information)` shows every statement. The `Microsoft.EntityFrameworkCore.Database.Command` log category does too.
- **Traces**: the SQL client instrumentation in OpenTelemetry shows one span (one timed step) per command. A request with 120 child database spans is easy to see in the end-to-end transaction view. The tracing setup is covered in [OpenTelemetry end to end](#sre-otel).
- **Tests**: Deepak's team added a `DbCommandInterceptor` to integration tests. It counts commands. A test fails if the tracking page sends more than three. The fix below took the page from 120 queries to 3.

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

**The cartesian explosion.** One query that joins two **collections** (parcels × events × status history) returns one row for every combination. 40 parcels × 30 events × 10 history rows is 12,000 rows, just to build 40 objects.

`AsSplitQuery()` sends one query per collection instead. The cost: split queries are separate round trips. Without a transaction at the right isolation level (how strongly one transaction is protected from others), the data can change between them. The encyclopedia covers both sides: [five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion) and [split queries tear order totals](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale).

**What great candidates add:**
- Turn off lazy loading, or never add the proxies package. Then N+1 cannot happen by accident. Missing data shows as a null in tests, not as a hidden query in production.
- A projection cannot start lazy loading and does not track. So it fixes N+1 and the tracking cost together.
- N+1 also happens outside EF Core. An API that calls another service once for each item has the same bug over HTTP. Batch endpoints (many items in one call) fix it.
- [Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries) is the extreme case.

**Red flags:**
- "Add `Include` everywhere", without thinking about cartesian explosion.
- "The database is fast, so many small queries are fine."
- Looking only at the C# code, never at the SQL.

**Interviewer follow-up:** *When would you choose a single query over a split query?*

**Answer:** Choose a single query when:

- there is at most one collection include, or the collections are small, so repeated data is cheap;
- the data must be consistent: one statement sees one consistent snapshot.

Choose split queries when several large collections multiply the number of rows. You can set split as the default for a context and choose single for one query, or the other way round.

**Interviewer follow-up:** *The tracking page now runs three queries, but it still makes 40 calls to the carrier API. What is that?*

**Answer:** It is the same N+1 shape, over HTTP. Ask the carrier for an endpoint that returns many statuses at once. Or cache carrier statuses by parcel, and refresh them from webhooks or a background job, so the page reads from the cache.

Calling an external API in a loop on a busy path also exposes you more to that API's slowness. That is exactly what went wrong later in the week ([Ch 5](#net-http-resilience)).

---

### Q15. How do EF Core migrations work, and how should they reach production?

> **The idea:** A migration is code that describes a change to the database structure. In production, run it as its own reviewed step.

**Short answer:** A migration is a C# class that `dotnet ef migrations add` generates. It describes schema (database structure) changes, with `Up` and `Down`. EF Core finds the changes by comparing the current model with the **model snapshot** from the previous migration. The database records applied migrations in `__EFMigrationsHistory`.

In production:

- do not apply migrations when the app starts, across many replicas;
- create an **idempotent SQL script** (safe to run again) or a **migration bundle** in CI;
- review it, and run it as its own pipeline step with its own identity, before the new code goes out;
- make every change work with the version that is running now (expand, then contract).

**Full answer:**

**The mechanics.**

```bash
dotnet ef migrations add AddParcelDeliveryWindow    # generates the migration and updates the snapshot
dotnet ef migrations script --idempotent -o migrate.sql   # SQL that checks the history table first
dotnet ef migrations bundle --self-contained -r linux-x64 -o efbundle   # one executable that applies migrations
```

**Why not `Database.Migrate()` at start-up?** It is handy in development. In production at ParcelPath's size, it mixes three things that should be separate:

1. **Concurrency.** Twenty replicas start together and all try to migrate. EF Core 9 and later take a database lock while applying migrations, which stops damage. But replicas still wait in line. A slow migration then means slow, failing start-up across all of them: see [start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).
2. **Permissions.** The app's identity would always need rights to change the structure (DDL rights: `ALTER`, `CREATE`) on the production database. Sanjay is right to refuse this.
3. **Review.** Nobody sees the SQL before it runs.

Since EF Core 9, `Migrate` and `dotnet ef database update` also **throw** an error if the model has changes with no migration. This catches a forgotten `migrations add` before it reaches a database.

**ParcelPath's pipeline**, owned by Manoj:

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

The bundle connects with `Authentication=Active Directory Default` in its connection string. It uses the pipeline's workload identity federation service connection, so no database password exists anywhere. The same file runs in test, staging and production. So you run exactly what you tested. The pipeline details are in [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

**Backward compatibility.** The migration runs **before** the new code is live. So the old code must still work with the new schema. Renaming `DeliveryDate` to `DeliveryWindowStart` in one step breaks the running version. The safe way is **expand and contract**:

1. add the new column;
2. release code that writes both and reads the new one;
3. backfill (copy old data into the new column);
4. drop the old column in a later release.

This pattern is taught fully in [Zero-downtime schema changes](#db-schema-migrations/h-expand-and-contract-the-four-phases), with an EF Core 10 section in [EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations).

**What great candidates add:**
- Always read the generated migration. EF Core may turn a property rename into a drop and an add, which loses data. Change it by hand to `RenameColumn` (and then still use expand and contract).
- Changes to large tables (adding an index, changing a column) can lock tables. Use online index options. Run heavy backfills as batched jobs, not inside the migration.
- `Down` methods are rarely used in production. To go back, you "roll forward with a fix", because data written by new code may not fit the old schema.
- In long-lived services, sometimes merge or reset old migrations so the history stays easy to manage. Do this only when every environment is at the same version.

**Red flags:**
- "We call `Migrate()` in `Program.cs`" for a production service with many replicas, with no word about locking or permissions.
- Renaming or dropping a column in the same release as the code change.
- Running migrations with a shared admin password from a variable group.

**Interviewer follow-up:** *Idempotent script or migration bundle?*

**Answer:** Both work.

- A script is plain SQL. A DBA (database administrator) can read it and run it with any tool. It is easy to review in a pull request.
- A bundle is one executable file that contains the migrations and the EF Core logic (including any C# you put in a migration). It runs anywhere, without the .NET SDK or source code.

ParcelPath uses bundles in pipelines. It publishes the idempotent script next to them, for people to read and review.

**Interviewer follow-up:** *A migration failed halfway in production. What state is the database in?*

**Answer:** It depends on the version and the provider.

- SQL Server can undo most structure changes inside a transaction. EF Core puts each migration in a transaction by default.
- EF Core 9 for a short time applied all waiting migrations in one transaction. EF Core 10 went back to one per migration, so check the docs for your version.
- Some operations cannot run in a transaction, such as some full-text index changes. These can leave things half done.

Check `__EFMigrationsHistory` and the schema. Fix it with a new migration. Never edit a migration that has been applied.

---

## Calling other services

### Q16. Why shouldn't you create a new `HttpClient` per request, and what does `IHttpClientFactory` fix?

> **The idea:** A connection is costly to open, so you want to reuse it. You also want to notice when the server's address changes.

**Short answer:** Each `HttpClient` you create and dispose has its own connection pool. Disposing it closes its connections. This leaves sockets (network connection ends) in `TIME_WAIT`. So one new client per request under load uses up local ports, and on Azure, outbound SNAT ports (the ports used to reach the internet).

The opposite mistake is one static `HttpClient` forever. It keeps connections open with no end, so it never notices **DNS changes** (a name now pointing to a new address).

`IHttpClientFactory` fixes both. It shares and reuses `HttpMessageHandler` objects and replaces them regularly (every 2 minutes by default). It also gives you named or typed clients with central settings, logging and resilience handlers (retry and timeout rules). Where DI is not available, use one long-lived `HttpClient` with `SocketsHttpHandler.PooledConnectionLifetime` set.

**Full answer:**

A simple comparison: a new `HttpClient` per request is like hiring a new taxi for every street. Then you pay it to wait at the roadside for four minutes after each trip. A static client forever is like keeping one taxi that still drives to your old office after you moved.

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

**The ParcelPath version.** carrier-gateway, one of the older services, called a carrier's status API with `using var client = new HttpClient();` inside the method. It ran like this for years at normal traffic. In December the carrier became slow.

The service's retry loop made many more calls. The container ran out of outbound ports. Requests failed with `SocketException` before they even left the server.

That incident starts [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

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

Where DI is not available, such as in a console tool or a library:

```csharp
private static readonly HttpClient Http = new(new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(2)   // recycle connections so DNS changes apply
});
```

**What great candidates add:**
- Typed clients are registered as **transient**. If you inject one into a singleton, it keeps one handler forever and the rotation stops. Instead, inject `IHttpClientFactory` into singletons, or set `PooledConnectionLifetime` on the primary handler.
- The default timeout is 100 seconds. That is far too long behind a 300 ms p99 target. The resilience handler gives you a timeout per try and overall, retries with jitter (random delay) and circuit breakers (stop calling a broken service for a while). This is Tier 2 material. The patterns are in [Circuit breaker, bulkhead, timeout and retry](#dp-resilience).
- Fixing socket waste in code does not raise the platform's SNAT limit. Services that call many places may also need a NAT gateway, as in [SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).
- The DNS side is explained from the network view in [HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns). The encyclopedia has both failures: [HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary).

**Red flags:**
- "`HttpClient` is `IDisposable`, so I wrap it in `using`."
- "One static `HttpClient` solves everything."
- Keeping the 100-second default timeout in a service where speed matters.

**Interviewer follow-up:** *Named client or typed client?*

**Answer:**

- A typed client puts the `HttpClient` inside a class with clear method names (`GetStatusAsync`). Callers never build URLs or read JSON. It is easier to test and to find where it is used.
- A named client is fine when you only need settings and will call `CreateClient("carrier-a")` in a few places.

ParcelPath uses a typed client for each external partner. It also uses keyed registration when several carriers implement one interface.

**Interviewer follow-up:** *What does `TIME_WAIT` have to do with it?*

**Answer:** The side that closes a TCP connection keeps the socket in `TIME_WAIT` for a few minutes. This stops late data from confusing a new connection on the same pair of ports. Each per-request `HttpClient` closes its connection, so each request leaves one socket waiting.

At hundreds of requests per second to one address, the waiting sockets use up all the ports long before they are freed.

---

## The platform and its lifecycle

### Q17. Explain the .NET support lifecycle. What do LTS and STS mean for ParcelPath?

> **The idea:** Every .NET version is supported for a fixed time. You're only supported if you also run the latest patch.

**Short answer:** A new major .NET version comes out every **November**.

- Even-numbered releases are **LTS** (Long Term Support, three years).
- Odd-numbered releases are **STS** (Standard Term Support, now two years; it was 18 months before .NET 9).

Each supported version gets patches (small fixes) every month. You are supported only if you are on the **latest patch**.

As of December 2026:

- **.NET 10** (LTS, November 2025) and **.NET 11** (STS, November 2026) are supported until **14 November 2028**.
- **.NET 8 and .NET 9 reached end of support on 10 November 2026**.

ParcelPath's 29 services on .NET 10 are fine. The 11 still on .NET 8 run without security fixes and must move, to .NET 10 by default.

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

**What "end of support" means in practice.** No more security patches. The next security hole in Kestrel, `System.Text.Json` or the TLS stack stays open on those 11 services. Auditors and retailers' security questionnaires ask about it. Base images for the old version get no more fixes. So even building the container again does not help.

**The plan you gave Vikram:**

1. **Move to .NET 10 LTS** for all services. It is supported for nearly two more years, and the other 29 services already run it.
2. **Order by risk**: services open to the internet first, then internal background workers. Do them in small groups with Manoj's pipelines, one service per pull request.
3. **Freeze before peak**: you joined on 1 December, and peak week starts on 15 December. Upgrades not finished by about 10 December wait until January. Until then, protect them in other ways (WAF rules, less network access).
4. **Stay patched**: the monthly patch means building again on a new base image tag. Automate it, so "supported" stays true.

**.NET 11 or .NET 10?** STS is now 24 months. So .NET 11 ends support on the **same day** as .NET 10. The choice is no longer about how long support lasts. It is about maturity and the tools around it:

- .NET 10 has had a year of patches;
- every library and Azure hosting option supports it;
- the next LTS (.NET 12, expected November 2027) is the natural next step.

Choose .NET 11 for one service only if it needs a specific .NET 11 or C# 15 feature. Check first that your hosting platform supports it.

> 🔗 **Deep dive:** the upgrade itself (breaking changes, analyzers, what you gain) is in [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet).

**What great candidates add:**
- Fix the SDK version with `global.json` (and a `rollForward` policy), so builds give the same result. Fix base images by digest (exact ID), with automatic update pull requests.
- The runtime version and the language version are different things. C# 14 is the default for `net10.0`, and C# 15 for `net11.0`. Library authors build for several targets (`net8.0;net10.0`) to serve old and new users, as Microsoft.Identity.Web does.
- .NET Framework 4.8.x follows the Windows support rules, not these. So "we're on .NET Framework so we're fine" is a different discussion.
- Azure platforms (App Service, Functions, Container Apps base images) publish their own support dates for each runtime. Check them together with the .NET rules.

**Red flags:**
- "LTS is supported for five years."
- Not knowing that .NET 8 is already out of support.
- "We'll upgrade when something breaks."

**Interviewer follow-up:** *Is a service on .NET 10.0.3 supported?*

**Answer:** Not if newer patches exist. The rule says you must be on the latest patch to be supported. As of 8 December 2026, the latest .NET 10 patch was 10.0.16.

Each patch includes all earlier ones and is made to be safe to apply. So the right process is to build and deploy again automatically on every monthly release.

**Interviewer follow-up:** *How do you upgrade 11 services two weeks before peak without risking peak?*

**Answer:** Make each upgrade small and easy to undo:

1. change the target version and update packages;
2. fix analyzer warnings and known breaking changes;
3. run the full test suite and a load test;
4. release through the normal pipeline, with a canary revision (a new copy that gets a little traffic first) in Container Apps and a quick way to go back.

Stop when you cannot accept more risk. Protect whatever is left in other ways, and give it a date in January. Saying "we stop" is part of a principal-level answer.

---

### Q18. What is new in C# 14 and .NET 10 that you would actually mention in an interview?

> **The idea:** Interviewers want to know you follow the platform. Pick a few new features and say why they matter.

**Short answer:** C# 14 (with .NET 10, November 2025) adds:

- **extension members** (extension properties and static extensions, not only methods);
- the **`field` keyword** for property accessors;
- **null-conditional assignment** (`parcel?.Status = ...`);
- `nameof` on unbound generics;
- more automatic **span conversions**;
- modifiers on simple lambda parameters;
- partial constructors and events;
- compound assignment operators that you define yourself.

.NET 10 also brings speed work in the JIT and GC. ASP.NET Core 10 has minimal API validation and OpenAPI 3.1. EF Core 10 has named query filters and `LeftJoin`. Mention two or three you would use and say **why**. Do not recite a list.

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
| C# 14 | `field` keyword | Removes repeated code in options and entity classes that check values when set |
| C# 14 | Extension members | Domain helpers like `IsTerminal` read as properties. Static extensions on types you do not own |
| C# 14 | Null-conditional assignment | Shorter, safer update code in event handlers |
| C# 14 | Implicit span conversions | Faster parsing code with fewer `AsSpan()` calls |
| ASP.NET Core 10 | Minimal API validation, OpenAPI 3.1 by default | The tracking API removes a validation filter it wrote itself |
| EF Core 10 | Named query filters | Separate "soft delete" and "retailer" filters that you can turn off one at a time |
| EF Core 10 | `LeftJoin` and `RightJoin` operators | Outer joins that are easy to read, instead of `GroupJoin` and `DefaultIfEmpty` |
| SDK | File-based apps (`dotnet run app.cs`) | Small one-file scripts for operations, with no project |

Check the exact API shapes for the ASP.NET Core and EF Core items in the current docs before you quote them in code.

**And .NET 11.** Since 10 November 2026, .NET 11 is out as an STS release with **C# 15**. Its main features are:

- **union types** (`union Pet(Cat, Dog, Bird)`), where `switch` must handle every case;
- **closed hierarchies** (`closed` classes that only code in their own assembly can derive from).

One sentence about these shows you are up to date. Most interviewers will not expect more at Tier 1.

```mermaid
timeline
  title C#35; and .NET releases an interviewer may ask about
  2023 November : .NET 8 LTS and C#35; 12, primary constructors and collection expressions
  2024 November : .NET 9 STS and C#35; 13, params collections and the new Lock type
  2025 November : .NET 10 LTS and C#35; 14, extension members and the field keyword
  2026 November : .NET 11 STS and C#35; 15, union types and closed hierarchies
```

**What great candidates add:**
- They connect a feature to a problem. "`field` let us delete 300 lines of backing fields in options classes" is better than "C# 14 has the `field` keyword".
- They know a new keyword can clash. A type with a member really named `field` needs `@field` or `this.field` after the upgrade.
- They know that language features belong to the compiler and mostly work wherever the compiler does. Runtime and library features need the new runtime.
- They say how they would adopt them: with analyzers and code fixes in the IDE, not by rewriting everything at once.

**Red flags:**
- Listing features from a blog post with no idea when they help.
- Calling C# 8 features "new".
- Mixing up the C# version and the .NET version.

**Interviewer follow-up:** *Can you use C# 14 features in a project that targets .NET 8?*

**Answer:** Some, technically, by setting `<LangVersion>14</LangVersion>` with a .NET 10 SDK. But it is not supported. The compiler's default language version is tied to the target framework for a reason. Features that need runtime or library support (such as some span conversions) may not work, or may behave differently. .NET 8 is out of support anyway. So the honest answer at ParcelPath is "upgrade the target framework".

**Interviewer follow-up:** *Which .NET 10 change would you measure before claiming a win?*

**Answer:** Any claim about runtime speed. The JIT and GC improvements in .NET 10 are real on Microsoft's benchmarks. But the tracking API's latency comes mostly from round trips to Azure SQL and Redis.

Run the load test before and after on the same infrastructure. Compare p99 and CPU per request. The likely, honest result: a little less CPU, a small change in memory, and no change to the slowest requests, which wait on the database.

---

## Rapid-fire round

Cover the right column and answer aloud, in one breath. For example, does your answer about `await` begin with "well, it's complicated"? Then read Q6 once more.

| Question | One-line answer |
|---|---|
| Where does a struct field inside a class live? | On the heap, inside the object. |
| What does boxing do? | Creates a heap object and copies a value type into it. |
| `record` vs `record struct`? | Reference type vs value type. Both get value equality. |
| Does `with` deep-copy? | No, it is a shallow copy. |
| Do nullable reference types check at run time? | No, only when compiling. |
| When does a LINQ query run? | When it is enumerated, and again on every enumeration. |
| `IQueryable` vs `IEnumerable`? | A provider translates it vs it runs in memory with delegates. |
| Who disposes an injected service? | The container that created it, never you. |
| Does `await` create a thread? | No. It frees one until the I/O finishes. |
| Do you need `ConfigureAwait(false)` in ASP.NET Core app code? | No, there is no `SynchronizationContext`. Still use it in libraries. |
| Low CPU, huge latency, growing thread count? | Thread pool starvation, usually sync-over-async. |
| When to use `ValueTask`? | Busy paths that usually finish without waiting. Await once only. |
| What is a captive dependency? | A long-lived service that holds a short-lived one, such as a singleton with a `DbContext`. |
| Scope validation on by default? | Only in Development. |
| Authentication or authorisation first? | Authentication, then authorisation. |
| Controllers with Native AOT? | Not supported. Minimal APIs are. |
| Which configuration source wins by default? | Command line, then environment variables, then JSON files. |
| `IOptions`, `IOptionsSnapshot`, `IOptionsMonitor` lifetimes? | Singleton, scoped, singleton. |
| Read-only EF Core query? | Project with `Select`, or `AsNoTracking()`. |
| Fix for N+1? | Project in one query, `Include`, and `AsSplitQuery` for several collections. |
| Apply migrations at start-up in production? | No. Use a bundle or script in its own pipeline step. |
| `IHttpClientFactory` default handler lifetime? | 2 minutes. |
| `HttpClient.Timeout` default? | 100 seconds. |
| LTS and STS support lengths? | Three years and two years. |
| .NET 8 end of support? | 10 November 2026, the same day as .NET 9. |
| .NET 10 and .NET 11 end of support? | Both 14 November 2028. |
| C# 14 headline features? | Extension members, `field`, null-conditional assignment. |

## Where to go next

- [Tier 2](#net-interview-tier2): performance, resilience, identity and pipelines (Q19–Q38).
- [Tier 3](#net-interview-tier3): principal-level situations with .NET at large scale (Q39–Q56).
- [The ParcelPath story and cross-link map](#net-story) and the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore). Also [EF Core 10](#net-efcore), [HttpClient, resilience and caching](#net-http-resilience), [the Azure SDK and passwordless identity](#net-azure-sdk-identity). Also [containers and Native AOT](#net-hosting-aot), [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing and quality gates](#net-testing).
- Related tracks: [Managed identities and Key Vault](#sec-managed-identity), [Zero-downtime schema changes](#db-schema-migrations), [Distributed caching](#sd-caching). Also [Circuit breaker, bulkhead, timeout and retry](#dp-resilience). Also the Solution Architect encyclopedia's [.NET runtime and concurrency answers](#sa-m09) and [.NET web APIs and data access answers](#sa-m10).

## Summary

- Give the one-sentence answer first. Go deeper when the interviewer asks.
- Say what the runtime or framework really does, and how it fails in production.
- Blocking on async code can starve the thread pool.
- A singleton must not keep a scoped `DbContext`.
- Count your database queries and reuse HTTP connections.

## Next steps

- [Interview · Tier 2, performance, resilience, identity and pipelines](#net-interview-tier2)
- [Ch 2 · Async, threads and memory](#net-async-memory)
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet)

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
