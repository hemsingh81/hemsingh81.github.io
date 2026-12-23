---
title: Async code when the crowd arrives
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Amit
role: Senior backend developer
read: net-async-memory
summary: Work at the same time, cancelled requests, too many tasks, slow threads after a release and an error that nobody can catch.
---

## Intro

Hi, I am Amit, a senior backend developer. Async code looks easy until many users come at the same time. I will give you five small stories from real services, and I want to hear what you would change and why.

## Q1 · A school portal loads marks, attendance and fees one after the other, 200 milliseconds each. A colleague says: start all three together and wait with Task.WhenAll. What do you check before you agree?

seconds: 90

### Points

- Good idea if no call needs the result of another
- The wait goes from about 600 to about 200 milliseconds
- One DbContext cannot run two queries at the same time
- Each request now takes three connections at once
- Decides what the page shows if one call fails

### Good answer

I like the idea, but I check three things first.

Do the calls need each other? If fees need nothing from marks, they can run together. The user then waits for the slowest one, about 200 milliseconds, and not for the sum, 600.

Next, what is behind the calls? If they are three HTTP calls, fine. If all three use the same EF Core DbContext, it fails, because one context allows only one operation at a time. I would need one context per query, from a context factory.

Then the load. Each request now holds three database connections at the same moment. With a hundred parallel users that can be three hundred, and the connection pool may be too small. Sometimes one better query is the nicer answer.

And I decide about errors. If fees fail, can we still show the marks? WhenAll gives me an error for the whole group, so I handle the optional part separately.

### Many people say

"Yes, WhenAll is always faster." It is faster for one user on a quiet day. The answer forgets the shared DbContext, which throws an error, and the extra connections, which can make everybody slower at nine in the morning.

### Follow-up

Two of the three calls fail. What do you see in the log after awaiting WhenAll?

### Follow-up answer

Normally only one error, because await throws just the first exception. The second one is still stored in the tasks, but nobody looks at it. So I keep the three tasks in variables and log each failed one, or I handle errors inside each call.

## Q2 · A manager opens a big report and closes the browser after two seconds. In the database, the query runs forty seconds more. What is missing in our code, and which work would you never stop this way?

seconds: 120

### Points

- The endpoint takes a cancellation token from the request
- The token must be passed to every call below
- Cancelled requests are not logged as real errors
- Reads can stop at any time without harm
- Work with money or an outside effect must finish cleanly

### Good answer

The cancellation token is missing somewhere. ASP.NET Core gives each request a token, and it is signalled when the client goes away. My endpoint takes it as a parameter and passes it to every call: the service, EF Core, the HTTP client. If one method in the middle forgets it, everything below that method runs to the end. A code analyser can warn about this.

When it works, a cancelled call throws an operation cancelled exception. I don't log it as an error, or the dashboard turns red because people close tabs.

Now the second part. A report only reads, so I can stop at any point. But think of a payment. If the bank has already taken the money and then I stop before I save the result, we have a real problem. So I use the token until the point of no return. After that, I save the result without the request token, but with its own time limit.

### Many people say

"We pass the token everywhere, that is best practice." For reads it is. But a payment that stops between the bank call and our own save leaves money without a record. The strong answer names the point after which we must finish.

### Follow-up

Users now press refresh again and again on this report. Does the token help with the load?

### Follow-up answer

Yes, each refresh closes the old request, so the old query stops and does not run next to the new one. But every refresh still starts from zero. If the report is popular, I would make it once in the background, store it, and let people read the stored copy.

## Q3 · We must send fifty thousand invitations through a mail provider. A developer starts one task per invitation and waits for all of them. With one hundred it worked well. What happens with fifty thousand, and what do you write?

seconds: 120

### Points

- All calls start almost at once, nothing limits them
- The provider refuses calls, or our connections and memory run out
- Limits the parallel calls, for example to twenty
- Takes the limit from the provider's rules, not from CPU count
- Saves each success, so a restart does not send twice

### Good answer

Starting a task means that the work begins now. So we start fifty thousand calls almost in the same moment. WhenAll only waits, it does not limit anything.

The provider will answer "too many requests", or many calls wait so long for a connection that they time out. All mail texts are in memory too. The worst part: some mails were sent and some not, and we don't know which.

I write it with a limit. Parallel dot ForEachAsync has a maximum number of parallel calls, say twenty. A CPU count is the wrong guide here, because the server only waits. The right number comes from the provider's rules and from a test.

