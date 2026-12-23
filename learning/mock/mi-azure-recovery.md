---
title: The day the region is gone
topic: Azure and .NET
level: Architect
minutes: 25
interviewer: Manoj
role: Cloud engineer
read: az-bcdr, sd-multi-region
summary: What the business really needs, the right order of a failover, a test that proves something, and the hard decision to switch.
---

## Intro

Hi, I am Manoj. I prepare our systems for a very bad day, when a whole Azure region doesn't work. We have good tools for it, but tools don't decide and don't call people. So I will ask you about order, tests and decisions, and less about product names.

## Q1 · A bank has sixty applications. You ask what is critical, and every department says: "Ours. It may never be down." How do you get to an answer that you can use?

seconds: 120

### Points

- Asks what happens after one hour, one day, one week
- Two questions: how long down, and how much data lost
- Puts a price next to every wish
- Makes three or four groups, not sixty special plans
- Critical apps lift the things that they depend on
- Somebody from the business signs the list

### Good answer

I ask what happens. If this application is down for one hour, who is hurt? After one day? After one week? The payment system hurts after minutes. The holiday planner hurts after a week.

Then I ask two things in simple words. How long can you work without it? And if we go back to an older state, how many minutes of work can you enter again?

Next to each answer I put the cost. "Almost no downtime" means that we run everything twice. When people see the price, many choose four hours.

I make three or four groups. Sixty special plans can't be tested.

Then comes the part that is often forgotten: dependencies. The small login service was in the lowest group, because no department thinks of it. But the payment system can't work without a login. So it moves to the highest group too, together with the network and the secrets.

At the end, a person from the business signs. Without this, the engineers decide in the night which department waits.

### Many people say

"We take the highest level for all, then we are safe." Then we pay double for sixty applications, and we never test them all. In a real failure, sixty things need help at the same moment, and nobody knows with which one to start.

### Follow-up

Two directors both want to be first in the plan. The team can bring back only one system at a time. How do you solve it?

### Follow-up answer

I don't decide this as the engineer. I show both what one hour of waiting costs and which one is ready faster. Then their common boss decides, now, in a quiet week. And I look if both really need the same people. Often a script can bring one back while the team works on the other.

## Q2 · Your plan for losing a region begins with the line: "Start the web apps in the second region." What must stand above this line?

seconds: 150

### Points

- Who decides, and how we reach this person at night
- Network, names, login and secrets come before any app
- Stops writes in the old region, so data has one owner
- Checks how old the data copy is, then switches the database
- Users come last, after a test inside
- Steps must not need the broken region itself

### Good answer

The first line is a decision: who says "we switch", with name, phone number and a deputy.

Then the ground: is the network there, do names lead to the right addresses, can people log in, can apps read their secrets? This should already run in the second region all the time. Then the line is only a check.

Then the data. Before I make the second database the main one, I want to be sure that nobody writes to the old one any more. If both accept orders, we have two truths. I also write down how old the copy is, because the business will ask what is lost.

Now I start the queues and the apps, test with some real cases, and only at the end I send the users.

One more check: can we do each step when the first region is gone? If our scripts, our wiki or our build server run there, we can't even read the plan. So a copy must be in another place.

### Many people say

"The database is replicated, so we only need to start the apps." Replicated data is one piece. The app also needs names, login, secrets and rights in the new place. In many tests the database switches in minutes, and then the team searches for hours for a missing secret.

### Follow-up

You can't reach the old region at all, so you can't stop its database. You don't know if it still accepts writes. What do you do?

### Follow-up answer

I cut off what I can reach: I send all users and partners to the new region, so nobody should write to the old one. I note the time of the switch. When the old region returns, it must not become active alone. It comes back as a copy, and before that we take out the writes that arrived there late.

## Q3 · We moved all users to the second region by changing the DNS name. The DNS time was one minute. One hour later, a quarter of the calls still go to the old region. Why?

seconds: 120

### Points

- The time in DNS is a wish, not everybody follows it
- Open connections never ask for the name again
- Some apps and partners keep the address much longer
- Closes the old side in a clean way, so clients reconnect
- With a global entry point, the switch happens behind it

### Good answer

The one minute only says how long an answer may be kept. It doesn't force anybody.

There are three usual reasons. First, open connections. An app that keeps its connection doesn't ask for the name again, maybe for hours. Second, some programs and some company networks keep addresses longer than they should. Third, a partner has perhaps written our address by hand into a settings file.

