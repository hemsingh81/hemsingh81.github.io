---
title: Resilience when things fail
topic: Architecture
level: Senior
minutes: 25
interviewer: Suresh
role: Site reliability engineer
read: arch-resilience, sd-resilience, sa-m05
summary: Timeouts, retries, circuit breakers and bulkheads, and how one slow service takes everything down.
---

## Intro

Hi, I am Suresh. I am the person who gets the call at three in the morning, so I like systems that fail in a small and boring way. I will ask how your service behaves when the services around it are slow or down.

## Q1 · Your service calls another service over HTTP. How do you decide on the timeout?

seconds: 90

### Points

- Never works without a timeout, or with a very long default
- Looks at the normal response times, for example the slowest one percent
- Starts from how long the user will wait in total
- The inner call must end before the outer call ends
- A slow service is worse than a dead one, because it holds resources

### Good answer

The first rule is that every call has a timeout that I chose. The default can be very long. In .NET, HttpClient waits one hundred seconds, and no user waits that long.

If ninety-nine percent of the calls finish in 300 milliseconds, a timeout of about one second is reasonable. If I choose 300, I cut off one percent of good calls. If I choose thirty seconds, I hold threads and connections for nothing.

I also start from the user. If the page must answer in two seconds, and I make two calls one after the other, each one can only have a part of this time. And the inner timeout must be shorter than the outer one. Otherwise the caller has already gone, and we still work for nobody.

This is important because a slow service is worse than a dead one. A dead one gives an error at once. A slow one holds my requests, they collect, and soon my own service is down too.

### Many people say
"I set thirty seconds, so we are on the safe side." It is good that the candidate sets a value at all. But safe for whom? The user left long ago. With one hundred new requests per second, three thousand of them can be waiting after thirty seconds. A long timeout moves the danger into our own service.

### Follow-up

The timeout is over. Did the other service do the work or not?

### Follow-up answer

I do not know. It may have finished one millisecond later. For a read this is not important. For a write, I must ask for the status, or send it again with the same idempotency key, so that it is done only once. I never treat a timeout as a clear "no".

## Q2 · A call fails. When do you try again, and when is a retry a bad idea?

seconds: 120

### Points

- Retries only errors that can go away, like 503 or a timeout
- Does not retry a wrong request, like 400 or 403
- Retries a write only when doing it twice is safe
- Waits longer after each try, with a random part
- Gives up after two or three tries
- Retries in one layer only, because the numbers multiply

### Good answer

I ask two questions. Can this error go away by itself? And is it safe to do this twice?

A short network break, a timeout, a 503 or a 429 can go away, so I may try again. A 400 or a 403 will be the same next time, so I stop at once.

A read is safe to repeat. A write is safe only if it is idempotent, which means that doing it twice has the same result as once. For a payment I need an idempotency key first.

Then the way to retry. I wait longer each time, for example 200 milliseconds, then 400, then 800, with a random part. I give up after two or three tries.

The big danger is that retries multiply. If three layers each make three tries, one click can become twenty-seven calls to the last service. So I retry in one layer only, and I also set a budget: retries may be at most, for example, ten percent of all calls.

### Many people say
"I use Polly with three retries." The tool is right for .NET, and three is a normal number. But the question was when, not how. If the order was saved and only the answer was lost, a retry creates a second order. First the kind of error and the kind of call must be clear.

### Follow-up

Why do you need the random part in the waiting time?

### Follow-up answer

Because all callers failed at the same moment. If they all wait exactly 200 milliseconds, they all come back together and hit the service again in one wave. With a random part, the calls spread out, and the service gets a smooth load that it can handle while it recovers.

## Q3 · What is the difference between a circuit breaker and a bulkhead? Which problem does each one solve?

seconds: 120

### Points

- A circuit breaker stops calling a service that fails too often
- It has three states: closed, open and half open
- Half open lets a few test calls through
- A bulkhead limits how many resources one dependency can use
- So one slow service cannot take all threads or connections
- They work together with timeouts

### Good answer

A circuit breaker looks at results. A bulkhead limits resources.

The circuit breaker counts failures. Normally it is closed, and the calls go through. If, for example, half of the calls in the last thirty seconds fail, it opens. Now we do not call the service at all. We answer at once with an error or a fallback. After some seconds it becomes half open and lets a few test calls through. If they work, it closes again. This protects the weak service, and our users do not wait for a sure failure.

