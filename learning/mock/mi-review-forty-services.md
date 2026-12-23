---
title: Forty services and a tired team
topic: Architecture
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: arch-microservices, arch-monolith-layered, services-observability
summary: One story in five steps - you review a system with too many services and bring a plan that the team can really do.
---

## Intro

Welcome, I am Vikram, the CTO. Today we do only one case, and it is close to our real life. In each step I give you some news, and you tell me what you think and what you do next. You may ask me questions at any time.

## Q1 · We rent out building machines. We have forty services, twelve developers, one release a month, and everybody is tired. You have one week to look at it. Where do you look first?

seconds: 120

### Points

- Asks what hurts the business, before looking at technology
- Follows one real change from the wish to production
- Reads the Git history: what changes together?
- Looks at real calls between services, not at old drawings
- Asks who looks after each service, and who is called at night
- Gives no final opinion in the first days

### Good answer

I start with you and not with the code. What can the business not do today? If you say, "We need four weeks to change a price rule," then I know what I'm looking for.

Then I take one real change of last month, a small one, and follow it. When was the wish written, when did somebody start, how long did it wait, how many services were touched, and what stopped it? In most cases, the change waits much longer than anybody works on it.

In parallel, I collect three facts without asking anybody. The Git history shows which services change together. The traces or logs show who really calls whom. And the list of night calls shows what breaks, and who looks after it.

Then I talk to at least half of the developers, one by one.

I don't start with the architecture drawing. It shows what somebody wanted two years ago.

At the end of the week, I bring you what I've seen, my first ideas, and what I still don't know.

### Many people say

"Forty services for twelve people is too much, so I'd plan to join them." This may be right in the end. But said on the first day, it's only a feeling. Without facts, the team hears one more opinion from outside.

### Follow-up

The team has no traces, and the logs have no common id. How do you find out who calls whom?

### Follow-up answer

For a start, I use what is there: the settings with the addresses of other services, the gateway logs, and the network data of the platform. This gives a rough map in a day or two. Then we add automatic tracing to the most important path first, renting a machine, and not to all forty services.

## Q2 · First news. In half a year of Git history, three out of four changes touch the same three services: price, contract and discount. What does it tell you, and what do you check before you believe it?

seconds: 120

### Points

- They are probably one business part that was cut into three
- Their owners change them for the same reason
- Checks for technical changes, like a common library update
- Looks at real tasks: which wish caused the three changes?
- This is the first place where joining can help
- It says nothing bad about the other thirty-seven

### Good answer

It looks as if price, contract and discount are really one thing. A business person says, "Give long contracts a better price," and one wish becomes three code changes, three reviews and three releases. The team pays for the borders each time and gets nothing back.

But first I check if the picture is true. Maybe half of these changes were only an update of a common library, or somebody renamed a setting everywhere. Such changes would touch other services too. So I take twenty changes and read the task behind each one. Was there one business wish, or only housekeeping?

I also check the calls. If the contract service asks the price service in nearly every request, it's one more sign.

If both agree, I have found my first candidate. I'd join these three into one service, with three clear modules inside.

And I'd be careful with the big conclusion. This is a fact about three services. The other thirty-seven may be fine, or they may have other problems.

### Many people say

"This is a distributed monolith, so the whole architecture is wrong." The word may fit these three services. But one word is not a finding. The strong answer says which three, why these three, and what was checked before.

### Follow-up

The three services are written in three programming languages. Do you still want to join them?

### Follow-up answer

Yes, but the order is different. I choose the language that most of the team knows well, and usually the service with most of the rules. The smallest one moves first, function by function, and we compare old and new results. If the price service is the difficult one, it may stay for a while. Joining two is already a win.

## Q3 · Next news. Eleven of the forty services have not been changed for a year. For two of them, nobody can say what they do. What do you do with the eleven?

seconds: 120

### Points

- Not changed doesn't mean bad, it can be finished work
- Each service still needs a name of a person who is responsible
- Security updates are needed even without new functions
- Looks for callers, and also for rare jobs once a year
- Switches unknown ones off for a test, in a way that is quickly undone
- Keeps a copy of the data before removing anything

### Good answer

I sort them into three groups.

Group one works, somebody knows it, and nobody wants a change. A service that makes PDF files may simply be finished. I leave it alone. But it still needs a person who is responsible, and it still needs security updates. Quiet doesn't mean safe.

Group two has no callers any more. We can remove it.

