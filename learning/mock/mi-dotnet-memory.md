---
title: Who is holding all this memory?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Amit
role: Senior backend developer
read: net-async-memory, net-hosting-aot
summary: High memory that is no leak, a slow export, an error with free memory, reading a dump and connections that vanish on a quiet day.
---

## Intro

Hi, Amit here. In .NET, the garbage collector does the cleaning, so many people never think about memory until something stops. I will show you five situations. Please tell me first what you believe, and then how you would check it.

## Q1 · After the lunch rush, our food API keeps using one and a half gigabytes, although almost nobody orders in the afternoon. A colleague calls it a memory leak. Do you agree?

seconds: 90

### Points

- Not yet: high memory alone is no leak
- The collector works when it needs space, not when we are quiet
- .NET may keep free memory for the next rush
- A leak means that the floor rises after each full collection
- Compares the low points over several days

### Good answer

Not yet. High is not the problem. Always higher would be.

The garbage collector starts mainly when new objects need space. In the quiet afternoon almost nothing is created, so there is little reason to clean. Dead objects from lunch can still lie there. And after a cleaning, .NET may keep some of the free memory, because the next rush will come. From outside, all this looks like "used".

A leak looks different. After each full collection, something more is left than before. So I don't look at the high points, I look at the low ones. If the heap after a full collection is 300 megabytes on Monday, 400 on Tuesday and 500 on Wednesday, then something holds our objects.

So I take the runtime metrics for a few days and draw this one line. If it is flat, I tell my colleague that the app is healthy.

If we pay for memory and need it back for others, there are settings that make .NET more careful. The price is some CPU time.

### Many people say

"Call GC dot Collect after lunch, then the memory goes down." It may make the graph nicer. But it stops the app for a moment and solves nothing if objects are really held. As a one-time experiment on a test system, it's fine.

### Follow-up

The low points do rise, but only on days with a new release of the price list. What do you suspect?

### Follow-up answer

Then I suspect that the old price list stays in memory next to the new one. Maybe a cache uses the version as part of the key and never removes the old version, or some object still points to the first list. So I load two lists on a test system and look at who holds the old one.

## Q2 · A city office exports two hundred thousand addresses as one text file. The code adds each line to a string in a loop. It takes many minutes, and the garbage collector is very busy. Why, and what do you write instead?

seconds: 120

### Points

- A string never changes, each plus makes a new one
- Every step copies all text so far again
- Double the lines means about four times the work
- StringBuilder avoids most of the copying
- Best: write each line directly to the output

### Good answer

A string in .NET can't be changed. When I add a line, .NET makes a new string, copies the whole old text and puts the new line at the end. The old string is garbage.

At line one hundred thousand, we copy some megabytes for one address. So the work grows much faster than the file: double the lines, about four times the copying. These strings are also large objects, and those are cleaned only in the expensive full collections.

The well-known repair is StringBuilder. It adds the text to a buffer, and the minutes become a second.

But I go one step further. Why do we need the whole file in memory at all? I read the addresses from the database one after the other and write each line directly to the response or to the file. Now the memory stays small, for any number of lines.

The price: if an error comes in the middle, half of the file is already sent. So for important files I write to storage first and then give a link.

### Many people say

"Always use StringBuilder instead of plus." For three parts of a name, plus is fine and easier to read. The problem is the loop. And in this export, StringBuilder still holds the whole file in memory, so ten exports together can hurt again.

### Follow-up

You now write line by line, but the memory still goes up with the size of the export. Where do you look?

### Follow-up answer

At the reading side. If EF Core loads everything with ToList first, all rows are in memory before I write the first line. I read as a stream, with AsAsyncEnumerable and without tracking. I also check that no part between us and the client collects the whole answer, for example a logging middleware.

## Q3 · Our image service runs in a container with one gigabyte. It throws OutOfMemoryException, but the container never uses more than about eight hundred megabytes. The team wants to double the memory. What do you think?

seconds: 150

### Points

- .NET reads the memory limit of the container
- By default, the managed heap may use about 75 percent
- So .NET stops itself before the container is full
- The rest is for threads, native libraries and the runtime
- First looks at what fills the heap
- Doubling helps only if the real need is known

### Good answer

The number is a good hint. .NET sees the limit of the container, and by default the managed heap may take about three quarters of it. So with one gigabyte, our objects can use around 750 megabytes. The rest is needed for other things: the threads, native libraries, the runtime itself. When the heap is at its limit and the collector can't free enough, .NET throws the exception. The container still looks as if it had space. If Kubernetes kills a container, it's different: then there is no exception in the log.

