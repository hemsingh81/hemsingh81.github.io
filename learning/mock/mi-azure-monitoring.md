---
title: Zero errors, and the phone is ringing
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Suresh
role: SRE
read: sre-azure-monitor, sre-kql
summary: Find one failed request, count correctly with sampling, pay less for logs, and notice when data is missing.
---

## Intro

Hi, I am Suresh, and I am often on call. Azure Monitor is my eyes at night, but I have learned that a green screen can also be wrong. I will ask you how you find things and when you don't believe a number. You don't have to write exact queries. Tell me in words what you would ask the data.

## Q1 · A customer writes to support: "I tried to book a train at ten past nine, and it failed." You have Application Insights and this one sentence. How do you find the request?

seconds: 120

### Points

- Asks which time zone: the logs are normally in UTC
- Searches failed booking requests in a small time window
- Narrows it down with customer id, city or device
- Uses the operation id to see all steps together
- Knows that the request may never have reached the server
- Later shows an error number that the customer can send us

### Good answer

First I think about the time. The logs are in UTC, and the customer speaks about the time on the wall. In India that is five and a half hours difference.

Then I look for failed booking requests between five past and a quarter past nine. If there are only three, I am nearly finished. If there are three hundred, I ask support for the customer number or the train, and I filter with that.

When I have the request, I take its operation id. All steps of the same request share it. Now I find the first step that failed, not only the last error.

If I find nothing, that is also an answer. Perhaps the request never reached us, because the phone had no network. Then I look at the data from the app or at the entrance, for example the gateway.

After this, I want it to be easier. The error page should show a short number, and the customer can send it to us.

### Many people say

"I search the logs for the word error at ten past nine." In a busy system you get thousands of lines from many requests, and you guess. Look for the one request first, then read only the lines that belong to it. And check the time zone before you start.

### Follow-up

You find the request, but the server answered with success. The customer still says that it failed. What do you do now?

### Follow-up answer

Then I believe both. Maybe our answer came after thirty seconds, and the app had already given up. I look how long the request took and compare it with the time limit of the app. And I check if the booking exists. If yes, support must tell the customer now, because otherwise they book a second time.

## Q2 · Application Insights shows about one thousand orders for yesterday. The shop's database has ten thousand. A developer starts to look for nine thousand lost orders. What do you say?

seconds: 120

### Points

- Stop: the orders are in the database, nothing is lost
- Sampling keeps only a part of the telemetry
- Each kept row says how many real requests it stands for
- Adds up these numbers and doesn't count the rows
- Never counts money or orders from telemetry
- Checks if the sampling rate is what we wanted

### Good answer

I say: wait, probably nothing is lost. The database is the truth for orders. The monitoring is only a picture of it.

The number looks like sampling. To save money, we keep only a part, for example one request of ten. One thousand and ten thousand fit very well to that.

Each row that we keep has a field, the item count. It says: "I stand for ten requests." So if I count the rows, I get one thousand. If I add up this field, I get about ten thousand.

I would check two more things. Is the rate really the one that we wanted? And do rare things look strange? If only five orders failed, we may have kept none of them, or two. Then the picture says zero errors or far too many.

So I have a rule. For business numbers I ask the database. For the error rate I use metrics, which count everything. For the search for causes I use the sampled requests.

### Many people say

"Then sampling is bad, we should keep everything." In a large system this is expensive, and most rows say only "it worked". Sampling is fine if you know what it can't do: exact counting and finding one certain request.

### Follow-up

The next day, a very important customer has one failed order, and exactly this request was not kept. How do you avoid this in the future?

### Follow-up answer

I change what we throw away. The decision should come at the end of a request, not at the start. Then we keep all failed and all slow requests, and only a small part of the good ones. This needs a collector between the apps and Azure Monitor, so it is one more part to run. For orders, it is worth it.

## Q3 · Eighty percent of our log cost comes from one table. Nobody has opened it for months. The team is afraid to touch it: "Maybe we need it one day." What do you propose?

seconds: 150

### Points

- Asks which question this data should answer one day
- Checks alerts, dashboards and audits that still use it
- Looks at what fills it: often one message, written again and again
- Drops useless lines before they are stored
- Cheaper kind of table, but searches cost extra and alerts are limited
- Changes it in steps, and lets the owner decide

### Good answer

I begin with a question: which problem would you solve with this data?

Then I look at who uses it without opening it. An alert can read the table every five minutes. A yearly audit can need it. People forget this, and then an alert is silent for ever.

