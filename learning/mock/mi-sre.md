---
title: How reliable is enough?
topic: Operations
level: Senior
minutes: 25
interviewer: Suresh
role: SRE
read: sre-pillars, sre-slos, sre-burn-rate, sre-interview-tier2
summary: What to measure, how to choose an SLO, which alert may wake a person, and what to do when the error budget is gone.
---

## Intro

Hello, I am Suresh from the operations team. We have many dashboards, but last month a customer still told us about a problem before our tools did. Let us talk about how you would change that.

## Q1 · You join a team that has only CPU and memory graphs for its service. What do you add first, and why?

seconds: 90

### Points

- Says CPU does not tell if users are happy
- Adds traffic, errors and response time for the service
- Adds how full the limited resources are, called saturation
- Uses traces to follow one request through all services
- Puts the same request id in the logs

### Good answer

CPU and memory tell me how the machine feels. They don't tell me how the user feels. A service can have low CPU and still give an error to everybody.

So first I add four things for the service. How many requests come? How many fail? How long do they take? And how full are the limited parts, for example database connections or a queue?

With these, I know that something is wrong. Next, I need to know where. For this I add traces with OpenTelemetry. A trace follows one request through all services and shows which step was slow.

Then the logs give the details. I put the trace id in every log line, so I can go from one slow request to its exact logs.

For example, a checkout takes six seconds. The metric shows it, the trace says the address service took five, and the log says it tried three times.

I do it for the most important journey first, not for all services.

### Many people say
"I install Prometheus and Grafana and make good dashboards." Both are solid tools, but the question was what to measure and why. With these tools, the team can also draw more CPU graphs. A good test for each graph is: which question of a user or a colleague does it answer?

### Follow-up

How do you keep the cost of all this data under control?

### Follow-up answer

Metrics are quite cheap, so I keep them for everything, but without fields like user id, because each value makes a new series. For traces, I keep all the errors and slow requests, and only a part of the normal ones. For logs, I remove debug lines in production and keep them for a shorter time.

## Q2 · Choose an SLO for our checkout. How do you come to the number, and who must agree?

seconds: 120

### Points

- Starts with what the user needs: checkout works and is quick
- Measures good requests divided by all valid requests
- Looks at real results of the last weeks before choosing
- Turns the target into allowed failure, the error budget
- Product, developers and operations agree together
- Never chooses one hundred percent

### Good answer

An SLO is a target for our service. I start with the user. For checkout, the user wants two things: it works, and it does not take too long.

So I count good requests. A good checkout gives no server error and answers in less than two seconds. I divide the good ones by all valid ones. A wrong card number is not our failure, so I don't count it as bad.

Then I look at the last month. If we really had 99.8 percent, a target of 99.99 is only a dream. I might choose 99.9 percent over thirty days.

Now I turn it around. We allow 0.1 percent to fail. With one million checkouts, that is one thousand failed ones. This is our error budget.

I don't decide this alone. The product manager, the developers and operations must agree, and also agree on what we do when the budget is gone.

I never choose one hundred percent. The last small part costs a lot.

### Many people say
"99.99 percent, because the checkout is our most important part." Important, yes. But four nines in thirty days allow only about four minutes of full failure. A person needs longer to wake up and open the laptop. So this number also decides how much must be repaired automatically, and who pays for it.

### Follow-up

What is the difference between this SLO and the SLA in a contract?

### Follow-up answer

The SLA is a promise to the customer, with a penalty if we break it. The SLO is our own target, and it should be stricter. If the SLA says 99.5, our SLO may be 99.9. So we see the problem and act long before we break the contract. The number we measure for both is the SLI.

## Q3 · When may an alert wake a person at three in the morning? Give me your rules.

seconds: 120

### Points

- Only when users are hurt now, or will be very soon
- Only when a person must do something immediately
- Alerts on how quickly the error budget is used
- Uses a long and a short time window together
- Slow problems become a ticket for the next morning
- Every alert has a short guide with first steps

### Good answer

I have two questions. Are users hurt now, or very soon? And must a person do something immediately? If one answer is no, nobody wakes up.

So high CPU at night does not call anybody. Failed checkouts do.

For the signal, I use the error budget. I ask how quickly we are using it. If we use it about fourteen times too quickly for one hour, then two percent of the budget for thirty days is already gone. That is serious, and the phone rings.