Before I double anything, I ask what fills 750 megabytes. For images, I guess that we load whole files into arrays, and five large pictures at the same time are enough. Then I limit the parallel work, and I read as a stream where the library allows it.

If the memory is really needed, more is fine. I can also raise the percentage. But image libraries often use native memory, and that lives in the rest. If I take this space away, the container gets killed.

### Many people say

"The metric is wrong, there is no more free memory." The metric is right. There are two limits, one inside the other, and the smaller one was reached. People who don't know this double the memory and are surprised by the next error at 1.5 gigabytes.

### Follow-up

Somebody sets the limit to 90 percent with the environment variable GCHeapHardLimitPercent, and it behaves strangely. What could be wrong?

### Follow-up answer

These environment variables are read as hexadecimal numbers. So 90 in the variable means 144 in our normal counting, and that is not a useful percentage. For ninety, I must write 5A. In the runtime config file, the same setting is a normal number. I always print the real limit at the start of the app.

## Q4 · You open a memory dump of a hospital's appointment service. At the top of the list: two million strings, more than one gigabyte. A junior says: the strings are the leak. How do you go on?

seconds: 120

### Points

- Strings are at the top of almost every dump
- The question is who holds them
- Follows the path from one string up to its root
- Looks for our own types with a strange count
- A dump contains patient data, so access must be strict

### Good answer

The junior has seen the biggest number, and that's a good start. But strings are near the top in almost every .NET dump, because names and keys are all strings. They are the content of the bag. I want to know who carries it.

So I do two things. I go down the list to our own types. If I see 400,000 "appointment view" objects, but the hospital has 3,000 appointments per day, I have a better question.

Then I take some of these objects and ask the tool for the path to the root: who points to it, and who points to that? In dotnet-dump the command is gcroot. Often after a few steps I see something like a static dictionary. That is the holder.

And one thing before all this. The dump contains everything that was in memory: patient names, tokens, maybe passwords. So I don't send it by email and don't copy it to a laptop. It stays in a protected place, few people may open it, and we delete it after the analysis.

### Many people say

"Then we must make the strings smaller or share equal ones." That can save some memory, and in rare cases it's useful. But if a list only grows, smaller strings just move the crash from Friday to Sunday. First find the holder.

### Follow-up

The path ends at a timer, not at a cache. What does this tell you?

### Follow-up answer

The runtime keeps a list of all running timers, and a timer holds the object whose method it calls. If each session object starts its own timer and nobody stops it, all these objects stay alive with everything they point to. So I look for a missing dispose, or I use one timer for the whole service.

## Q5 · Our cinema app uses SQL Server, and one place in the code forgets to close its connection. On busy Saturdays all is fine. On a quiet Sunday, it ran out of connections. How can the quiet day be worse?

seconds: 150

### Points

- The lost connection is free only after a garbage collection
- Collections start because of memory, not because of connections
- Busy day: many objects, many collections, lost ones come back
- Quiet day: few collections, lost connections add up
- Using or await using gives it back at once
- Never trusts the collector with files, locks or connections

### Good answer

Because on busy days, the garbage collector hides the fault.

When we forget to close a connection, it doesn't go back to the pool. The object is dead, but nobody knows it yet. The pool of the SQL Server client can take the connection back only after the garbage collector has removed this object. Other database drivers may never take it back.

And when does the collector run? When memory is needed. On Saturday, thousands of requests create many objects, so it runs all the time and cleans our mistake as well. On Sunday there is little to do. It may not run for a long time, but every few minutes one more connection is lost. After some hours the pool is empty, with plenty of free memory.

The collector knows about memory. It doesn't know that connections are rare.

The repair is one word: using, or await using. It gives the connection back at the end of the block, also after an error. Then I search the whole code for the same mistake and turn on the analyser that warns about it.

### Many people say

"The garbage collector closes it for us, using is only good style." In the end it often does, but nobody knows when. For memory, late is fine. For a connection, a file or a lock, late means that another user waits for it.

### Follow-up

You can't release today, but tomorrow is Sunday again. What do you do for one day?

### Follow-up answer

I restart the instances one after the other, at fixed times, maybe every few hours, and I watch the number of open connections with an alert. It's not elegant, but it's honest and safe. I write down that it is first aid, and the real repair with using goes out on Monday.

## Tips

- Separate three things: managed heap, native memory and the limit of the container.
- Don't stop at "what is big". Ask "who holds it".
- When you change a memory setting, say what you take the memory away from.
