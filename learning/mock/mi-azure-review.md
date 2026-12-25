---
title: Review this Azure system with me
topic: Azure and .NET
level: Architect
minutes: 30
interviewer: Arjun
role: Architect
read: az-bcdr, az-cost, sd-multi-region, ea-finops, services-scale
summary: A well-architected review, spoken out loud. Reliability targets, zones and regions, recovery, and an Azure bill that grows without a reason.
---

## Intro

Hello, I am Arjun, one of the architects here. We will act as if you came to review one of our systems in Azure. It is a customer portal with a web app, an API, a database and some storage, all in one region.

## Q1 · You have two weeks to review this system. How do you run the review, and what do we get at the end?

seconds: 120

### Points

- Starts with business goals and the most important user journeys
- Uses the five pillars of the Well-Architected Framework
- Looks at real evidence, such as bills, alerts and past incidents
- Talks to the people who run the system
- Ends with a short, ranked list with owners

### Good answer

I start with the business, not with the diagram. What must this portal do? What happens if it is down for one hour? Which two or three journeys matter most, for example sign in and pay?

Then I use the Azure Well-Architected Framework. It has five pillars: reliability, security, cost, operations and performance. They pull against each other, so I ask which ones matter most here.

In the first week, I collect evidence. I read the last incidents, the alerts, the bill and the deployment code. I also sit with the people who are on call. They usually know the weak points better than any document.

In the second week, I check my findings with the team, so there are no surprises.

At the end, you get a short list, not a hundred pages. Each risk has its effect, the work to repair it, and an owner. The first five items are the ones I would do this quarter.

### Many people say
"I go through the Well-Architected checklist and write a report about all five pillars." The checklist is a good help, so that we forget nothing. But a small internal tool and a payment portal would get the same report. With many findings of equal weight, teams repair the easy ones first, not the dangerous ones.

### Follow-up

The team feels that you came to judge them. What do you do?

### Follow-up answer

I say clearly on the first day that I review the system, not the people. Most weak points come from old limits of time and money. I ask them, what would you repair first if you had one month? I put their ideas in the report with their names, so the review also helps them.

## Q2 · The business wants the portal to be available 99.99 percent of the time. What do you ask, and what do you calculate?

seconds: 120

### Points

- Turns the number into minutes: about four minutes each month
- Asks what one hour down really costs the business
- Multiplies the availability of all parts in the chain
- Shows the total is lower than the weakest single part
- Says an SLA is a refund promise, not a guarantee
- Offers a lower target or a different design, with cost

### Good answer

First I make the number real. 99.99 percent means about four minutes down in a month. That includes our own bad deployments. No person can wake up and repair something in four minutes, so recovery must be automatic.

Then I ask what one hour down costs. Maybe only payment needs this target, and reports can have less.

Now the calculation. If a request needs the web app, the API and the database, I multiply their numbers. For example, three parts with 99.95 percent each give about 99.85 percent together. The chain is always weaker than its weakest part.

Also, the SLA of a cloud service is a promise to give some money back. It does not keep us online.

So I give two options. Option one is one region with zones, which means about 99.85 percent by this calculation, at a small extra cost. Option two is close to 99.99, with a second region, automatic failover and much more testing. The business chooses with the cost in view.

### Many people say
"We choose services with an SLA of 99.99 percent, then we reach it." Good parts are needed. But three of them in a row are together already below the target. And the SLA doesn't count our own mistakes. One bad release can use up the minutes of many months, while all Azure services are healthy.

### Follow-up

How can you make the total better without a second region?

### Follow-up answer

I take parts out of the chain. If the email service is down, the order goes to a queue and the customer continues. I run several copies across zones. I use a cache for data that changes rarely. And I deploy safely, because many outages come from our own changes, not from Azure.

## Q3 · Availability zones or a second region. How do you decide what this system needs?

seconds: 120

### Points

- Zones protect against the loss of one data centre
- A second region protects against the loss of a whole region
- Asks for allowed downtime and allowed data loss, RTO and RPO
- Between regions data is usually copied late, so some can be lost
- Starts with zones, because they are cheaper and simpler

### Good answer

They protect against different things. A zone is one or more data centres in the same region, with its own power and cooling. If we run across zones, we survive the loss of one of them. A second region helps when the whole region has a problem.

