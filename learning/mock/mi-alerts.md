---
title: Should the phone ring tonight?
topic: Operations
level: Senior
minutes: 25
interviewer: Kiran
role: SRE
read: sre-burn-rate, sre-slos, sre-incident-command
summary: Which alert may wake a person, why sometimes no alert comes, what to do with 140 at once, and how to hand over a shift.
---

## Intro

Hello, I am Kiran, and this week I have the on-call phone. I know nights with too many calls, and one bad Sunday with none. So let us talk about alerts from the side of the person who must wake up.

## Q1 · An alert says: the disk of the database server is eighty-five percent full. Should it wake a person at night?

seconds: 90

### Points

- The percentage alone doesn't say if it is urgent
- Asks how fast it fills, and how much time is left
- Wakes a person if it is full before the morning
- Otherwise a ticket for normal working hours
- A full disk stops writes, so this cause may ring early
- The alert says what to do first

### Good answer

I can't say it from this number. A disk can be eighty-five percent full for two years, and nothing happens. Another one was at forty percent an hour ago, and will be full at four in the morning.

So I change the question. Not "how full is it", but "how much time is left". I look at the growth of the last hours and calculate when it will be full. Less than about six hours: the phone rings. Less than two weeks: a ticket for the day.

Normally I like alerts on what users feel, not on causes. But this is a fair exception. When the disk is full, the database can't write any more, and the repair takes long. If I wait until users feel it, it is too late. So a cause may ring when it will surely hurt, and soon.

And the alert must help. "Disk full in about three hours. First step: look at the log folder and at old backups."

### Many people say

"Yes, eighty-five is over the limit of eighty, so we must act." The limit was probably somebody's guess years ago. If such an alert rings every week and nobody must do anything, people learn to ignore it, and one night they ignore the real one.

### Follow-up

The disk can now grow automatically. Do you delete the alert?

### Follow-up answer

I change it. Automatic growth removes most of the night calls. But it has an upper limit, it costs money, and it can hide a fault, for example a log that nobody cleans. So I keep a ticket for unusual growth, and a call only when the automatic step has failed or the upper limit is near.

## Q2 · Your week on call ends today at nine. A colleague takes the phone. What do you give them, apart from the phone?

seconds: 90

### Points

- What is still open or only repaired for the moment
- What will happen this week: releases, sales, work of partners
- Which alerts were useless, and what was done about them
- Temporary changes and silenced alerts, with an end date
- Fifteen minutes of talking, and a short written note
- Checks that access and phone work before leaving

### Good answer

We talk for fifteen minutes, and I write one short page. It has four parts.

First, what is not finished. "The import on Tuesday failed. I restarted it by hand. The real cause is still open." This is the most important part, because a quick repair often breaks again in the next shift.

Second, what is coming. A big release on Wednesday, a bank partner with maintenance on Saturday.

Third, what I changed for a short time. Maybe I silenced an alert or added two servers. This gets forgotten most easily. While an alert is silenced, we see nothing there.

Fourth, the calls of the week. Which ones needed action, and which ones were noise? For the noise, there is already a ticket.

Then we test. My colleague gets a test call, and opens the main dashboard and the production access. If something doesn't work, we must know it now, not at two at night.

### Many people say

"I tell them that it was a quiet week." Perhaps it was quiet because an alert was silenced. A good handover speaks about what could happen next, not only about what happened. Two open points help more than a summary of the mood.

### Follow-up

At nine there is a big incident, and you are in the middle of it. Do you still hand over?

### Follow-up answer

Not at once. My colleague joins first and listens for some time. Then I say clearly in the call: "From now on, you lead", and they repeat it. Everybody must know who decides. But I don't stay until I fall asleep. After many hours, a tired person makes mistakes, so the change must happen.

## Q3 · On Sunday, customers of a small bank couldn't log in for two hours. No alert came. Afterwards we checked the alert rules, and all of them were correct. How is this possible?

seconds: 150

### Points

- No data is not the same as no errors
- No logins means zero requests, so the error rate shows nothing
- The monitoring itself may have been down
- The message was sent, but didn't reach a person
- A test login from outside, every minute, finds this
- A regular life sign must ring when it stops

### Good answer

The rule can be correct and still never see the problem. I check the way of an alert, from the start to the phone.

First, the data. Suppose the login page didn't load at all. Then no login request reached our server. Zero requests, zero errors. The rule "more than two percent errors" sees nothing bad. The silence looks healthy.

