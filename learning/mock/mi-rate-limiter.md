---
title: A fair limit for a public API
topic: System design
level: Senior
minutes: 25
interviewer: Vivek
role: API developer
read: sd-coordination, sa-m04, dp-gateway-bff, sd-resilience
summary: Whom you count, how you count on many servers, and what happens when the limiter itself is in trouble.
---

## Intro

Hi, I am Vivek. I build APIs that other companies use. Today we design a rate limiter, the part that says "too many calls, please wait". The idea is small, but it touches every request, so small mistakes hurt many people. Think aloud, and ask me if a fact is missing.

## Q1 · We open our bus timetable API to the public. The product manager says: "Limit each IP address to one hundred calls a minute, then it is fair." What would you change in this sentence?

seconds: 90

### Points

- An IP address is not a customer
- Many people in one office or mobile network can share one address
- One customer can call from many addresses
- Counts per API key or account instead
- Heavy calls must cost more than light calls
- Keeps a rough IP limit only for calls without a key

### Good answer

I would change whom we count. An IP address is not a customer. A school with eight hundred pupils can reach us through one address, and mobile networks also put many phones behind one. So we would block innocent people. At the same time, one customer with twenty cloud servers has twenty addresses, and gets twenty times the limit.

So every caller gets an API key, and I count per customer account.

I would also change "one hundred calls". Reading one bus stop is cheap. Planning a route through the full city may cost ten times more. If both count as one call, the limit protects nothing. So I give a cost to each type of call: one point for a stop, ten for a route. The customer has a budget of points.

I still keep a limit per IP address, but a high one, and only for calls without a valid key. It is protection against a flood. It is not our idea of fairness.

### Many people say

"Limit by IP, it is easy and needs no login." It is easy, but it punishes people who share an address and does not stop a customer with many servers. The candidate protects the server and forgets who is behind the number.

### Follow-up

One customer has one key for five apps. One app has a bug and uses the full budget, so the other four stop. Is that our problem?

### Follow-up answer

By the contract, no. But they will call our support. I would let them create several keys under one account, each with its own part of the budget. The account limit stays the same. Then a bug in one app stops only this app, and they can see which one it was.

## Q2 · Our limit is one hundred calls a minute, and the counter goes back to zero at each full minute. A customer sent nearly two hundred calls within two seconds, and nobody stopped them. How is that possible, and what do you use instead?

seconds: 120

### Points

- The customer sent one half just before the full minute, one half just after
- Both minutes are correct, but the server felt a double wave
- A token bucket fills slowly and allows only a small burst
- Bucket size and refill speed are two separate decisions
- Tells the price: the simple counter is easier to explain

### Good answer

The customer did nothing forbidden. They sent one hundred calls in the last second of one minute, and one hundred in the first second of the next. Each minute has a correct count. But our server got two hundred calls in two seconds.

I would use a token bucket. Think of a bucket with twenty tokens. Each call takes one. The bucket fills again with, for example, one hundred tokens a minute, so less than two each second. When it is empty, the call is refused.

Now I have two settings. The refill speed is the average that I sell. The size of the bucket is the burst that my server can take at once. With the simple counter, these two were the same number, and that was the real mistake.

The price is a small one. "One hundred per minute" is easy to explain to a customer. With a bucket I must explain both numbers in the documentation, or people think that our limiter is broken.

### Many people say

"Then we make the limit smaller, fifty per minute." Now the double wave is one hundred, but every honest customer lost half of their calls. The edge between two minutes is still there. The number was not the fault, the way of counting was.

### Follow-up

A customer's app makes thirty calls when it opens, and then nearly none. Your bucket holds twenty. What do you do?

### Follow-up answer

First I look at my server: can it take thirty at once from many customers? If yes, a bucket of forty with the same refill is fine. The average does not change. If not, I offer one call that returns everything for the start screen. That is better for them too, because thirty calls on a phone are slow.

## Q3 · The API runs on eight servers. A customer may make eight hundred calls a minute. A developer says: "Easy, each server allows one hundred." What do you say to them?

seconds: 150

### Points

- The load balancer does not spread one customer's calls equally
- An open connection can keep a customer on one server
- The number of servers changes with autoscaling
- One shared counter, for example in Redis, changed in one atomic step
- Every check now costs a network call
- Very busy keys: servers take small portions of the budget

### Good answer

I would say: this works only if the calls are spread perfectly, and they are not. A client that keeps one connection open can stay on one server the whole time. Then it is blocked after one hundred calls, though it bought eight hundred. And when we scale to twelve servers, the customer suddenly has one thousand two hundred.

