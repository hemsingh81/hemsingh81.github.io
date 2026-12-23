---
title: Enough servers for the worst hour
topic: Performance
level: Architect
minutes: 25
interviewer: Deepak
role: Testing and quality lead
read: sd-scaling, sd-numbers, perf-m02
summary: How much capacity is enough, what breaks first, why autoscaling can stand still, and how a forecast goes wrong.
---

## Intro

Hello, I am Deepak, and I lead testing here. Before every big day, somebody asks me: "Is it enough?" Today I ask you. Please think aloud, use simple numbers, and tell me when you have to guess.

## Q1 · Our train ticket site uses only thirty percent of its servers on a normal day. Finance wants to remove half of them. What do you want to know before you answer?

seconds: 90

### Points

- Asks for the busiest hour, not the normal day
- Asks what happens when one zone or some servers are lost
- Calculates the load per server after such a loss
- Asks how fast new servers can really start
- Offers a saving, like fewer servers at night
- Tests the smaller size before removing anything for good

### Good answer

I don't say no at once, because thirty percent does look like waste. But a normal day is the wrong day to look at.

First I ask for the busiest hour. Let us say we have twelve servers in three zones, and in the holiday booking hour they are 55 percent busy. A zone is a separate data centre site of the cloud provider. If one zone fails, eight servers carry the load of twelve, so they go to about 82 percent. That is tight, but it works. With only six servers, the busy hour alone needs 110 percent. We would be down without any failure.

Then I ask how long a new server needs until it takes traffic. If it is two minutes and the rush comes slowly, we can keep fewer.

So my offer to finance is: small at night and on quiet days, large before the booking hour. I would test the smaller size with real traffic for some weeks.

### Many people say

"Thirty percent is low, so we remove half and switch on autoscaling." It sounds modern, but it uses the normal day for the decision. Nobody asked about the busiest hour, or about the day when a zone is missing.

### Follow-up

The booking hour starts at eight sharp, and the traffic goes from low to full in ten seconds. What changes in your plan?

### Follow-up answer

Then autoscaling is too late, because it first has to see the load. I start the servers by a clock, for example at half past seven, and check at a quarter to eight that they are healthy. Autoscaling stays on, but only for surprises. After the rush, I reduce slowly.

## Q2 · A school portal will publish exam results on Monday. The team can triple the web servers in some minutes. How do you find out what will break first?

seconds: 120

### Points

- Follows one request through every part it needs
- Writes down the limit of each part, not only of servers
- More web servers open more database connections
- Outside services have limits that we can't change
- Tests with growing load until something breaks
- Repairs the first limit, then tests again for the next one

### Good answer

The web servers will probably not break first, because they are the easy part to grow. I look for the parts that don't grow with them.

I take one request, "show my result", and follow it: login, web server, database, and maybe a service that sends a text message. For each part I write one number: how many requests per second can it carry?

The surprise is often the database connections. Suppose each web server may open fifty. With ten servers that is five hundred. With thirty servers it is one thousand five hundred, and the database may refuse them. So our own scaling breaks the system.

The login may belong to another company, with a limit in the contract. I ask them this week.

Then I raise the load in a test until something breaks. I repair it and test again, because behind the first limit there is always a second one. This takes time, so I start with the results page and ignore the rest of the portal.

### Many people say

"I do a load test and look at the CPU of the servers." A test is right, but CPU shows only one kind of limit. Connections, contracts with other companies and locks can stop everything while the CPU looks relaxed.

### Follow-up

The login company says: we give you two hundred logins per second, no more. You expect one thousand. What now?

### Follow-up answer

I can't scale this, so I change the need. Students may log in from the day before and stay logged in. For the others I show a waiting page and let in about two hundred per second. We could also open the results class by class. That is a decision for the school.

## Q3 · On Friday evening our cinema app was slow for one hour. The CPU was high, autoscaling was switched on, but no new instance came. No alarm either. What could be the reasons?

seconds: 120

### Points

- The configured maximum number of instances was reached
- A quota of the cloud account was used up
- No free network addresses were left for new instances
- New instances started but failed their health check
- The scaling rule watches another number than the busy one
- Adds an alarm for "wants to grow but can't"

### Good answer

My first idea is boring: the maximum. Somebody wrote "at most ten instances" two years ago, and we had ten.

If we were below the maximum, I read the activity log of the autoscaler. Maybe it asked for more and the cloud said no. An account has quotas, that means limits for each region. Or the network range is too small, and there is no free address for a new instance. Many developers never think of this one.

