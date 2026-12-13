---
title: Chapter 8 · Rate limiting and fault tolerance
track: System Design
date: 2026-12-01
summary: The five rate-limiting algorithms with code and Redis Lua scripts for distributed limits, then the fault-tolerance toolkit (timeouts and deadlines, retries with jitter and budgets, circuit breakers, bulkheads, load shedding, hedging and backpressure) on Azure.
---

## In short

Every system has a maximum speed. **Rate limiting** decides, at the front door, who gets to use that capacity and how fast. **Fault tolerance** decides what happens inside when a dependency gets slow or fails, so that one sick component doesn't drag everything else down with it. Get these wrong and a busy day turns into an outage you caused yourself: retries multiply load, slow calls pile up, and a problem in payments takes out the home feed.

> **Related tracks:** [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## The scaling crisis

### 20 million users, a headphone Drop, and the outage PulseStream inflicted on itself

PulseStream is at **20 million users** and growing fast. Ishaan Kapoor has lined up Anushka Rathore's second Drop: a limited headphone colourway, **20,000 units**, 9 p.m. India time. After the oversold-sneakers fiasco ([Chapter 7](#sd-consistency)), stock is now strongly consistent. Nobody is worried about overselling. They should have been worried about something else.

It's 20:55 in the war room. One wall shows the Drop page counter ticking past five million. Another shows a single green line: PaySetu, healthy, 300 ms. Ishaan is pacing with untouched chai. "Twenty thousand pairs," he says. "Gone in ninety seconds. Watch." Nikhil isn't watching the counter. He's watching the sign-up graph, which has a shape he doesn't like.

The checkout path at the time looked like this:

- The **mobile app** calls the API with a 10-second timeout and **retries 3 times** on any error or timeout.
- **API Management** in front of the API **retries twice** on a 5xx.
- The **Checkout service** calls the payment provider, **PaySetu** (a made-up provider), through its SDK, which **retries 3 times** by default with no delay.
- The Checkout service and the **Feed service** run in the same container app and share **one HTTP connection pool** and **one thread pool**.

**20:59.** 6.2 million people are on the Drop page. Nikhil Bose, the SRE lead, notices something odd: **71% of requests to `/drops/checkout` come from 400,000 accounts created in the last 48 hours**. Bots.

**21:00:00.** The Drop opens. 180,000 checkout requests per second hit the API, about **six times** the load test.

**21:00:20.** PaySetu, swamped by every retailer's evening traffic plus PulseStream's spike, slows down. Its p99 latency climbs from 300 ms to **8 seconds**.

**21:00:35.** Each slow PaySetu call holds a connection and a thread for 8 seconds. The shared pool runs dry. **The feed starts timing out too**, even though the feed has nothing to do with payments.

**21:00:45.** The retries kick in, at every layer at once. One user tap becomes up to **(1 + 3) × (1 + 2) × (1 + 3) = 48 calls** to PaySetu. Retries have no delay, no jitter, no budget. Load on the already-failing dependency multiplies.

**21:01:30.** PaySetu starts returning 503 to PulseStream, rate-limiting it as an abusive client. Checkout success drops to 4%.

**21:03.** The home feed, search and profile pages are down for **everyone**, worldwide, because they share the starved pool with checkout.

> "We didn't get DDoSed," Nikhil says during the review. "We DDoSed ourselves, and then we DDoSed PaySetu, and then PaySetu defended itself against us."
>
> Siddharth Nair, who leads Core Platform, adds: "And the feed went down because it was standing next to checkout."
>
> Ira Deshpande writes the actions on the whiteboard: **limit at the door, cap the retries, fail fast, isolate the pools, shed what we can't serve.**

That whiteboard is this chapter.

## The core mechanism in plain English

Picture a hospital emergency department on a festival night. At the door, triage decides who comes in and how fast: that's **rate limiting**. Inside, if the X-ray machine breaks, doctors route around it rather than all queueing at the X-ray room: that's **fault tolerance**. Both answer one question: **when demand or failure exceeds what you can handle, who decides what gets dropped?** Decide in advance, or the overload decides for you, and it always chooses "everything, slowly".


## Part A: Rate limiting

### Why limit at all?

A rate limiter answers one question for every request: **"Should this caller be allowed to do this, right now?"** You need one because:

1. **Protection:** no single client, bot or bug can consume all the capacity.
2. **Fairness:** 6 million fans each get a fair chance; 400,000 bots don't get 71% of the checkout.
3. **Cost control:** expensive operations (payments, AI calls, SMS) are capped.
4. **Contracts:** partners and API keys get the quota they paid for.
5. **Self-defence:** a retry storm from your own app is still a storm.

**The analogy:** a nightclub bouncer with a clicker. The bouncer doesn't care why you want in; they care how many are inside and how fast people are arriving.

**A worked example (illustrative numbers):** on Drop night, checkout capacity was about 30,000 requests per second, and 180,000 arrived. With no limiter, bots sent 71% of requests, so fans got roughly 29% of the slots. With a limit of 3 checkout attempts per minute per account, 400,000 bot accounts can send at most 400,000 x 3 / 60 = 20,000 requests per second between them.

> **Boundary check:** a rate limiter rations capacity; it doesn't create any, or stop a failure spreading inside. That's Part B's job.



Here are the five classic algorithms. For each: the idea, the algorithm in plain words, a picture, the code, and its honest pros and cons.

### Algorithm 1: Token bucket

**The idea:** each caller has a bucket that holds up to **B** tokens. Tokens drip in at a steady rate **r** per second. Each request takes one token. No token, no entry.

**The analogy:** a parking meter that slowly fills with free minutes. You can save up for a burst, but only up to the meter's size.

**The algorithm in plain words:**

1. Store two numbers per caller: `tokens` and `lastRefillTime`.
2. When a request arrives, work out how much time passed since `lastRefillTime`.
3. Add `elapsed × r` tokens, but never more than the capacity **B**.
4. If `tokens >= 1`, subtract one and **allow** the request.
5. Otherwise **reject** it, and tell the caller how long until the next token: `(1 − tokens) / r` seconds.
6. Save `tokens` and `now` as the new `lastRefillTime`.

```mermaid
flowchart TB
  R["Refill: r tokens per second"] --> B["Bucket<br/>holds up to B tokens"]
  REQ["Request arrives"] --> Q{"At least one token?"}
  B -.->|"tokens available"| Q
  Q -->|"yes: take one"| OK["Allow"]
  Q -->|"no"| NO["Reject with 429<br/>Retry-After = time to next token"]
```

```csharp
// Shape only. An in-memory token bucket for one caller (not thread-safe by itself; lock or use one per partition).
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
| Allows short **bursts** (up to B) while enforcing an average rate r | Two parameters to tune, which people often get wrong |
| Tiny memory: two numbers per caller | A full bucket lets a burst of B through at once, which may hurt a fragile backend |
| Easy to compute retry-after | Needs care with clocks when distributed |

**Memory:** about 16 bytes of state per caller, plus key overhead.

> **Aha!** Token bucket is the default for user-facing APIs because **humans are bursty**. Kunal opens the app and it fires 15 requests in 300 ms, then nothing for a minute. A token bucket with B = 20 and r = 2 per second welcomes that pattern while still stopping a script that sends 2,000 requests a minute.

**A worked example:** Kunal's bucket has B = 20 and r = 2 per second.

| Time | What happens | Tokens after |
|---|---|---|
| 21:00:00.000 | Opens the app: 15 requests in 300 ms | 20 - 15 + about 0.6 refill = 5 |
| 21:00:10 | Ten quiet seconds refill 20 tokens, capped at B | 20 |
| 21:00:10 to 21:01:10 | A script on Kunal's key sends 2,000 requests | Allowed: 20 + 2 x 60 = 140. Rejected: 1,860 |

> **Boundary check:** a token bucket caps each **caller**, not the **total**. A million well-behaved callers each using their fair share can still exceed your capacity. You need a global limit or load shedding for that.

**Edge cases and exceptions:**

- **New keys start full.** 400,000 fresh bot accounts x 20 tokens = 8 million "free" requests at 21:00:00. Give unverified accounts a smaller bucket.
- **Costly calls can take several tokens** (the Lua script's `want` argument), so a checkout weighs more than a like.

> **Mini-challenge:** Ishaan asks for B = 1,000 for Drop night, "so fans never see a 429". Every account has been idle all day. What does the backend see at 21:00:00?

<details><summary>Answer</summary>

Every idle account may burst 1,000 requests in the first second: the limiter is off exactly when you need it. Keep B near a real human burst (about 20) and protect fans with a waiting room instead.

</details>

### Algorithm 2: Leaky bucket

There are two flavours, and interviewers love it when you know both.

**As a queue:** requests go into a bucket (a FIFO queue) of fixed size. They **leak out** to the backend at a constant rate. If the bucket is full, new requests are dropped.

**The analogy:** a funnel. Pour as fast as you like; it drips out at one steady speed, and if you pour too fast it overflows.

**The algorithm in plain words (queue version):**

1. When a request arrives, if the queue has room, add it; otherwise reject it.
2. A worker takes one request off the queue every `1/r` seconds and sends it to the backend.

**As a meter:** no actual queue. You track a "water level" that drains at rate r; each request adds one unit; if the level would overflow capacity, reject. This version is mathematically the **mirror image of the token bucket** and behaves almost identically.

```mermaid
flowchart TB
  IN["Bursty incoming requests"] --> Q{"Room in the bucket?"}
  Q -->|"no"| DROP["Reject"]
  Q -->|"yes"| BUCKET["Queue - fixed size"]
  BUCKET -->|"leaks at a constant rate r"| BACK["Backend sees a smooth,<br/>steady stream"]
```

| Pros | Cons |
|---|---|
| **Smooths** traffic perfectly: the backend sees a constant rate | Queue version adds **latency** (requests wait) |
| Great in front of fragile systems with a hard rate limit, like a partner API | Bursts aren't served faster even when capacity exists |
| Simple to reason about | A full queue of old requests can starve new ones; stale requests may time out while queued |

**PulseStream uses it for:** calls **to** PaySetu. PaySetu's contract allows 2,000 calls per second; a leaky bucket in front of the client guarantees PulseStream never exceeds it, however bursty checkout gets.

**A worked example (illustrative):** 6,000 checkout payments arrive in one second. The leak rate is 2,000 per second and the queue holds 3,000. 2,000 go out, 3,000 wait (the last for about 1.5 seconds) and 1,000 are rejected at once. So queue size is never a free choice: **queue size = leak rate x the longest wait the caller will accept**. Here, 2,000 x 1.5 s = 3,000.

> **Boundary check:** a leaky bucket turns overload into **latency**. That's ideal when callers can wait, and harmful when they can't. If the queue wait exceeds the client's deadline, you are smoothly delivering requests nobody is waiting for.

**Edge cases and exceptions:**

- **One bucket per instance multiplies the rate.** 50 instances each leaking 2,000 per second send 100,000 per second to PaySetu. Divide the contract by the instance count (and recompute on autoscale), or hold the bucket in Redis.

### Algorithm 3: Fixed window counter

**The idea:** divide time into fixed windows (say, each minute). Count requests per caller per window. Over the limit, reject until the next window starts.

**The everyday analogy:** a monthly mobile data allowance. Use it all on the 30th, and on the 1st you get a full new one, however hard you used it yesterday.

**The algorithm in plain words:**

1. Compute the window number: `floor(now / windowLength)`.
2. Increment the counter for `caller + window`.
3. If the counter is above the limit, reject.
4. Let the counter expire after the window ends.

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
| Simplest possible: one counter per caller per window | **Boundary burst:** up to **2×** the limit can pass around a window edge |
| Tiny memory; one `INCR` in Redis | Everyone's window resets at the same instant, causing a synchronised surge |
| Easy to explain to customers ("1,000 calls per hour") | Coarse: a caller blocked at second 2 waits 58 seconds |

**PulseStream uses it for:** long-period quotas where the edge burst doesn't matter, like "10,000 API calls per day" for partner keys.

**Edge cases and exceptions:**

- **Which midnight?** A "daily" window in UTC resets at 05:30 in India. Document the time zone, or use a rolling 24-hour window.
- **The synchronised reset.** Every partner's queued batch jobs fire the instant quotas renew. Offset each key's window start by a hash of the key.

### Algorithm 4: Sliding window log

**The idea:** keep a log of the **timestamp of every allowed request** per caller. On each request, throw away timestamps older than the window, count what's left, and decide.

**The everyday analogy:** a gym's sign-in sheet with a rule of "three visits in any seven days". At the desk, the receptionist crosses out entries older than a week and counts what's left. Exact, fair, and the sheet gets long for busy members.

**The algorithm in plain words:**

1. Remove all timestamps older than `now − window`.
2. Count the remaining timestamps.
3. If the count is below the limit, add `now` to the log and allow.
4. Otherwise reject. The retry-after time is when the oldest timestamp falls out of the window.

```mermaid
flowchart TB
  A["Request at time now"] --> B["Drop timestamps older<br/>than now minus window"]
  B --> C{"Count below the limit?"}
  C -->|"yes"| D["Add now to the log<br/>Allow"]
  C -->|"no"| E["Reject<br/>Retry when the oldest entry expires"]
```

| Pros | Cons |
|---|---|
| **Exact**: no boundary burst, ever | **Memory heavy:** stores one entry per request, so up to `limit` entries per caller |
| Precise retry-after | More CPU per request (trim and count) |
| Works for any window length | Expensive at high limits (a limit of 10,000 per hour means 10,000 entries per caller) |

**PulseStream uses it for:** low-limit, high-value actions where exactness matters: "5 password attempts per 15 minutes", "3 Drop checkout attempts per minute per account".

**Edge cases and exceptions:**

- **Member ids must be unique.** A sorted set overwrites a repeated member, so using `now` as the id lets a bot's same-millisecond requests count as one. That's why the script takes a unique id in `ARGV[3]`.

### Algorithm 5: Sliding window counter

**The idea:** the clever compromise. Keep only **two counters**: the current window and the previous one. Estimate the count in the sliding window by **weighting** the previous window by how much of it still overlaps.

**The everyday analogy:** a train guard estimating how many people boarded "in the last hour" from two numbers: the count for the previous hour and the count so far this hour. If you're a quarter of the way into this hour, assume three quarters of last hour's passengers still count.

**The algorithm in plain words:**

1. Find the current window's counter `curr` and the previous window's counter `prev`.
2. Work out how far into the current window you are, as a fraction `f` (0 to 1).
3. Estimate: `estimated = prev × (1 − f) + curr`.
4. If `estimated` is below the limit, increment `curr` and allow; otherwise reject.

```text
Limit 100 per minute. Now = 21:01:15, so f = 15/60 = 0.25

previous window (21:00-21:01): prev = 84
current window  (21:01-21:02): curr = 30

estimated = 84 x (1 - 0.25) + 30 = 63 + 30 = 93
  -> allow (93 < 100)
```

| Pros | Cons |
|---|---|
| Nearly as accurate as the log, with **two numbers** of memory | An **approximation**: it assumes the previous window's requests were spread evenly |
| No meaningful boundary burst | Slightly harder to explain |
| Cheap in Redis | Can be a little strict or lenient with very bursty traffic |

**Where the approximation bites (illustrative):** limit 100 per minute, and it's 21:01:30, so f = 0.5. Last window saw 100 requests.

| When last window's 100 really arrived | True count in the last 60 s | Estimate | Effect |
|---|---|---|---|
| All at 21:00:59 | 100 + curr | 100 x 0.5 + curr = 50 + curr | Too lenient: allows up to 50 more |
| All at 21:00:01 | 0 + curr | 50 + curr | Too strict: blocks after 50 |

Real traffic is rarely that lopsided, so the error is small in practice; keep exact limits where it matters.

> **Aha!** Cloudflare has written publicly about using this approach at huge scale and finding the approximation error tiny in practice. It's the best default when you need a per-minute limit with no edge burst and low memory.

### The five algorithms side by side

| Algorithm | Allows bursts? | Smooths output? | Memory per caller | Accuracy | Best for |
|---|---|---|---|---|---|
| **Token bucket** | Yes, up to B | No | 2 numbers | Exact average rate | User-facing APIs |
| **Leaky bucket (queue)** | No | **Yes** | Queue of size B | Exact output rate | Protecting a fragile downstream |
| **Fixed window** | Yes, up to 2× at edges | No | 1 number | Coarse | Daily or monthly quotas |
| **Sliding window log** | No | No | Up to `limit` entries | **Exact** | Low limits, security-sensitive actions |
| **Sliding window counter** | Minimal | No | 2 numbers | Very close | Per-minute limits at scale |

> **Mini-challenge:** pick an algorithm for each. (a) Gauri must never send more than 500 SMS per second to the SMS gateway. (b) Partners get 50,000 calls per month. (c) "2 password resets per hour" per account. (d) The public comments API, used by bursty phones.

<details><summary>Answer</summary>

(a) Leaky bucket: the gateway needs a smooth output rate. (b) Fixed window: a long quota where the edge burst doesn't matter. (c) Sliding window log: tiny limit, security-sensitive, exactness matters. (d) Token bucket, or the sliding window counter if you also want no edge burst.

</details>

### Distributed rate limiting with Redis

One API instance can keep a token bucket in memory. PulseStream runs **hundreds** of instances. If each has its own bucket with a limit of 100 per minute, a caller spread across 300 instances gets 30,000 per minute. You need **shared state**, and the usual place for it is **Redis**.

**The everyday analogy:** a festival with 300 entrance gates. If each gate keeps its own clicker, nobody knows when the field is full, so every gate radios one central counter. Redis is that counter, and now it sits on the path of every request.

#### The race condition

A naive implementation does read, decide, write as three separate Redis calls:

```text
Instance 1: GET count  -> 99
Instance 2: GET count  -> 99
Instance 1: 99 < 100, allow
Instance 2: 99 < 100, allow
Instance 1: SET count 100
Instance 2: SET count 100
Two requests allowed; the counter says one.
```

**The fix:** make the read-decide-write **atomic** by running it inside Redis as a **Lua script**. Redis runs each script start-to-finish with no other command interleaved.

#### Token bucket in Lua

```lua
-- Token bucket. KEYS[1] = bucket key
-- ARGV[1] = capacity, ARGV[2] = refill tokens per second, ARGV[3] = tokens wanted
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local want     = tonumber(ARGV[3])

-- Use Redis's own clock so app servers with drifting clocks can't skew the maths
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
-- Expire idle buckets: after 2 full refills an absent key behaves the same as a full bucket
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
        // Hash tag {...} keeps related keys in one cluster slot if you ever need several keys.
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

- **Use the Redis server's clock** (`TIME`) inside the script, not the app server's. Fifty API instances with clocks a few hundred milliseconds apart would otherwise compute different refills.
- **Redis failover** can briefly lose recent writes (replication is asynchronous). A few callers get a slightly generous limit for a second. That's acceptable for rate limiting; it's **not** acceptable for stock (see [Chapter 7](#sd-consistency)).

#### Local plus global: the hybrid that scales

At very high rates, calling Redis on **every** request becomes the bottleneck itself. The hybrid design:

1. Each API instance keeps a **local** token bucket per caller, holding a small **lease** of tokens it borrowed from Redis (say 10).
2. Requests spend local tokens with no network call.
3. When the local lease runs low, the instance asks Redis for another batch (one Lua call per 10 requests instead of per request).
4. Unused leased tokens expire quickly, so the global limit stays roughly correct.

You trade a little accuracy for a 10× drop in Redis traffic. For PulseStream's busiest endpoints that's a great deal.

> **Boundary check:** the worst overshoot is **instances x lease size**. Kunal at 600 per minute across 30 instances could briefly get up to 300 extra. Fine for generous limits; for "3 checkouts per minute", one lease already exceeds the limit, so low, exact limits go straight to Redis on every call.

#### What happens when Redis is down?

Decide this **in advance**:

- **Fail open** (allow everything): keeps the product working but removes protection exactly when you might be under attack.
- **Fail closed** (reject everything): safe, but turns a Redis blip into a full outage.
- **The usual answer:** fail **open to a local in-memory limiter** with conservative per-instance limits. Protection degrades but doesn't vanish.

Size the local fallback as **global limit / instance count**, and recompute it on autoscale: tuned for 50 instances, it's twice as generous at 100.

### Where to limit: three layers

**The everyday analogy:** an airport. Security at the door stops crowds without knowing who you are, check-in knows your ticket and baggage allowance, and the gate checks one boarding pass per seat. Each check is cheap where it is and wrong anywhere else.


```mermaid
flowchart TB
  U["Users, bots, partners"] --> E["Edge: Front Door WAF<br/>per IP, per geography, bot rules<br/>cheap and coarse"]
  E --> G["Gateway: API Management<br/>per subscription key, per user, quotas<br/>business contracts"]
  G --> S["Service: ASP.NET Core limiter<br/>per user per action, concurrency<br/>precise and close to the cost"]
  S --> D["Downstream: leaky bucket<br/>protects partners like PaySetu"]
```

| Layer | Limit by | Good at | Weak at |
|---|---|---|---|
| **Edge (WAF)** | IP, geography, request signature | Absorbing floods before they cost you compute | Can't see users or business rules; shared IPs (offices, mobile carriers) get unfairly grouped |
| **Gateway (APIM)** | Subscription key, user claim, product | Partner quotas, consistent policy across APIs | Counters across regions are approximate; adds latency |
| **Service** | User + action, tenant, concurrency | Precise, knows the real cost of the operation | Load has already reached your compute |
| **Downstream client** | The partner's contract | Never exceeding a partner's limit | Needs queueing or shedding when exceeded |

**A worked example: one bot request's journey.** A bot on a residential IP sends its fourth checkout in a minute. The edge lets it through (few requests per IP). The gateway sees the account's fourth attempt and returns `429` before any Checkout compute is spent. A fresh account would still hit "one pair per verified account" in the order path.

> **Boundary check:** layers don't add up; the **tightest** wins. If the edge allows 60 per minute and the gateway 3, users get 3. Keep all limits in one table, or teams tune a layer that never decides anything.

### What to limit by

- **Per IP:** catches dumb floods. Hurts users behind shared NAT (a whole campus or mobile carrier can share one IP).
- **Per user (authenticated):** fair and precise. Useless before login.
- **Per API key or subscription:** the right unit for partners and paid plans.
- **Per tenant:** stops one big customer from starving the rest in a multi-tenant system.
- **Per action:** "post comment" is cheap, "checkout" is expensive; limit them differently.
- **Global:** a hard ceiling to protect a dependency, regardless of who's calling.

**Edge cases and exceptions:**

- **IPv6 gives one user millions of addresses.** A home connection usually gets a whole `/64` block. Limit IPv6 callers by prefix, not by full address, or one bot rotates past every per-IP rule.
- **Caller-supplied keys can be forged.** The APIM example below keys on an `x-user-id` header. Trust it only if the gateway sets it from a validated token, or a bot rotates it for a fresh bucket each time.

> **Watch out!** Limit **after** authentication where you can. A per-IP limit of 100 per minute will block an entire university during a Drop, while a botnet spread over 400,000 residential IPs sails through.

### Telling callers they've been limited

- **Status code:** `429 Too Many Requests`.
- **`Retry-After`:** seconds (or a date) until it's worth trying again. Well-behaved clients wait this long.
- **Remaining quota headers:** many APIs send `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. The IETF HTTP API working group has a draft standard for **RateLimit header fields**; field names have changed between drafts, so check the latest before adopting it.
- **Don't** use `503` for rate limiting: clients and proxies treat it as "the server is broken" and may retry immediately.
- **Jitter the `Retry-After` value.** Tell 200,000 phones "come back in 5 seconds" and they all return at second 5.

### Bot defence basics

Rate limits alone don't stop a determined botnet with 400,000 accounts. Layer these:

1. **WAF bot rules** (Front Door Premium's managed bot protection) to block known bad bots and flag suspicious ones.
2. **Challenges** for suspicious traffic (a JavaScript or CAPTCHA-style challenge at the edge; check current Front Door WAF support).
3. **Account signals:** account age, verified phone or payment method, past purchase history.
4. **Business limits:** **one pair per verified account per Drop**, enforced in the strongly consistent order path.
5. **A virtual waiting room** for big Drops: everyone gets a random queue position before the sale opens, so speed of clicking (bots' advantage) stops mattering. ([Case study 2](#sd-case-flash-sale) builds this.)

**Edge cases and exceptions:**

- **Paid challenge-solving services exist**, so the business limit, not the challenge, is the last line ([Case study 2 · Deep dive 5](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)).
- **Genuine new fans look like bots.** Thousands sign up the day Anushka announces a Drop. Use account age as one weight in a score, and challenge low scores rather than banning them.

## Part B: Fault tolerance

Rate limiting controls what comes **in**. Fault tolerance controls what happens **inside** when something you depend on misbehaves.

> 🔗 **Deep dive:** this part keeps each tool at system-design level. For each pattern's internals, boundaries and Polly pipeline in full, see [Design Patterns · Resilience patterns](#dp-resilience), which goes several levels deeper on [timeouts](#dp-resilience/h-pattern-timeout), [retries](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter), [circuit breakers](#dp-resilience/h-pattern-circuit-breaker) and [bulkheads](#dp-resilience/h-pattern-bulkhead).

### Timeouts and deadline propagation

**The everyday analogy:** a restaurant kitchen. If table 12's main isn't out in 25 minutes, the manager steps in. And there's no point starting table 12's dessert after they've paid and left: that's deadline propagation.

**Every network call needs a timeout.** Without one, a slow dependency holds your thread or connection forever, and your service dies of resource exhaustion even though it's "healthy".

**How to set a timeout:** look at the dependency's latency distribution and set the timeout just above its **p99 or p99.9** under normal load, not at a round number like 30 seconds. PaySetu's p99 is 300 ms, so a 30-second timeout meant every slow call held resources for 100 times longer than necessary.

**A worked example with Little's Law (illustrative):** calls in flight = calls per second x seconds each call takes. Say one Checkout instance makes 100 PaySetu calls per second.

| PaySetu latency | Calls in flight on one instance | Fits a shared pool of 500? |
|---|---|---|
| Healthy, about 0.3 s | 100 x 0.3 = 30 | Easily |
| Drop night, 8 s | 100 x 8 = 800 | No: the feed starves |
| Slow, but capped by a 1.5 s attempt timeout | 100 x 1.5 = 150 | Yes, with room to spare |

The timeout didn't make PaySetu faster. It capped how much of **your** capacity PaySetu's slowness could occupy.

**Deadline propagation:** the user only waits so long in total. If the mobile app gives up after 5 seconds, it's pointless for the Checkout service to still be waiting on PaySetu at second 12. So pass the **remaining time budget** down the chain:

1. The edge stamps the request with a deadline: "must finish by 21:00:05.000".
2. Each service subtracts its own work and passes a shorter deadline to the next call.
3. If the deadline has already passed, **don't start the call**; fail immediately.

```mermaid
sequenceDiagram
  participant A as Mobile app
  participant G as API Management
  participant C as Checkout
  participant P as PaySetu
  A->>G: Pay, deadline 21:00:05.000
  G->>C: Same deadline, about 4.9 s left
  Note over C: 300 ms of its own work
  C->>P: Attempt, capped at 1.5 s and at the time left
  P--xC: No answer in 1.5 s
  Note over C: About 3 s left, room for one retry
  C->>P: Retry with the same idempotency key
  P-->>C: Accepted
  C-->>A: Paid, before the deadline
```

gRPC does this natively with deadlines. In HTTP you pass a header (for example `x-request-deadline`) and convert it to a `CancellationToken`:

```csharp
// Shape only: turn a propagated deadline into a cancellation token for downstream calls.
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

> **Boundary check:** a timeout ends **your** wait, not the remote work. When the PaySetu call times out, the payment may still go through. Treat a timed-out payment as "unknown": retry only with the same idempotency key, or ask PaySetu for the payment's status.

**Edge cases and exceptions:**

- **Absolute deadlines need synchronised clocks.** "Finish by 21:00:05.000" breaks if one server is 400 ms fast. gRPC sends a **relative** timeout on each hop for this reason; send remaining milliseconds, or keep a margin.
- **Library defaults are huge.** .NET's `HttpClient.Timeout` defaults to 100 seconds. "We didn't set one" means "we set 100 seconds".

> **Mini-challenge:** the app gives up at 5 seconds, APIM at 30, and Checkout tries PaySetu 3 times at 10 seconds each. PaySetu hangs. What happens at second 20?

<details><summary>Answer</summary>

An error at 5 seconds, and probably another tap. At second 20, APIM and Checkout are still waiting on PaySetu for nobody: zombie work holding a thread and a connection. Let the deadline flow down so Checkout stops at about 5 seconds too.

</details>

### Retries done right: backoff, jitter and budgets

**The everyday analogy:** ringing a popular restaurant on a Saturday. Busy? Wait a bit, try again, wait longer, and after three tries book elsewhere. Now imagine 6 million people on automatic redial every 100 ms, in step. The line is never free again.

Retries are powerful and dangerous. They fix **transient** failures (a dropped packet, a brief failover) and amplify **overload** failures (a dependency that's slow because it's busy).

**Rule 1: only retry what's worth retrying.**

| Retry | Don't retry |
|---|---|
| Timeouts, connection resets, `503`, `429` (after `Retry-After`), `408` | `400`, `401`, `403`, `404`, `409`, validation errors |
| Only if the operation is **idempotent**, or carries an **idempotency key** | Non-idempotent operations with no key (you'll charge twice) |

**Rule 2: retry at one layer only.** The crisis had retries at three layers: (1 + 3) × (1 + 2) × (1 + 3) = 48 attempts per tap. Pick **one** layer, usually the one closest to the failing dependency, and make the others pass the error up.

**Rule 3: back off exponentially, with jitter.**

Without delays, retries hammer the dependency instantly. With plain exponential backoff, every client that failed at the same moment retries at the same moments: 100 ms, 200 ms, 400 ms… waves of synchronised traffic. **Jitter** randomises the delay so retries spread out.

**A worked example (illustrative):** 10,000 checkouts fail together at 21:00:45. Without jitter, all 10,000 retry at exactly +100 ms, then again at +300 ms: two walls. With full jitter (random 0 to 200 ms), they arrive at about 50 per millisecond: a gentle ramp.

**Full jitter** (the variant Marc Brooker's analysis on the AWS Architecture Blog found works best in most cases):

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

**Rule 4: use a retry budget.** Even with jitter, if every request fails and every request retries 3 times, you've quadrupled load on a dependency that's already struggling. A **retry budget** caps retries as a fraction of normal traffic: "retries may be at most 10% of requests in the last minute". When the budget is spent, fail fast instead.

The Google SRE book describes a related idea, **client-side adaptive throttling**: each client tracks `requests` (attempted) and `accepts` (succeeded) over a recent window, and rejects new requests **locally**, before sending them, with probability:

```text
P(reject locally) =
  max(0, (requests - K x accepts) / (requests + 1))

K = 2 is a typical setting.
When the backend accepts everything,
  requests ~ accepts, so P = 0.
When it rejects more than half (with K = 2), P rises,
  and the client stops sending doomed requests.
```

> **Aha!** Retries are a **loan** from the future. Backoff spreads the repayments out; jitter stops everyone repaying at the same instant; a budget stops you borrowing more than you can ever pay back.

> **Boundary check:** retries only help when the fault is **temporary and independent** of your load. When a dependency is slow **because** it's busy, retries are extra customers at a full shop. That's why a budget and a breaker sit next to every retry.

**Edge cases and exceptions:**

- **A partner's `429` is a request to slow down.** Retrying faster is how PulseStream got treated as abusive at 21:01:30.

> **Mini-challenge:** after the review, the app keeps 2 retries, APIM keeps 1 and the PaySetu SDK is set to 0. Sid says, "That's only three retries in total." Is he right? How many PaySetu calls can one tap cause?

<details><summary>Answer</summary>

No. Retries multiply: (1 + 2) x (1 + 1) x (1 + 0) = 6 calls per tap. "One layer" means zero everywhere else: keep retries next to PaySetu, where the key and budget live.

</details>

### Circuit breakers

A **circuit breaker** watches calls to a dependency. When failures cross a threshold, it **opens** and fails calls **immediately** for a while, instead of waiting on a dependency that's clearly down. After a cool-down, it lets a few **trial** calls through to see whether the dependency has recovered.

**The analogy:** the circuit breaker in your house. When there's a fault, it trips so the wiring doesn't catch fire. You don't keep flipping it back on every second; you wait, then try once.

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

1. **Closed:** pass calls through. Track successes and failures over a sliding window (say, the last 10 seconds).
2. If at least `minimumThroughput` calls happened and the failure ratio is above the threshold (say 50%), **open** the breaker.
3. **Open:** for the break duration (say 15 seconds), reject every call instantly with a "circuit open" error.
4. After the break duration, go **half-open:** allow one or a few trial calls.
5. If they succeed, **close** the breaker. If one fails, **open** it again.

**A worked example with the PaySetu settings below:** a 10-second window, at least 50 calls, open at 50% failures, break for 15 seconds.

| Time | What happens |
|---|---|
| 21:00:30 to 21:00:40 | 1,200 calls in the window, 700 fail: 58%. The breaker **opens** |
| 21:00:40 to 21:00:55 | Every call fails in microseconds with "circuit open". The app shows "Payment is busy, we're holding your pair" |
| 21:00:55 | **Half-open:** a few trial calls go through |
| 21:00:56 | Trials succeed: **closed**. Or one fails: open for another 15 s |

**Tuning thresholds:**

| Setting | Too low | Too high |
|---|---|---|
| Failure ratio | Trips on normal noise | Takes ages to react to a real outage |
| Minimum throughput | Trips on 2 failures out of 3 calls at 3 a.m. | Never trips for low-volume dependencies |
| Sampling window | Reacts to blips | Reacts slowly |
| Break duration | Hammers a dependency that's still recovering | Keeps a recovered dependency cut off too long |

> **Watch out!** Breakers should be **per dependency** (and often per endpoint or per region of that dependency), never one global breaker. One sick partner shouldn't open the breaker for all your outbound calls.

> **Boundary check:** a breaker reacts to **failures**. A dependency that is slow but eventually succeeds never trips it, unless an attempt timeout turns slowness into failures. Breaker and timeout always travel together.

**Edge cases and exceptions:**

- **Every instance has its own breaker.** 50 instances discover the outage separately and each sends half-open trials. Usually fine; just don't expect one fleet-wide "open".
- **Count the right failures.** A `400` means **you** sent a bad request, not that PaySetu is down. Count timeouts, connection errors and `5xx`; ignore `4xx` except `429`.

> **Mini-challenge:** at 03:00, a dependency gets 20 calls every 10 seconds, and all of them fail. The breaker has `MinimumThroughput = 50` over 10 seconds. Does it open?

<details><summary>Answer</summary>

Never. The window never reaches 50 calls, so every call waits its full timeout. Lower the minimum throughput or lengthen the window for low-traffic dependencies.

</details>

### Bulkheads: isolate the blast radius

Ships are divided into watertight compartments (**bulkheads**) so one hole doesn't sink the whole ship. In software, a bulkhead gives each dependency or workload its **own limited pool of resources**, so one slow dependency can only exhaust **its** pool.

In the crisis, checkout and feed shared one HTTP connection pool and one thread pool. PaySetu's slowness filled the shared pool, so the feed died too.

Where the analogy breaks: steel walls never need tuning. A software pool that's too small fails fast at normal peak, so sizing is the whole game.

**Ways to build bulkheads:**

1. **Separate connection pools per dependency:** a dedicated `HttpClient` per dependency, with `MaxConnectionsPerServer` set on its handler.
2. **Concurrency limits per dependency:** "at most 200 in-flight calls to PaySetu; the 201st fails fast."
3. **Separate deployments:** checkout and feed in different container apps with their own scaling and resources. This is the strongest bulkhead.
4. **Separate queues or worker pools** for different priorities.

**A worked example: sizing the PaySetu pool (illustrative).** Little's Law again. At peak, one instance makes 400 PaySetu calls per second at 0.3 s: 400 x 0.3 = 120 in flight. Add 50% headroom: about 180, round to 200. When PaySetu slows to 8 s, the 201st call fails fast and the feed's 300 connections are untouched.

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

> **Boundary check:** pools inside one process still share CPU, memory and the garbage collector. A dependency that makes Checkout burn CPU will slow the feed even with separate connection pools. Only separate deployments (option 3) isolate those.

**Edge cases and exceptions:**

- **Blocking code bypasses your pools.** Sync-over-async (`.Result`, `.GetAwaiter().GetResult()`) pins thread-pool threads, and the thread pool is shared by everything in the process. The deep version of this failure is in [Design Patterns · Resilience patterns](#dp-resilience/h-how-one-slow-dependency-starved-everything).

### Load shedding and admission control

When demand exceeds capacity, **something** won't get served. The only question is whether you choose what, or let the overload choose for you (usually by failing everything slowly).

**Load shedding** means deliberately rejecting some work, quickly and cheaply, so the rest succeeds.

**The everyday analogy:** hospital triage on a bad night. Chest pain goes straight in, the sprained ankle waits, the repeat prescription comes back tomorrow. Everyone who **must** be seen is seen.

1. **Shed by priority.** Not all requests are equal. During a Drop, PulseStream ranks them:

   | Priority | Requests | Shed first? |
   |---|---|---|
   | P0 | Checkout, payment callbacks, login | Never, if avoidable |
   | P1 | Drop page, stock banner, live stream | Late |
   | P2 | Feed, comments, profile views | Early |
   | P3 | Recommendations, analytics events, "people you may know" | First |

2. **Admission control by queueing time.** If a request has already waited in a queue longer than the client will wait, serving it is pure waste: the client has given up. Reject requests whose queue time exceeds a threshold.

3. **Adaptive LIFO under overload.** Normally serve requests first-in-first-out. Under overload, switch to **last-in-first-out**: the newest requests are the ones whose clients are still waiting, while the oldest have probably timed out. Facebook described this in "Fail at Scale".

4. **The CoDel idea (controlled delay).** Originally a network queue algorithm: instead of measuring queue **length**, measure how long items **wait**. If the minimum wait over a recent interval stays above a small target, the queue is persistently overloaded, not just bursty, so start dropping. Applied to RPC servers: when a queue hasn't been empty for a while, cut the time items may wait in it drastically.

```csharp
// Shape only: priority-based shedding middleware.
app.Use(async (ctx, next) =>
{
    int priority = ctx.GetEndpoint()?.Metadata.GetMetadata<PriorityAttribute>()?.Level ?? 2;
    double load = LoadMonitor.CurrentUtilisation;          // e.g. CPU, in-flight requests, queue time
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

What that middleware sheds at each level of load:

```mermaid
flowchart TB
  L{"Current utilisation"}
  L -->|"below 75%"| ALL["Serve everything"]
  L -->|"75 to 85%"| S3["Shed P3<br/>recommendations, analytics events"]
  L -->|"85 to 95%"| S2["Shed P2 and P3<br/>feed, comments and profile views go too"]
  L -->|"above 95%"| S1["Shed P1, P2 and P3<br/>Drop page, stock banner and live stream go too"]
  S1 --> P0["P0 keeps running<br/>checkout, payment callbacks, login"]
```

**A worked example (illustrative):** at 21:00:40 utilisation hits 88%. Recommendations and analytics events (P3) and the feed, comments and profile views (P2) get an instant `503` with `Retry-After: 5`. Each rejection costs microseconds, and the freed capacity goes to the Drop page and checkout. Kunal's feed stalls for a minute; his checkout goes through.

> **Boundary check:** shedding only helps if rejecting is **much cheaper** than serving. If you authenticate and query the database before deciding, the rejection costs nearly as much as the request. Shed as early in the pipeline as possible.

**Edge cases and exceptions:**

- **Priority belongs to the request, not only the route.** PaySetu's payment callback is a webhook, not a user call, but losing it loses money. Tag it P0 even though no user is waiting on it.
- **The load signal can lag.** A CPU figure averaged over 60 seconds reacts after the damage. Prefer fast signals: in-flight requests, queue wait time.

### Graceful degradation and fallbacks

Better than a rejection is a **smaller answer**. Decide in advance what each feature does when its dependency is down:

**The everyday analogy:** a restaurant whose fish delivery didn't arrive. A good one crosses the fish off the menu and serves everything else. A bad one closes for the night.



| Feature | Healthy | Degraded fallback |
|---|---|---|
| Home feed | Personalised ranking | Cached "trending" feed from 5 minutes ago |
| Recommendations | Real-time model | Hide the widget |
| Stock banner | Updated every second | "Limited stock" with no number |
| Like counts | Live counts | Last cached count |
| Search | Full search | Search titles only, or a friendly "search is busy" |
| Checkout | Pay now | **No fallback**: fail clearly and keep the cart |

> **Boundary check:** a fallback must not share the failure it covers. A "cached trending feed" stored in the same Redis that just went down is not a fallback. And anything involving money, stock or permissions has no "close enough" answer: it fails clearly.

**Edge cases and exceptions:**

- **The fallback becomes the hot path.** When ranking fails, 20 million users hit the trending cache at once. Load-test it at full traffic.
- **Stale answers can mislead.** A cached like count is harmless; a cached "In stock" banner sends fans to a sold-out checkout. Hence "Limited stock", with no number.

> **Watch out!** A fallback that's **never tested** is a second outage waiting to happen. Turn fallbacks on deliberately in game days, using feature flags, and confirm they work.

### Hedged requests: taming tail latency

Sometimes the problem isn't failure, it's the **slow tail**. If one replica out of many is having a bad moment, the 1% of requests that hit it set your p99.

A **hedged request** sends the request to one replica; if no answer arrives within, say, the **95th-percentile** latency, it sends a **second** copy to another replica and uses whichever answers first, cancelling the other. Jeff Dean and Luiz André Barroso's "The Tail at Scale" showed this cuts tail latency dramatically for a small increase in load (only around 5% of requests get a second copy).

One hedged read, step by step:

```mermaid
sequenceDiagram
  participant C as Caller
  participant R1 as Replica 1, having a bad moment
  participant R2 as Replica 2
  C->>R1: Read request
  Note over C: No answer by the 95th-percentile latency
  C->>R2: The same read, a second copy
  R2-->>C: Answer
  C->>R1: Cancel the first copy
  Note over C,R2: Only around 5% of requests ever send a second copy
```

**Only hedge idempotent reads.** Hedging a payment is how you charge someone twice.

**The everyday analogy:** you book a cab on one app, and if no driver accepts in two minutes you try a second app too, then cancel the slower one.

**A worked example (illustrative):** profile reads have a p95 of 40 ms and a p99 of 400 ms, because one replica in twenty pauses now and then. Hedging at 40 ms sends the unlucky 5% a second copy, and the p99 drops towards about 80 ms for about 5% extra reads.

> **Boundary check:** hedging assumes slowness is **random and per replica**. If every replica is slow because the system is overloaded, a hedge is 5% more load at the worst moment. Cap hedges with a budget, and turn them off when load shedding starts. Cancellation must reach the server too, or you pay for both copies ([more depth](#dp-resilience/h-pattern-hedging)).

### Backpressure

**Backpressure** means a component that's falling behind **tells its callers to slow down**, instead of buffering more and more until it runs out of memory. Examples: a bounded queue that rejects when full; a `429` with `Retry-After`; a message consumer that stops pulling new messages; TCP's own flow control. The key is **bounded** buffers everywhere. Any unbounded queue is a memory leak that only shows up under load.

**The everyday analogy:** traffic lights on a motorway slip road. When the motorway is full, the lights hold cars on the ramp, so the motorway keeps moving. Without them, every car squeezes on and the whole road stops.

**A worked example (illustrative):** the Feed service writes analytics events to an in-memory channel for a background sender. Unbounded, it grew by 50,000 events a second while the sender was stuck, until the container ran out of memory. Bounded at 100,000 with "drop oldest", it lost some events and kept serving feeds.

> **Boundary check:** backpressure needs a caller that **can** slow down: a service, a consumer, TCP. A fan tapping "Buy" can't, so at the human edge you shed or queue visibly (the waiting room).

**Edge cases and exceptions:**

- **Prefetch hides pressure.** A consumer holding thousands of prefetched messages looks busy while it's stuck. Keep prefetch small so the broker holds the backlog.
- **Choose what a full buffer does:** block, drop newest or drop oldest. Analytics can drop; payments must block and push back.

### The Drop, replayed with the new design

Here's the same night with everything in this chapter applied:

1. **Edge:** Front Door WAF rate-limits `/drops/checkout` per IP and blocks known bots; suspicious traffic gets a challenge.
2. **Waiting room:** everyone gets a random queue position at 20:55; the clicking-speed advantage of bots disappears.
3. **Gateway:** APIM limits each account to 3 checkout attempts per minute.
4. **Service:** the Checkout service has its **own** container app (bulkhead), a concurrency limit of 200 in-flight PaySetu calls per instance, and a **leaky bucket** that never exceeds PaySetu's 2,000 per second.
5. **Calls to PaySetu:** 1.5-second attempt timeout, at most 2 retries with full jitter, a retry budget of 10%, and a circuit breaker.
6. **Idempotency keys** on every payment call, so a retry can't charge twice.
7. **Load shedding:** at 85% utilisation, recommendations and analytics are shed first.
8. **Clients:** the mobile app no longer retries checkout itself; it shows "You're in the queue" and honours `Retry-After`.

Result in the next Drop: PaySetu slowed down again, the breaker opened for 30 seconds, buyers saw "Payment is busy, we're holding your pair for 5 minutes", and **the feed never blinked**.

> **Mini-challenge:** Ira gives you budget for only **one** change before next week's Drop. Which line of the replay do you pick, and why?

<details><summary>Answer</summary>

Lines 5 and 8 together: retry at one layer with a budget, and stop the app retrying. That takes the worst case from 48 calls per tap to about 1.2, which is what tipped PaySetu over. Line 4 (Checkout in its own app) is a strong second: it alone keeps the feed up.

</details>

## Trade-offs and alternatives

### Rate limiting

| | |
|---|---|
| **Why** | Protect capacity, ensure fairness, enforce contracts, control cost |
| **When to use** | Every public endpoint; every call to a paid or fragile dependency |
| **When NOT to use** | Internal calls already protected by concurrency limits and bulkheads may not need a second rate limit; don't rate-limit health probes |
| **Advantages** | Stops floods early and cheaply; predictable cost |
| **Disadvantages** | Legitimate users get blocked if limits are wrong; per-IP limits hit shared networks |
| **Hidden costs** | Redis load at high RPS; tuning effort; support tickets from partners; a Redis outage forces a fail-open or fail-closed decision |

### Retries

| | |
|---|---|
| **Why** | Recover from transient faults without the user noticing |
| **When to use** | Idempotent operations, transient error codes, with backoff, jitter and a budget |
| **When NOT to use** | Non-idempotent operations without a key; overload errors without backoff; at more than one layer |
| **Advantages** | Hides blips; cheap to add |
| **Disadvantages** | Amplifies overload; adds latency |
| **Hidden costs** | Multiplicative retry storms across layers; duplicate side effects |

### Circuit breakers

| | |
|---|---|
| **Why** | Stop wasting resources on a dependency that's down, and give it room to recover |
| **When to use** | Every remote dependency with meaningful traffic |
| **When NOT to use** | Very low-traffic calls (they can't gather enough samples), or where every call must be attempted |
| **Advantages** | Fails fast; protects threads and connections; helps the dependency recover |
| **Disadvantages** | Tuning is fiddly; can open on a partial outage and cut off healthy capacity |
| **Hidden costs** | Needs a fallback plan for the open state, or users just see faster errors |

### Bulkheads

| | |
|---|---|
| **Why** | Contain failures to one compartment |
| **When to use** | Any service calling several dependencies with different reliability; mixed-priority workloads |
| **When NOT to use** | Tiny services where splitting pools wastes capacity |
| **Advantages** | One slow dependency can't take everything down |
| **Disadvantages** | Idle capacity in some pools while others are full |
| **Hidden costs** | More configuration and more deployments to run |

### Load shedding and degradation

| | |
|---|---|
| **Why** | Serve the most valuable work when you can't serve all of it |
| **When to use** | Any system that can see demand above capacity, like Drops and launches |
| **When NOT to use** | Shedding without priorities just becomes random failure |
| **Advantages** | Keeps critical paths alive; recovers faster |
| **Disadvantages** | Some users get a worse experience on purpose |
| **Hidden costs** | Priority classification work; fallbacks that rot if untested |

### Hedged requests

| | |
|---|---|
| **Why** | Cut tail latency caused by occasionally slow replicas |
| **When to use** | Idempotent reads against replicated backends, where p99 matters |
| **When NOT to use** | Writes, payments, anything with side effects; when the backend is overloaded (hedging adds load) |
| **Advantages** | Big p99 improvement for a few percent extra load |
| **Disadvantages** | Extra load; needs cancellation support |
| **Hidden costs** | Can push an already-hot backend over the edge if not capped |

### How to choose: the rule

> Limit at the **edge** for floods, at the **gateway** for contracts and at the **service** for real cost. Give every call a **timeout** from its p99. Retry at **one** layer, with **full jitter** and a **budget**, and only idempotent work. Put a **breaker** and a **bulkhead** around every important dependency. Decide **in advance** what to shed and what to degrade to.

## The Azure blueprint and code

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

Bicep shape for a WAF policy with a rate-limit custom rule (check the current API version and the available grouping options):

> **Boundary check:** edge limits are counted near where traffic arrives, so a client spread across edge locations may exceed the threshold. Treat the WAF limit as flood protection, not an exact business limit (check the current Front Door docs on how counts aggregate).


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

Per-user limits and per-partner quotas (more on APIM in [Services Chapter 7](#services-gateways)):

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

> **Watch out!** In multi-region APIM deployments, rate-limit counters may be tracked per region or synchronised approximately. Treat gateway limits as **approximate** and keep the exact ones (like "one pair per account") in the strongly consistent order path. Check the current APIM documentation for counter behaviour in your tier.

### Service: ASP.NET Core's four built-in limiters

ASP.NET Core ships a rate-limiting middleware with **fixed window**, **sliding window**, **token bucket** and **concurrency** limiters, and partitioned limiters for per-user limits:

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

    // 1. Fixed window: daily export quota per user
    options.AddPolicy("export-daily", http => RateLimitPartition.GetFixedWindowLimiter(
        UserKey(http), _ => new FixedWindowRateLimiterOptions
        { PermitLimit = 20, Window = TimeSpan.FromDays(1), QueueLimit = 0 }));

    // 2. Sliding window: comments, no burst at window edges
    options.AddPolicy("comments", http => RateLimitPartition.GetSlidingWindowLimiter(
        UserKey(http), _ => new SlidingWindowRateLimiterOptions
        { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), SegmentsPerWindow = 6, QueueLimit = 0 }));

    // 3. Token bucket: general API traffic, bursty humans welcome
    options.AddPolicy("api", http => RateLimitPartition.GetTokenBucketLimiter(
        UserKey(http), _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 20, TokensPerPeriod = 2, ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            AutoReplenishment = true, QueueLimit = 0
        }));

    // 4. Concurrency: at most 2,000 checkouts in flight on this instance, short queue
    options.AddConcurrencyLimiter("checkout-inflight", o =>
    {
        o.PermitLimit = 2000;
        o.QueueLimit = 200;
        o.QueueProcessingOrder = QueueProcessingOrder.NewestFirst;   // LIFO under pressure
    });
});

static string UserKey(HttpContext http) =>
    http.User.FindFirst("sub")?.Value ?? http.Connection.RemoteIpAddress?.ToString() ?? "anon";

var app = builder.Build();
app.UseRateLimiter();

app.MapPost("/api/comments", PostComment).RequireRateLimiting("comments");
app.MapPost("/api/drops/checkout", Checkout).RequireRateLimiting("checkout-inflight");
```

> **Aha!** These built-in limiters are **per instance** (in-memory). For limits that must hold across all instances, use the Redis Lua scripts above, or put the global limit at APIM and keep the in-process limiters as a fast local safety net.

### Calls to PaySetu: the resilience pipeline

The algorithms you've learned map directly onto a `Microsoft.Extensions.Http.Resilience` pipeline (built on Polly v8). [Services Chapter 5](#services-resilience) covers the library in depth; here's the configuration that matches this chapter's rules:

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
        // Outermost: the total budget for the whole call, including retries
        pipeline.AddTimeout(TimeSpan.FromSeconds(4));

        // Concurrency bulkhead: the 201st concurrent call fails fast instead of queueing forever
        pipeline.AddConcurrencyLimiter(permitLimit: 200, queueLimit: 0);

        // Retry at this one layer only: 2 retries, exponential backoff with jitter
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

        // Innermost: each attempt gets 1.5 s (just above PaySetu's healthy p99)
        pipeline.AddTimeout(TimeSpan.FromMilliseconds(1500));
    });
```

The layers a PaySetu call passes through, outermost first:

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

And every payment call carries an **idempotency key** so the retries above can never double-charge:

```csharp
var request = new HttpRequestMessage(HttpMethod.Post, "/v1/payments")
{
    Content = JsonContent.Create(payment)
};
request.Headers.Add("Idempotency-Key", $"order-{orderId}-attempt-group-1");
```

### Distributed limits: Azure Managed Redis

- Use **Azure Managed Redis** for the shared counters, with **Entra ID** authentication and private endpoints.
- Put rate-limit keys in their **own** database or instance if Redis also serves your cache, so a cache stampede can't starve the rate limiter.
- Set **TTLs on every rate-limit key** (the Lua scripts above do) so idle callers don't fill memory.
- Monitor **server load and operations per second**; rate limiting at very high RPS can become Redis's biggest workload.

### Production guardrails

- [ ] Every public endpoint has a rate-limit policy at the right layer, and a documented limit.
- [ ] Rejections return `429` with `Retry-After`, never `503`.
- [ ] Distributed counters use **atomic Lua scripts** and the **Redis server clock**.
- [ ] A Redis outage falls back to conservative **local** limits (decided and tested).
- [ ] Every outbound call has a **timeout** derived from the dependency's p99, and deadlines propagate.
- [ ] Retries happen at **one** layer, use **full jitter**, have a **budget**, and only cover idempotent or keyed operations.
- [ ] Every important dependency has its own **circuit breaker** and **bulkhead** (pool or concurrency limit).
- [ ] Endpoints are tagged with a **priority**, and load shedding drops the lowest first.
- [ ] Every feature has a **tested** degraded mode, toggled in game days.
- [ ] Hedging is used only for idempotent reads, with a cap on extra load.
- [ ] Every queue and buffer is **bounded**.
- [ ] Mobile and web clients honour `Retry-After` and don't add their own blind retries.

## Back-of-the-envelope

### How much Redis does rate limiting at 1 million requests per second need?

PulseStream at peak: **1,000,000 API requests per second**, every one checked by a distributed token bucket.

**Operations:** one Lua call per request = **1,000,000 script executions per second**. A single Redis shard typically handles on the order of **100,000 to a few hundred thousand simple operations per second**, and Lua scripts are heavier than a plain `INCR`. Benchmark your own tier; for this estimate assume ~100,000 script calls per shard per second:

```text
1,000,000 / 100,000 = ~10 shards
  (just for rate limiting, before headroom)
With 2x headroom    = ~20 shards
```

**With the local-lease hybrid** (each instance borrows 10 tokens at a time):

```text
1,000,000 / 10 = 100,000 script calls per second
               = ~1-2 shards
```

That's a **10× reduction**, for a small loss of precision.

**Memory for token buckets:** each bucket is a small hash (two fields plus key overhead), roughly **100 bytes** in practice. With 50 million users active within the bucket expiry window:

```text
50,000,000 x 100 bytes = 5 GB
```

**Memory for sliding-window logs** with a limit of 100 per minute: each entry is a sorted-set member (~16-plus bytes of data, more with overhead). Say ~50 bytes per entry, up to 100 entries per user:

```text
50,000,000 users x 100 entries x 50 bytes = 250 GB
```

That's why sliding-window **logs** are kept for low-limit, high-value actions only, and the **counter** or **token bucket** variants carry everything else.

### How bad is a retry storm?

With retries at three layers (3, 2 and 3 retries):

```text
attempts per user action = (1 + 3) x (1 + 2) x (1 + 3) = 48
```

With retries at one layer only, and a retry budget that caps retries at 10% of requests (Rule 4), the worst case is:

```text
attempts per user action <= 1 + 0.10 = 1.1
  (on average, even when every call fails)
```

From 48× to about 1.1×. That single change would have kept PaySetu healthy on Drop night.

## Production war stories

> **Production war story: the university that couldn't buy sneakers.** PulseStream's first per-IP limit (60 checkouts per minute per IP) blocked an entire university campus during a Drop: thousands of students shared one public IP. Meanwhile the botnet, spread across residential proxies, used fewer than 5 requests per IP. **Fix:** per-IP limits at the edge only for flood protection (thousands per minute), with the real limits **per verified account** at the gateway and in the order path.

> **Production war story: the breaker that never closed.** A circuit breaker on the search dependency had a break duration of 60 seconds and a half-open state that allowed just **one** trial call. The trial call happened to hit a cold cache and took 3 seconds, which exceeded the attempt timeout, so the breaker reopened. Again. And again. Search was "down" for 40 minutes after the dependency had fully recovered. **Fix:** half-open now allows a small batch of trial calls and judges the ratio, and the attempt timeout for trial calls is more forgiving.

> **Production war story: the health check that got rate-limited.** A new global limiter was applied to **every** route, including `/healthz`. Under load, the load balancer's health probes were rejected with 429, instances were marked unhealthy and removed, the remaining instances got more load, more probes were rejected… a cascading removal of healthy capacity. **Fix:** health and readiness endpoints are explicitly excluded from rate limiting and load shedding.

## Interview corner

**Q: Token bucket vs leaky bucket: what's the difference?**
A: A token bucket allows bursts up to its capacity while enforcing an average rate; a leaky bucket (queue form) smooths output to a constant rate by queueing. Use a token bucket for user-facing APIs and a leaky bucket in front of a fragile downstream with a hard rate limit.

**Q: Why is a fixed window limiter unfair at the boundary?**
A: A caller can send the full limit at the end of one window and again at the start of the next, so up to twice the limit passes in a short span. Sliding window log or counter fixes it.

**Q: How do you implement a rate limiter across 300 servers?**
A: Shared state in Redis with an atomic Lua script that uses the Redis server's clock; optionally local token leases to cut Redis traffic; a decided fail-open-to-local-limits behaviour when Redis is down.

**Q: What is a retry storm and how do you prevent one?**
A: Retries multiplying load on an already struggling dependency, often across several layers. Prevent it by retrying at one layer only, with exponential backoff and full jitter, a retry budget, idempotency keys, and a circuit breaker.

**Q: What's the difference between a circuit breaker and a bulkhead?**
A: A breaker stops calling a dependency that's failing; a bulkhead limits how much of your resources any one dependency can consume. You want both: the breaker reacts to failure, the bulkhead contains slowness.

More practice: [Tier 1](#sd-interview-tier1) covers rate-limiting basics, [Tier 2](#sd-interview-tier2) distributed limits and retry design, and [Tier 3](#sd-interview-tier3) overload and cascading-failure scenarios.

## Check your understanding

1. Which algorithm lets Kunal open the app with 15 requests in 300 ms but stops a script at 2,000 a minute?

<details><summary>Answer</summary>

A token bucket with a small capacity (B = 20) and a modest refill (r = 2 per second): it welcomes a human burst and enforces the average.

</details>

2. What happens if 300 API instances each run their own in-memory limit of 100 per minute for the same caller?

<details><summary>Answer</summary>

The caller can get up to 30,000 per minute. Shared limits need shared state, usually an atomic Lua script in Redis, or a lease scheme with a known overshoot.

</details>

3. A PaySetu payment call times out after 1.5 seconds. Did the payment fail?

<details><summary>Answer</summary>

You don't know. A timeout ends your wait, not PaySetu's work. Retry only with the same idempotency key, or check the payment's status.

</details>

4. The app retries 3 times and the SDK retries 2 times. How many calls can one tap cause, and what's the fix?

<details><summary>Answer</summary>

(1 + 3) x (1 + 2) = 12. Retry at one layer only, next to the dependency, with full jitter and a budget.

</details>

5. Checkout and feed have separate connection pools but the feed still slows when PaySetu is slow. Which would you choose: a bigger feed pool, or Checkout in its own container app?

<details><summary>Answer</summary>

Its own container app. A bigger pool doesn't help if the shared resource is threads or CPU; a separate deployment is the strongest bulkhead.

</details>

## Key takeaways

- **Five algorithms:** token bucket (bursty APIs), leaky bucket (smoothing to a fragile downstream), fixed window (long quotas), sliding window log (exact, low limits), sliding window counter (accurate and cheap).
- **Distributed limits** need atomic Redis Lua scripts with the server's clock, plus a plan for when Redis is down.
- **Limit in layers:** edge for floods, gateway for contracts, service for real cost, client-side for partners' limits.
- **Every call gets a timeout** based on p99, and deadlines propagate down the chain.
- **Retry at one layer**, with full jitter, a budget, and only idempotent or keyed operations.
- **Breakers** stop calling the sick; **bulkheads** stop the sick from consuming everything.
- **Shed by priority, degrade gracefully, keep buffers bounded.**
- **Hedge** only idempotent reads to cut tail latency.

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