So I use one shared counter for each customer, for example in Redis. It is important that "look and take" is one atomic step. If a server first reads the value and then writes it, two servers can both see the last token and both use it.

The price is one more network call for every request, maybe one millisecond.

For a very busy customer I go one step further. Each server takes a portion, for example twenty tokens, and uses them locally. Then it asks Redis once for twenty calls. For protecting a server, that is fine. For a contract with money behind it, I would count exactly in the billing data, not in the limiter.

### Many people say

"Use sticky sessions, so each customer always goes to the same server." Then one big customer can fill one server while the others sleep, and when this server restarts, the count is gone. It bends the whole load balancing for a small counter.

### Follow-up

A server took twenty tokens and then crashed. What happens to them?

### Follow-up answer

They are lost, so the customer gets up to twenty calls less in this minute. I accept that, because the refill repairs it soon. That is also why the portion must be small compared with the limit. A portion of twenty is fine for eight hundred, but not for a customer who has only thirty calls.

## Q4 · Our limiter keeps its counters in Redis. Last night Redis was not down, only slow. Each API call waited two seconds for the limiter, and customers left us. What was wrong in the design?

seconds: 150

### Points

- The limiter stands in front of every request, so its delay hits all
- Slow is worse than down, because nothing reports an error
- A very short time limit for the check, some milliseconds
- Decides before the incident: let calls through or refuse them
- Normal reads go through, expensive or sensitive calls stay strict
- A simple local limit on each server stays as a safety net

### Good answer

The limiter should protect the API, but it became the weakest part of it. It stands in front of every request, so its delay is everybody's delay. And slow is worse than down. If Redis is down, we get an error at once. If it is slow, we wait politely.

First, the check gets a very short time limit, maybe twenty milliseconds. After some failures we stop asking Redis for a few seconds.

Second, we decide before the incident what happens without an answer. For normal reads, like the bus timetable, I let the call through. For sending an SMS code or trying a password, I stay strict, because there an open door is expensive.

Third, letting calls through must not mean "no limit". Each server keeps a simple local limit in its memory. It is not exact, but it stops a flood.

And we need an alarm when the limiter works without Redis. If not, it can run like this for a month, and nobody knows.

### Many people say

"Make Redis highly available with a replica." That helps when Redis is dead. Here it was alive and slow, so no failover started. A second copy does not answer the question what each request should do when the limiter needs too long.

### Follow-up

Now somebody notices that our limits are loose when Redis is slow, and sends a flood at this moment. What still protects us?

### Follow-up answer

Three layers that don't need Redis. The network edge in front of us stops very large floods. The local limit on each server stops one key that goes wild. And each server accepts only a fixed number of requests at the same time, whoever sends them. The rest gets a quick "busy" answer, so the database behind stays alive.

## Q5 · When we block a client, we answer with status 429 and "try again after sixty seconds". The standard allows this. Exactly sixty seconds later a bigger wave comes, and then again. What is our mistake?

seconds: 120

### Points

- We told all blocked clients to come back at the same moment
- The wave grows, because new calls join the old ones
- Gives each client a slightly different waiting time
- Refusing a call must be cheap and happen early
- Shows the remaining budget, so good clients slow down before

### Good answer

We made an appointment for all of them. Suppose five thousand calls are blocked within the same second. We say sixty seconds to each one. The polite clients do exactly what we ask, so after a minute five thousand calls arrive together, plus the normal new traffic. Many are blocked again, and the next wave is bigger.

So the well-behaved clients create the wave, because our answer was the same for all. I add a random part: one client hears sixty-two seconds, another ninety-five. Never less than the real waiting time.

Then I check what a refusal costs. If we first read the user from the database and then say no, five thousand refusals still hurt. The check must be in the gateway, before any real work.

Last, I tell clients early. If each normal answer says how much budget is left, a good client can slow down before it is blocked. The best 429 is the one that we never send.

### Many people say

"The clients are badly written, they should wait longer." But these clients obeyed us. If our own answer sends everybody back at the same second, we can't blame them. It is a fault that only the server side can repair for all.

### Follow-up

One client ignores the waiting time and sends the same call twenty times a second, all day. An attack?

### Follow-up answer

Most of the time it is a bug: a loop without a pause. I refuse these calls cheaply at the gateway, and I write to the contact person of this key with two example calls. If nobody answers and it costs us something, I stop the key for some hours. So each key needs a contact address.

## Tips

- Say first what the limiter protects: the server, the contract, or money. Each one needs another precision.
- For every shared part you draw, say what happens when it is slow, not only when it is down.
- Speak about the honest client. A good limiter tells them early and clearly what to do.