Second, the monitoring. Perhaps the part that collects the data was down too. Often it runs in the same place as the application. Both can fall together.

Third, the last part. The alert was sent, but to a person who left in June, or to a phone on silent. And there was no second person after ten minutes.

I repair all three. A small robot outside our system logs in with a test customer every minute. If that fails, it rings. An unusually low number of logins is also an alert. And the monitoring sends a life sign to an outside service. When the sign stops, that service calls us.

### Many people say

"Then we need more alert rules." The rules were correct. Fifty more rules on the same missing data would be silent too. The better question is who tells us when the data itself stops coming.

### Follow-up

Your test customer logs in every minute, and it works. But real customers can't log in. What did you miss?

### Follow-up answer

The robot tests only one way. Maybe only customers with the mobile app, one phone company, or a second login step have the problem. The robot is good against total silence. For the rest I need the real numbers: logins compared with the same hour last Sunday, separately for app and web.

## Q4 · Friday night, the connection between two data centres breaks. In four minutes you get a hundred and forty alerts. What do you do in the first minutes, and what do you change later?

seconds: 150

### Points

- Doesn't read them one by one, looks for the pattern
- Asks first what the users can't do right now
- Looks at the first alerts and what they have in common
- Says in one message: one incident, one leader
- Later: many alerts of one cause become one call
- Alerts at the user's door, details only on a dashboard

### Good answer

I don't read them all. I ask one question: what can users not do at this moment? Say, buying works, but order history is down.

Then I look for the pattern. When did it begin, and what do the first alerts have in common? If all of them speak about calls from place A to place B, then it is one problem, not a hundred and forty.

I send one message: "One incident. Connection between the data centres. I am leading." If not, five people start in five places.

Later, I change how we alert. Each service rings today because it can't reach another service. Alerts with the same time and place go into one call.

And better, a call comes when the shop, the login or the payment is bad for users. The inner services show their state on a dashboard, where I search for the cause. This needs trust, because each team must give up some calls.

### Many people say

"I start with the most critical one." In such a storm, forty of them are marked as critical. The marks were made one by one, for quiet days. Without the pattern, you repair a result and not the cause.

### Follow-up

You group the alerts now. What is the danger of grouping too much?

### Follow-up answer

A second, different problem hides in the group. For example, the connection breaks, and at the same time a disk fills up. One call says "a hundred and forty alerts", and nobody sees the disk. So I group by cause and place, not all together, and a new kind of alert in the group rings again.

## Q5 · Our goal is 99.9 percent good orders. For three weeks, 0.3 percent of the orders failed, and the phone never rang. The team says the alert is broken. Is it?

seconds: 150

### Points

- The failure is three times more than allowed, the whole time
- After ten days, the error budget of thirty days was gone
- The alert for the phone waits for a much faster loss
- So the alert is not broken, a second one is missing
- A slow loss makes a ticket, not a night call
- Somebody must own this ticket and look at it

### Good answer

It is not broken, but it is alone.

Let us calculate. We allow 0.1 percent failures. We had 0.3, so three times too much. The error budget is what we may lose in thirty days. At three times the speed, it is gone after ten days. After three weeks, we have used it twice.

Why didn't the phone ring? A usual alert for the phone waits until we lose about fourteen times too fast. This is right for the night. For a loss of three times, I don't wake anybody. It will be the same in the morning.

But then a second alert must see it. It looks at a long time, for example three days, and reacts already when we lose a bit faster than planned. It makes a ticket for the working day.

And the ticket needs an owner.

So a small failure for three weeks can cost more than a big one for ten minutes.

### Many people say

"Then we make the phone alert more sensitive." Now it rings at night for every small thing, and after a month people ignore it. A slow problem needs a slow alert with a long window. One limit can't do both jobs.

### Follow-up

At night we have only ten orders an hour. One fails, and your fast alert wakes you. What do you change?

### Follow-up answer

One of ten is ten percent, so the rule sees a disaster. With so few orders, the percentage means little. I add a smallest number, for example at least five failed orders, before the phone rings. And a robot makes a test order every minute, so the rule has enough data at night too.

## Tips

- For each alert, say who does what within the next ten minutes. If you can't, it is not a call.
- Speak about silence as well: no data, no traffic, no phone.
- Calculate the error budget aloud with easy numbers. Interviewers like to hear the steps.
