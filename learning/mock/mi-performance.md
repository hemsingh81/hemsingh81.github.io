---
title: Why is it slow? Finding the real reason
topic: Performance
level: Senior
minutes: 25
interviewer: Suresh
role: SRE
read: perf-m07, sre-pillars, perf-m09, sd-numbers
summary: Percentiles, latency budgets, waiting instead of working, and a problem that comes every day at eleven.
---

## Intro

Good morning, I am Suresh, I am on call for our order systems. I have seen many people change code before they know what is slow. So today I am more interested in how you search than in what you know by heart.

## Q1 · Our dashboard says the average response is 200 milliseconds, but customers say we are slow. Who is right?

seconds: 90

### Points

- Says both can be right, because an average hides the slow requests
- Explains p95 or p99 in simple words
- Says one user makes many requests, so many users meet a slow one
- Wants to measure at the user, not only at the server
- Splits the numbers by page, region or customer

### Good answer

Both can be right. An average hides the slow requests. If 95 requests take 100 milliseconds and five take about two seconds, the average is near 200. The dashboard looks fine, but five in a hundred people wait two seconds.

So I look at percentiles. p95 means that 95 percent of requests are faster than this number. p99 shows the slowest one percent. And one percent is not small. If a customer makes 50 requests in one visit, the chance to meet at least one of those slow requests is around 40 percent.

I also ask where we measure. The server may say 200 milliseconds, but the customer also waits for the network, the browser and maybe a queue in front of the server. So I want numbers from real browsers too.

Then I split the numbers: by page, by region, by customer. For example, maybe only customers with very long order histories are slow. In one total number you never see that.

### Many people say
"The users are probably right, maybe their internet is slow." The first half is good. But the second half moves the problem away from us before anybody has looked. If it was the network, people with a bad connection would complain, and others not. This can be checked, so it shouldn't be guessed.

### Follow-up

We have ten servers, each with its own p99. Can I take the average of them?

### Follow-up answer

No, that gives a wrong number. A server with few requests would count as much as a busy one. I need the raw data or histograms, that is, counts per time range from every server. I add the counts together, and then calculate the p99 from the total. Most monitoring tools can do this.

## Q2 · This page must answer in 500 milliseconds, and it needs five services. How do you plan the time?

seconds: 120

### Points

- Starts from the user goal and says which percentile it means
- Gives each step a part of the time and keeps a reserve
- Calls services in parallel when they don't need each other
- Says the slowest of the parallel calls decides the total
- Sets timeouts that fit inside the budget
- Decides what the page shows when one part is missing

### Good answer

I make a latency budget. That means every step gets a part of the 500 milliseconds. First I ask: 500 for whom? Let's say for 95 percent of requests.

I take away about 100 for the network and our own code, and I keep 100 as a reserve. So 300 is left for the services. If I call five services one after the other, each has only 60. So I ask which calls depend on each other. Maybe the customer comes first, with 100, and then the other four run in parallel, with 200 together.

In parallel, the slowest one decides. If each of four calls is slow in one percent of cases, about four percent of the pages are slow. So each service must be better than the page.

Then I set timeouts that fit, for example 200 milliseconds, not the default of many seconds. And I decide what may be missing. If recommendations are late, we show the page without them. If the price is late, we can't.

### Many people say
"Five services and 500 milliseconds, so each one gets 100." The calculation is easy and looks fair. But it leaves nothing for the network and our own code. It also treats all services the same, although one may only read a cache and another one calculates a price. A budget should follow the real work.

### Follow-up

One team says they can never do it in 200 milliseconds. What do you do?

### Follow-up answer

I look at a trace with them, to see where their time goes. If it is really not possible, I change the design. Maybe we can cache the answer, prepare it earlier, or load this part after the page is visible. Or another step gets less time. The total for the user stays the same.

## Q3 · Requests are slow, but the CPU is only at twenty percent. Where do you look?

seconds: 120

### Points

- Says the requests are probably waiting, not working
- Looks for waiting at the database, locks and other services
- Checks connection pools and thread pools for a queue
- Uses a trace or thread dump to see where requests wait
- Knows a container can hit its CPU limit for short moments

### Good answer

Low CPU and slow requests usually mean that requests are waiting, not working. So a CPU profile will not show much. I ask: what are they waiting for?

I start with a trace of one slow request. It shows if the time is in the database, in another service, or in a gap in our own code. The gap is interesting. Often it is a pool that is empty. All database connections are in use, and new requests stand in a queue. Or in .NET the thread pool has no free thread, because someone calls async code and blocks on the result.