I check two windows, one hour and also the last five minutes. The long one shows that the problem is real. The short one shows that it is still happening.

If the budget goes slowly, over days, it becomes a ticket for the morning.

And every alert has a short guide: what it means, what to check first, whom to call. After each night alert, we ask if it was useful. If not, we change it or delete it.

### Many people say
"When the CPU is over ninety percent or the disk is nearly full." The disk can be a good reason, if it will be full before the morning. High CPU alone may only mean that a job works well. The rule needs a question about time: what happens if we wait until eight?

### Follow-up

The team gets sixty alerts a night and ignores most of them. How do you begin?

### Follow-up answer

I take the list of the last month and count. Usually, a few alerts make most of the noise. For each one I ask, did anybody do something because of it? If never, I delete it or move it to a dashboard. I group alerts with the same reason. The goal is only a few calls in a week.

## Q4 · It is the tenth day of the month, and the whole error budget is already used. The product manager still wants her big release on Friday. What do you do?

seconds: 150

### Points

- Shows her the numbers and what users felt
- Finds out what used the budget
- Follows the rule that everybody agreed on before
- Stops risky releases, but allows repairs and safe changes
- Offers a safer way, such as a small group of users first
- Leaves the final decision with a named person, in writing

### Good answer

I begin with facts. I show her how many customers could not pay in these ten days, and I say that a problem on Friday adds to it.

Then I look at what used the budget. If it was one failure of an outside partner, a release is maybe not the real risk. If it was three of our own bad releases, then the next release is exactly the risk.

If we have a written rule, we follow it. Normally that means, until the budget is better, we do only repairs, security changes and work on reliability.

But I also try to help her. We can make the release safer. We put the feature behind a switch, give it to one percent of the users, and have the team ready to turn it off.

If she still wants the full release, the head of the department decides, with the numbers in front of him. We write it down. It is a business risk, so a business person accepts it.

### Many people say
"The budget is used, so the release is not possible. That is the rule." A clear rule is good, and it protects the team. But the answer ends the talk too early. The product manager may have a law or a contract behind her date. And the rule should lead to repair work, not only to a stop.

### Follow-up

And if at the end of each month a lot of error budget is left, is that good?

### Follow-up answer

Not always. Maybe the target is too easy, or we are too careful. We can use the free budget to release more often, or to test failures on purpose in a safe way. If users are happy and we also move fast, I leave it. If users complain, we measure the wrong thing.

## Q5 · The average response time is two hundred milliseconds, and every dashboard is green. But users say the site is slow. Who is right?

seconds: 120

### Points

- Trusts the users first and checks the measurement
- The average hides the slow requests
- Looks at high percentiles, such as the 95th and 99th
- One page makes many calls, so slow ones hit many users
- Splits the numbers by country, device and big customers
- Measures in the browser too, not only on the server

### Good answer

Probably the users. An average can hide a lot. If ninety-five requests take a tenth of a second and five take two seconds, the average is still about two hundred milliseconds. It looks fine, but five in a hundred requests are very slow.

So I look at percentiles. The 99th percentile tells me that one in a hundred requests is slower than this number.

And one in a hundred is not rare. If one page makes fifty calls, about forty percent of the page views have at least one of these slow calls.

Then I split the numbers. Maybe only one country is slow, or only old phones, or only our biggest customer with a lot of data. In the total, they disappear.

Last, I check where we measure. The server counts its own work only. The user also waits for the network, the images and the scripts. So I add measurement in the browser.

Then I would change our dashboard. It must show what the user feels.

### Many people say
"The dashboard is green, so I ask the users for a screenshot and their browser version." Details from users are useful. But the message to them is "prove it". Several people say the same thing, so this is already a signal. The faster way is to look at the slowest requests in our own data.

### Follow-up

We have ten servers, and each one reports its own 99th percentile. Can I take the average of the ten?

### Follow-up answer

No. The average of percentiles has no real meaning. One server may have very few requests, and another one may have most of them. We must collect the response times as histograms, which are counts in time groups. Then we add the counts of all servers together and calculate the percentile from the total.

## Tips

- Begin with the user, then the number, then the tool. Many candidates begin with the tool.
- Learn a few numbers by heart: 99.9 percent in thirty days is about 43 minutes.
- Use the error budget as a way to decide together, not as a way to say no.
