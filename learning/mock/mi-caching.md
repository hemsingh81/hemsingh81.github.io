---
title: Caching in real life
topic: System design
level: Senior
minutes: 25
interviewer: Kavita
role: Architect
read: sd-caching, arch-data-workflow-patterns, sa-m11, sc-s2-c2, why-redis, why-architecture
summary: Where to put a cache, how it goes wrong, and how you keep the data correct enough.
---

## Intro

Hi, I am Kavita, an architect here. Almost every system has a cache, and many of our problems came from one. So I will ask about real use, not about definitions, and please give me examples from your own work if you have them.

## Q1 · When would you add a cache, and when would you say no?

seconds: 90

### Points

- First measures what is slow, and tries to repair it
- A cache helps when the same data is read again and again
- The business must accept data that is a little old
- Says no when nearly every request needs different data
- Says no when an old value can do harm, like an account balance
- A cache is one more part that can fail

### Good answer

I start with a measurement. If a query is slow because an index is missing, I repair the query. A cache would only hide the problem.

I add a cache when three things are true. The same data is read many times, it changes rarely, and somebody from the business says that a small delay is fine. A product page is a good example. Thousands of people read it, the text changes once a week, and one minute of delay hurts nobody.

I say no when almost every request asks for something different, because then we rarely find it in the cache. I also say no when an old value does harm. An account balance before a payment must come from the real source.

And I remember the price. A cache is one more system to run and to watch. It can be down, and it can be wrong. So for a small internal tool with fifty users I would normally not add one.

### Many people say
"When the application is slow, I put Redis in front of the database." Often it really gets faster, so many teams do it. But nobody asked why it was slow. The bad query is still there, and it comes back with every empty key. Now support must also explain why two pages show different prices.

### Follow-up

The data changes every minute. Can a cache still help?

### Follow-up answer

Yes, if many people read it in that minute. With one thousand reads per second and a cache time of ten seconds, the database gets one read every ten seconds, not ten thousand. The question is not only how often it changes, but how many reads come between two changes.

## Q2 · We use cache-aside for product prices. Tell me what happens on a read and on a write, and why most teams delete the key on a write.

seconds: 150

### Points

- Read: look in the cache, then the database, then fill the cache
- Write: change the database first, then delete the cache key
- Two writers that update the cache can leave the older price there
- After a delete, the next reader loads the fresh value
- A small race is still possible, so every key has an end time

### Good answer

On a read, the application looks in the cache. If the price is there, we are done. If not, it reads the database, puts the price in the cache with an end time, and returns it.

On a write, it changes the database first and then deletes the cache key. The next reader loads the new price.

Why delete and not update? Think of two writers. The first sets the price to 100, the second to 120. The database ends with 120. But their two cache updates can arrive in the other order, so the cache says 100, and it stays wrong. With a delete, the order does not matter.

It is not perfect. A reader can miss the cache, read the old price, and then become slow. In this moment the writer changes the price and deletes the key. Now the reader puts the old price in the cache. So every key gets an end time, for example five minutes. That limits how long a mistake can live.

### Many people say
"On a write, I update the cache too, so it's always fresh." It sounds better, because the next reader finds the value at once. With one writer it even works, and so the tests pass. The mistake needs two writers in the same moment. It also fills the cache with values that nobody reads.

### Follow-up

The database write works, but the delete in the cache fails. What then?

### Follow-up answer

Then the old price stays until the end time. If five minutes is fine, I only log it. If not, I make the delete reliable: I save a "price changed" event in the same database transaction, and a worker deletes the key and tries again until it works. This is the outbox pattern.

## Q3 · A cache can be in the browser, in a CDN, in the memory of the server or in Redis. How do you choose?

seconds: 120

### Points

- Nearer to the user is faster, but harder to clear
- Browser and CDN for public files, with a version in the name
- Server memory for small, hot data that may differ for seconds
- Redis for data that all servers must share
- Private data never goes to a shared cache without the user in the key

### Good answer

My rule is: the nearer to the user, the faster it is, but the harder it is to clear.

The browser and the CDN are for public files, like pictures and scripts. I put a version in the file name.

The memory of the server is the fastest place on our side, because there is no network call. But each server has its own copy, and the copies can differ for some seconds. So I use it for small and hot data, like a list of countries or feature settings.

