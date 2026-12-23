---
title: The incident is over. What now?
topic: Operations
level: Architect
minutes: 25
interviewer: Suresh
role: On-call lead, SRE
read: sre-postmortems-chaos, sre-incident-command
summary: Reviews that people learn from, sixty actions that nobody does, the same fault again, and a client who wants the cause by noon.
---

## Intro

Hi, I am Suresh. Many companies are good while the system is down, and forget everything one week later. I want to talk about this week after. Please answer as if you lead the review yourself.

## Q1 · Last night a colleague saw by luck that a script was going to delete the salary data of a factory. They stopped it in time. Nobody was hurt. Would you hold a review?

seconds: 90

### Points

- Yes, luck is not a protection
- Asks why the script was able to do this
- Asks what would have happened without this colleague
- A short meeting is enough, with less stress than after damage
- Thanks the colleague in public, so others also report
- Not for each small thing, only when the damage could be big

### Good answer

Yes, because only luck protected us. Next time, this colleague may be on holiday.

A near miss is the cheapest lesson that we can get. There is no damage and no angry client, so people speak openly.

It doesn't have to be large. Thirty minutes with three or four people. I ask three questions. How was it possible that this script can delete salary data? What would have happened if nobody had looked? And how did our colleague see it? Perhaps they found it in a list that nobody else reads. Then this list should be an alert.

The result could be that the script loses its delete right, and that a second person must approve such a run.

I also thank the colleague in front of the team. If people learn that a report brings only work and questions, the next near miss stays secret.

But I don't do it for every small thing. My rule is simple: how bad could it have been?

### Many people say

"Nothing happened, so we save the time." The result was good, but the way there was the same as in a real accident. If we only study cases with damage, we wait for the damage before we learn.

### Follow-up

Soon you get fifteen such reports a month. You can't review all of them. What do you do?

### Follow-up answer

First, I am happy, because people trust the process. Then I sort. Each report gets five minutes and one line in a list. I look for groups: four of fifteen are about scripts with too many rights. That group gets one good review and one real change. The rest stays in the list, and we look again after three months.

## Q2 · You lead a review. The developer who made the change looks at the table and says nothing. Their manager answers every question instead. What do you do?

seconds: 120

### Points

- Talks with the developer alone, best before the meeting
- Says the goal: understand the system, not find a guilty person
- Asks what the developer saw and what made sense at that moment
- Asks the manager kindly to let the people from that night speak
- Goes along the timeline, with everybody adding facts
- Uses roles in the text, not names

### Good answer

When a person is silent, they are often afraid. And only this developer knows what the screen looked like that evening.

Best is to act before the meeting. I talk with the developer alone for ten minutes. I say, "I want to know what you saw, and why your step made sense." Then nothing in the review is a surprise.

If I am already in the meeting, I change the way we talk. I go along the timeline and ask for facts. "At ten past nine, what did the dashboard show?" That is easy to answer. I don't ask, "Why did you not check?" This question already contains the blame.

To the manager, I say: "Thank you. I would like to hear it first from the people who were there that evening." If the manager goes on, we take a short break and talk alone.

In the written text, I use roles. "The developer on duty started the change." Everybody can see that it could have been anybody.

### Many people say

"I tell everyone that this meeting is blameless, so please speak freely." The sentence costs nothing, and people don't believe it. They watch what happens. One question in the wrong tone, or one bad yearly rating, is stronger than the sentence.

### Follow-up

After the review, the manager asks you: "But between us, whose mistake was it?" What do you say?

### Follow-up answer

I say that the review names the steps and the missing protection, and that I have no other version in private. If I give a name now, nobody speaks openly next time, and that will hurt the manager too. If there really is a problem with a person's work, this is a normal talk between the two, separate from the incident.

## Q3 · From our last ten reviews we have sixty actions. Nine are done. The teams say they have no time. How do you change this?

seconds: 120

### Points

- Sixty is too many, so most were never serious
- Closes weak actions openly, with a reason
- Two or three strong actions for each review
- Each one has an owner, a date and a place in the normal plan
- Prefers a change in the system over "be more careful"
- A leader looks at open actions regularly and gives time

### Good answer

I believe the teams. Nobody can do sixty extra things. The mistake happened in the reviews, where every good idea became an action.

First, I clean up. We look at the fifty-one open ones and ask, if we do this, would the incident not happen or be much smaller? Maybe twelve stay. The others we close openly, with one sentence why.

