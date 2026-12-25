---
title: Do we really need Redis?
topic: Performance
level: Senior
minutes: 25
interviewer: Suresh
role: Operations engineer
read: why-redis, why-cosmos
summary: Redis, server memory, Cosmos DB or Service Bus. When a cache isn't needed, and what the database feels when it is gone.
---

## Intro

Hello, I am Suresh, from operations. I like Redis, but at night I am the person who gets the call. So for each idea, I want to know two things: do we need it, and what happens when it is empty?

## Q1 · The website of a small town runs on two servers. The list of events changes once a day, and the page is a bit slow. A developer wants to add Redis. Do you need it?

seconds: 90

### Points

- Two servers can keep the list in their own memory
- The same page for everybody can also come from a content network
- Redis would be one more service to pay and watch
- Looks at the slow query first
- Redis makes sense with many servers or shared sessions

### Good answer

I don't think so. Redis is good when many servers need the same answer. Here we have two.

First I look at why the page is slow. A list of events should come from the database in some milliseconds. Maybe an index is missing, or the page asks the database fifty times. That is the real repair.

If I still want a cache, each server can keep the list in its own memory for five minutes. This is free, it needs no network, and it is a few lines of code. The worst case: for five minutes, one server shows a new event and the other one doesn't. For a town festival, nobody is harmed.

There is an even simpler way. The page is the same for everybody, so a content network in front can keep it.

Redis would work too. But then you in operations get one more service with an alert at night. For a list that changes once a day, I wouldn't do that to you.

### Many people say

"Redis is fast, so we use it." It is fast, but the memory of the server itself is faster, because no network is in between. The question isn't how fast Redis is. It is who else needs the same copy.

### Follow-up

The town becomes a whole region. Now there are thirty servers, and citizens sign in to see their own applications. Do you still say no?

### Follow-up answer

Now I say yes. A citizen's next request can land on any of the thirty servers, so the session needs a place that all can reach. That is a classic job for Redis. The event list can then live there too, with a short copy in each server. If Redis is away, people must sign in again, but the public pages must still work.

## Q2 · In our online pharmacy, customers often fill a basket for days. A developer wants to keep the baskets only in Redis, because it is the fastest place. You prefer Cosmos DB. Convince the developer.

seconds: 120

### Points

- Redis says yes first and copies later, so data can be lost
- When memory is full, Redis may throw keys away
- A basket filled for days must not disappear
- Some milliseconds more are not visible to a customer
- Redis is fine for data that we can build again

### Good answer

I ask the developer one question. "Redis is empty in one minute. What have we lost?" For a product picture, the answer is "nothing, we load it again". For the basket, there is no other place. It is gone.

It can happen in two ways. Redis answers from memory and copies the data a moment later. If the server fails in this moment, the last changes are lost. And when the memory is full, Redis removes keys, depending on the setting. Then a basket disappears without an error.

Cosmos DB writes to disk, on several machines, before it says yes. A read takes a few milliseconds. No customer can feel the difference to Redis, because the way over the internet takes much longer.

So I'd keep the basket in Cosmos DB, with the customer number as key. After ninety days, it can delete itself.

We pay for each read and write there. If one basket page is opened very often, I can still put a short copy into Redis. But the truth has one home.

### Many people say

"Redis can save to disk, so it is safe." It can, and this makes the damage smaller. But with a log, about the last second can be lost, and with snapshots even hours. And it changes nothing when memory is full. It is a safety belt, not a database.

### Follow-up

It isn't the basket. It is the list "you looked at these products", with the last ten items. Same decision?

### Follow-up answer

No, here I agree with the developer. If this list is lost, the customer sees an empty box and fills it again with the next clicks. It changes with each click, and Redis has a list type that keeps the last ten. I'd give it an end time, for example thirty days. Data that nobody misses can live in a forgetful place.

## Q3 · A weather page is kept in Redis for ten minutes. Each time it expires, the database jumps from twenty to three thousand queries, for two seconds. A colleague wants to keep the page for twenty minutes. Does this repair it?

seconds: 120

### Points

- The jump comes half as often, but it is just as high
- All requests miss at the same moment and ask the database
- Only one request should load the page, the others wait
- Or shows the old page while a new one is loaded
- HybridCache in .NET does the first part for us

### Good answer

No. We have the same accident every twenty minutes and not every ten.

Here is what happens. At one moment, the page expires. In the next two seconds, thousands of visitors ask for it. Each request looks into Redis, finds nothing, and goes to the database. All of them build the same page.

So the question is not how long we keep it. The question is who loads it again. It should be one request, and the others wait for its answer. In .NET, HybridCache does this for each server, almost without extra code.