Redis is for data that all servers must share, like sessions or product details.

Often I use two levels: memory first, then Redis. In .NET, HybridCache does this for us.

The biggest danger is private data. If a page with my orders lands in the CDN under a public key, the next person sees my orders. So personal answers get "no-store" or "private", and in Redis the user or tenant id is always in the key.

### Many people say
"Redis, because it's fast and all servers can use it." This is a good choice for shared data. But every read from Redis is still a call over the network. A small list that is the same for everybody can stay in the server, and a picture doesn't need to reach our servers at all.

### Follow-up

You have ten servers with memory caches. How do you clear one value on all of them?

### Follow-up answer

I send a small message, for example with Redis pub/sub, and each server removes its copy. But a server can miss the message, so I also keep the life in memory short, maybe thirty seconds. The message makes it fast, and the short life makes it safe.

## Q4 · Redis was down for two minutes. The database fell over, and it stayed down even after Redis was back. What happened, and how do you get out?

seconds: 150

### Points

- Without the cache, all reads went to the database at once
- Redis came back empty, so the load did not go down
- Many requests rebuild the same key at the same time
- Now: lets in less traffic, so the database can breathe
- Warms the most important keys, then opens slowly
- Later: one rebuild per key, and a limit on database calls

### Good answer

The database was sized for the traffic with a cache. Suppose the cache answered ninety-five percent of the reads. When Redis died, the database suddenly got twenty times more reads. It became slow, users pressed refresh, and that added more.

Then Redis came back, but empty. So every request still missed. Thousands of requests tried to load the same popular product at the same time. The database was too slow to finish any of them, so the cache was never filled. The system could not repair itself.

To get out, I reduce the traffic. I let in maybe ten percent of the users, and the others see a friendly wait page. The database recovers, I load the most important keys, and then I open step by step.

Later I change three things. Only one request may rebuild a key, and the others wait or get the old value. Calls to the database get a hard limit, so it gets slow for some users, but it never falls.

### Many people say
"Redis needs a replica, then this can't happen again." A replica is sensible, and the problem becomes rarer. But a cache can also be empty because somebody cleared it, or because a release changed all the key names. Then the same story starts again. And Kavita also asked how to get out now.

### Follow-up

How does "give the old value while one request rebuilds" work?

### Follow-up answer

I store two times with each value: fresh until, and usable until. After the first time, one request takes a short lock and loads the new value. All others still get the old one at once. So the users never wait, and the database sees only one query.

## Q5 · Our cache hit ratio is ninety-five percent, and the team is very happy. Could it still be a bad cache?

seconds: 120

### Points

- Yes: the ratio alone does not say if users are faster
- The five percent of misses can be the slowest requests
- From 95 down to 90 percent doubles the load on the database
- Hits can return old or wrong data and still count as hits
- Looks also at slow requests, database load and age of the data

### Good answer

Yes, it could. Ninety-five percent sounds good, but it is only an average.

First, who are the five percent? Perhaps we cache small, cheap things that the database answers in one millisecond, and the heavy report of eight seconds always misses.

Second, it is dangerous to look only at hits. The database feels the misses. If we go from ninety-five to ninety percent, it looks like a small change on the dashboard. But the misses go from five to ten percent, so the database gets twice the load.

Third, a hit can be wrong. If the cache gives an old price, it still counts as a hit.

So I look at four things together: the slowest one percent of the requests, the load on the database, the miss ratio for each type of key, and how old the data is that we return. And I ask one simple question: if we remove this cache, what gets worse? For some caches the answer is "nothing", and then I delete them.

### Many people say
"No, everything above ninety percent is very good." Many people learned this as a rule. But one number mixes all the keys. A tiny setting that is read in every request can bring thousands of hits. Behind it, nobody sees that the product search almost always misses.

### Follow-up

And can a cache with only forty percent hits be a good one?

### Follow-up answer

Yes. If each miss costs three seconds or a paid call to an AI model, then forty percent hits saves a lot of time and money. I compare the cost of a miss with the cost of the cache. The ratio alone tells me neither of them.

## Tips

- For every cache you name, say how old the data may be and who accepted it.
- Talk about the empty cache. Many designs work only when the cache is already full.
- Say "delete the key after the database write" and give the reason. The reason is what the interviewer wants.
