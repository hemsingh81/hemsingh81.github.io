---
title: Monolith, modular monolith or microservices
topic: Architecture
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: arch-monolith-layered, arch-microservices, arch-change-scale-patterns, atl-c07, services-breaking-monolith
summary: How to choose a style for the team you have, and how to repair a choice that was wrong.
---

## Intro

Good morning, I am Vikram, the CTO. I have seen good and bad systems in every style, so I have no favourite. I want to hear how you decide, and how you would explain your decision to people who pay for it.

## Q1 · We start a new product with eight developers, and we want customers in six months. Which architecture style do you choose?

seconds: 120

### Points

- Chooses a modular monolith: one deployment with clear modules inside
- One small team does not need independent releases
- The borders of the business are not known well yet
- Moving a border inside one codebase is cheap
- Microservices need pipelines, tracing and operations work from day one
- Keeps the way open to take a module out later

### Good answer

I choose a modular monolith. That is one application and one deployment, but inside it has clear modules, like orders, customers and billing.

My first reason is the team. Microservices mainly solve a people problem: many teams want to release without waiting for each other. Eight developers are one team, so we do not have this problem.

My second reason is knowledge. In the first months we do not know the right borders. Inside one codebase, moving a border is a refactoring of some days. Between services it means new APIs, moved data and planned releases.

My third reason is time. With microservices, we would first build pipelines, tracing, service security and error handling for the network.

I keep the door open. Each module has its own tables and a small public interface. If billing must stand alone in two years, we can take it out.

I would change my mind if one part has a very different need from the first day, like heavy video processing.

### Many people say
"Microservices, because then we can scale later." A monolith can scale too: we run more copies of it. This answer solves a problem that may come in some years, and pays for it in the first six months. A new product rarely fails because it has too many users on the first day.

### Follow-up

The CEO says that the big internet companies all use microservices. What do you answer?

### Follow-up answer

I say: they have thousands of developers, and many of them started with a monolith. They pay a high price for services because it solves a problem that we do not have yet. Our risk today is to be late. I show which signs would make us split, so it is a plan and not a refusal.

## Q2 · Every team says that its monolith is modular. How do you check if it is really true?

seconds: 120

### Points

- Modules talk only through a small public interface
- No module reads or writes the tables of another module
- No circles: module A needs B, and B needs A
- An automatic test in the build stops forbidden calls
- Most changes touch only one module, and the history shows it
- Each module has a clear owner

### Good answer

I do not look at the folder names. Folders called "orders" and "billing" prove nothing.

First, the code. Can billing call any class in orders, or only a small public interface? In .NET I expect one project per module, and most classes are internal.

Second, the database, because most of the hidden connections are there. If a billing query joins the orders tables, the modules are not separate. I want one schema per module, and other modules ask through the interface or listen to events.

Third, I look for circles. If A needs B and B needs A, they are really one module.

Fourth, is it checked by a machine? An architecture test in the build fails when someone makes a forbidden call.

Then I look at the history. I take the last fifty changes and count how many modules each one touched. If most changes touch four modules, the borders are in the wrong place, even if the code looks clean.

And I ask who owns each module.

### Many people say
"I look at the structure: each module has its own folder and its own project." Separate projects are a good sign, because the compiler can stop some wrong calls. But the compiler doesn't look into the SQL. One report can join the tables of three modules, and nobody notices it until a column changes.

### Follow-up

May two modules share one database transaction?

### Follow-up answer

It is possible, and sometimes it is a fair price for simplicity. But I want it to be rare and written down, because it ties the two modules together. If we split them later, this transaction must become a saga with events. For new flows between modules, I prefer an event with an outbox from the start.

## Q3 · When do you take a module out into its own service, and how do you do it without a big risk?

seconds: 150

### Points

- Needs a clear reason: other scaling, release speed, security or team
- "The code is messy" is no reason, that is repaired inside first
- First makes the border clean inside the monolith
- Sends traffic to the new service step by step, with a way back
- The data moves too, and only one side owns it
- Removes the old code at the end

### Good answer

I need a reason that I can measure. For example, the picture processing needs ten times more CPU than the rest. Or a separate team waits two weeks for each common release. Or payment data must be isolated for the auditors. "The code is messy" is not a reason.