And I save progress. Each invitation is a row with a state. After a mail is accepted, I mark it as sent. If the process stops after thirty thousand, the next start continues with the rest. A few mails can still go out twice, if we stop exactly between sending and marking. For an invitation, I accept that.

### Many people say

"I split the list into groups of one hundred and wait for each group." That is much better than no limit. But each group waits for its slowest mail, so most places are empty most of the time, and after a crash we still don't know who got a mail.

### Follow-up

The provider allows fifty mails per second. Is a limit of fifty parallel calls the same thing?

### Follow-up answer

No. If one call takes a tenth of a second, fifty parallel calls make five hundred mails per second. A parallel limit counts calls that are open now. The provider counts calls per time. So I add a rate limiter, and I also respect the waiting time that comes with a 429 answer.

## Q4 · After every release, our bank API almost stops for two minutes, then it is fine. The CPU is low. A colleague wants to set the minimum number of threads to five hundred. Do you approve?

seconds: 150

### Points

- Low CPU and slow answers point to blocked threads
- A new process starts with few threads and adds them slowly
- More minimum threads can help tonight, but hide the cause
- Looks for blocking calls with thread stacks or counters
- Repairs the blocking code, then removes the setting
- Starts traffic slowly after a release

### Good answer

As first aid for tonight, maybe. As the solution, no.

Here is what I think happens. A new process starts with about as many pool threads as it has processors. If our code blocks threads, for example with dot Result, we need far more. The pool adds new ones slowly, often only a few per second. After two minutes there are enough, and everything looks healthy again. The low CPU fits this picture: the threads don't work, they wait.

With a minimum of five hundred, the pool may create the threads faster, so the two minutes can disappear. But the blocking stays. Each thread needs memory, and with double traffic the problem returns.

A cold cache after the start can look similar, so I prove it first. I watch the thread count and the queue of the pool, and I look at the stacks during these two minutes. If many threads wait in the same method, I make this path async.

Until then, I send only a little traffic to a new instance at first. When the repair is live, the setting goes away.

### Many people say

"The server is too small, give it more CPU." The CPU is low, so the server is not busy. More cores also mean more starting threads, so it may look better by accident. Then the team believes the wrong reason.

### Follow-up

The blocking call is in a library that we can't change. What now?

### Follow-up answer

Then I put a fence around it. Only a fixed number of calls, for example thirty, may use this library at once, and the others wait asynchronously or get a quick "busy" answer. A higher minimum of threads is then an honest choice, written down with the reason. The rest of the API stays quick.

## Q5 · Once a week, our whole train ticket service stops. The last log line is an error from a method marked async void. The method that calls it has a try and catch. Why did the catch not help?

seconds: 120

### Points

- An async void method gives the caller no task to await
- The caller has left the try block before the error comes
- The error reaches the thread pool and ends the process
- An async lambda can be async void without showing it
- Returns Task instead, and awaits it

### Good answer

Because the caller was already gone.

An async method runs until its first real wait and then returns to the caller. With async Task, the caller gets a task, and the error travels inside this task. When I await it, my catch works. With async void there is no task. The caller continues, leaves the try block, and some milliseconds later the error happens. Nobody can receive it. It lands on the thread pool as an unhandled exception, and that ends the process.

The repair is to return Task and to await it.

But I also search for the hidden form. If I give an async lambda to something that expects a normal action, like the ForEach method of a list or a timer callback, the compiler makes an async void method. The words "async void" are nowhere in the code. So I check these places in the review, and for timers I use a loop with PeriodicTimer.

Async void is for event handlers in desktop apps, and there I catch everything inside.

### Many people say

"The catch block catches the wrong exception type." It sounds logical, but even a catch for all exceptions stays silent here. The error comes after the caller has left. The type is not the problem, the missing task is.

### Follow-up

A developer changes void to Task, but does not await it. The service does not stop anymore. Is it repaired?

### Follow-up answer

No, now the error disappears quietly. The task holds it, nobody asks, and the work is simply not done. In some way this is worse, because no alarm rings. Either I await the task, or the work goes to a background worker that catches, logs and tries again.

## Tips

- For every parallel idea, name the limit: connections, calls per second or memory.
- Say what the thread does while the code waits. It shows that you understand async and not only the words.
- When you accept a quick setting as first aid, also say when you remove it.