Then I ask two numbers. How long may we be down? This is the RTO. And how much new data may we lose? This is the RPO.

Zones are close to each other, so the database can write to more than one zone before it says yes. Regions are far apart. There, the data is normally copied a little later, so a sudden failure can lose the last seconds.

For this portal, I start with zones for every important part. It is the best step for the money. Then, if the business can't accept a long regional outage, I add a second region. First as a warm standby, not active in both, because two active regions make data conflicts and testing much harder.

### Many people say
"Both, because more redundancy is always safer." It can be safer, but only if somebody looks after it. The second region needs every release, every secret and every setting too. If nobody practises the switch, the business pays for two regions, and in the bad hour it still has only one.

### Follow-up

Do all Azure regions give us zones and a paired region?

### Follow-up answer

No. Some regions have no availability zones, and some newer regions have zones but no pair. Also, a service can have its own rules in each region. So I check the current docs for our region and for each service before I promise anything. And I check that the data may legally go to the second region.

## Q4 · Our finance head says the Azure bill grew by forty percent in three months, but we have the same number of customers. What do you do?

seconds: 150

### Points

- Finds which service and which day the growth started
- Compares that day with deployments and new resources
- Names usual reasons, such as logs or forgotten test systems
- Removes waste and makes sizes right before buying reservations
- Adds owners, tags, budgets and alerts so it stays low

### Good answer

I don't start by making servers smaller. First I find where the money goes. In cost analysis, I group by service and by resource group, day by day.

Then I look at the day it started and ask what changed.

I often see the same reasons. Somebody turned on detailed logs, and now we pay for a huge amount of log data. A test system for a demo is still running. Disks and backups stayed after the servers were deleted. Or an autoscale rule goes up and never comes down.

I repair these first. Next, I look at real use and choose the right sizes. Only after that do I buy a reservation or a savings plan. If I do it too early, I promise to pay for waste for one year or more.

At the end, every resource gets an owner tag, and every team gets a budget with an alert.

### Many people say
"I open Azure Advisor and do what it suggests." This is a useful list, and it takes only minutes. But a suggestion for a smaller server doesn't explain what changed three months ago. If the reason is a new log setting, the bill continues to grow while we save a little in other places.

### Follow-up

The biggest part is logs. The team says it needs all of them. What now?

### Follow-up answer

I ask which queries they ran last month. Usually, most of the data is never read. We keep errors and security logs. We sample normal requests, turn off debug level, and send data that is rarely read to a cheaper table plan or to storage. Security and audit logs stay as long as the rules demand.

## Q5 · Our storage is copied to another region, and our database has a replica there too. So our backup and recovery are finished, yes?

seconds: 90

### Points

- Says no, a replica is not a backup
- A wrong delete is copied to the replica too
- Needs backups that go back to an earlier point in time
- Protects backups against deletion, also by an attacker
- Says only a tested restore counts

### Good answer

No, not yet. A replica and a backup solve different problems.

A replica helps when a region or a server is lost. But it copies everything, also our mistakes. If somebody deletes the customer table at ten o'clock, the replica deletes it a few seconds later. Now we have two empty tables.

For this, we need backups that can go back in time, for example to one minute before ten. For storage, we turn on soft delete and versioning.

The backups also need protection. An attacker, or a tired administrator, should not be able to delete them. So I use separate rights and backups that can't be changed for a fixed time.

And the last point is the most important. Until we restore, we only hope. I would restore into an empty environment, measure the time, and check that the app really works with the data. Then I compare that time with what we promised to the business.

### Many people say
"Yes, with geo-redundant storage we even have several copies in two regions." These copies protect us from broken disks and lost buildings. But all of them follow the same delete command. The number of copies says nothing about time. Ask instead: can we get the data back as it was yesterday at noon?

### Follow-up

How often would you test, and what do teams usually forget?

### Follow-up answer

I would test a restore every few months, and a full region failover at least once a year. Teams often forget the things around the data: DNS, certificates, secrets, firewall rules, and access rights in the second region. They also forget the way back to the first region.

## Tips

- Turn every percentage into minutes and every risk into money or customers.
- Say what you would not do now. A ranked list is stronger than a long list.
- When the interviewer says "so we are finished, yes?", slow down and look for what is missing.
