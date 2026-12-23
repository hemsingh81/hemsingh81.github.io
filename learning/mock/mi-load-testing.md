---
title: Ready for the biggest day of the year
topic: Performance
level: Architect
minutes: 25
interviewer: Deepak
role: Testing and quality
read: perf-m04, sd-numbers, sd-case-flash-sale, services-scale
summary: Load tests that tell the truth, simple capacity maths, and a plan for ten times the normal traffic.
---

## Intro

Hello, I am Deepak, I am responsible for testing and quality. Many teams show me a nice load test report, and then the sale day goes wrong. I would like to hear how you make sure that this does not happen. There is a little maths, but nothing hard.

## Q1 · People say load test, stress test and soak test. What is each one good for?

seconds: 90

### Points

- Load test: checks the goal at the traffic we expect
- Stress test: goes higher until something breaks, to find the limit
- Soak test: runs for hours, to find slow leaks
- Spike test: traffic jumps suddenly, to check scaling and recovery
- Writes down the goal before the test starts

### Good answer

Each one answers a different question. A load test asks: do we meet our goal at the traffic we expect? For example, 500 requests per second, with p95 under 300 milliseconds.

A stress test asks: where is the limit, and what breaks first? I go up step by step until errors come. I also want to see how it breaks. Does it refuse some requests politely, or does everything stop? And does it come back when the traffic goes down?

A soak test runs for many hours at a normal load. It finds slow problems: memory that grows, connections that are not closed, a disk that fills with logs.

And a spike test jumps suddenly, like when a notification goes to all users. It shows if autoscaling is fast enough.

I start with the load test, and I write the goal down before I run it. Without a goal, people look at the result and simply say it looks good.

### Many people say
"A load test has many users, a stress test has more users, and a soak test takes longer." Nothing here is wrong. But it says how we run them, not what we want to know. Then people read the wrong result. After a soak test, the average time is less interesting than the memory line.

### Follow-up

Which of these would you run in the pipeline for every release?

### Follow-up answer

A small load test, about five to ten minutes, on the most important calls. It compares with the last release and fails if p95 gets clearly worse. The long tests are too slow for every release. I run the soak test weekly or at night, and the stress test before big events or after large changes.

## Q2 · We expect two thousand requests per second, and one request takes 300 milliseconds. How many instances do we need?

seconds: 120

### Points

- Uses Little's law: number inside is arrival rate times time inside
- Calculates 600 requests in progress at the same moment
- Divides by what one instance handled in a test
- Adds room for a failed zone and for peaks
- Checks that the database can also carry this load

### Good answer

I use Little's law. It says: the number of requests inside the system is the arrival rate multiplied by the time each one stays. So 2,000 per second times 0.3 seconds is 600 requests in progress at the same moment.

What one instance can do, I take from a test, not from a guess. Let's say one instance handles 50 requests at the same time and still meets the goal. Then 600 divided by 50 is 12 instances.

But 12 is the number with no reserve. If we run in three zones and one zone fails, the other two must carry everything. So I need 12 in two zones, that means 6 per zone, 18 in total. That also gives room for short peaks.

Then I do the same for the database. If each request holds a connection for 20 milliseconds, 2,000 times 0.02 is 40 busy connections. That is fine. If it holds one for the full 300 milliseconds, it is 600, and that is a serious problem.

### Many people say
"We use autoscaling, so I don't need to calculate." Autoscaling is useful on a normal day. But somebody must still set the smallest and the largest number of instances, and that needs this calculation. It also adds only web servers. The database still allows the same number of connections as before.

### Follow-up

On the big day, one request takes 900 milliseconds instead of 300. What does that change?

### Follow-up answer

Then three times as many requests are inside: 1,800 instead of 600, with the same traffic. So the 18 instances, which can hold 900, are full, and queues start. This is why one slow partner can stop a healthy system. I need short timeouts and a limit on how many requests may wait.

## Q3 · How do you make a load test that looks like real life?

seconds: 120

### Points

- Takes the mix of actions from real production logs
- Uses many different users and products, not one
- Fills the test database to about production size
- Decides which partners are real and which are simulated
- Simulated partners answer with realistic delays and errors
- Compares the test with a known production day

### Good answer

I start with production logs. What do people really do? In a shop, maybe 80 percent browse, 15 percent search, and only a few buy. I copy this mix. A test that only calls the home page tells me nothing about the checkout.