From now on, a review gives two or three actions. I prefer the ones that change the system. "The tool refuses a delete without a date" is strong. "Update the wiki" and "be more careful" are weak.

Each action has one person, one date, and it lives in the team's normal plan, next to the features.

And somebody with power must look at it. Once a month, the head of the department sees which actions are late. Then they give time, or they accept the risk with their name. Without time from above, it stays a wish.

### Many people say

"We need a better tool to follow the actions, with reminders." Now the teams get sixty reminders. The problem is not that they forgot. The problem is that there are too many, and nobody has decided what they may do later instead.

### Follow-up

The most important action needs three months of work. The product manager says no. What next?

### Follow-up answer

I cut it. What can we do in two weeks that removes most of the risk? Perhaps a limit or a switch, and not the full rebuild. For the rest, I show the risk in business words: this happened twice, each time four hours without orders. Then the product manager and their boss decide, and we write down who accepted it.

## Q4 · In March, a certificate expired and all ticket machines stopped. The action was "check certificates every month", and it is marked as done. Today the same thing happened again. You lead the review. What do you ask?

seconds: 150

### Points

- Reads the March review first, and asks what it believed
- A monthly check by a person was a weak protection
- Finds out if this certificate was on the list at all
- "Done" meant that a task was made, not that it works
- Better: automatic renewal and an outside check of days left
- Looks for the same kind: keys, domains, licences

### Good answer

I don't start with, "Who forgot the check?" I start with the review from March. It believed that a person who looks once a month is enough. Today shows that this was wrong.

Then I look for the hole. Did somebody do the check? Perhaps yes, but this certificate was not on the list, because another team had made it. You can only check what you know.

Next I ask what "done" meant. Somebody wrote a calendar entry and closed the action. Nobody tested if it really helps.

So now we choose something stronger. Certificates renew automatically. And because automatic things fail too, a program connects from outside to each address, reads how many days are left, and tells us at thirty days. It doesn't need a list from memory. It takes the addresses from our real settings.

What else has an end date? Domain names, licences, keys of partners. If we repair only certificates, I will sit here in autumn because of a domain name.

### Many people say

"The person who does the monthly check needs a deputy." Now two people can forget it. If the same thing happens twice, the protection was too weak. Adding more of the same weak protection is what we did in March.

### Follow-up

How would you know in one month that the new protection really works, without waiting for the next failure?

### Follow-up answer

I test it. On a test address, we install a certificate that ends in ten days, and we see if the message comes and reaches a person. We also look if a new one was installed automatically. An action is "done" only after such a test. I write this rule into our review form.

## Q5 · The client, John, wants the root cause in writing by tomorrow noon. You don't know it yet. Your sales manager says: write that it was the cloud provider, then we have peace. What do you do?

seconds: 150

### Points

- Doesn't write a cause that isn't proven
- Sends a letter on time, with facts and the damage
- Says openly what is known and what is still open
- Gives a date for the next message, and keeps it
- Names what is already safer today
- Checks the contract and lets legal read it first

### Good answer

I don't write it. If we blame the provider and it was our own setting, John will find out. The provider also publishes reports. Then he doesn't trust us any more.

But I also don't write, "Sorry, we need more time." John must tell his own boss something at noon.

So he gets a letter on time, with four parts. What happened, in his words: from two until twenty to four, his shops couldn't take orders. What we know: the service lost its connection to the database. What we don't know yet: why it didn't connect again. And what is safer since today: we watch this connection, and a person is ready to restart it.

Then I write, "You get the full report on Friday." And on Friday he gets it.

Before I send it, someone from legal reads it, because the contract may say something about such reports.

To the sales manager I say: a wrong answer today costs us the client in a month.

### Many people say

"I tell the client that the investigation is still running." It is true, but it is empty. A client in this moment needs facts for the talk with their own boss. You always know something: the times, the damage, what is safe now, and when the next message comes.

### Follow-up

On Friday you know it: our own mistake, and an old warning was ignored. How much of this do you tell John?

### Follow-up answer

I tell him that it was our mistake and what was missing: a warning came, and we had no clear way to act on it. I name no person, and I don't hide the warning, because he might ask. Then I show what we changed, and I offer to go through it with his team.

## Tips

- Ask "what made sense at that moment?" instead of "why did you do that?".
- For each action, say how you will prove that it works.
- With a client, separate three things clearly: what we know, what we don't know, when we speak again.