What do I do now? I look at who still calls the old side. If the old region still works a little, I close its connections, so the clients must connect again and ask for the new address. Partners with fixed addresses get a call.

For our own .NET services I set a life for the connections, for example two minutes, so they look up the name again.

For the future I like a global entry, for example Azure Front Door. The users always go to this entry, and the switch happens behind it. For an internal tool with fifty users, DNS is good enough.

### Many people say

"Then we set the DNS time to five seconds." It helps the clients that behave well, but it doesn't touch open connections or fixed addresses. And every short time brings more lookups. The rest of the calls would still be there after one hour.

### Follow-up

Now a partner says: "We allow only calls to your one fixed address in our firewall." How do you make this partner ready for the next time?

### Follow-up answer

I give them both addresses now, long before a failure, and ask them to allow both. Then we test it together once: for ten minutes, their calls go to the second one. If we use a global entry with an address that stays the same, it is even easier. A list in a mail that nobody tested isn't enough.

## Q4 · In our yearly test, we switched to the second region in forty minutes, with no lost data. Everybody was happy. What do you ask before you believe that we are ready?

seconds: 150

### Points

- A planned switch loses nothing, because the first region still works
- In a real failure, the last seconds or minutes can be missing
- Asks if real users worked there, for how long
- Asks who did it: the experts, or anybody on call
- Asks if the way back was tested too
- Blocks the first region in the next test

### Good answer

"No lost data" makes me careful. In a planned switch, the databases first copy the last changes and then change their roles. That works because the first region is healthy. In a real failure, there is no time for this last copy. So the test didn't show how much we lose.

Then I ask: did real users work there, or did we only open the start page? For a full day, with the night jobs and the files for the partners? Many faults come only with the night job.

Who did it? If our two best people prepared it for three weeks, we tested the people.

Did anything still call the first region? We only know if we block it. And did we come back? The way back is often harder.

So next time, I choose a person who hasn't done it before, block the connection to the first region, and stay there for one week. This has a risk, so I begin with a less important system.

### Many people say

"Forty minutes, no lost data, so our plan works." The plan works when nothing is broken. That is a useful first step. But the plan is for the day when things are missing. So the next test must take something away.

### Follow-up

The business says: "One week in the second region is too risky for us." What do you offer?

### Follow-up answer

I offer smaller steps. First one evening with only our internal users. Then one day with five percent of the customers. I also ask back: if we don't trust the second region for one planned week, why do we trust it on a bad day without a plan? Usually this question opens the talk again.

## Q5 · Nine in the morning, our region has big problems. The status page says: "Repair in about one hour." Our switch takes forty minutes and can lose the payments of the last five minutes. Do you switch?

seconds: 150

### Points

- Not at once: switching also has a price
- Compares both: waiting against lost payments and coming back
- An estimate on a status page is only a hope
- Prepares everything now, so no time is lost
- Sets a clock time for the decision, with the business
- The rule should be written before the bad day

### Good answer

I don't switch at once, but I start to prepare at once.

If I switch, users wait forty minutes, we may lose five minutes of payments, and later we need a second risky change to come back. If I wait and the page is right, users wait one hour and we lose nothing. So the two ways are close.

But "about one hour" is a hope, not a promise. I have no control over it. So I do two things in parallel. The team prepares all steps that change nothing yet: check the second region, wake the people, see how old the copy is. And I agree on a clock time with the person from the business. For example: if at half past nine we see no clear progress, we switch.

If this was a news page, I would switch immediately, because five lost minutes hurt nobody. For payments, a person from the business must accept the loss.

And the best answer is simple: this rule should already be on paper, before the bad day.

### Many people say

"We have a second region, so of course we switch directly." It sounds strong, but a switch isn't free. We can lose payments, and the way back is another change under stress. A good plan says when to switch, and also when to wait.

### Follow-up

You switched. At eleven the old region is healthy again, and in its database you find twelve payments that the new region doesn't know. What now?

### Follow-up answer

I don't copy them over blindly. Some customers have probably paid again in the new region. I compare the twelve with the payment partner: was the money taken, and is there a second payment? Then finance and support decide for each case: enter it or give the money back. And we stay in the new region until this is clear.

## Tips

- Say who decides, not only what the system does.
- Always speak about the way back. Few candidates do.
- Ask what a test did not show. This is the difference between a demo and a proof.