Another case: new instances did start, but they failed the health check and were replaced again and again. And maybe the rule doesn't look at CPU at all, but at memory.

The bigger fault is the missing alarm. I want one alarm when we are close to the maximum, and one when the wish and the real number differ for some minutes.

I would not simply set the maximum very high. It also protects the database and the bill. So I raise it to a number we have tested.

### Many people say

"Autoscaling was too slow, so we should scale earlier." Slow scaling is a real problem, but here nothing came for one hour. The person repairs a different fault and does not look for a limit.

### Follow-up

You raise the maximum from ten to forty. The next Friday, the app is slower than before. Why?

### Follow-up answer

Then the real limit is behind the app, probably the database. Forty instances send it four times more parallel work, and everything waits longer for locks and connections. I go back to a lower number, find the slow queries, and set a limit for how many calls all instances together may send.

## Q4 · Marketing said: the campaign brings three times more visitors. We prepared for that. In the end only twice as many came, but the checkout still broke. How is that possible?

seconds: 120

### Points

- The visitors behaved differently, more of them wanted to buy
- Forecast per step of the journey, not only visitors
- Shows with numbers how checkout grew much more
- Visitors may come in a few minutes, not over the day
- Asks marketing for the message, the time and the channel
- Has a plan for when the forecast is wrong

### Good answer

Because "visitors" was the wrong thing to count. The checkout does not feel visitors, it feels buyers.

Let me take example numbers. On a normal day, one visitor in fifty buys. The campaign promised a discount until midnight, so one visitor in ten bought. That is five times more buying per person. With twice the visitors, the checkout got ten times its normal load. We had prepared for three.

The time matters too. If the message goes to all phones at seven o'clock, most people come in the next few minutes. The daily total can look harmless, and the peak is still terrible.

So I ask marketing three things: what do you promise, when do you send it, and to whom? Then I make a forecast for each step: home page, search, cart, payment.

And I still expect to be wrong. So I send the message in groups, with some minutes between them, and I can stop after the first group.

### Many people say

"The forecast was bad, next time we prepare for five times more." A bigger number would not have saved the checkout, and it costs money in places that were never busy. The kind of traffic was wrong, not only the amount.

### Follow-up

There is no history, because we never did such a campaign. Where do you get a first number?

### Follow-up answer

From the top and from the bottom. Marketing knows how many people get the message, and I assume a low and a high part that will click. Then I ask what the warehouse can sell at most. If there are five hundred items, I need no checkout for fifty thousand. And a small test group gives me the first real number.

## Q5 · Our disk forecast says: the main database is full in ten months. The manager says: good, we talk again in nine months. What is wrong with this plan?

seconds: 120

### Points

- The database gets slow long before the disk is full
- Hot data and indexes no longer fit in memory
- Maintenance and restore need free space and more time
- The line is not straight, new customers change it
- The repair itself takes months, so count backwards
- Agrees on a warning level, not on a date

### Good answer

The date on the chart is the last day, not the day when the pain starts.

First, a database usually becomes slow before it becomes full. Today the data we use often, and its indexes, fit in memory. When they grow over this size, the database reads from disk much more.

Second, we need free space to work. Rebuilding a large index may need a second copy of it for some time. And a bigger database takes longer to restore.

Third, the chart draws a straight line. One big new customer changes it.

So I count backwards. If moving old orders to an archive takes four months, plus two months of reserve, we must start in four months, not in nine. And I would not use a date at all. I set a warning, for example at sixty percent, that starts the work. If it is only a small disk that we can enlarge with one click, then waiting is fine.

### Many people say

"We can just add a bigger disk when we need it." Often this is true for the space, and it is quick in the cloud. But it does not repair slow queries, long restores and too little memory, and those problems come first.

### Follow-up

You start the archive project. The business says: we may need every old order at any time. What do you do?

### Follow-up answer

I ask how often and how fast. Mostly it is a few old orders per day, and ten seconds are acceptable. So the orders of the last two years stay in the main database, and older ones go to a cheaper store with a simple search by order number. Nothing is lost. Only the speed for old orders changes.

## Tips

- Always say which hour you plan for. "Busiest hour with one zone missing" is a strong sentence.
- Look for parts that don't grow when you add servers: connections, quotas, contracts with other companies.
- A forecast needs a plan B. Say what you do when it is wrong.