Group three is the two unknown ones. I look at the traffic, but not only of last week. A service may work once a month, or once a year for the tax report. So I look for timers, for files it writes, and for tables it changes. I also ask the people in finance.

If nothing appears, I switch it off for a day, on a normal morning, with everybody informed. Then for a week, then over the end of a month.

Before we delete it, we save the data and the code, and write one line about what we've learned.

### Many people say

"What nobody has changed for a year can go." This rule is fast, but it mixes two things: how often code changes, and how often it is used. The program for the yearly tax report never changes and is used once. That day it must work.

### Follow-up

You switched one off, and for three weeks nothing happened. Then the accounting team closes the quarter and calls you. What now?

### Follow-up answer

Good that we only stopped it. I start it again, say sorry, and thank them, because now we know its job and its owner. We write down what it does and when. Then I ask if it must be a service of its own, or if this small job can move into the accounting part.

## Q4 · You ask why there is only one release a month. The developers say, "We must test all forty services together, and that takes nine days." How do you get to a release each week, without a big rewrite?

seconds: 150

### Points

- The big test exists because nobody trusts the borders
- First lets one quiet service go out alone
- Checks between caller and service replace a part of the big test
- New versions must work together with the old ones
- Keeps a few full tests for the most important paths
- Small releases, quick way back, and measuring the result

### Good answer

The nine days are only a sign. Nobody trusts the borders between the services, so everything is tested together.

I don't remove the big test on day one. I take one quiet service, for example the one that sends messages, and let it go out alone. For this it needs three things. An automatic check that its callers still get what they expect. A rule that the new version works together with the old versions of its neighbours. And a way back within minutes.

Each service that can go alone leaves the nine-day test. So the test gets smaller by itself.

A few tests over the full system stay, perhaps ten: rent a machine, extend it, return it, pay. They must run in less than an hour.

One thing surprises many managers. More releases don't mean more risk. In a monthly release there are perhaps sixty changes, and nobody knows which one is guilty. In a small one there are two.

I'd measure the time from finished code to production.

### Many people say

"We automate the nine days, then the test runs in one night." It helps, and some of it is needed. But all forty services still travel together. If one of them has a fault, the other thirty-nine wait. The goal is that they don't need each other.

### Follow-up

The three services from before, price, contract and discount, can't go out alone. What do you do with them?

### Follow-up answer

I stop trying. They change together, so they should be released together, as one unit. For the beginning, one pipeline builds and releases all three. That's already honest and costs little. When they become one service later, this pipeline stays nearly the same.

## Q5 · Last meeting. I have read an article, and I tell you, "Forty services were a mistake. Put everything back into one application by summer." What do you answer?

seconds: 150

### Points

- Agrees with the problem, but not with this plan
- All at once is the same mistake again: a big change without proof
- Joins only services that change together, one group at a time
- Leaves services with a real reason to be separate
- Starts with price, contract and discount, then measures
- Says what the CTO can see after three months, and when to stop

### Good answer

I'd say: you're right about the problem, but I don't recommend this way.

Somebody once decided, "Everything must be small." If we now decide, "Everything must be one," we make the same kind of decision again. It's a rule for all, without looking at the single case.

I'd offer this. We join only what changes together. First price, contract and discount, because three of four changes go through them. After three months, I show you one number: how long a price change takes from the wish to production. If it hasn't become better, we stop and think again.

At the same time, we remove the services that nobody uses. And some stay separate for good reasons, like the one that takes positions from the machines, because its load is completely different.

I don't promise a number of services, because the number isn't the goal. The goal is a release each week and a team that isn't tired.

And from today, a new service needs a written reason.

### Many people say

"One application with modules is the best choice for twelve developers, so yes." For a new start, I'd agree. But we aren't starting new. Forty live services can't be joined by summer without stopping the business, and the CTO should hear this now, not in June.

### Follow-up

I give you the three months, but no extra people, and the business still wants new functions. Is it possible?

### Follow-up answer

Yes, if we connect both. The next wish about prices is the first step of joining: we build it in the new place. I'd ask for two developers who stay on this for the three months, and for one promise from you: no new service in this time. The rest of the team builds functions as usual.

## Tips

- In a case with many steps, repeat the key fact of the last step before you answer. It shows that you listen.
- Say what you check before you believe a number. That is what separates a review from an opinion.
- Give the CTO one number and one date. "It will be better" is not a plan.