Better still for weather: nobody has to wait at all. We keep the old page a bit longer, show it, and one request gets the new one in the background. A forecast that is ten seconds too old hurts nobody.

If many pages expire at the same time, I also add a small random time to each one.

A longer time makes the jumps rare, and rare jumps are harder to find. I don't want that.

### Many people say

"Then it never expires." Now the jump is gone, and the page is wrong when nobody updates it. This can work if a job writes a new page every ten minutes. But then we need this job, and an alert when it stops.

### Follow-up

You use HybridCache, and it works. We have forty servers, so the database still gets forty queries at the same moment. Do you build a common lock in Redis, so that it is only one?

### Follow-up answer

For this page, no. Forty small queries are nothing for the database, and a lock is one more thing that can hang. If the query is very heavy, say ten seconds, I'd do it. Then one server takes the lock and loads, and the others show the old page. The lock needs an end time longer than the query, or a second server starts too.

## Q4 · Tomorrow at midday, we switch Redis off on purpose, as a test. Today, nineteen of twenty product reads are answered by it, and we have two thousand reads a second. What will the database feel, and what must be ready before we do it?

seconds: 150

### Points

- The database goes from one hundred to two thousand reads
- That is twenty times more, not five percent more
- Limits the parallel reads, so the database survives
- The app stops asking Redis quickly and doesn't wait
- A small copy in each server carries the top products

### Good answer

Today one of twenty reads goes to the database, so one hundred a second. Without Redis, it gets all two thousand. That is twenty times more, from one second to the next. If the team thinks "the cache takes a little load away", this number wakes them up.

Before we press the button, I want three things.

First, a quick decision in the app. If Redis doesn't answer in a short time, we stop asking it for some seconds. Or each request waits first, and then goes to the database anyway.

Second, a limit. Say the database can take five hundred product reads. Then the app allows this number and shows a simple page to the others. Paying must still work, so orders don't share this limit.

Third, a small copy in the memory of each server, for some seconds. The hundred top products are maybe half of all reads.

And I'd start the test with one server, not with all. If it hurts, we know enough and can stop.

### Many people say

"We buy the version with high availability, then it can't happen." This is a good thing to have, and it covers many failures. But a wrong network rule or an emptied cache still happens. The test shows if our shop is slower or dead.

### Follow-up

Redis also holds the sign-in sessions of our customers. What do they see during the test, and would you change something before?

### Follow-up answer

They are all signed out, in the middle of their shopping. That is worse than a slow product page. I'd separate the two: one cache for products, one Redis only for sessions, with enough memory and a copy in another zone. If signing in again is really not acceptable, sessions need a store that keeps data on disk.

## Q5 · "We already have Redis, so we don't need Service Bus," says a developer. The jobs for sending invoices are now a list in Redis. It has worked for months. What do you tell them?

seconds: 120

### Points

- A worker that takes a job and crashes loses it
- When memory is full, the whole list can be removed
- No retries, no place for broken jobs, no alert
- Chooses Service Bus for work that must not get lost
- Redis is fine when a lost job does no harm

### Good answer

I say, "It works on good days. Let me show you two bad ones."

First day: a worker takes an invoice job from the list and crashes one second later. The job isn't in the list any more, and it isn't done. Nobody knows it. In Service Bus, the job is only locked. After a short time, it comes back.

The second one surprises many people. Redis was set up as a cache. If the memory is full, the setting may allow it to throw away any key. The whole list is one key. One evening, many product pages come in, and the list with all invoices can disappear. No error, no log of ours.

I can build around it. Redis has streams, and there are tricks with a second list. But then we write our own small Service Bus: retries, a place for broken jobs, an alert.

So invoices go to Service Bus. A job that may get lost can stay in Redis. The developer has saved one service, and the price could be a customer without an invoice.

### Many people say

"Redis isn't made for queues." Many systems use it for this, and it can be fine. A good answer says for which work. Ask, "What does one lost job cost?" With invoices, the answer is money, and after this nobody argues.

### Follow-up

Another job: after a price change, each open screen should refresh. If a screen misses it, the user sees the new price at the next click. Redis or Service Bus?

### Follow-up answer

Here Redis is good. Its publish function sends the message to everybody who listens at this moment and then forgets it. It is quick and simple. If one screen is asleep, nothing bad happens, because the checkout reads the price from the database anyway. I'd not pay for storage and retries for a message that is worthless after some seconds.

## Tips

- Test each idea with one question: Redis is empty in a minute, what have we lost?
- Turn the hit rate around. Nineteen of twenty means twenty times more load without it.
- "We already have it" is a fair point. Say for which data it is enough.
