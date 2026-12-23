---
title: Under the hood of C# and .NET
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Amit
role: Senior developer
read: net-async-memory, sa-m09, net-aspnetcore, perf-m05
summary: What await really does, how the garbage collector works, service lifetimes, and how to find a memory leak in production.
---

## Intro

Hi, I am Amit, a senior developer in the backend team. We will not write code today. I want to hear how you explain what .NET does behind your code, and how you use that when something goes wrong.

## Q1 · When my code reaches the word await, for example on a database call, what really happens?

seconds: 90

### Points

- If the work is not finished, the method returns to its caller
- The thread is free to do other work
- No thread waits while the database works
- The rest of the method runs later, maybe on another thread
- If the task is already finished, the code simply continues

### Good answer

The compiler changes my async method into a small state machine. It can stop at an await and continue later from the same place.

When we reach await, .NET first asks, is this task already finished? If yes, the code simply continues, like a normal method.

If not, the method remembers where it is and returns to its caller. The thread is now free and can serve another request. This is the main point: while the database works, no thread sits and waits.

When the answer comes from the network, the rest of my method is put on the thread pool. In ASP.NET Core, it can continue on a different thread.

So async does not make one database call faster. It lets the same server handle more requests at the same time. For example, if a hundred requests each wait on the database, we don't need a hundred blocked threads.

### Many people say
"Await starts a new thread, and this thread runs the database call." Many people learn it like this. But during the call, no thread of ours is needed at all. The idea also leads to a second mistake: they put async on a heavy calculation and expect that it frees the thread. It doesn't.

### Follow-up

Should I use Task.Run inside a web API to make it faster?

### Follow-up answer

Normally no. Task.Run only moves the work to another thread from the same pool. The request does not finish earlier, and we pay for an extra switch. It is useful in a desktop app, to keep the screen free. In a web API, heavy long work belongs in a background worker with a queue.

## Q2 · Explain how the .NET garbage collector works, and tell me what makes it slow.

seconds: 120

### Points

- New objects start in generation zero
- Objects that survive move to generation one and then two
- Collecting generation zero is quick, a full collection costs more
- Very large objects go to a separate large object heap
- Many allocations and objects that live a bit too long cause cost
- Measures garbage collection time before changing the code

### Good answer

The garbage collector removes objects that nobody uses anymore. It works with one simple idea: most objects die young.

New objects start in generation zero. A collection there is quick, because most of them are already dead. The ones that survive move to generation one, and later to generation two. Generation two holds long-living objects, and a full collection there costs much more.

Large objects, from about 85,000 bytes, go directly to the large object heap.

So what makes it slow? First, creating a lot of objects in busy code, because collections come often. Second, objects that live a little too long and reach generation two, and then die. Third, many big arrays.

For example, reading a whole file into one byte array for each request is bad. I would read it as a stream, or rent a buffer from the array pool.

But I measure first. I look at the time spent in garbage collection with dotnet-counters. If it is two percent, I leave the code alone.

### Many people say
"There are three generations, and if the memory gets high, I call GC.Collect." The first half is right. But a forced collection often makes it worse. Objects that are still in use for a moment move to an older generation, and there they stay longer. The many new objects, the real reason, are still created.

### Follow-up

What is the difference between server and workstation garbage collection?

### Follow-up answer

Server mode uses several heaps and several threads, so it gives better throughput on machines with many cores. But it normally uses more memory. Workstation mode is smaller and fits a desktop app or a small container. If we run many small containers on one machine, I test both, because memory can matter more.

## Q3 · Explain singleton, scoped and transient to me, and then the mistake you see most often in code reviews.

seconds: 120

### Points

- Singleton is one object for the whole application
- Scoped is one object for each request
- Transient is a new object every time it is asked for
- The mistake is a singleton that holds a scoped service
- That can show one user's data to another user
- A singleton must also be safe for many threads

### Good answer

These are the lifetimes of services in dependency injection. A singleton is created one time and lives as long as the app. A scoped service lives for one web request. A transient service is new every time somebody asks for it.

The mistake I see most is a singleton that takes a scoped service in its constructor. The singleton lives forever, so it holds that scoped object forever too.