With the strangler fig idea, I go in small steps. First I clean the border inside the monolith, so all callers use one interface. Now I can change what is behind it. I build the service, and behind the interface I add a switch: old code or new service. I send one percent of the traffic, compare the results, then ten, then all. If something is wrong, I switch back in a minute.

The difficult part is the data. During the move, exactly one side owns it and accepts writes. The other side gets a copy through events. When all is stable, the service has its own database.

The last step: delete the old code and the old tables.

### Many people say
"When a module gets too big, we rewrite it as a service and switch at the weekend." Size alone is no reason, because one team can work well with a big module. After one large switch, all mistakes appear on the same Monday. And by then, new data is already in the new service, so going back is hard.

### Follow-up

Which module would you take out first?

### Follow-up answer

Not the most important one. I take a module with a clean border, few callers and a real benefit, like notifications or document creation. The team learns pipelines, monitoring and on-call work with a small risk. After that, we have the skills for a hard one like billing.

## Q4 · You join us as the new architect. We have forty services and twelve developers. Every feature touches five services, and they must be released together. What do you do?

seconds: 150

### Points

- Names it: a distributed monolith, with the costs of both styles
- Measures first: which services change together, which never change
- Stops the creation of new services for now
- Joins services that always change together
- Finds shared databases and long call chains
- Goes in small steps while features continue, with a clear measure

### Good answer

This is called a distributed monolith. We have the network problems of microservices and the common release of a monolith.

I do not start with a rewrite. In the first two weeks I collect facts. From the code history, I see which services change together. From tracing, I see who calls whom, and which services share a database.

Then I make one simple rule: no new service without a discussion.

If five services change together in most features, they are one module that was cut in pieces. I bring them into one deployment, but I keep clear borders inside. Function calls replace network calls, and one release replaces five. I start with one group that hurts a lot and has low risk.

With twelve developers, I would expect maybe four to eight deployments at the end, not forty.

Features continue during this time. Each month I show you two numbers: how many services an average feature touches, and how many days it needs to reach the customer.

### Many people say
"We need better automation, so that all forty services are released with one click." This takes away some pain, and quickly. But each feature still changes five services, five APIs and five sets of tests. Good automation can even hide the wrong borders, and then nobody asks about them any more.

### Follow-up

The developers are proud of these services. How do you win them for this?

### Follow-up answer

I do not say that they made a mistake. The choice may have been right for a larger team. I show their own pain: how many hours go into common releases and night calls. Then we choose the first group together, and one of them leads it. After one easy release, the discussion changes.

## Q5 · Microservices make a system more reliable, because one failure does not stop the others. Do you agree?

seconds: 150

### Points

- Not automatically: it depends on how the services call each other
- In a chain of direct calls, the failure rates add up
- Five services with 99.9 percent give about 99.5 percent together
- The network adds slow answers and lost messages
- Isolation comes from queues, own data, timeouts and fallbacks
- A monolith on several servers can also be very reliable

### Good answer

Only partly. Services make it possible to isolate a failure, but they do not do it for us.

Take a checkout that calls five services one after the other. Each is available 99.9 percent of the time. If the checkout needs all of them, we multiply, and we get about 99.5 percent. In a month, this is more than three and a half hours of problems, not forty-three minutes.

And we have new kinds of failures: slow networks, timeouts, messages that arrive twice, and versions that do not fit together.

We win reliability only with extra work. Services talk through queues, so the order is accepted even if the invoice service is down. Each service has its own data. Each call has a timeout and a fallback. Then a failure really stays in one place.

A monolith is also not one machine. I can run it on six servers in three zones. Its real weakness is different: one bad piece of code, like a memory leak, is on all six.

### Many people say
"Yes, if one service is down, the rest continues to work." This is true for parts that nobody waits for, such as product suggestions in a shop. A checkout that waits for the price service stops together with it. A better answer says what the user still gets when one part is missing.

### Follow-up

How would you isolate a risky part and still keep the monolith?

### Follow-up answer

I run the same application two or three times for different jobs. One group of servers takes the web requests, another runs the reports and heavy jobs. If a report eats all the memory, only the report group suffers. It is the same code and one release, but the failure is separated.

## Tips

- Start with the team and the business, then the technology. A CTO asks "how many developers?" before "which tool?"
- Say what would change your mind. It shows that you decide and do not follow a fashion.
- Bring one number to each claim, like services per feature or days until release.
