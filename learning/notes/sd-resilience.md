---
title: Chapter 8 · Rate limiting and fault tolerance
track: System Design
date: 2026-12-01
summary: The five rate-limiting algorithms with code and Redis Lua scripts for distributed limits, then the fault-tolerance toolkit (timeouts and deadlines, retries with jitter and budgets, circuit breakers, bulkheads, load shedding, hedging and backpressure) on Azure.
---

The stock count is right, the payment partner is healthy, and nobody attacks. Eight minutes later, the app is down for the whole world, even for people who only want to watch a video. After this chapter, you can stop a crowd at the door. And you can keep one slow service from taking the others with it.

## Learning objectives

After reading this page, you'll be able to:

- Compare the five rate limiting algorithms.
- Limit requests across many servers and in several layers.
- Set timeouts and retries that don't make things worse.
- Use circuit breakers, bulkheads and load shedding.

## In short

Every system has a top speed.

- **Rate limiting** works at the front door. It decides who may use the system, and how fast.
- **Fault tolerance** works inside. It decides what happens when a dependency (another service you call) becomes slow or fails.
- The aim: one broken part must not break everything else.

If you get these wrong, a busy day becomes an outage (the system stops working) that you caused yourself:

- Retries (trying again) create much more load.
- Slow calls collect and wait.
- A problem in payments also breaks the home feed.

