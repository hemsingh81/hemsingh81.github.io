---
title: What is this bill telling us?
topic: Azure and .NET
level: Architect
minutes: 25
interviewer: Seema
role: Cloud cost and finance
read: az-cost, ea-finops
summary: Find waste without breaking things, sign the right commitment, and say what one customer really costs.
---

## Intro

Hello, I am Seema. I work in finance, and I look after the cost of our cloud. I am not a developer, so please explain things so that I can use them in a meeting. I don't want the cheapest system. I want to understand what we pay for, and if it is worth it.

## Q1 · You join a company with thirty Azure subscriptions. Nobody has looked at the bill for two years. You have one week to find waste. Where do you begin?

seconds: 120

### Points

- Begins with the biggest lines, not with the easiest ones
- Groups cost by subscription, service and owner
- Looks for oversized, always-on test and unused resources
- Finds an owner before anything is deleted
- Gives a list with saving, risk and work for each item
- Leaves tags and a monthly routine behind

### Good answer

I begin with the money, not with the technology. I sort the cost by subscription and by service. Usually a small number of lines makes most of the bill, and only there it is worth looking deeper.

This sounds simple, but teams often do the opposite. They collect hundreds of forgotten disks and feel good. But one database that is four times too big can bring more than all disks together.

For the big lines I ask three questions. Does somebody use it? Is it the right size? Must it run at night and at the weekend? Test systems often run all the time for nothing.

I delete nothing in this week. For each item I look for an owner, and I write a list: saving, risk, work. You can decide from that.

At the end I leave two things. Every new resource needs an owner tag, and once a month we look at the top ten together. Without this, the waste comes back in a year.

### Many people say

"I open Azure Advisor and do everything it says." Advisor is a good helper, and I use it too. But it doesn't know that a quiet server is needed for the yearly closing. The advice needs an owner who can say yes or no.

### Follow-up

You find forty disks that are connected to nothing, and nobody answers your mails. What do you do?

### Follow-up answer

I look at the age, the name and who created them. Then I tell everybody the date when they will go. On this day I make a snapshot of the disks that could be important, which is usually cheaper than the disk, and delete the disks. After some months the snapshots go too. So a mistake can still be repaired.

## Q2 · A discount needs a promise: one or three years. Our finance director wants to sign three years for all servers, because the discount is bigger. What do you check first?

seconds: 150

### Points

- First repairs the sizes, then signs for what is left
- Signs only for the part that always runs
- Unused hours of the promise are lost
- Reservation: fixed type and place, usually the bigger discount
- Savings plan: a fixed amount per hour, more freedom
- Asks which systems will change in the next years

### Good answer

Not for all servers, and not today.

First we clean up. If we sign now, we promise to pay for machines that are too big. So we make them smaller first.

Then I look at the use in each hour, not at the average. Suppose we use one hundred units in the day and sixty at night. I sign for about sixty, the part that is always there. Unused hours can't be saved for later. If I sign for the average of eighty, a part of the promise is lost every night. With a big discount, a little more than sixty can still pay off, so I calculate it.

Then I choose the kind. A reservation is for a fixed type in a fixed region. It is good for a database that will not change. A savings plan is a promise to spend an amount per hour, on different kinds of computing. The discount is usually smaller, but we can change our machines.

And I ask for the plans. If we replace a system next year, it gets no three-year promise.

So we lose some discount on paper, but we don't pay for things that we no longer have.

### Many people say

"Three years gives the biggest discount, so it is the cheapest." Only if we use it for three years. The discount is a price per hour, but the promise is a number of hours. A smaller discount that we use fully can save more.

### Follow-up

One year later, half of the virtual machines move to Container Apps. What happens with your promise?

### Follow-up answer

It depends on the kind. A savings plan for compute covers several services, and Container Apps is one of them today. I still check the current list. A reservation for a machine type doesn't follow. Then I look if other machines can use it, or if an exchange or a return is possible under the current rules.

## Q3 · A school platform moved all lesson videos to a cold, cheap kind of storage. The price per gigabyte is much lower. But the storage bill went up. How is that possible?

seconds: 120

### Points

- Cheap storage is cheap to keep, but expensive to read
- Every read and every operation has a price
- Asks who reads: pupils, a search job, a virus scan
- Leaving the cheap kind too early can cost too
- Moves only videos that are really not used
- Measures one group first, before everything is moved

### Good answer

The price per gigabyte is only one part. Storage has at least three prices: to keep, to read and to do operations. The cold kinds are cheap to keep, but reading from them is more expensive.