Think of a scoped service that knows the current user. The first request creates it for Geeta. A singleton keeps it. Now every later request sees Geeta as the user. This is a data leak.

In development, ASP.NET Core checks this and gives an error at the start. I like to turn this check on in tests too.

The repair is to make the outer service scoped as well, or pass the user as a method parameter.

And one more rule: many requests use a singleton at the same time, so its data must be safe for many threads.

### Many people say
"Singleton is one object, scoped is one per request, transient is always new. The mistake is too many singletons." The definitions are correct. But the number of singletons is no problem, and one without any state is even a good choice. The danger is in what a singleton holds, and this answer doesn't look there.

### Follow-up

How long does a transient service live if a singleton takes it in the constructor?

### Follow-up answer

As long as the singleton, so until the app stops. Transient only means that a new object is made when somebody asks for it. It does not mean a short life. The owner decides how long it lives. So a transient service with state inside a singleton is shared by all requests.

## Q4 · Our API uses more memory every hour, and every evening the container is killed and starts again. How do you find the reason?

seconds: 150

### Points

- Checks if the managed heap grows or only the process memory
- Takes two memory snapshots some hours apart and compares them
- Looks for the type that grows and who holds it
- Names usual reasons: static lists, caches without limit, event handlers
- Proves the repair with the same graph after the release

### Good answer

First I want to know which memory grows. With dotnet-counters or our metrics, I compare the size of the managed heap with the memory of the whole process. If the heap grows after every full collection, some of our objects are never released.

Then I take a heap snapshot with dotnet-gcdump in the morning, and another one some hours later. A snapshot can stop the app for a short time, so I take it from one instance only.

I compare the two. Which type has many more objects now? Then I look at who still holds these objects.

The usual reasons are simple. A static list or dictionary that only grows. A memory cache with no size limit and no expiry. An event handler that is added but never removed.

For example, a cache with the full search text as its key grows with every new search.

After the repair, I look at the same graph for some days. It must become flat.

### Many people say
"I give the container more memory and restart it every night." As a first help for this week, that is acceptable. But if something grows without end, double memory only means that the crash comes later, perhaps in the middle of the day. And after each restart, the interesting objects are gone.

### Follow-up

The managed heap is flat, but the process memory still grows. What does this tell you?

### Follow-up answer

Then the growth is outside the garbage collector's objects. I think of native libraries, for example image or PDF tools, and objects that we did not dispose. The number of threads can also grow, because each thread needs a stack. So I check missing using statements, native packages and the thread count.

## Q5 · A colleague calls dot Result on an async method. He says ASP.NET Core has no synchronization context, so it can't deadlock and it is safe. Do you accept this in a review?

seconds: 90

### Points

- Says no, it is still a problem
- Agrees that the old type of deadlock does not happen there
- The thread is blocked while it waits
- Under load the pool has no free threads, called starvation
- The repair is async all the way up

### Good answer

No, I ask him to change it. He is right about one half. The old deadlock, where the code waits for a context that is already blocked, does not normally happen in ASP.NET Core.

But the second half is wrong. Dot Result blocks the thread until the work is finished. With ten users, nobody sees it. With a thousand users, many threads are blocked, and each blocked thread waits for work that also needs a free thread to finish. The pool adds new threads only slowly. We call this thread pool starvation.

From outside it looks strange. The CPU is low, the database is fine, but every request takes many seconds, even a simple health check.

So the repair is to use await, and to make the caller async too, all the way up to the endpoint. If an old interface can't be async, I would first ask if we can change that interface.

### Many people say
"No, dot Result always makes a deadlock." The decision is right, but the reason is wrong here. The colleague has just explained why this deadlock doesn't happen, so he wins the discussion and keeps his code. A review needs the true reason: blocked threads under load.

### Follow-up

How would you prove in production that this is the problem?

### Follow-up answer

I look at the thread pool counters. If the number of threads and the queue length go up together while the CPU stays low, it is a strong sign. Then I take a dump or use dotnet-stack. If most threads wait in the same method on a Result or Wait call, we found it.

## Tips

- Answer first in one sentence, then explain how it works inside.
- Bring one real problem you repaired. A story about a leak is better than a definition.
- When somebody is half right, say which half. It shows deep knowledge and good manners.