> **Related tracks:** [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## Words you need

| Word | Simple meaning |
|---|---|
| Rate limiter | A check that limits how many requests a caller can send |
| Dependency | Another service or system that your code calls |
| Latency | The time a call takes |
| p99 | 99 out of 100 calls are faster than this time |
| Timeout | The longest time you wait before you give up |
| Retry | Try the same call again |
| Backoff | Wait longer before each new try |
| Jitter | A random part added to the wait |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Circuit breaker | A switch that stops calls to a service that is failing |
| Bulkhead | A separate, limited set of resources for each job |
| Load shedding | Rejecting some work on purpose, so the rest can succeed |
| Burst | Many requests in a very short time |
| Thread / connection pool | A shared set of workers, or of open network links |

## The scaling crisis

Last time, the stock count was wrong. So tonight, everybody watches the stock count.

### 20 million users, a headphone Drop, and the outage PulseStream inflicted on itself

PulseStream has **20 million users** and is growing fast. Rajesh has planned Priya's second Drop (a timed limited sale). It is a limited headphone colour, **20,000 units**, at 9 p.m. India time.

Last time, the sneakers were oversold ([Chapter 7](#sd-consistency)). Now the stock count is strongly consistent (always correct). So nobody is worried about selling too many. They should have been worried about something else.

It is 20:55 in the war room (the room where the team watches a big event live).

- One wall shows the Drop page visitor count going past five million.
- Another wall shows one green line: PaySetu is healthy, 300 ms.

Rajesh is walking up and down. He has not touched his tea. "Twenty thousand pairs," he says. "Gone in ninety seconds. Watch."

Suresh is not watching that counter. He is watching the sign-up graph, and its shape worries him.

At that time, the checkout path (the steps to pay) looked like this:

- The **mobile app** calls the API with a 10-second timeout. It **retries 3 times** on any error or timeout.
- **API Management** (the gateway, a front door for APIs) sits in front of the API. It **retries twice** on a 5xx (server error).
- The **Checkout service** calls the payment provider, **PaySetu** (a made-up provider). PaySetu's SDK (code library) **retries 3 times** by default, with no delay.
- The Checkout service and the **Feed service** run in the same container app. They share **one HTTP connection pool** and **one thread pool**.

**20:59.** 6.2 million people are on the Drop page. Suresh, the SRE lead (he keeps the site running), sees something strange. **71% of requests to `/drops/checkout` come from 400,000 accounts created in the last 48 hours**. These are bots (programs, not people).

**21:00:00.** The Drop opens. 180,000 checkout requests per second arrive at the API. That is about **six times** the load test.

**21:00:20.** PaySetu is very busy. It has evening traffic from every shop, plus PulseStream's sudden rise. It becomes slow. Its p99 latency goes from 300 ms to **8 seconds**.

**21:00:35.** Each slow PaySetu call holds a connection and a thread for 8 seconds. The shared pool becomes empty. **The feed starts to time out too**, even though the feed has nothing to do with payments.

**21:00:45.** The retries start, at every layer at the same time. One tap by a user becomes up to **(1 + 3) × (1 + 2) × (1 + 3) = 48 calls** to PaySetu. The retries have no delay, no jitter and no budget. The load on the failing service grows many times.

**21:01:30.** PaySetu starts to return 503 (service unavailable) to PulseStream. It is now limiting PulseStream as an abusive client. Only 4% of checkouts succeed.

**21:03.** The home feed, search and profile pages are down for **everyone** in the world. They share the empty pool with checkout.

> "Nobody attacked us with a DDoS (flood of traffic)," Suresh says in the review. "We flooded ourselves. Then we flooded PaySetu. Then PaySetu protected itself from us."
>
> Amit, who leads Core Platform, adds: "And the feed went down because it shared resources with checkout."
>
> Meera writes the actions on the whiteboard: **limit at the door, cap the retries, fail fast, isolate the pools, shed what we can't serve.** (Cap means limit, isolate means separate, shed means reject.)

This chapter explains that whiteboard.

## The core mechanism in plain English

Think of a hospital emergency department on a festival night.

- At the door, staff decide who comes in, and how fast. That is **rate limiting**.
- Inside, the X-ray machine breaks. Doctors find another way. They do not all wait at the X-ray room. That is **fault tolerance**.

Both answer one question: **when demand or failure is more than you can handle, who decides what gets dropped?** Decide before it happens. If you do not, the overload decides for you. It always chooses "everything, slowly".


## Part A: Rate limiting

On a busy night, somebody will hear "no". You can say it at once and in a fair way, or let a timeout say it for you.

> [!IMPORTANT]
> With many servers, each one can't keep its own count. The limit needs a shared store with safe, single-step updates.

### Why limit at all?

A rate limiter answers one question for every request: **"Should this caller be allowed to do this, right now?"** You need it for these reasons:

1. **Protection:** no single client, bot or bug can use all the capacity.
2. **Fairness:** 6 million fans each get a fair chance. 400,000 bots do not get 71% of the checkout.
3. **Cost control:** expensive actions (payments, AI calls, SMS) have a limit.
4. **Contracts:** partners and API keys get the quota (allowed amount) they paid for.
5. **Self-defence:** too many retries from your own app can also flood you.

**The comparison:** a guard at a club door with a hand counter. The guard does not care why you want to come in. The guard cares how many are inside, and how fast people arrive.

**A worked example (illustrative numbers):**

- On Drop night, checkout could handle about 30,000 requests per second. 180,000 arrived.
- With no limiter, bots sent 71% of requests. So fans got only about 29% of the places.
- Now set a limit of 3 checkout tries per minute per account.
- 400,000 bot accounts can then send at most 400,000 x 3 / 60 = 20,000 requests per second, all together.

> **Boundary check** (where this stops working): a rate limiter shares out capacity. It does not create more. It also does not stop a failure from spreading inside. That is the job of Part B.



"Why five?" asks Amit. "Give me the best one."

"Best for whom?" says Suresh. "Raju opens the app, and it sends 15 requests at once. He needs a limiter that allows a burst. PaySetu needs one that never does."

### Algorithm 1: Token bucket

**The idea:** each caller has a bucket that holds up to **B** tokens (permits). New tokens are added at a steady rate, **r** per second. Each request takes one token. If there is no token, the request is not allowed.

**The comparison:** a parking meter that slowly fills with free minutes. You can save minutes and use many at once, but only up to the meter's size.

**The algorithm in plain words:**

1. Store two numbers for each caller: `tokens` and `lastRefillTime`.
2. When a request arrives, find how much time has passed since `lastRefillTime`.
3. Add `elapsed × r` tokens, but never more than the capacity **B**.
4. If `tokens >= 1`, take one away and **allow** the request.
5. If not, **reject** it. Tell the caller how long until the next token: `(1 − tokens) / r` seconds.
6. Save `tokens`, and save `now` as the new `lastRefillTime`.

```mermaid
flowchart TB
  R["Refill: r tokens per second"] --> B["Bucket<br/>holds up to B tokens"]
  REQ["Request arrives"] --> Q{"At least one token?"}
  B -.->|"tokens available"| Q
  Q -->|"yes: take one"| OK["Allow"]
  Q -->|"no"| NO["Reject with 429<br/>Retry-After = time to next token"]
```

```csharp
// Shape only (a sketch). A token bucket in memory for one caller. Not thread-safe alone; lock it, or use one per partition.
public sealed class TokenBucket(double capacity, double refillPerSecond, TimeProvider clock)
{
    private double _tokens = capacity;
    private long _lastTicks = clock.GetTimestamp();

    public bool TryTake(out TimeSpan retryAfter)
    {
        long now = clock.GetTimestamp();
        double elapsed = clock.GetElapsedTime(_lastTicks, now).TotalSeconds;  // step 2
        _tokens = Math.Min(capacity, _tokens + elapsed * refillPerSecond);    // step 3
        _lastTicks = now;                                                      // step 6

        if (_tokens >= 1) { _tokens -= 1; retryAfter = TimeSpan.Zero; return true; }  // step 4
        retryAfter = TimeSpan.FromSeconds((1 - _tokens) / refillPerSecond);             // step 5
        return false;
    }
}
```

| Pros | Cons |
|---|---|
| Allows short **bursts** (up to B) but keeps the average rate at r | Two settings to choose, and people often choose them wrong |
| Very little memory: two numbers per caller | A full bucket lets B requests through at once. This may hurt a weak backend. |
| Easy to calculate retry-after (how long to wait) | Needs care with clocks when spread over many servers |

**Memory:** about 16 bytes of state per caller, plus key overhead.

> **Aha!** Token bucket is the usual choice for APIs that people use, because **people send requests in bursts**. Raju opens the app and it sends 15 requests in 300 ms. Then it sends nothing for a minute. A token bucket with B = 20 and r = 2 per second allows that. It still stops a script that sends 2,000 requests a minute.

**A worked example:** Raju's bucket has B = 20 and r = 2 per second.

| Time | What happens | Tokens after |
|---|---|---|
| 21:00:00.000 | Opens the app: 15 requests in 300 ms | 20 - 15 + about 0.6 refill = 5 |
| 21:00:10 | Ten quiet seconds refill 20 tokens, capped at B | 20 |
| 21:00:10 to 21:01:10 | A script on Raju's key sends 2,000 requests | Allowed: 20 + 2 x 60 = 140. Rejected: 1,860 |

> **Boundary check:** a token bucket limits each **caller**, not the **total**. A million honest callers, each within their limit, can still be too much for you. You need a global limit or load shedding for that.

**Edge cases and exceptions:**

- **New keys start full.** 400,000 new bot accounts x 20 tokens = 8 million "free" requests at 21:00:00. Give accounts that are not verified a smaller bucket.
- **Expensive calls can take more than one token** (the `want` value in the Lua script). So a checkout counts for more than a like.

> **Mini-challenge:** Rajesh asks for B = 1,000 on Drop night, "so fans never see a 429" (the "too many requests" error). No account has been used all day. What does the backend (the servers behind) see at 21:00:00?

<details><summary>Answer</summary>

Every unused account may send 1,000 requests in the first second. The limiter is off exactly when you need it. Keep B close to what a real person does in a burst (about 20). Protect fans with a waiting room instead.

</details>

### Algorithm 2: Leaky bucket

There are two types: one has a real queue, the other only counts.

**As a queue:** requests go into a bucket of fixed size. It is a FIFO queue (first in, first out). Requests **leak out** to the backend at a fixed rate. If the bucket is full, new requests are dropped.

**The comparison:** a funnel. You can pour as fast as you like, but the water comes out at one steady speed. If you pour too fast, it spills over.

**The algorithm in plain words (queue version):**

1. When a request arrives, add it to the queue if there is room. If not, reject it.
2. A worker takes one request from the queue every `1/r` seconds and sends it to the backend.

**As a meter:** there is no real queue. You keep a "water level" that goes down at rate r. Each request adds one unit. If the level would go over the capacity, reject the request. In maths, this is the **opposite picture of the token bucket**, and it behaves almost the same.

```mermaid
flowchart TB
  IN["Incoming requests in bursts"] --> Q{"Room in the bucket?"}
  Q -->|"no"| DROP["Reject"]
  Q -->|"yes"| BUCKET["Queue - fixed size"]
  BUCKET -->|"leaks at a constant rate r"| BACK["Backend sees a smooth,<br/>steady stream"]
```

| Pros | Cons |
|---|---|
| Makes traffic fully **smooth**: the backend sees a fixed rate | The queue type adds **latency** (requests wait) |
| Very good in front of weak systems with a strict rate limit, like a partner API | Bursts are not served faster, even when there is spare capacity |
| Easy to understand | A queue full of old requests can block new ones. Old requests may time out while they wait. |

**PulseStream uses it for:** calls **to** PaySetu. PaySetu's contract allows 2,000 calls per second. A leaky bucket in front of the caller makes sure PulseStream never sends more, however many checkouts arrive at once.

**A worked example (illustrative):** 6,000 checkout payments arrive in one second. The leak rate is 2,000 per second. The queue holds 3,000.

- 2,000 go out.
- 3,000 wait. The last one waits about 1.5 seconds.
- 1,000 are rejected at once.

"1,000 people rejected?" says Amit. "Then let's make the queue bigger. 30,000, and everybody fits."

"Then the last one waits 15 seconds," says Suresh. "The app gives up after 10. We'd send a payment, and nobody is there any more."

So the wait decides the size: **queue size = leak rate x the longest wait the caller will accept**. Here, 2,000 x 1.5 s = 3,000.

> **Boundary check:** a leaky bucket changes overload into **waiting time**. That is good when callers can wait, and bad when they cannot.

**Edge cases and exceptions:**

- **One bucket per server multiplies the rate.** 50 servers, each leaking 2,000 per second, send 100,000 per second to PaySetu. Divide the contract number by the number of servers (and calculate it again on autoscale). Or keep the bucket in Redis (a fast shared memory store).

### Algorithm 3: Fixed window counter

**The idea:** cut time into fixed windows (for example, each minute). Count the requests of each caller in each window. If the count is over the limit, reject until the next window starts.

**The everyday comparison:** a monthly mobile data plan. You can use it all on the 30th. On the 1st you get a full new one, even if you used a lot yesterday.

**The algorithm in plain words:**

1. Find the window number: `floor(now / windowLength)`.
2. Add one to the counter for `caller + window`.
3. If the counter is above the limit, reject.
4. Delete the counter after the window ends.

```text
Limit: 100 per minute

21:00:00          21:01:00          21:02:00
   |--- window A ---|--- window B ---|
                    ^
   100 requests at 21:00:59, then
   100 requests at 21:01:00

200 requests inside 2 seconds,
and both windows say "fine".
```

| Pros | Cons |
|---|---|
| The simplest: one counter per caller per window | **Edge burst:** up to **2×** the limit can pass where two windows meet |
| Very little memory; one `INCR` (add one) in Redis | All windows reset at the same moment, so many calls come together |
| Easy to explain to customers ("1,000 calls per hour") | Rough: a caller blocked at second 2 waits 58 seconds |

**PulseStream uses it for:** long limits where the edge burst does not matter, like "10,000 API calls per day" for partner keys.

**Edge cases and exceptions:**

- **Which midnight?** A "daily" window in UTC (world standard time) resets at 05:30 in India. Write down the time zone, or use a moving 24-hour window.
- **All reset together.** All the partners' waiting batch jobs start the moment the limits reset. Move each key's window start by a different amount, based on a hash of the key (a number made from the key).

### Algorithm 4: Sliding window log

**The idea:** for each caller, keep a log with the **time of every allowed request**. On each request, delete the times older than the window. Count what is left, and decide.

**The everyday comparison:** a gym sign-in sheet with the rule "three visits in any seven days". At the desk, the receptionist crosses out entries older than a week and counts the rest. It is exact and fair. For busy members, the sheet becomes long.

**The algorithm in plain words:**

1. Remove all times older than `now − window`.
2. Count the times that are left.
3. If the count is below the limit, add `now` to the log and allow.
4. If not, reject. The caller can retry when the oldest time leaves the window.

```mermaid
flowchart TB
  A["Request at time now"] --> B["Drop timestamps older<br/>than now minus window"]
  B --> C{"Count below the limit?"}
  C -->|"yes"| D["Add now to the log<br/>Allow"]
  C -->|"no"| E["Reject<br/>Retry when the oldest entry is too old"]
```

| Pros | Cons |
|---|---|
| **Exact**: no edge burst, ever | **Uses a lot of memory:** one entry per request, so up to `limit` entries per caller |
| Exact retry-after time | More CPU per request (delete old entries and count) |
| Works for any window length | Expensive at high limits (10,000 per hour means 10,000 entries per caller) |

**PulseStream uses it for:** important actions with a low limit, where the count must be exact. Examples are "5 password tries per 15 minutes" and "3 Drop checkout tries per minute per account".

**Edge cases and exceptions:**

- **Each entry needs its own id.** A sorted set (a Redis list kept in order) replaces an entry with the same id. If `now` is the id, two bot requests in the same millisecond count as one. So the script takes a unique id in `ARGV[3]`.

### Algorithm 5: Sliding window counter

**The idea:** a smart middle way. Keep only **two counters**: the current window and the previous one. Guess the count for the moving window. Count only the part of the previous window that still overlaps it.

**The everyday comparison:** a train guard guesses how many people got on "in the last hour". The guard has two numbers: last hour's total, and the total so far this hour. If a quarter of this hour has passed, the guard counts three quarters of last hour's people.

**The algorithm in plain words:**

1. Find the current window's counter `curr` and the previous window's counter `prev`.
2. Work out how far you are into the current window, as a fraction `f` (0 to 1).
3. Calculate: `estimated = prev × (1 − f) + curr`.
4. If `estimated` is below the limit, add one to `curr` and allow. If not, reject.

```text
Limit 100 per minute. Now = 21:01:15, so f = 15/60 = 0.25

previous window (21:00-21:01): prev = 84
current window  (21:01-21:02): curr = 30

estimated = 84 x (1 - 0.25) + 30 = 63 + 30 = 93
  -> allow (93 < 100)
```

| Pros | Cons |
|---|---|
| Almost as exact as the log, with only **two numbers** of memory | It is only a **guess**: it assumes last window's requests were spread evenly |
| No real edge burst | A little harder to explain |
| Cheap in Redis | Can be a bit too strict or too soft when traffic comes in big bursts |

**Where the guess goes wrong (illustrative):** the limit is 100 per minute. The time is 21:01:30, so f = 0.5. The last window had 100 requests.

| When last window's 100 really arrived | True count in the last 60 s | Estimate | Effect |
|---|---|---|---|
| All at 21:00:59 | 100 + curr | 100 x 0.5 + curr = 50 + curr | Too soft: allows up to 50 more |
| All at 21:00:01 | 0 + curr | 50 + curr | Too strict: blocks after 50 |

Real traffic is rarely this uneven, so in practice the error is small. Where it matters, use an exact method.

> **Aha!** Cloudflare has written publicly that they use this method at very large scale. They found the error very small in practice. It is the best default when you need a per-minute limit with no edge burst and little memory.

### The five algorithms side by side

| Algorithm | Allows bursts? | Smooths output? | Memory per caller | Accuracy | Best for |
|---|---|---|---|---|---|
| **Token bucket** | Yes, up to B | No | 2 numbers | Exact average rate | User-facing APIs |
| **Leaky bucket (queue)** | No | **Yes** | Queue of size B | Exact output rate | Protecting a weak service behind you |
| **Fixed window** | Yes, up to 2× at edges | No | 1 number | Rough | Daily or monthly quotas |
| **Sliding window log** | No | No | Up to `limit` entries | **Exact** | Low limits, actions important for security |
| **Sliding window counter** | Minimal | No | 2 numbers | Very close | Per-minute limits at scale |

> **Mini-challenge:** pick an algorithm for each case. (a) Ritu must never send more than 500 SMS per second to the SMS gateway. (b) Partners get 50,000 calls per month. (c) "2 password resets per hour" per account. (d) The public comments API, used by phones that send in bursts.

<details><summary>Answer</summary>

- (a) Leaky bucket: the gateway needs a smooth output rate.
- (b) Fixed window: a long limit where the edge burst does not matter.
- (c) Sliding window log: a very small limit, important for security, so it must be exact.
- (d) Token bucket. Or the sliding window counter, if you also want no edge burst.

</details>

### Distributed rate limiting with Redis

One API server (instance) can keep a token bucket in memory. PulseStream runs **hundreds** of instances. Suppose each one has its own bucket with a limit of 100 per minute.

A caller whose requests go to 300 instances gets 30,000 per minute. So you need **shared state** (one count that all servers use). The usual place for it is **Redis**.

**The everyday comparison:** a festival with 300 entry gates. If each gate counts alone, nobody knows when the ground is full. So every gate reports to one central counter. Redis is that counter. Now every request goes through it.

#### The race condition

A simple version reads, decides and writes with three separate Redis calls. This causes a race condition (the result depends on who gets there first):

```text
Instance 1: GET count  -> 99
Instance 2: GET count  -> 99
Instance 1: 99 < 100, allow
Instance 2: 99 < 100, allow
Instance 1: SET count 100
Instance 2: SET count 100
Two requests allowed; the counter says one.
```

**The fix:** make read, decide and write **atomic** (one step that nothing can interrupt). Do this by running them inside Redis as a **Lua script** (a small program). Redis runs each script from start to end. No other command runs in the middle.

#### Token bucket in Lua

```lua
-- Token bucket. KEYS[1] = bucket key
-- ARGV[1] = capacity, ARGV[2] = refill tokens per second, ARGV[3] = tokens wanted
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local want     = tonumber(ARGV[3])

-- Use the Redis clock, so app servers with wrong clocks cannot spoil the maths
local t   = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)   -- milliseconds

local data   = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(data[1]) or capacity
local ts     = tonumber(data[2]) or now

tokens = math.min(capacity, tokens + (math.max(0, now - ts) * rate / 1000))

local allowed, retry_ms = 0, 0
if tokens >= want then
  tokens  = tokens - want
  allowed = 1
else
  retry_ms = math.ceil((want - tokens) * 1000 / rate)
end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
-- Delete unused buckets after the time for 2 full refills: a missing key then acts like a full bucket
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity * 1000 / rate) * 2)

return { allowed, math.floor(tokens), retry_ms }
```

#### Sliding window log in Lua

```lua
-- Sliding window log. KEYS[1] = sorted set for the caller
-- ARGV[1] = window in ms, ARGV[2] = limit, ARGV[3] = unique id for this request
local t      = redis.call('TIME')
local now    = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit  = tonumber(ARGV[2])

redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)   -- step 1: forget old entries
local count = redis.call('ZCARD', KEYS[1])                   -- step 2: count the rest

if count < limit then                                        -- step 3: allow and record
  redis.call('ZADD', KEYS[1], now, ARGV[3])
  redis.call('PEXPIRE', KEYS[1], window)
  return { 1, limit - count - 1, 0 }
end

-- step 4: reject; retry when the oldest entry leaves the window
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
return { 0, 0, (tonumber(oldest[2]) + window) - now }
```

#### Calling it from .NET

```csharp
// Shape only: StackExchange.Redis. Load the script once; call it by SHA on every request.
public sealed class RedisTokenBucket(IConnectionMultiplexer redis, string luaSource)
{
    private readonly IDatabase _db = redis.GetDatabase();

    public async Task<RateDecision> CheckAsync(string callerKey, int capacity, double perSecond)
    {
        // The hash tag {...} keeps related keys in one cluster slot, if you ever need several keys.
        RedisKey key = $"rl:tb:{{{callerKey}}}";
        var r = (RedisResult[])(await _db.ScriptEvaluateAsync(
            luaSource, new[] { key }, new RedisValue[] { capacity, perSecond, 1 }))!;

        return new RateDecision(
            Allowed: (int)r[0] == 1,
            Remaining: (int)r[1],
            RetryAfter: TimeSpan.FromMilliseconds((long)r[2]));
    }
}

public sealed record RateDecision(bool Allowed, int Remaining, TimeSpan RetryAfter);
```

#### Clock problems

- **Use the Redis server's clock** (`TIME`) inside the script, not the app server's clock. Fifty API instances may have clocks a few hundred milliseconds apart. They would each calculate a different refill. For example, one instance is 300 ms ahead, so it adds tokens that Raju hasn't earned yet.
- **Redis failover** (switching to a backup server) can lose the latest writes for a moment. This is because the copy is made a little later (asynchronous). A few callers get a slightly higher limit for a second. That is acceptable for rate limiting. It is **not** acceptable for stock (see [Chapter 7](#sd-consistency)).

#### Local plus global: the hybrid that scales

At very high rates, calling Redis on **every** request makes Redis itself the slow point. The mixed (hybrid) design:

1. Each API instance keeps a **local** token bucket per caller. It holds a small **lease** (a borrowed set) of tokens from Redis, say 10.
2. Requests use local tokens with no network call.
3. When the local tokens are almost used up, the instance asks Redis for more. That is one Lua call per 10 requests, not one per request.
4. Borrowed tokens that are not used expire quickly. So the global limit stays about right.

You lose a little accuracy and get 10× less Redis traffic. For PulseStream's busiest endpoints (API addresses), that is a very good deal.

> **Boundary check:** the most you can go over the limit is **instances x lease size**. Raju has 600 per minute across 30 instances. He could get up to 300 extra for a short time. That is fine for high limits. For "3 checkouts per minute", one lease is already more than the limit. So low, exact limits call Redis every time.

#### What happens when Redis is down?

Decide this **before** it happens:

- **Fail open** (allow everything): the product keeps working. But you lose protection, maybe exactly when you need it. For example, if Redis stops at 21:00 on Drop night, the 400,000 bot accounts have no limit either.
- **Fail closed** (reject everything): safe, but a short Redis problem becomes a full outage.
- **The usual answer:** fail **open to a local in-memory limiter** with low limits on each instance. Protection is weaker but does not disappear.

Set the size of this local backup as **global limit / instance count**. Calculate it again on autoscale. If you set it for 50 instances, it allows twice as much at 100.

### Where to limit: three layers

**The everyday comparison:** an airport.

- Security at the door stops crowds. It does not need to know who you are.
- Check-in knows your ticket and your baggage limit.
- The gate checks one boarding pass per seat.

Each check is cheap in its own place, and wrong anywhere else.


```mermaid
flowchart TB
  U["Users, bots, partners"] --> E["Edge: Front Door WAF<br/>per IP, per geography, bot rules<br/>cheap and rough"]
  E --> G["Gateway: API Management<br/>per subscription key, per user, quotas<br/>business contracts"]
  G --> S["Service: ASP.NET Core limiter<br/>per user per action, concurrency<br/>exact and close to the cost"]
  S --> D["Downstream: leaky bucket<br/>protects partners like PaySetu"]
```

| Layer | Limit by | Good at | Weak at |
|---|---|---|---|
| **Edge (WAF)** | IP, geography, shape of the request | Stopping floods before they cost you server power | Cannot see users or business rules. People who share an IP (offices, mobile networks) are wrongly grouped. |
| **Gateway (APIM)** | Subscription key, user claim, product | Partner quotas, the same policy for all APIs | Counts across regions are not exact. Adds some delay. |
| **Service** | User + action, tenant (customer), concurrency (calls running at once) | Exact. Knows the real cost of the action. | The load has already reached your servers |
| **Downstream client** | The partner's contract | Never going over a partner's limit | Extra calls must wait in a queue or be rejected |

> **Why own counters in Redis, and not only API Management?** API Management can refuse a caller before your code runs, so PulseStream uses it too. But its count is never completely exact, and each regional gateway counts alone. "One user, one action" needs one shared number for all 50 servers, and Redis has it. **I'd change when** a rough limit for each partner key is enough. [Duel in detail](#why-apim/h-rate-limit-quota-throttling)

**A worked example: the path of one bot request.** A bot on a home internet IP sends its fourth checkout in one minute. (WAF means web application firewall. APIM means API Management.)

- The edge lets it through, because this IP sends few requests.
- The gateway sees the account's fourth try and returns `429`. Checkout spends no work on it.
- A new account would still be stopped by "one pair per verified account" in the order step.

> **Boundary check:** the layers do not add together. The **strictest** one wins. If the edge allows 60 per minute and the gateway 3, users get 3. Keep all limits in one table. If not, teams may tune a limit that never has any effect.

### What to limit by

- **Per IP:** catches simple floods. It hurts users who share one IP through NAT (a whole college or mobile network can share one).
- **Per user (logged in):** fair and exact. Useless before login.
- **Per API key or subscription:** the right unit for partners and paid plans.
- **Per tenant:** stops one big customer from taking everything from the others, in a system shared by many customers.
- **Per action:** "post comment" is cheap and "checkout" is expensive. Give them different limits. For example, Raju gets only 3 checkout tries per minute, but he can comment much more often.
- **Global:** one top limit to protect a dependency, whoever is calling.

**Edge cases and exceptions:**

- **IPv6 gives one user millions of addresses.** A home connection usually gets a whole `/64` block. Limit IPv6 callers by the block (prefix), not by the full address. If not, one bot changes address and passes every per-IP rule.
- **A caller can fake the key it sends.** The APIM example below uses an `x-user-id` header as the key. Trust it only if the gateway sets it from a checked token. If not, a bot changes it and gets a new bucket each time.

> **Watch out!** Where you can, limit **after** login. A per-IP limit of 100 per minute will block a whole university during a Drop. A bot network spread over 400,000 home IPs will pass easily.

### Rate limits weighted by what a request costs

A limit of so many requests per minute treats every request as equal. They aren't. Reading one profile is cheap, while reading a 200-item timeline or running a search costs many times more. A few heavy callers can then use most of the capacity while staying under their limit.

So charge **cost units** instead of counting calls. Give each operation a weight from measurements, such as CPU time or database units. A profile read may cost 1, a search 10 and a large export 100 (for illustration). A token bucket then takes that many tokens. If the cost is known only afterwards, such as the number of rows, charge an estimate first and correct it later.

Weights also show waste. Callers that poll (ask again and again) for changes that rarely happen spend much capacity on "nothing new". Offer a cheap "not modified" reply, webhooks or a change feed, and give these a low price.

Different plans can get different budgets, so a paying partner isn't treated like a hobby script. Tell callers the cost and the remaining units in response headers, so they can adapt. Announce the change before you enforce it, and run it in report-only mode first to find who would be hit.

To check it, rank callers by units used, not by calls, and compare the list with your capacity graphs. When units used rise, CPU should rise in step. If it doesn't, your weights are wrong, so measure again.

### Telling callers they've been limited

- **Status code:** `429 Too Many Requests`.
- **`Retry-After`:** the seconds (or a date) until it is worth trying again. For example, `Retry-After: 5` means "come back in 5 seconds". Good clients wait this long.
- **Remaining quota headers:** many APIs send `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. The IETF HTTP API working group has a draft standard for **RateLimit header fields**. Field names have changed between drafts, so check the latest one before you use it.
- **Don't** use `503` for rate limiting. Clients and proxies read it as "the server is broken" and may retry at once.
- **Add jitter to the `Retry-After` value.** If you tell 200,000 phones "come back in 5 seconds", they all return at second 5.

### Bot defence basics

Rate limits alone do not stop a serious bot network with 400,000 accounts. Use these layers together:

1. **WAF bot rules** (Front Door Premium's managed bot protection) to block known bad bots and mark suspicious ones.
2. **Challenges** for suspicious traffic (a JavaScript or CAPTCHA-style test at the edge; check what Front Door WAF supports today).
3. **Account signals:** age of the account, verified phone or payment method, past purchases.
4. **Business limits:** **one pair per verified account per Drop**, checked in the strongly consistent order step.
5. **A virtual waiting room** for big Drops. Everyone gets a random place in the line before the sale opens. So clicking fast (where bots win) no longer matters. ([Case study 2](#sd-case-flash-sale) builds this.)

"Why so complicated?" asks Rajesh. "The bots are less than 48 hours old. Block every new account, and we're done."

"Who else is new?" asks Suresh. "Every fan who signed up today, because your campaign told them to."

**Edge cases and exceptions:**

- **There are paid services that solve challenges.** So the business limit, not the challenge, is the last defence ([Case study 2 · Deep dive 5](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)).
- **Real new fans can look like bots.** Use account age as one part of a score. Give low scores a challenge, do not ban them.

## Part B: Fault tolerance

"The bots are stopped at the door," says Amit. "So are we safe now?"

"From the bots, yes," says Suresh. "But PaySetu doesn't come through our door. We call it ourselves."

> [!WARNING]
> Retries at several layers multiply the load on a service that is already struggling. Retry at one layer only, with a limit.

Rate limiting controls what comes **in**. Fault tolerance controls what happens **inside** when a service you depend on behaves badly.

> 🔗 **Deep dive:** this part explains each tool only at system design level. For how each pattern works inside, its limits and its full Polly (.NET library) setup, see [Design Patterns · Resilience patterns](#dp-resilience). It goes much deeper on [timeouts](#dp-resilience/h-pattern-timeout), [retries](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter), [circuit breakers](#dp-resilience/h-pattern-circuit-breaker) and [bulkheads](#dp-resilience/h-pattern-bulkhead).

### Timeouts and deadline propagation

**The everyday comparison:** a restaurant kitchen. If table 12's main dish is not ready in 25 minutes, the manager steps in. And there is no point in making table 12's dessert after they have paid and left. That is deadline propagation (passing the time limit to the next step).

**Every network call needs a timeout.** Without one, a slow dependency holds your thread or connection forever. Then your service runs out of resources and stops, even though it looks "healthy".

**How to set a timeout:** look at how long the dependency's calls normally take. Set the timeout just above its **p99 or p99.9** under normal load, not at a round number like 30 seconds. PaySetu's p99 is 300 ms. So with a 30-second timeout, every slow call held resources 100 times longer than needed.

**A worked example with Little's Law (illustrative):** calls in progress = calls per second x seconds each call takes. Say one Checkout instance makes 100 PaySetu calls per second.

| PaySetu latency | Calls in flight on one instance | Fits a shared pool of 500? |
|---|---|---|
| Healthy, about 0.3 s | 100 x 0.3 = 30 | Easily |
| Drop night, 8 s | 100 x 8 = 800 | No: the feed gets no connections |
| Slow, but limited by a 1.5 s timeout per try | 100 x 1.5 = 150 | Yes, with space left |

The timeout did not make PaySetu faster. It limited how much of **your** capacity the slow PaySetu could use.

**Deadline propagation:** the user waits only a certain total time. If the mobile app gives up after 5 seconds, it is useless for Checkout to still wait for PaySetu at second 12. So pass the **time that is left** to the next service:

1. The edge marks the request with a deadline: "must finish by 21:00:05.000".
2. Each service takes away the time for its own work and passes a shorter deadline to the next call.
3. If the deadline has already passed, **do not start the call**. Fail at once.

```mermaid
sequenceDiagram
  participant A as Mobile app
  participant G as API Management
  participant C as Checkout
  participant P as PaySetu
  A->>G: Pay, deadline 21:00:05.000
  G->>C: Same deadline, about 4.9 s left
  Note over C: 300 ms of its own work
  C->>P: Try, at most 1.5 s and at most the time left
  P--xC: No answer in 1.5 s
  Note over C: About 3 s left, room for one retry
  C->>P: Retry with the same idempotency key
  P-->>C: Accepted
  C-->>A: Paid, before the deadline
```

gRPC (a fast call protocol) has deadlines built in. In HTTP you send a header (for example `x-request-deadline`) and turn it into a `CancellationToken` (a .NET "stop now" signal):

```csharp
// Shape only: turn a deadline received from the caller into a cancellation token for the next calls.
public static CancellationToken FromDeadline(HttpContext http, TimeProvider clock, out CancellationTokenSource cts)
{
    cts = CancellationTokenSource.CreateLinkedTokenSource(http.RequestAborted);
    if (http.Request.Headers.TryGetValue("x-request-deadline", out var v)
        && DateTimeOffset.TryParse(v, out var deadline))
    {
        TimeSpan remaining = deadline - clock.GetUtcNow() - TimeSpan.FromMilliseconds(50); // keep a margin
        if (remaining <= TimeSpan.Zero) cts.Cancel();          // already late: don't even start
        else cts.CancelAfter(remaining);
    }
    return cts.Token;
}
```

> **Boundary check:** a timeout ends **your** waiting, not the work on the other side. When the PaySetu call times out, the payment may still succeed. Treat a timed-out payment as "unknown". Retry only with the same idempotency key, or ask PaySetu for the payment's status.

**Edge cases and exceptions:**

- **Exact-time deadlines need clocks that agree.** "Finish by 21:00:05.000" fails if one server's clock is 400 ms fast. For this reason, gRPC sends the **time left** on each step. Send the milliseconds left, or keep a safety margin.
- **Library defaults are very large.** .NET's `HttpClient.Timeout` is 100 seconds by default. "We didn't set one" means "we set 100 seconds".

> **Mini-challenge:** the app gives up at 5 seconds and APIM at 30. Checkout tries PaySetu 3 times, 10 seconds each. PaySetu stops answering. What happens at second 20?

<details><summary>Answer</summary>

The user sees an error at 5 seconds, and probably taps again. At second 20, APIM and Checkout are still waiting for PaySetu, but nobody wants the answer. This useless work holds a thread and a connection. Pass the deadline down, so Checkout also stops at about 5 seconds.

</details>

### Retries done right: backoff, jitter and budgets

**The everyday comparison:** you phone a popular restaurant on a Saturday. Busy? Wait a little and try again. Wait longer next time. After three tries, book another place. Now think of 6 million phones that redial every 100 ms, all at the same moment. The line is never free again.

Retries are useful and also dangerous. They fix **transient** (short, passing) failures, like a lost network packet or a quick failover. They make **overload** failures much worse, where a dependency is slow because it is busy.

**Rule 1: only retry what's worth retrying.**

| Retry | Don't retry |
|---|---|
| Timeouts, connection resets, `503`, `429` (after `Retry-After`), `408` | `400`, `401`, `403`, `404`, `409`, validation errors |
| Only if the operation is **idempotent**, or carries an **idempotency key** | Non-idempotent operations with no key (you'll charge twice) |

**Rule 2: retry at one layer only.** The crisis had retries at three layers: (1 + 3) × (1 + 2) × (1 + 3) = 48 tries per tap. Choose **one** layer, usually the one closest to the failing dependency. The other layers just pass the error up.

**Rule 3: back off exponentially (double the wait each time), with jitter.**

- With no delay, retries hit the dependency again at once.
- With simple doubling, all clients that failed together also retry together: 100 ms, 200 ms, 400 ms. The traffic comes in waves.
- **Jitter** makes each delay random, so the retries spread out.

**A worked example (illustrative):** 10,000 checkouts fail together at 21:00:45.

- Without jitter, all 10,000 retry at exactly +100 ms, then again at +300 ms. That is two big walls of traffic.
- With full jitter (random 0 to 200 ms), they arrive at about 50 per millisecond. The load rises gently.

**Full jitter** means a random delay from 0 up to the maximum. Marc Brooker's study on the AWS Architecture Blog found it works best in most cases:

```text
delay(attempt) =
  random_between(0, min(cap, base x 2^attempt))

base = 100 ms, cap = 10 s
attempt 1: random 0 - 200 ms
attempt 2: random 0 - 400 ms
attempt 3: random 0 - 800 ms
attempt 4: random 0 - 1,600 ms
...
attempt 7 onwards: random 0 - 10,000 ms (capped)
```

```csharp
// Shape only: full-jitter delay calculation.
static TimeSpan FullJitter(int attempt, TimeSpan baseDelay, TimeSpan cap)
{
    double ceiling = Math.Min(cap.TotalMilliseconds, baseDelay.TotalMilliseconds * Math.Pow(2, attempt));
    return TimeSpan.FromMilliseconds(Random.Shared.NextDouble() * ceiling);
}
```

**Rule 4: use a retry budget.** Think of a case where every request fails and every request retries 3 times. Even with jitter, the load on a struggling dependency is now 4 times bigger. A **retry budget** limits retries to a share of normal traffic, for example "retries may be at most 10% of requests in the last minute". When the budget is used up, fail at once.

The Google SRE book describes a similar idea, **client-side adaptive throttling** (the caller slows itself down):

- Each client counts `requests` (tried) and `accepts` (succeeded) over a recent time window.
- Before it sends a new request, it may reject it **locally**, with this chance:

```text
P(reject locally) =
  max(0, (requests - K x accepts) / (requests + 1))

K = 2 is a typical setting.
When the backend accepts everything,
  requests are about equal to accepts, so P = 0.
When it rejects more than half (with K = 2), P goes up,
  and the client stops sending requests that will fail.
```

> **Aha!** A retry is like a **loan** from the future. Backoff spreads out the repayments. Jitter stops everyone repaying at the same moment. A budget stops you borrowing more than you can ever pay back.

> **Boundary check:** retries help only when the fault is **short and not caused** by your load. When a dependency is slow **because** it is busy, retries are extra customers in a full shop. That is why every retry needs a budget and a circuit breaker next to it.

**Edge cases and exceptions:**

- **A partner's `429` asks you to slow down.** Retrying faster is why PulseStream was treated as abusive at 21:01:30.

> **Mini-challenge:** after the review, the app keeps 2 retries and APIM keeps 1. The PaySetu SDK is set to 0. Amit says, "That's only three retries in total." Is he right? How many PaySetu calls can one tap cause?

<details><summary>Answer</summary>

No. Retries multiply: (1 + 2) x (1 + 1) x (1 + 0) = 6 calls per tap. "One layer" means zero retries in all other layers. Keep retries next to PaySetu, where the idempotency key and the budget are.

</details>

### Circuit breakers

A **circuit breaker** watches the calls to a dependency.

- When failures pass a set level (threshold), it **opens**. For a while, calls fail **at once**. You do not wait for a dependency that is clearly down.
- After a cool-down time, it lets a few **trial** (test) calls through, to see if the dependency is healthy again.

**The comparison:** the circuit breaker in your house. When there is a fault, it switches off so the wires do not catch fire. You do not switch it on again every second. You wait, then try once.

```mermaid
flowchart TB
  C["Closed<br/>calls flow normally<br/>failures are counted"]
  O["Open<br/>calls fail instantly<br/>no load on the dependency"]
  H["Half-open<br/>a few trial calls allowed"]
  C -->|"failure ratio above threshold<br/>over a minimum number of calls"| O
  O -->|"break duration elapsed"| H
  H -->|"trial calls succeed"| C
  H -->|"a trial call fails"| O
```

**The algorithm in plain words:**

1. **Closed** (normal): let calls through. Count successes and failures over a moving window (say, the last 10 seconds).
2. If there were at least `minimumThroughput` calls and the share of failures is above the threshold (say 50%), **open** the breaker.
3. **Open:** for the break time (say 15 seconds), reject every call at once with a "circuit open" error.
4. After the break time, go **half-open:** allow one or a few trial calls.
5. If they succeed, **close** the breaker. If one fails, **open** it again.

**A worked example with the PaySetu settings below:** a 10-second window, at least 50 calls, open at 50% failures, break for 15 seconds.

| Time | What happens |
|---|---|
| 21:00:30 to 21:00:40 | 1,200 calls in the window, 700 fail: 58%. The breaker **opens** |
| 21:00:40 to 21:00:55 | Every call fails in microseconds with "circuit open". The app shows "Payment is busy, we're holding your pair" |
| 21:00:55 | **Half-open:** a few trial calls go through |
| 21:00:56 | Trials succeed: **closed**. Or one fails: open for another 15 s |

**Choosing the settings:**

| Setting | Too low | Too high |
|---|---|---|
| Failure ratio | Opens because of normal small errors | Reacts very late to a real outage |
| Minimum throughput | Opens after 2 failures out of 3 calls at 3 a.m. | Never opens for dependencies with few calls |
| Sampling window | Reacts to very short problems | Reacts slowly |
| Break duration | Hits a dependency that is still recovering | Keeps a healthy-again dependency cut off too long |

> **Watch out!** Use one breaker **per dependency** (often per endpoint or region of that dependency). Never use one global breaker. One failing partner should not block all your calls to others.

> **Boundary check:** a breaker reacts to **failures**. For example, PaySetu answers every call correctly, but after 8 seconds. The breaker counts only successes and stays closed. A timeout per try turns that slowness into failures. Always use a breaker and a timeout together.

**Edge cases and exceptions:**

- **Every instance has its own breaker.** 50 instances find the outage separately, and each sends its own trial calls. This is usually fine. Just do not expect one "open" state for all of them.
- **Count the right failures.** A `400` means **you** sent a bad request, not that PaySetu is down. Count timeouts, connection errors and `5xx`. Ignore `4xx` except `429`.

> **Mini-challenge:** at 03:00, a dependency gets 20 calls every 10 seconds, and all of them fail. The breaker has `MinimumThroughput = 50` over 10 seconds. Does it open?

<details><summary>Answer</summary>

Never. The window never reaches 50 calls, so every call waits for its full timeout. For dependencies with little traffic, lower the minimum number of calls or make the window longer.

</details>

### Many copies, one old system: where the breaker belongs

A circuit breaker counts failures and then stops calling. In most programs it lives inside one copy. If your gateway runs in twelve copies, you have twelve breakers, and each one sees only its own part of the failures.

**The everyday comparison:** twelve receptionists phone the same sick doctor. Each one hears "no answer" twice and tries again. Nobody notices that it was 24 calls.

This causes two problems:

- **They disagree.** Some copies have stopped, others go on. Users see an error, press again and it works, so the fault looks like chance.
- **They ask too much.** When the pause ends, every copy sends its own test call. Twelve tests can be too many for a system that is only just standing up.

For a strong service with many copies that's fine. For one shared, old system it isn't. Put the protection at **one point that sees all the traffic**, such as a small adapter service in front of it.

1. The adapter allows only a fixed number of calls at the same time, for example 40.
2. Its breaker sees all failures, so there's one decision.
3. After a pause, it lets one call through as a test, then five, then more.
4. The gateways ask the adapter, and get a quick "not now" when it's closed.

The adapter must not be a single point of failure. Run two or three copies, and divide the 40 calls between them. Or keep the count in a shared store, and decide what happens when that store is down.

**The mistake:** you make the breaker more sensitive in all twelve copies. Then a few normal errors stop a healthy path.

### Bulkheads: isolate the blast radius

The "blast radius" is how much gets damaged when something fails. Ships are split into closed rooms that keep water out (**bulkheads**). So one hole does not sink the whole ship.

In software, a bulkhead gives each dependency or type of work its **own limited pool of resources**. So one slow dependency can use up only **its own** pool.

In the crisis, checkout and feed shared one HTTP connection pool and one thread pool. The slow PaySetu calls filled the shared pool, so the feed failed too.

But a steel wall never needs adjusting, and a pool does. If it is too small, checkout fails on a normal busy evening. So the size is the most important choice.

**Ways to build bulkheads:**

1. **A separate connection pool per dependency:** its own `HttpClient`, with `MaxConnectionsPerServer` set on its handler.
2. **A limit on calls at once per dependency:** "at most 200 calls to PaySetu in progress; the 201st fails at once."
3. **Separate deployments:** checkout and feed run in different container apps with their own scaling and resources. This is the strongest bulkhead.
4. **Separate queues or worker pools** for different priorities.

**A worked example: choosing the PaySetu pool size (illustrative).** Little's Law again.

- At peak, one instance makes 400 PaySetu calls per second at 0.3 s.
- 400 x 0.3 = 120 calls in progress.
- Add 50% spare space: about 180. Round up to 200.
- When PaySetu slows to 8 s, the 201st call fails at once. The feed's 300 connections are not touched.

```mermaid
flowchart TB
  subgraph BEFORE["Before: one shared pool"]
    P1["Shared pool - 500 connections"]
    F1["Feed"] --> P1
    C1["Checkout"] --> P1
    P1 --> PAY1["PaySetu - slow"]
  end
  subgraph AFTER["After: bulkheads"]
    F2["Feed"] --> FP["Feed pool - 300"]
    C2["Checkout"] --> CP["PaySetu pool - 200<br/>fails fast when full"]
    CP --> PAY2["PaySetu - slow"]
  end
```

> **Boundary check:** pools inside one process still share CPU, memory and the garbage collector (the part of .NET that frees unused memory). If a dependency makes Checkout use a lot of CPU, the feed slows too, even with separate pools. Only separate deployments (option 3) protect against that.

**Edge cases and exceptions:**

- **Blocking code goes around your pools.** Waiting on async code in a blocking way (`.Result`, `.GetAwaiter().GetResult()`) holds thread-pool threads. Everything in the process shares the thread pool. A full explanation is in [Design Patterns · Resilience patterns](#dp-resilience/h-how-one-slow-dependency-starved-everything).

### Shuffle sharding and static stability limit the damage

**Shuffle sharding.** A poison message or request crashes whatever processes it. If any of 100 workers can take it, it is retried and can crash them all, along with the other work they held. Give each customer or chat a small fixed set of workers, for example 4 of 100, chosen differently for each one. A bad one can then harm only its own set, and two customers rarely share all four. Also limit retries, and send repeat failures to a dead-letter queue (a place for failed messages). Record which message is in progress before you process it, so a crash leaves evidence. Test with a deliberately bad message and count how many workers fail.

**Static stability.** This means a system keeps working in its current state when something it depends on fails. A shared token or settings service that every request calls is a hidden single point of failure. If it gets slow, every caller's threads fill with waiting calls, and unrelated requests stall. Instead, let each service check signed tokens itself, with the public keys cached and refreshed in the background. Keep the last good settings and permissions for a set time. Give the remaining calls a short timeout, their own connection pool and a circuit breaker.

The price is that a removed permission takes effect later, so keep token lives short and keep a fast path for urgent blocks. To prove it, switch the shared service off in a test and check that signed-in users carry on.

### Load shedding and admission control

When demand is more than capacity, **something** will not be served. The only question is who chooses. You can choose. Or the overload chooses, usually by making everything slow and then failing.

**Load shedding** means you reject some work on purpose, quickly and cheaply, so that the rest succeeds. **Admission control** means deciding which requests are let in.

**The everyday comparison:** a hospital on a bad night. A person with chest pain goes straight in. The twisted ankle waits. The repeat prescription comes back tomorrow. Everyone who **must** be seen is seen.

1. **Shed by priority.** Some requests matter more. During a Drop, PulseStream orders them like this (P0 is most important):

   | Priority | Requests | Shed first? |
   |---|---|---|
   | P0 | Checkout, payment callbacks, login | Never, if avoidable |
   | P1 | Drop page, stock banner, live stream | Late |
   | P2 | Feed, comments, profile views | Early |
   | P3 | Recommendations, analytics events, "people you may know" | First |

2. **Reject requests that waited too long.** A request may already have waited longer than the client will wait. Serving it is a waste, because the client has given up. Reject requests whose time in the queue is above a limit.

3. **Newest first under overload (adaptive LIFO).** Normally, serve the oldest request first (first in, first out). Under overload, serve the **newest** first (last in, first out). The newest clients are still waiting. The oldest have probably given up. Facebook described this in "Fail at Scale".

4. **The CoDel idea (controlled delay).** It was first made for network queues.
   - Do not measure how **long the queue is**. Measure how long items **wait**.
   - If even the shortest wait stays above a small target for some time, the queue is truly overloaded, not just a short burst. Start dropping.
   - For servers: if the queue has not been empty for a while, allow items to wait only a much shorter time.

```csharp
// Shape only: priority-based shedding middleware.
app.Use(async (ctx, next) =>
{
    int priority = ctx.GetEndpoint()?.Metadata.GetMetadata<PriorityAttribute>()?.Level ?? 2;
    double load = LoadMonitor.CurrentUtilisation;          // for example CPU, requests in progress, queue time
    bool shed = (load > 0.95 && priority >= 1)
             || (load > 0.85 && priority >= 2)
             || (load > 0.75 && priority >= 3);
    if (shed)
    {
        ctx.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        ctx.Response.Headers.RetryAfter = "5";
        return;                                             // cheap rejection: no database, no downstream calls
    }
    await next();
});
```

This is what that code rejects at each level of load (utilisation means how busy the system is):

```mermaid
flowchart TB
  L{"Current utilisation"}
  L -->|"below 75%"| ALL["Serve everything"]
  L -->|"75 to 85%"| S3["Shed P3<br/>recommendations, analytics events"]
  L -->|"85 to 95%"| S2["Shed P2 and P3<br/>feed, comments and profile views go too"]
  L -->|"above 95%"| S1["Shed P1, P2 and P3<br/>Drop page, stock banner and live stream go too"]
  S1 --> P0["P0 keeps running<br/>checkout, payment callbacks, login"]
```

**A worked example (illustrative):** at 21:00:40, the load reaches 88%.

- Recommendations and analytics events (P3) get an instant `503` with `Retry-After: 5`.
- So do the feed, comments and profile views (P2).
- Each rejection costs only microseconds. The freed capacity goes to the Drop page and checkout.
- Raju's feed stops for a minute, but his checkout succeeds.

"You switch off the feed?" asks Rajesh. "While five million people are watching?"

"For a minute," says Suresh. "They can live without the feed for a minute. A failed payment, they remember."

> **Boundary check:** shedding helps only if rejecting is **much cheaper** than serving. If you check the login and query the database first, rejecting costs almost as much as serving. Reject as early as you can.

**Edge cases and exceptions:**

- **Priority belongs to the request, not only to the web address.** PaySetu's payment callback is a webhook (a message PaySetu sends to your server), not a user call. But if you lose it, you lose money. Mark it P0, even though no user is waiting for it.
- **The load reading can be late.** A CPU number averaged over 60 seconds reacts after the damage. Use fast readings: requests in progress and waiting time in the queue.

### Refusing whole visits and surviving a faulty app release

**Shed by visit, not by random request.** One page often needs several requests. If you refuse each with a 50% chance, a page that needs five works about 3 times in 100. You serve half the load and almost nobody gets a working page. So first drop optional parts such as suggestions and counters. If that isn't enough, decide per visitor. A share of visitors gets the full site, and the others get a light "please come back soon" page. Keep the choice for the whole visit with a signed cookie, and decide at the edge, before login and database work. Agree the order of importance with the business before the busy day. Measure completed visits, not accepted requests.

**Protect against your own app.** You can't take back an installed app. If a new version calls far more often, for example by retrying without pause, load grows as more phones update. Little's Law shows why it hurts: a fixed pool of connections to a slow backend fills, and waiting grows.

So prepare before you need it. Send the app version with every request. Keep a server-side limit per user and per version at the gateway, so one version can be slowed while others work. Let the app read its refresh interval and feature switches from the server. Make it use backoff with jitter and honour `Retry-After`. Release to a small share first, and compare calls per session by version before you widen.

### Graceful degradation and fallbacks

A **smaller answer** is better than a rejection. This is called graceful degradation: the feature gets simpler but still works. A fallback is the backup answer you give. Decide before what each feature does when its dependency is down.

**The everyday comparison:** a restaurant did not get its fish delivery. A good one removes fish from the menu and serves everything else. A bad one closes for the night.

| Feature | Healthy | Degraded fallback |
|---|---|---|
| Home feed | Personalised ranking | Cached "trending" feed from 5 minutes ago |
| Recommendations | Real-time model | Hide the widget |
| Stock banner | Updated every second | "Limited stock" with no number |
| Like counts | Live counts | Last cached count |
| Search | Full search | Search titles only, or a friendly "search is busy" |
| Checkout | Pay now | **No fallback**: fail clearly and keep the cart |

> **Boundary check:** a fallback must not depend on the thing that failed. A "saved trending feed" kept in the same Redis that just went down is not a fallback. And anything about money, stock or permissions has no "almost right" answer. It must fail clearly.

**Edge cases and exceptions:**

- **The fallback gets all the traffic.** When ranking fails, 20 million users ask the trending cache at once. Test it under full traffic.
- **Old answers can mislead.** An old like count does no harm. An old "In stock" banner sends fans to a sold-out checkout. That is why it says "Limited stock", with no number.

> **Watch out!** A fallback that is **never tested** can cause a second outage. Switch fallbacks on on purpose during game days (planned failure practice), using feature flags (on/off switches), and check that they work.

### Hedged requests: taming tail latency

Tail latency means the time of the slowest few requests. Sometimes the problem is not failure, but this **slow tail**. If one replica (server copy) out of many is slow for a moment, the 1% of requests that reach it decide your p99.

A **hedged request** works like this:

- Send the request to one replica.
- If there is no answer within about the **95th-percentile** time (95 of 100 calls are faster), send a **second** copy to another replica.
- Use the first answer and cancel the other.

Jeff Dean and Luiz André Barroso showed in "The Tail at Scale" that this cuts tail latency a lot, for a small increase in load. Only around 5% of requests get a second copy.

Here is one hedged read, step by step:

```mermaid
sequenceDiagram
  participant C as Caller
  participant R1 as Replica 1, slow for a moment
  participant R2 as Replica 2
  C->>R1: Read request
  Note over C: No answer by the 95th-percentile latency
  C->>R2: The same read, a second copy
  R2-->>C: Answer
  C->>R1: Cancel the first copy
  Note over C,R2: Only around 5% of requests ever send a second copy
```

**Only hedge idempotent reads.** Hedging a payment is how you charge someone twice.

**The everyday comparison:** you book a cab on one app. If no driver accepts in two minutes, you also try a second app. Then you cancel the slower one.

**A worked example (illustrative):** profile reads have a p95 of 40 ms and a p99 of 400 ms, because one replica in twenty pauses sometimes. You hedge at 40 ms, so the unlucky 5% get a second copy. The p99 falls to about 80 ms, for about 5% extra reads.

> **Boundary check:** hedging assumes the slowness is **random and only on some replicas**. If every replica is slow because the system is overloaded, a hedge adds 5% more load at the worst time. Give hedges a budget, and turn them off when load shedding starts. The cancel must also reach the server, or you pay for both copies ([more depth](#dp-resilience/h-pattern-hedging)).

### Backpressure

**Backpressure** means a part that is falling behind **tells its callers to slow down**. It does not keep storing more and more until it runs out of memory. Examples:

- a queue with a size limit that rejects when full
- a `429` with `Retry-After`
- a message consumer (reader) that stops taking new messages
- TCP's own flow control (the network slows the sender).

"Our queue in memory never says no," says Amit. "Isn't that friendly?"

"Until the memory is full," says Nisha. "Then it says no to everything, because the whole container is gone."

So the key is a **size limit on every buffer** (waiting area).

**The everyday comparison:** traffic lights where a small road joins a motorway. When the motorway is full, the lights hold cars back, so the motorway keeps moving. Without them, every car pushes in and the whole road stops.

**A worked example (illustrative):** the Feed service writes analytics events to a queue in memory, and a background task sends them.

- With no size limit, it grew by 50,000 events a second while the sender was stuck. Then the container ran out of memory.
- With a limit of 100,000 and "drop oldest", it lost some events but kept serving feeds.

> **Boundary check:** backpressure needs a caller that **can** slow down: a service, a consumer, TCP. A fan tapping "Buy" cannot. So for people, you either reject or show them a queue (the waiting room).

**Edge cases and exceptions:**

- **Prefetch hides the problem.** A consumer that has taken thousands of messages in advance looks busy while it is stuck. Keep prefetch small, so the message broker (the server that holds the queue) keeps the waiting messages.
- **Choose what a full buffer does:** block, drop the newest or drop the oldest. Analytics can be dropped. Payments must block and push back.

### When the cause is gone but the outage stays

A supplier was down for 90 seconds. It came back, but your service stayed broken for an hour. This is often called a **metastable failure**: the load that the failure created is now big enough to keep it alive.

**The everyday comparison:** one car brakes hard on a full motorway. It drives on after a moment, but the traffic jam stays, because new cars arrive faster than the front can leave.

The sum shows why. The numbers are for illustration.

| | Load each second | Capacity |
|---|---|---|
| Normal day | 800 | 1,000 |
| After the fault, each user tries three times | 2,400 | 1,000 |

The cause is gone, but 2,400 is still too much. So requests time out, and people and programs try again. An empty cache does the same: every request now goes to the slow database, and so the cache never fills.

To come out of it, waiting doesn't help. You must **break the loop**:

1. **Cut the load below capacity** for some minutes. Let in 40%, and refuse the rest quickly and politely.
2. **Switch off automatic retries**, or give them a budget.
3. **Throw away old work.** An answer for a user who left 60 seconds ago helps nobody.
4. **Fill the caches**, then let in more, step by step.

Prepare these switches on a quiet day. In the middle of the night nobody writes them well.

To find the danger early, look at your normal day. A service at 80% of its capacity has little room, so one small push can tip it over. The load test should include a short fault, and then check that the service recovers **alone**.

**The mistake:** you search for the cause for an hour. The cause ended long ago, and the retries are the outage now.

### Sending webhooks to other people's servers

A webhook is an HTTP call you make to someone else's server when something happens. PulseStream might send `order.paid` to a creator's own shop system. You don't control that server: it can be slow, broken or gone.

**The everyday example:** a courier tries to deliver a parcel and nobody answers. The courier comes back later, and after several days sends a note instead.

Delivery works in these steps.

1. **Save the event** with an outbox, in the same transaction as the change.
2. **Queue one delivery per endpoint**, not one per event. A failing shop then retries alone.
3. **Sign the message.** Send an ID, a timestamp and a signature made with a secret that only you two share.
4. **Call with a time limit.** A success status (2xx) means delivered. The receiver should save the message and answer at once.
5. **Retry** with longer and longer waits, plus jitter (a small random delay), over several days.
6. **Disable** an endpoint that keeps failing, and tell its owner another way, such as email.
7. **Offer a replay**, so the owner can ask for missed events after a fix.

The open Standard Webhooks specification names three headers. This shows them with made-up values.

```text
webhook-id: msg_8f2a            (same on every retry)
webhook-timestamp: 1798200000   (when this attempt was sent)
webhook-signature: v1,base64-hmac-of "id.timestamp.body"
```

The receiver checks the signature on the exact bytes it got. It refuses an old timestamp, and ignores an ID it has already handled. You can't promise exactly one delivery, or the right order. So send the object's ID and version, and let the receiver fetch the latest state.

**Protect yourself too.** A customer types the URL, so it could point at your own network. That attack is called SSRF (server-side request forgery). Send calls through a proxy that blocks internal addresses, from a network that can't reach your services. Also limit how many calls each endpoint has in progress.

**Use webhooks when** outside systems need to know soon and can accept calls. **Offer a list API as well**, because a receiver that was down for a week needs a way to catch up.

**The common mistake** is calling the customer's server inside your checkout request. Their slow server then makes your checkout slow. The second is one shared retry queue, where one dead shop delays everyone's messages.

### The Drop, replayed with the new design

Here is the same night with everything in this chapter in place:

1. **Edge:** Front Door WAF limits `/drops/checkout` per IP and blocks known bots. Suspicious traffic gets a challenge.
2. **Waiting room:** at 20:55, everyone gets a random place in the line. Bots no longer win by clicking faster.
3. **Gateway:** APIM allows each account 3 checkout tries per minute.
4. **Service:** the Checkout service has its **own** container app (bulkhead). Each instance allows 200 PaySetu calls in progress. A **leaky bucket** never sends more than PaySetu's 2,000 per second.
5. **Calls to PaySetu:** a 1.5-second timeout per try, at most 2 retries with full jitter, a retry budget of 10%, and a circuit breaker.
6. **Idempotency keys** on every payment call, so a retry cannot charge twice.
7. **Load shedding:** at 85% load, recommendations and analytics are dropped first.
8. **Clients:** the mobile app no longer retries checkout itself. It shows "You're in the queue" and obeys `Retry-After`.

Result in the next Drop: PaySetu became slow again. The breaker opened for 30 seconds. Buyers saw "Payment is busy, we're holding your pair for 5 minutes". And **the feed kept working normally**.

> **Mini-challenge:** Meera gives you budget for only **one** change before next week's Drop. Which line of the replay do you choose, and why?

<details><summary>Answer</summary>

Lines 5 and 8 together: retry at one layer with a budget, and stop the app from retrying. That cuts the worst case from 48 calls per tap to about 1.2. Those 48 calls are what broke PaySetu.

Line 4 (Checkout in its own app) is a strong second choice: it alone keeps the feed up.

</details>

## Trade-offs and alternatives

Every tool here can also do harm. So read the row **When NOT to use** first.

### Rate limiting

| | |
|---|---|
| **Why** | Protect capacity, be fair, keep contracts, control cost |
| **When to use** | Every public endpoint; every call to a paid or weak dependency |
| **When NOT to use** | Internal calls that already have concurrency limits and bulkheads may not need a second rate limit. Do not rate-limit health probes (checks that ask "are you alive?"). |
| **Advantages** | Stops floods early and cheaply; cost you can predict |
| **Disadvantages** | Real users get blocked if limits are wrong; per-IP limits hit shared networks |
| **Hidden costs** | Redis load at high RPS; tuning work; support tickets from partners; a Redis outage forces a fail-open or fail-closed decision |

### Retries

| | |
|---|---|
| **Why** | Recover from short faults without the user noticing |
| **When to use** | Idempotent actions and short-lived error codes, with backoff, jitter and a budget |
| **When NOT to use** | Actions that are not safe to repeat and have no key; overload errors without backoff; at more than one layer |
| **Advantages** | Hides short problems; cheap to add |
| **Disadvantages** | Makes overload worse; adds delay |
| **Hidden costs** | Retry storms (floods of retries) that multiply across layers; actions done twice |

"But the SDK retries by itself," says Amit. "That's free."

"It's free because nobody sees it," says Suresh. "The app retried, the gateway retried, and the SDK did it silently behind them. That's how we got to 48."

### Circuit breakers

| | |
|---|---|
| **Why** | Stop wasting resources on a dependency that is down, and give it time to recover |
| **When to use** | Every remote dependency with a fair amount of traffic |
| **When NOT to use** | Very few calls (not enough data to judge), or where every call must be tried |
| **Advantages** | Fails fast; protects threads and connections; helps the dependency recover |
| **Disadvantages** | Hard to tune; can open on a partial outage and cut off the healthy part too |
| **Hidden costs** | Needs a fallback plan for the open state, or users just see errors sooner |

For example, "circuit open" helps no buyer. "Payment is busy, we're holding your pair for 5 minutes" does. Somebody has to write that sentence before the night of the sale.

### Bulkheads

| | |
|---|---|
| **Why** | Keep a failure inside one section |
| **When to use** | Any service that calls several dependencies with different reliability; work with mixed priorities |
| **When NOT to use** | Very small services where splitting pools wastes capacity |
| **Advantages** | One slow dependency cannot bring everything down |
| **Disadvantages** | Some pools sit unused while others are full |
| **Hidden costs** | More settings and more deployments to run |

### Load shedding and degradation

| | |
|---|---|
| **Why** | Serve the most important work when you cannot serve all of it |
| **When to use** | Any system that can get more demand than capacity, like Drops and launches |
| **When NOT to use** | Shedding without priorities is just random failure |
| **Advantages** | Keeps the most important parts working; recovers faster |
| **Disadvantages** | Some users get a worse experience on purpose |
| **Hidden costs** | Work to set priorities; fallbacks that stop working if not tested |

### Hedged requests

| | |
|---|---|
| **Why** | Cut the slow tail caused by replicas that are sometimes slow |
| **When to use** | Idempotent reads from several copies, where p99 matters |
| **When NOT to use** | Writes, payments, anything that changes data; when the backend is overloaded (hedging adds load) |
| **Advantages** | Much better p99 for a few percent extra load |
| **Disadvantages** | Extra load; needs a way to cancel |
| **Hidden costs** | Without a limit, can break a backend that is already very busy |

"What does it cost when we are ten times bigger?" asks Meera.

"Still about 5% more reads," says Suresh. "But 5% of a much bigger number. So it gets a budget, too."

### How to choose: the rule

> - Limit at the **edge** for floods, at the **gateway** for contracts and at the **service** for real cost.
> - Give every call a **timeout** based on its p99.
> - Retry at **one** layer, with **full jitter** and a **budget**, and only work that is safe to repeat.
> - Put a **breaker** and a **bulkhead** around every important dependency.
> - Decide **before** it happens what to shed and what simpler answer to give.

## The Azure blueprint and code

Follow one checkout from top to bottom. It has to pass the edge, the gateway and the limiter of the service before PaySetu hears of it.

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    FD["Azure Front Door Premium<br/>WAF rate-limit rules, bot protection"]
  end
  subgraph GW["Gateway"]
    APIM["API Management<br/>rate-limit-by-key, quota-by-key"]
  end
  subgraph APPS["Azure Container Apps - separate apps as bulkheads"]
    CK["Checkout API<br/>ASP.NET Core limiter, Polly pipeline,<br/>leaky bucket to PaySetu"]
    FEED["Feed API<br/>shedding and fallbacks"]
  end
  REDIS["Azure Managed Redis<br/>distributed rate-limit counters"]
  PAY["PaySetu - external payments"]
  FD --> APIM
  APIM --> CK
  APIM --> FEED
  CK --> REDIS
  CK -->|"timeout, retry with jitter, breaker"| PAY
```

### Edge: Front Door WAF rate-limit rule

This is the Bicep (Azure's setup-as-code language) shape for a WAF policy with a custom rate-limit rule. Check the current API version and the grouping options.

> **Boundary check:** edge limits are counted near where the traffic arrives. So a client spread over several edge locations may go over the limit. Use the WAF limit as flood protection, not as an exact business limit (check the current Front Door docs on how counts are added together).


```bicep
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafPulseProd'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Prevention' }
    customRules: {
      rules: [
        {
          name: 'DropCheckoutPerClientIp'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 60
          matchConditions: [
            { matchVariable: 'RequestUri', operator: 'Contains', matchValue: [ '/api/drops/checkout' ] }
          ]
          action: 'Block'
        }
      ]
    }
    managedRules: {
      managedRuleSets: [
        { ruleSetType: 'Microsoft_DefaultRuleSet', ruleSetVersion: '2.1', ruleSetAction: 'Block' }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.0' }
      ]
    }
  }
}
```

### Gateway: API Management policies

Limits per user and quotas per partner (more on APIM in [Services Chapter 7](#services-gateways)):

```xml
<inbound>
  <base />
  <!-- 3 checkout attempts per minute per signed-in user (falls back to IP before login) -->
  <rate-limit-by-key calls="3"
                     renewal-period="60"
                     counter-key="@(context.Request.Headers.GetValueOrDefault("x-user-id", context.Request.IpAddress))"
                     increment-condition="@(context.Response == null || context.Response.StatusCode != 429)"
                     retry-after-header-name="Retry-After"
                     remaining-calls-header-name="X-RateLimit-Remaining" />
  <!-- Partner keys: 100,000 calls per day -->
  <quota-by-key calls="100000"
                renewal-period="86400"
                counter-key="@(context.Subscription?.Id ?? "anonymous")" />
</inbound>
```

> **Watch out!** When APIM runs in several regions, rate-limit counts may be kept per region or synced only roughly. Treat gateway limits as **approximate**. Keep exact limits (like "one pair per account") in the strongly consistent order step. Check the current APIM documentation for how counters work in your tier.

### Service: ASP.NET Core's four built-in limiters

ASP.NET Core includes rate-limiting middleware (code that runs on every request). It has **fixed window**, **sliding window**, **token bucket** and **concurrency** limiters. It can also split limits per user:

```csharp
// Shape only: Microsoft.AspNetCore.RateLimiting (built into ASP.NET Core).
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, ct) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out TimeSpan retryAfter))
            context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
        await context.HttpContext.Response.WriteAsync("Slow down a little and try again.", ct);
    };

    // 1. Fixed window: daily export limit per user
    options.AddPolicy("export-daily", http => RateLimitPartition.GetFixedWindowLimiter(
        UserKey(http), _ => new FixedWindowRateLimiterOptions
        { PermitLimit = 20, Window = TimeSpan.FromDays(1), QueueLimit = 0 }));

    // 2. Sliding window: comments, no burst at window edges
    options.AddPolicy("comments", http => RateLimitPartition.GetSlidingWindowLimiter(
        UserKey(http), _ => new SlidingWindowRateLimiterOptions
        { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), SegmentsPerWindow = 6, QueueLimit = 0 }));

    // 3. Token bucket: general API traffic, people's bursts are fine
    options.AddPolicy("api", http => RateLimitPartition.GetTokenBucketLimiter(
        UserKey(http), _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 20, TokensPerPeriod = 2, ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            AutoReplenishment = true, QueueLimit = 0
        }));

    // 4. Concurrency: at most 2,000 checkouts in progress on this instance, short queue
    options.AddConcurrencyLimiter("checkout-inflight", o =>
    {
        o.PermitLimit = 2000;
        o.QueueLimit = 200;
        o.QueueProcessingOrder = QueueProcessingOrder.NewestFirst;   // newest first (LIFO) under pressure
    });
});

static string UserKey(HttpContext http) =>
    http.User.FindFirst("sub")?.Value ?? http.Connection.RemoteIpAddress?.ToString() ?? "anon";

var app = builder.Build();
app.UseRateLimiter();

app.MapPost("/api/comments", PostComment).RequireRateLimiting("comments");
app.MapPost("/api/drops/checkout", Checkout).RequireRateLimiting("checkout-inflight");
```

> **Aha!** These built-in limiters work **per instance** (in memory). For limits that must hold across all instances, use the Redis Lua scripts above. Or put the global limit at APIM and keep these as a fast local backup.

### Calls to PaySetu: the resilience pipeline

The algorithms you learned fit directly into a `Microsoft.Extensions.Http.Resilience` pipeline, a chain of protection steps (built on Polly v8). [Services Chapter 5](#services-resilience) explains the library in detail. Here is the setup that follows this chapter's rules:

```csharp
// Shape only: Microsoft.Extensions.Http.Resilience and Polly v8.
builder.Services.AddHttpClient<PaySetuClient>(c => c.BaseAddress = new Uri("https://api.paysetu.example"))
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        MaxConnectionsPerServer = 200,               // bulkhead: this dependency gets its own pool
        PooledConnectionLifetime = TimeSpan.FromMinutes(2)
    })
    .AddResilienceHandler("paysetu", pipeline =>
    {
        // Outer step: the total time for the whole call, including retries
        pipeline.AddTimeout(TimeSpan.FromSeconds(4));

        // Bulkhead for calls at once: the 201st call fails fast and does not wait in a queue
        pipeline.AddConcurrencyLimiter(permitLimit: 200, queueLimit: 0);

        // Retry at this one layer only: 2 retries, doubling delay with jitter
        pipeline.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 2,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            Delay = TimeSpan.FromMilliseconds(200)
        });

        // Circuit breaker: open at 50% failures over 10 s once at least 50 calls were seen
        pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,
            MinimumThroughput = 50,
            SamplingDuration = TimeSpan.FromSeconds(10),
            BreakDuration = TimeSpan.FromSeconds(15)
        });

        // Inner step: each try gets 1.5 s (just above PaySetu's healthy p99)
        pipeline.AddTimeout(TimeSpan.FromMilliseconds(1500));
    });
```

These are the layers a PaySetu call goes through, from the outside in:

```mermaid
flowchart TB
  CALL["Checkout calls PaySetu"] --> T1["Total timeout<br/>4 seconds, retries included"]
  T1 --> CL["Concurrency limiter<br/>200 in flight, the 201st fails fast"]
  CL --> RT["Retry<br/>up to 2 more attempts, backoff with jitter<br/>each attempt passes the layers below"]
  RT --> CB["Circuit breaker<br/>opens at 50% failures over 10 s, once 50 calls are seen"]
  CB --> T2["Attempt timeout<br/>1.5 seconds per try"]
  T2 --> POOL["Its own connection pool<br/>200 connections"]
  POOL --> PAY["PaySetu"]
  CB -.->|"while open: fail instantly"| CALL
```

And every payment call carries an **idempotency key**, so the retries above can never charge twice:

```csharp
var request = new HttpRequestMessage(HttpMethod.Post, "/v1/payments")
{
    Content = JsonContent.Create(payment)
};
request.Headers.Add("Idempotency-Key", $"order-{orderId}-attempt-group-1");
```

### Distributed limits: Azure Managed Redis

- Use **Azure Managed Redis** for the shared counters, with **Entra ID** (Azure's login system) and private endpoints (private network addresses).
- If Redis also holds your cache, put rate-limit keys in their **own** database or instance. Then a sudden flood of cache requests cannot block the rate limiter.
- Set a **TTL** (time to live, then auto-delete) **on every rate-limit key**, as the Lua scripts above do. Then unused callers do not fill the memory.
- Watch **server load and operations per second**. At very high request rates, rate limiting can become Redis's biggest job.

### Production guardrails

Twelve points. "How many of them did we have on Drop night?" asks Meera.

"Half of one," says Suresh. "The app had a timeout. But it was 10 seconds, and PaySetu normally needs 300 ms."

- [ ] Every public endpoint has a rate-limit rule at the right layer, and a written limit.
- [ ] Rejections return `429` with `Retry-After`, never `503`.
- [ ] Shared counters use **atomic Lua scripts** and the **Redis server clock**.
- [ ] If Redis is down, the system uses low **local** limits (decided and tested).
- [ ] Every outgoing call has a **timeout** based on the dependency's p99, and deadlines are passed on.
- [ ] Retries happen at **one** layer, use **full jitter**, have a **budget**, and only cover actions that are safe to repeat or have a key.
- [ ] Every important dependency has its own **circuit breaker** and **bulkhead** (pool or concurrency limit).
- [ ] Endpoints are marked with a **priority**, and load shedding drops the lowest first.
- [ ] Every feature has a **tested** simpler mode, switched on in game days.
- [ ] Hedging is used only for idempotent reads, with a limit on extra load.
- [ ] Every queue and buffer has a **size limit**.
- [ ] Mobile and web clients obey `Retry-After` and do not add their own blind retries.

## Back-of-the-envelope

"How much Redis do we pay for," asks Meera, "only to be able to say no?"

### How much Redis does rate limiting at 1 million requests per second need?

PulseStream at peak has **1,000,000 API requests per second**. A shared token bucket checks every one.

**Operations:** one Lua call per request = **1,000,000 script runs per second**.

- One Redis shard (one part of a split Redis) usually handles about **100,000 to a few hundred thousand simple operations per second**.
- Lua scripts cost more than a simple `INCR`.
- Test your own tier. For this estimate, assume ~100,000 script calls per shard per second:

```text
1,000,000 / 100,000 = ~10 shards
  (just for rate limiting, before headroom)
With 2x headroom    = ~20 shards
```

**With the local-lease mixed design** (each instance borrows 10 tokens at a time):

```text
1,000,000 / 10 = 100,000 script calls per second
               = ~1-2 shards
```

That is **10× less**, for a small loss of accuracy.

**Memory for token buckets:** each bucket is a small hash (two fields plus the cost of the key), about **100 bytes** in practice. Say 50 million users are active before the buckets expire:

```text
50,000,000 x 100 bytes = 5 GB
```

"5 GB is nothing," says Amit. "Then let's take the exact one, the log, for everybody."

"Multiply first," says Nisha.

**Memory for sliding-window logs** with a limit of 100 per minute: each entry is one item in a sorted set (~16 bytes of data or more, plus extra). Say ~50 bytes per entry, and up to 100 entries per user:

```text
50,000,000 users x 100 entries x 50 bytes = 250 GB
```

That is why sliding-window **logs** are used only for important actions with low limits. The **counter** or **token bucket** types handle everything else.

### How bad is a retry storm?

With retries at three layers (3, 2 and 3 retries):

```text
attempts per user action = (1 + 3) x (1 + 2) x (1 + 3) = 48
```

With retries at one layer only, and a retry budget that limits retries to 10% of requests (Rule 4), the worst case is:

```text
attempts per user action <= 1 + 0.10 = 1.1
  (on average, even when every call fails)
```

The load drops from 48× to about 1.1×. That one change would have kept PaySetu healthy on Drop night.

## Production war stories

In each of these three stories, the protection itself did the damage.

> **Production war story: the university that couldn't buy sneakers.** PulseStream's first per-IP limit was 60 checkouts per minute per IP. During a Drop, it blocked a whole university, because thousands of students shared one public IP. Meanwhile the bot network used many home IPs, with fewer than 5 requests per IP. **Fix:** per-IP limits at the edge only against floods (thousands per minute). The real limits are **per verified account**, at the gateway and in the order step.

> **Production war story: the breaker that never closed.** The search dependency's circuit breaker had a break time of 60 seconds. When half-open, it allowed just **one** trial call. That call hit an empty cache and took 3 seconds. This was longer than the timeout per try, so the breaker opened again. This happened again and again. Search stayed "down" for 40 minutes after the dependency had fully recovered. **Fix:** half-open now allows a small group of trial calls and judges the share that fail. Trial calls also get a longer timeout.

> **Production war story: the health check that got rate-limited.** A new global limiter was added to **every** web address, including `/healthz` (the health check). Under load, the load balancer's health checks got 429. So servers were marked unhealthy and removed. The other servers got more load, and more checks failed. Healthy servers were removed one after another. **Fix:** health and readiness addresses are clearly left out of rate limiting and load shedding.

## Interview corner

Answer aloud first, then compare. Name the tool, and then the night when it was missing. For example: "One tap became 48 calls, because three layers retried."

**Q: Token bucket vs leaky bucket: what's the difference?**
A: A token bucket allows bursts up to its capacity and keeps an average rate. A leaky bucket (queue type) makes the output a fixed, smooth rate by holding requests in a queue. Use a token bucket for APIs that people use. Use a leaky bucket in front of a weak service with a strict rate limit.

**Q: Why is a fixed window limiter unfair at the boundary?**
A: A caller can send the full limit at the end of one window, and again at the start of the next. So up to twice the limit passes in a short time. A sliding window log or counter fixes this.

**Q: How do you implement a rate limiter across 300 servers?**
A: Keep the shared count in Redis, using an atomic Lua script with the Redis server's clock. You can also lease tokens to each server to cut Redis traffic. Decide before what happens when Redis is down: fail open to local limits.

**Q: What is a retry storm and how do you prevent one?**
A: A retry storm is retries that multiply the load on a dependency that is already struggling, often across several layers. To prevent it, retry at one layer only and use exponential backoff with full jitter. Also set a retry budget, use idempotency keys, and add a circuit breaker.

**Q: What's the difference between a circuit breaker and a bulkhead?**
A: A breaker stops calling a dependency that is failing. A bulkhead limits how much of your resources any one dependency can use. You need both: the breaker reacts to failure, and the bulkhead holds slowness inside one area.

More practice: [Tier 1](#sd-interview-tier1) covers rate-limiting basics. [Tier 2](#sd-interview-tier2) covers shared limits and retry design. [Tier 3](#sd-interview-tier3) covers overload and cases where one failure causes many more.

## Check your understanding

1. Which algorithm lets Raju open the app with 15 requests in 300 ms but stops a script at 2,000 a minute?

<details><summary>Answer</summary>

A token bucket with a small capacity (B = 20) and a modest refill (r = 2 per second). It allows a person's burst and keeps the average rate.

</details>

2. What happens if 300 API instances each run their own in-memory limit of 100 per minute for the same caller?

<details><summary>Answer</summary>

The caller can get up to 30,000 per minute. Shared limits need a shared count. This is usually an atomic Lua script in Redis, or a lease design where you know how far it can go over.

</details>

3. A PaySetu payment call times out after 1.5 seconds. Did the payment fail?

<details><summary>Answer</summary>

You do not know. A timeout ends your waiting, not PaySetu's work. Retry only with the same idempotency key, or check the payment's status.

</details>

4. The app retries 3 times and the SDK retries 2 times. How many calls can one tap cause, and what's the fix?

<details><summary>Answer</summary>

(1 + 3) x (1 + 2) = 12. Retry at one layer only, next to the dependency, with full jitter and a budget.

</details>

5. Checkout and feed have separate connection pools but the feed still slows when PaySetu is slow. Which would you choose: a bigger feed pool, or Checkout in its own container app?

<details><summary>Answer</summary>

Its own container app. A bigger pool does not help if the shared resource is threads or CPU. A separate deployment is the strongest bulkhead.

</details>

## Key takeaways

- **Five algorithms:** token bucket (APIs with bursts), leaky bucket (smooth flow to a weak service), fixed window (long limits). Also sliding window log (exact, low limits) and sliding window counter (accurate and cheap).
- **Shared limits** need atomic Redis Lua scripts that use the server's clock, plus a plan for when Redis is down.
- **Limit in layers:** edge for floods, gateway for contracts, service for real cost, and the calling side for partners' limits.
- **Every call gets a timeout** based on p99, and deadlines are passed to the next services.
- **Retry at one layer**, with full jitter, a budget, and only for actions that are safe to repeat or have a key.
- **Breakers** stop calls to a failing service. **Bulkheads** stop a failing service from using up everything.
- **Shed by priority, give simpler answers when needed, and limit every buffer.**
- **Hedge** only idempotent reads, to cut the slow tail.

## Next steps

- [Chapter 9 · IDs, locks, consensus and clocks](#sd-coordination)
- [Chapter 6 · Distributed caching](#sd-caching)

## Sources

- Google, *Site Reliability Engineering* (O'Reilly), chapters 21 "Handling Overload" (client-side adaptive throttling) and 22 "Addressing Cascading Failures".
- Marc Brooker, "Exponential Backoff And Jitter" (AWS Architecture Blog) and "Timeouts, retries, and backoff with jitter" (Amazon Builders' Library).
- Ben Maurer, "Fail at Scale: Reliability in the face of rapid change" (ACM Queue, 2015): adaptive LIFO and controlled delay for RPC queues.
- Kathleen Nichols and Van Jacobson, "Controlling Queue Delay" (ACM Queue, 2012): CoDel.
- Jeffrey Dean and Luiz André Barroso, "The Tail at Scale" (Communications of the ACM, 2013): hedged requests.
- Michael T. Nygard, *Release It!* (Pragmatic Bookshelf): circuit breakers, bulkheads, timeouts.
- Cloudflare blog, "How we built rate limiting capable of scaling to millions of domains": the sliding window counter approximation.
- Alex Xu, *System Design Interview*, volume 1, chapter "Design a Rate Limiter".
- IETF HTTPAPI working group, "RateLimit header fields for HTTP" (Internet-Draft; check the latest version).
- Microsoft Learn: "Rate limiting middleware in ASP.NET Core", "Build resilient HTTP apps: key development patterns" (Microsoft.Extensions.Http.Resilience), Polly documentation (pollydocs.org).
- Microsoft Learn: "Web Application Firewall rate limiting for Azure Front Door", "Bot protection rule set", API Management `rate-limit-by-key` and `quota-by-key` policy references.
- Azure Architecture Center: "Rate Limiting pattern", "Circuit Breaker pattern", "Bulkhead pattern", "Retry pattern", "Throttling pattern", "Queue-Based Load Leveling pattern".
- Standard Webhooks, [the specification](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md): headers, signatures, retries and protection against SSRF.