Then the data. If the test uses one user and one product, everything comes from the cache and looks fast. So I use thousands of users, and some products that are much more popular than others, as in real life. The database must also have a realistic size. A query on a thousand rows is always fast.

Then partners. I can't send load to a payment partner without their agreement. So I use a simulated one. But it must answer like the real one: usually 400 milliseconds, sometimes three seconds, sometimes an error.

At the end I check the test itself. I repeat a normal Monday from production. If the CPU and response times are close, I trust it.

### Many people say
"I record one user and play it back a thousand times at the same moment." The tool is fine, but this is one person copied a thousand times. The result can be wrong in both directions: too fast, because the product is always in the cache, or too slow, because all of them change the same row.

### Follow-up

Can we copy the production database into the test environment?

### Follow-up answer

Not directly, because it has personal data of real customers. I would create artificial data with the same size and the same distribution, or remove and replace all personal fields first, and let the security team check it. The shape matters for the test: customers with ten orders, and some with ten thousand.

## Q4 · Our big sale is in six weeks, and marketing expects ten times the normal traffic. What is your plan?

seconds: 180

### Points

- Turns the marketing number into requests per second at the peak
- Finds the first bottleneck early, in week one or two
- Protects the checkout and switches off less important features
- Limits or queues visitors when more people come than planned
- Rehearses the day with the team, including a failure
- Stops risky changes before the sale and scales up early

### Good answer

First I turn ten times into a number. On average, or in the first minute? Normal is 300 requests per second, so I plan 3,000, plus some reserve because marketing can be wrong.

In week one, we test the main path: product, cart, payment. I want to find the first bottleneck early, because repairs need time. The payment partner must also know our number.

In weeks two to four we repair and test again. More caching for product pages, orders through a queue, so the database gets a steady flow.

Then I plan for the case that we are wrong. We have switches to turn off recommendations and reviews. And a waiting page lets in only as many people as we can serve.

In week five we rehearse. We run the full load, and we stop one zone on purpose. Everyone knows who decides.

In the last week, no risky releases. On the day, we scale up before the start, because autoscaling is too slow for the first minute.

### Many people say
"For this day, we take ten times more servers." It is simple, and it helps if the web servers are the limit. But ten times more servers also open many more database connections. And the payment partner doesn't become bigger because we do. The weakest part decides, and nobody has looked for it.

### Follow-up

In week four the test shows we reach only six times. What do you tell the management?

### Follow-up answer

I say it early and with options. Today six times is safe. Option one: we repair the known bottleneck, and I say how sure we are. Option two: we start the sale in groups, so the peak is lower. Option three: we use the waiting page above six times. Then they decide, but they know the risk.

## Q5 · Our test with one hundred virtual users shows p99 of 200 milliseconds. In production, people wait for seconds. How can the test be wrong?

seconds: 150

### Points

- Says each virtual user waits for an answer before sending again
- So a slow system gets less load from the test, not more
- Says real users arrive anyway, even when the system is slow
- Uses a test with a fixed arrival rate
- Counts the waiting time before a late request was sent
- Checks that the test machine itself was not the limit

### Good answer

I think the test is too polite. With one hundred virtual users, each one sends a request, waits for the answer, and only then sends the next. When the system becomes slow, the users send less. So the test gives the system time to recover. Real customers don't do that. New people arrive, slow or not.

This also hides bad numbers. Say the system stops for ten seconds. In the test, each user records one slow request. In reality, thousands of requests would have come in these ten seconds, and all would wait. This has a name: coordinated omission.

So I use a test with a fixed arrival rate, for example 500 requests per second, whatever happens. Tools like k6 can do that. And I measure from the moment when the request should have started, not from when it was sent.

I also check the test machine. If its CPU or network was full, we measured the test tool and not our system.

### Many people say
"The test environment is smaller than production, so the numbers are different." This is often true, and it is good to mention it. But look at the direction. Smaller machines should normally give worse numbers. Here the test looks much better than real life, so there must be another reason.

### Follow-up

Is a test with a fixed number of users ever right?

### Follow-up answer

Yes, when the number of users is really limited. For example, a call centre with 80 people. Each one waits for the screen and then works on, so a slow system really gets fewer requests. Also batch jobs with ten workers behave like this. For a public website, I use a fixed arrival rate.

## Tips

- Do the maths aloud and slowly. The interviewer wants to see the steps more than the result.
- Always name what happens when the plan is wrong: switches, waiting page, who decides.
- Say what your test did not cover. Honest limits make you more believable.
