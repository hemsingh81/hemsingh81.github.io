---
title: Production is down, right now
topic: Operations
level: Architect
minutes: 30
interviewer: Vikram
role: CTO
read: sre-incident-command, sre-postmortems-chaos, sre-interview-tier3, services-resilience
summary: One incident from the first alert to the review on Monday. You lead the call while customers can't pay.
---

## Intro

Hello, I am Vikram, the CTO. Today we do only one story, and you are in the middle of it. We are an online shop, it is Friday evening, and I will give you new facts with every question. Tell me what you do and what you say, as if it happens now.

## Q1 · It is five past eight on Friday evening. An alert says that thirty percent of checkouts fail. Normally it is less than one percent. You are the first person to answer. What do you do in the first five minutes?

seconds: 90

### Points

- Accepts the alert, so that others know somebody is working on it
- Checks quickly that real customers are hurt, and how many
- Calls it a serious incident now, without waiting for the reason
- Opens one call and one chat for everybody
- Asks what changed in the last hours
- Sends a first short message to the business

### Good answer

I accept the alert, so everybody knows that somebody is on it. Then I look at one dashboard. Is it real? How many customers, and is it only checkout or the whole shop?

Thirty percent of checkouts on a Friday evening is serious. So I declare a major incident immediately. I don't wait until I know the reason. If I am wrong, we lose a few minutes of some people. If I wait, we lose customers.

I open one call and one chat channel. I bring in the on-call person for checkout and one for the database.

My first question to them is, what changed today? A release, a setting, a certificate, a big campaign?

And I send one short message to support and the business: since eight o'clock, about one in three checkouts fails. We are working on it. The next update comes at twenty past eight.

I don't restart anything yet, because I don't know what I would destroy.

### Many people say
"I open the logs and search for the error." Every good developer wants to do this, and somebody must do it soon. But five minutes in the logs quickly become thirty. In this time, nobody else knows about the problem, and support hears about it from angry customers.

### Follow-up

What if it is a false alarm and you woke up five people?

### Follow-up answer

Then I thank them and close it, and next week we repair the alert. That is a small price. I never want people to be afraid to call for help. The expensive mistake is the other one, when one person tries alone for forty minutes and nobody knows about it.

## Q2 · It is a quarter past eight. Fourteen people are on the call, and everybody talks. The head of sales asks every minute when it will be repaired. You are now the incident lead. How do you bring order?

seconds: 120

### Points

- Says clearly, I am leading this incident
- Gives roles: one person repairs, one writes, one informs
- The lead does not repair, only decides and asks
- Gives each task to one named person with a time
- Business gets updates at fixed times in another channel
- Never promises a repair time without facts

### Good answer

I say it clearly: I am leading this incident. For the next minutes, please speak only when I ask you.

Then I give roles. One person leads the technical search. One person writes down every step with the time. One person speaks with support and the business. I don't type commands myself.

I give each task to one name with a time. For example, Rahul, please check the database connections and tell us in five minutes. I don't say, can somebody look at the database.

People without a task may leave the call. We call them if we need them.

To the head of sales, I say: I understand that this costs us orders. I can't give you a time yet, and I will not guess. You get an update every fifteen minutes in this channel, also if there is nothing new. The next one is at half past eight.

After that, he usually stops asking, because he knows when the news comes.

### Many people say
"I ask everybody to be quiet, and then I search with the database team." Quiet is a good start. But a person who reads queries doesn't hear the rest of the call. After two minutes, nobody leads any more, and the head of sales begins to call the engineers directly.

### Follow-up

I, the CTO, join the call and tell the engineers to restart all the servers. What do you do?

### Follow-up answer

I stay polite and clear. I say, Vikram, I have your idea. I ask the technical lead, what do we lose with a restart, and can it help? Then I decide, and I say the decision aloud. If you want to lead, you can take the role openly. But we must not have two leads.

## Q3 · Twenty past eight. New facts. The database is almost sleeping, but the shop waits a long time for a free database connection. At twenty to eight, a new order history page went live. Its developer is sure that it has nothing to do with checkout. What next?

seconds: 150

### Points

- Rolls back the release, because the time fits and it is quick
- Does not need proof before the rollback
- Explains that both pages can share one connection pool
- Saves evidence such as logs and a dump first, but quickly
- Does one change at a time and watches the error rate
- Keeps a second idea ready if the rollback does not help

### Good answer

We roll back the order history page now. It went live twenty-five minutes before the alert, and going back is quick and safe. I don't need proof. I only need a good reason and a small risk.