I check the numbers for these pools, and I take a thread dump, which shows what every thread is doing. If a hundred threads wait on the same lock, I have my answer.

One trap is containers. An average of twenty percent over a minute can hide short moments where the container hits its CPU limit and is stopped. So I also look at the throttling number.

### Many people say
"The CPU is low, so the server is fine, and the problem must be the network." The network is possible, but it is only one of many places to wait. The server can still be the problem with a quiet CPU. A request that stands in a queue uses no CPU at all.

### Follow-up

The connection pool is empty. Do you just make it bigger?

### Follow-up answer

Not first. I ask why connections are held so long. Often it is a slow query, or a transaction that stays open while we call another service. Then a bigger pool only moves the queue into the database and can make everything slower. I repair the holding time, and change the size only after a measurement.

## Q4 · Every day at eleven in the morning our order service is slow for twenty minutes. Then it is fine again. How do you find it?

seconds: 150

### Points

- Says a fixed time suggests a scheduled job or a daily habit
- Compares the slow window with the hour before
- Lists what runs at eleven, also in other teams
- Checks database waits and top queries in this window
- Proves the reason by moving or stopping one thing
- Adds an alert or a rule, so it does not return

### Good answer

The fixed time helps me. Something starts at eleven: a job, a report, a backup, or many users who do the same thing.

First I compare. I put ten o'clock and eleven o'clock side by side: traffic, slow requests, database, other services. Then I ask every team that shares the database what they run at eleven.

I also look at the database for these twenty minutes: the top queries and what they wait for.

In one project, it was a finance report. It read the full order table, filled the memory of the database, and pushed out the data we needed. Our queries then had to read from disk.

But I want proof. So we moved the report to two o'clock for one day. The slow time moved too. Then we ran it on a read replica, a second copy for reading. The p95 at eleven fell from four seconds to 300 milliseconds. And we added a rule: no big report on the main database.

### Many people say
"At eleven we have many users, so I would scale out at that time." It could be true, and it is easy to check with the traffic numbers. But if the shared database is the narrow place, more application servers open more connections to it. Then the twenty minutes can become worse.

### Follow-up

And if you find nothing that starts at eleven?

### Follow-up answer

Then I look at things that are full or expire at that time: a cache where all entries end together, a token, or a limit from an outside partner. I also collect more detail in the next window: traces, thread dumps, database waits. I know when it comes, so I can be ready.

## Q5 · A server is ninety percent busy. We expect ten percent more traffic. The team says it still fits. Do you agree?

seconds: 120

### Points

- Says no, ten percent more brings it to about 99 percent
- Says waiting time grows very fast near full use
- Explains why: requests don't arrive evenly, so a queue builds
- Gives a number, for example ten times against a hundred times
- Keeps free room, for example a target around 60 to 70 percent

### Good answer

No, I don't agree. Ten percent more on ninety is 99 percent. On paper it still fits. But the waiting time will explode.

The reason is that requests don't arrive evenly. Sometimes three come together, and then nothing for a moment. When the server has free time, it can empty the small queue. When it is almost full, it never catches up, so the queue gets longer and longer.

There is a simple formula for one server with random arrivals. The response time is the working time divided by the free part. Take ten milliseconds of work. At fifty percent it takes 20 milliseconds. At ninety percent, 100. At 99 percent, about one full second. So ten percent more traffic makes it ten times slower.

Real systems have many cores, so the exact numbers are better, but the shape is the same. I plan for sixty to seventy percent at the normal peak. Then a failed server or a busy hour doesn't hurt us.

### Many people say
"Ninety plus ten is ninety-nine or a hundred, so it is close, but it works." The addition is fine for a bucket of water. Requests are not like water, because they come in groups. Also, ninety percent is an average, so there are already seconds today when the server is completely full.

### Follow-up

Finance says a server at sixty percent is wasted money. What do you answer?

### Follow-up answer

I show the curve: what the customer waits at sixty, eighty and ninety percent. The free room is what pays for a busy hour or a failed server. But I also look for savings. Autoscaling can remove servers at night, and jobs that nobody waits for can run on machines at ninety percent.

## Tips

- Say "I would measure" and then say exactly what you measure and with which tool.
- Always ask if the time is spent working or waiting. This one question impresses interviewers.
- End a story with a before number and an after number.