The bulkhead is a fixed limit: at most twenty calls at the same time may go to the review service. If all twenty are slow, call number twenty-one is refused quickly. The other threads and connections are free for payment and login.

I use both, because the breaker needs some time to notice a problem. In that time, the bulkhead limits the damage, and the timeout frees the resources. In .NET, Polly gives me both.

### Many people say
"Both protect the system when another service fails." This is true, but it is also true for timeouts and retries. The difference is missing. A simple test helps: the review service is slow, but gives no errors. A breaker that counts only errors stays closed, and the limit on parallel calls still protects us.

### Follow-up

The breaker is open. What does the user see?

### Follow-up answer

It depends on the feature, and I decide it with the product manager before it happens. For reviews, we show the page without reviews. For a delivery date, maybe the last known value with a small note. For payment, an honest message, and the cart stays saved. A raw error page is never the plan.

## Q4 · The recommendation service became slow. Now the whole shop is down, and people cannot even pay. What do you do now, and what do you change later?

seconds: 150

### Points

- Now: turns recommendations off with a feature flag
- Explains the cause: requests wait and use up threads or connections
- Restarts or adds servers only to clear the waiting requests
- Adds a short timeout and a limit on calls to this service
- Loads recommendations separately, after the main page is shown
- Tests it: makes the service slow on purpose

### Good answer

First I bring the shop back. Recommendations are nice to have, so I turn them off with a feature flag. If there is no flag, I block the call in the configuration. If the servers are still full of waiting requests, I restart them one after another.

Why did it happen? Each page waited for recommendations, maybe thirty seconds. The waiting requests used up all the connections and threads. The payment page uses the same servers, so there was nothing left for it.

Later I change four things. The call gets a timeout of about 300 milliseconds. It gets a limit, so it can never use all connections. The page is shown first, and recommendations load after it, or not at all. And we make a list: which services must work for a sale, and which are optional?

Then I prove it. In a test environment I make the recommendation service slow on purpose and look at the checkout. If the checkout does not notice it, we are done.

### Many people say
"I scale the recommendation service, because it is the slow one." It could help, if this service only needs more power. But people can't pay now, and scaling takes time and may not work. It also leaves the real fault in place: an optional part is able to stop the whole shop.

### Follow-up

How do you find out which features are optional?

### Follow-up answer

I take the main path, from product page to paid order, and I ask for every call on it: can the customer still buy without this? The product manager decides, not I. The surprise is usually a small one, like an address check or a tracking call that nobody saw as critical.

## Q5 · Our health check also tests the database connection. If the database does not answer, the instance reports unhealthy. Good idea?

seconds: 150

### Points

- It is dangerous, because all instances share this database
- A short database problem makes all instances unhealthy at once
- The load balancer then has nowhere to send traffic
- If it is a liveness check, all instances restart, which adds load
- Liveness should test only the process itself
- Database problems belong in monitoring and alerts

### Good answer

It sounds careful, but it can make a small problem large.

A health check should answer one question: is this instance worse than the others? The database is shared. If it has a problem for twenty seconds, all my instances say "unhealthy" in the same moment. The load balancer takes them all out.

It is worse if it is a liveness check in Kubernetes. Liveness means: if it fails, restart the container. So all containers restart together. They come back with empty caches and all open new connections to a database that is just recovering. A twenty-second problem becomes ten minutes.

So I separate them. Liveness checks only that the process can answer. Readiness checks that this instance has finished its start and can take traffic, for example that its settings are loaded.

When the database is down, the application answers with a good error or with cached data, and the circuit breaker protects the database. The alert comes from our monitoring, and it goes to a human.

### Many people say
"Yes, without the database our service can't work, so it is honest to say unhealthy." It is honest, but we must think about who listens. The load balancer and Kubernetes react to this answer. They can't repair a database. They can only remove or restart our instances, and a restart changes nothing there.

### Follow-up

Is there a case where a readiness check of a dependency makes sense?

### Follow-up answer

Yes, when the problem belongs to one instance only. For example, one instance cannot reach the database because its own network or certificate is broken, and the others can. At the start I also check the connection once, so a new version with a wrong connection string never gets traffic.

## Tips

- Talk about slow, not only about down. Slow services cause the larger outages.
- For each pattern, say which resource it protects: threads, connections, or the other service.
- End with a test. "We made it slow on purpose and checked" is a very strong sentence.