So I ask who reads these videos. Perhaps pupils still watch old lessons before the exams. Or a scan opens every file each week. In the old storage nobody noticed it.

The detail lines of the bill show if the cost is keeping, reading or moving.

Then I sort the videos by last use. The lessons of this school year go back to the normal kind. The ones that nobody opened for a year stay cold. A rule can do this automatically. I also check the minimum time: in the cold kinds, there is a fee if you move or delete a file too early.

Next time I would move five percent first and look at the bill for a month. If the files are really only for the law, the coldest kind is right.

### Many people say

"The provider changed the price, or the bill is wrong." I would check it, but usually the bill is right. We compared one price and forgot the others. In the cloud, a cheap place to keep something is often not a cheap place to use it.

### Follow-up

The coldest kind, the archive, is even cheaper. The head of the school asks if the old exams can go there.

### Follow-up answer

Perhaps. But a file in the archive can't be opened directly. First it must be brought back, and this can take hours. So I ask: if a parent wants to see an exam, is tomorrow early enough? If yes, the archive is fine. If somebody needs it in a minute, it isn't.

## Q4 · Ten in the morning. An alert says that yesterday one subscription cost four times more than normal. Its team lead is on holiday. What do you do in the first hour?

seconds: 150

### Points

- Finds what it is: service, resource, region, start time
- Cost data comes late, so it can still be running now
- Checks in the activity log who created or changed it
- Asks: planned work, a mistake, or misuse of an account?
- Limits it first, deletes only with an owner's yes
- A budget alert alone would not have stopped it

### Good answer

First I want to know what it is. I look at the subscription by service, then by resource. Is it one new thing or everything? When did it start?

I hurry a little, because cost data comes some hours late. The alert speaks about yesterday. If it is still running, today is already expensive too. So I look at the running resources now, not only at the cost page.

Then I look in the activity log: who created or changed it? There are three cases. It is planned, for example a load test that nobody told us about. It is a mistake, for example a job that starts itself again and again. Or somebody uses our account who shouldn't.

If it is a mistake, I stop the growth. I set a lower limit or pause the job, together with somebody from the team. I don't delete anything, because it can be real work with real data.

After that, I set a limit on the quota for large machines. An alert only informs us, a limit stops it.

### Many people say

"I switch off the subscription until the team lead is back." Then the cost stops, but perhaps also a system that customers use. First find the one resource. Usually one job or a few machines are the reason, and the rest can run.

### Follow-up

You find twenty very large machines in a region that we never use. A developer's account created them at three in the night. The developer was asleep.

### Follow-up answer

Then it is not a cost problem any more, it is a security incident. I call the security team at once. We block the account and its sessions. We stop the machines, but we keep the logs and disks as proof. Later we allow only our own regions and machine sizes by policy, and this account gets fewer rights.

## Q5 · Our hotel platform has two hundred customers. Sales asks what one customer costs us in the cloud. You divide the bill by two hundred. What is wrong with this number?

seconds: 120

### Points

- The average hides that customers are very different
- A part of the bill is fixed, also without new customers
- One new customer costs much less than the average
- Finds a measure of use, like bookings per customer
- Asks what the number is for: price, profit or limits

### Good answer

The number is dangerous for a decision.

First, the customers are different. A hotel chain with four hundred hotels is in the same number as a family hotel with ten rooms. Suppose three large customers make half of the load. Then the average fits nobody.

Second, a part of the bill is fixed. The network, the monitoring and the test systems cost the same with two hundred customers or with two hundred and ten. So a new small customer adds much less than the average. If sales uses the average as the lowest price, we lose good small customers.

So I ask first: what do you want to decide? For the price of a new customer, I give the extra cost. For the profit of the whole product, I share everything, also the fixed part.

To measure it, I choose something that drives the cost, like bookings or stored pictures, and count it for each customer. It doesn't have to be exact. If we know that one customer uses thirty percent, that is enough to talk.

### Many people say

"We put a tag with the customer name on each resource, then we know it exactly." It works when each customer has their own resources. In a shared database, one resource serves all of them, and a tag can't cut it into pieces. There we must measure the use.

### Follow-up

You find one small customer who pays little but costs more than any other. What do you do with this information?

### Follow-up answer

First I look why. Maybe they start a heavy report every five minutes, or their old app asks for the same data again and again. Often it is one thing that we can repair in our product. If it is real use, sales can talk about a fair limit or another contract.

## Tips

- Explain each saving with its risk. A finance person can decide with both, but not with one.
- Say the word "owner" often. Without an owner, no saving lasts.
- Ask what a number is for, before you calculate it.