To the developer I say, maybe you are right, and we will find out together later. This is not about fault.

I also think there can be a link. The database is quiet, but the shop waits for a connection. So the connections are probably held inside our app. If the new page uses the same connection pool and does not give connections back, checkout finds the pool empty. The page and checkout share the pool.

Before the rollback, one person takes a dump from one server and saves the logs. Two minutes only.

We do only this one change and watch the failed checkouts. If they don't go down in five minutes, the rollback was not the answer. The second idea is then a slow outside service that keeps connections open.

### Many people say
"The developer knows the code best. If they see no link, we search somewhere else first." It is polite, and their knowledge is important. But they know what the page does, not everything that it shares with others. While we discuss, one of three checkouts fails. The rollback costs much less than the discussion.

### Follow-up

The rollback needs fifteen minutes. Can you help the customers sooner?

### Follow-up answer

Yes. I would turn off only the new page. If there is a feature switch, we use it. If not, we block the address of this page at the gateway and show a friendly message. Customers can't see their old orders for a while, but they can pay. We also start the rollback at the same time.

## Q4 · It is a quarter to nine. The errors are below one percent again. People say good night and want to leave the call. Are we finished?

seconds: 120

### Points

- Not yet, first watches that the numbers stay good
- Looks for customers who paid but have no order
- Checks queues and retries that are still waiting
- Tells support and customers what happened and what to do
- Names who watches tonight, and what would start it again
- Saves the timeline while people still remember it

### Good answer

Not yet.

First, we watch for at least thirty minutes. Does it stay good with normal traffic?

Second, and this is most important for me, the money. When checkout failed in the middle, some customers may have paid and have no order. Some may have tried again and paid two times. So one person compares the payment provider's list with our orders, from twenty to eight until now. We repair these cases ourselves, and we don't wait for angry calls.

Third, are there messages or jobs that still wait in a queue? They can come all together and make a second problem.

Then the message. Support gets a clear text: what happened, from when to when, and what to tell a customer who paid.

Before we close, I name one person who watches tonight, and we block new releases until Monday. Our writer saves the timeline and the chat. Then I say thank you, and I close the incident officially.

### Many people say
"Yes, the errors are normal again. We write the report on Monday." People are tired, and most of them really can go. But the graph counts only failed checkouts. It doesn't show a customer whose money is gone and who has no order. This person will not wait until Monday.

### Follow-up

Sales wants to write to all customers that everything is solved. Do you agree?

### Follow-up answer

Not with these words yet. We can say that checkout works again. We should not say that everything is solved while we still check payments. I would write only to the customers who were affected, and tell them exactly what we do for them. A wrong promise now costs more trust than the failure itself.

## Q5 · Monday, the review. A director says, the developer forgot to give back the database connection. It is human error. We tell everybody to be more careful, and we close it. How do you answer him?

seconds: 150

### Points

- Says human error is where the questions start, not the end
- Being more careful does not stop the next mistake
- Asks why review, tests and rollout did not catch it
- Asks why one small page could stop checkout
- Chooses a few actions with an owner and a date
- Keeps the talk free of blame, so people tell the truth

### Good answer

I would say, yes, a connection was not given back. But any of us could write that line. If our plan is that nobody ever makes a mistake, we have no plan.

So I ask other questions. Why did the review and the tests not see it? Probably because we never tested that page with many users. Why did it go to all customers at the same time? Why could a history page empty the pool that checkout needs?

From this, I take only a few actions. A load test for new pages in the pipeline. A release to a small group first. A separate pool or service for checkout. An alert when the pool is nearly full. Each one has an owner and a date.

And there is one more reason not to blame. The developer told us honestly what he changed. If we punish him, next time people will stay silent, and the next incident will take three hours.

### Many people say
"I agree, and we add a point to the review checklist: always close the connection." This is better than "be careful", because it is written down. But a checklist also needs a person who is awake and has time. A test in the pipeline checks it for every change, also on a busy Friday.

### Follow-up

One month later, none of the actions is done. What do you do?

### Follow-up answer

I ask why first. Often there were too many actions, and they were not in the team's normal plan. I choose the two that lower the risk most and put them into the next sprint, before new features. I report them to you each month. If the business decides not to do them, somebody accepts the risk by name.

## Tips

- In every answer, say first how you help the customer now. The search for the reason comes second.
- Speak in real sentences, as on the call. "Please check the pool and tell us in five minutes" is stronger than theory.
- Do not promise a time, and do not look for a guilty person. The interviewer will test both.