Next I look inside. Usually a few messages make most of the volume, for example "health check is fine", every second from each server. These I drop before they are stored. This is the best saving, because nobody misses it.

For the rest there are cheaper kinds of tables in Log Analytics. They cost less to fill, but we pay for each search, and alerts are limited or not possible. That is good for data that we read twice a year.

So my proposal is: this week drop the health checks, then move the rest to a cheaper table, after I checked the alerts. After three months we look again.

### Many people say

"We keep it only seven days, then it is cheap." In a normal table, the first weeks are already in the price, so seven days save nothing. The big part is taking the data in, and that is paid on the first day. If you want to save, store less.

### Follow-up

The team now says: "Then we log only errors from tomorrow on." Is this a good rule?

### Follow-up answer

It is a bit too strict. An error without the steps before it is hard to understand. I keep one good line for each important business step, like "order accepted" with its number, and all errors and warnings. Details for developers stay off, but we can switch them on for one service for an hour when we need them.

## Q4 · Since two o'clock in the night, the dashboard of the payment service shows zero errors. It is the best night of the year. But the support phone is ringing. What is going on?

seconds: 150

### Points

- Zero errors can mean that no data arrives
- Looks at the number of requests, not only at errors
- Tests a payment from outside, like a customer
- Checks what changed at two: release, network, key, daily limit
- A count over nothing gives zero, and zero looks healthy
- Adds an alert for "no data"

### Good answer

I believe the phone, not the dashboard. Zero errors in a payment service is not normal. A few people always type a wrong card number. So the zero itself is a warning.

First I look at the number of requests. If it is also zero since two o'clock, we have two possible cases: nobody reaches the service, or the service works but doesn't report. So I try a payment from outside, like a customer. This tells me quickly which case it is.

Then I ask what changed at two. A release with a wrong setting for monitoring. A new firewall rule that blocks the way to Azure Monitor. Or a daily limit for logs that was reached.

And then I repair the dashboard. A query that counts errors gives zero when there is no data at all. So I show the requests next to the errors, and I set an alert when a busy service sends nothing for ten minutes.

### Many people say

"Zero errors is good, so the problem must be at the customer's side." No news is not the same as good news. Before you trust a green picture, ask one question: would this picture look different if no data came in?

### Follow-up

Now another case: only the last five minutes are empty, and everything before looks normal. Do you wake somebody?

### Follow-up answer

Not directly. Logs need some time until we can search them, often a few minutes. So the newest minutes nearly always look too good. I look at the metrics, because they are faster, and I compare with other services. If only this one is empty, and it stays empty for some minutes more, I act. My alerts also look a little behind.

## Q5 · Ten servers each report their own 95th percentile, the time in which 95 of 100 requests are finished. Our dashboard takes the average of these ten numbers. The line is flat and green. Do you trust it?

seconds: 120

### Points

- No: percentiles can't be put together with an average
- A server with few requests counts the same as a busy one
- One very slow server nearly disappears in the average
- Calculates it from all requests together
- Also shows the slowest server as a separate line

### Good answer

No. The line looks good, but the number has no clear meaning.

Think of ten servers. Nine are fast, with a value of 200 milliseconds. One has a problem and needs four seconds. The average is about 600 milliseconds. But no server has this 600. On nine servers all is fine, and on the slow one people can wait for seconds.

There is a second fault. The average gives each server the same weight. But one server may have half of the traffic.

The right way is to take all requests together and calculate the 95th percentile once. In KQL I do this over the raw requests, without grouping by server. If there is too much data, there are special summaries that can be put together correctly. Only the finished numbers can't.

And I add a second view: the value for each server, and I show the worst one. This quickly tells me if one server is slow or all of them.

### Many people say

"An average of ten good numbers must be good enough." It works on quiet days, so nobody notices it. On the bad day, one slow server is hidden among nine healthy ones. This is exactly the day for which we built the dashboard.

### Follow-up

You repair the query. Now the line jumps up and down every minute during the night. The team wants the old, calm line back.

### Follow-up answer

At night there are few requests, so in one minute 95 percent means almost one single slow call. The number is right, but it tells little. I use longer steps at night, for example fifteen minutes, and I show the number of requests next to it. For an alert I also ask for a minimum number of requests.

## Tips

- Say where a number comes from before you explain what it means.
- Mention time zone, delay and sampling. These three explain many strange pictures.
- When something looks too good, test it from outside like a customer.
