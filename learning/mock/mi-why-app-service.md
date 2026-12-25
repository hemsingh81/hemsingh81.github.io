---
title: Why App Service, and not something else?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Arjun
role: Architect
read: why-app-service, why-functions
summary: Defend App Service against a virtual machine, Functions and Kubernetes, and say with numbers when another service wins.
---

## Intro

Hello, I am Arjun, an architect. Today I will disagree with you quite often, and that is only my job. Please choose one service each time, and tell me the fact that decided it.

## Q1 · A public library runs its website on one virtual machine. It costs less there than on App Service. The finance head asks why they should move. Convince me, or agree with me.

seconds: 120

### Points

- Asks who installs the updates on the machine today
- The work of people isn't on the cloud bill
- One machine means no website when it fails or restarts
- App Service brings load balancer, health check and slots
- Agrees to stay when the software needs the operating system

### Good answer

I would move, but not because the bill gets smaller. It may even grow a little.

The bill shows only the machine. It doesn't show the person who updates Windows, the web server and the certificate. So my first question is: who did the last update, and when? If nobody knows the answer, the cheap machine is a risk that we don't see.

The second fact is that there is only one machine. When it restarts, the library has no website. On App Service I run two instances. A load balancer and a health check are already there, and so are slots for a safe release.

Say the machine needs four hours of care a month. That alone can be more than the price difference.

What do we pay? We lose control of the operating system. If the library uses special software with its own installer, I agree with finance, and we stay. Then we need a second machine and a fixed day for updates.

### Many people say

"App Service is modern, and virtual machines are old." The finance head can't do anything with this sentence. It names no work, no risk and no number. And a virtual machine is still the right home for some software.

### Follow-up

We find out that the website talks to the old card readers in the branches. For this, it needs a special driver, installed on the same machine. Do you still move it?

### Follow-up answer

Then the machine has a good reason. A normal App Service doesn't let me install a driver. I'd keep a virtual machine for the part that talks to the readers, and move the website alone. If they can't be separated, I'd test Managed Instance on App Service, which allows some installers. If that fails, everything stays, with an owner for the updates.

## Q2 · Our insurance API gets two hundred requests a second, day and night. A developer wants to build it with Azure Functions, "because it scales by itself". Which facts decide for you?

seconds: 120

### Points

- The API never sleeps, so scale to zero saves nothing
- App Service can scale out by rules too
- A big API with shared rules is easier in one ASP.NET Core project
- Functions are strong when the work starts from an event
- Many quiet hours or few calls would change the decision

### Good answer

I choose App Service, and the shape of the traffic decides.

The big advantage of Functions is that it can go to zero and cost nothing in quiet hours. But this API has no quiet hours. Two hundred requests a second also come at four in the morning. So we would pay for running copies all the time, and we save nothing.

"It scales by itself" is true, but App Service scales too, with rules or automatically. With this even traffic, we rarely need it.

Then I look at the code. An insurance API often has fifty paths, one login rule, one way to handle errors. In one ASP.NET Core project, this stays in order. In fifty small functions, it gets harder to follow.

I would still use Functions next to it. When a contract is signed, a message starts a function that makes the PDF. That work begins with an event and has breaks.

The price of my choice: we pay for the machines every hour.

### Many people say

"Functions, because serverless scales without limits." Every plan has limits, and the database behind it has a much smaller one. The sentence also doesn't look at the traffic. With load all day, the main advantage of Functions is never used.

### Follow-up

Now it is an API for one partner. It gets three hundred calls a day, all between eight and nine in the morning. Same answer?

### Follow-up answer

No, now Functions wins. An App Service plan would wait for twenty-three hours, and we would pay for it. With HTTP functions, we pay for a few minutes of work. The first call after a pause can take a second or two longer. So I ask the partner if this is fine. Usually it is, when a program calls and not a person.

## Q3 · A web shop and four background programs share one App Service plan. On Sunday evening the shop is slow, although few customers are there. What is going on, and what do you move where?

seconds: 120

### Points

- All apps in one plan share the same machines
- Checks which program uses the CPU on Sunday evening
- More instances would also copy the problem and cost more
- Moves the heavy queue work to Functions or Container Apps
- The website stays on App Service

### Good answer

A plan is a group of machines, and every app in it uses the same CPU and memory. So I think the customers are innocent. One of the four programs is probably doing its weekly work.

First I prove it. I look at CPU for each app, not only for the plan, and compare the times.

The quick help is to scale out for the evening. But then I pay for more shop machines because of a report. That is not a repair.

The real repair is to give the heavy program its own home. If it reads messages from a queue, I take Functions, because it scales with the queue and goes to zero. If it needs special tools or runs for hours, I take a Container Apps job.

The shop stays where it is. It is a normal web app that works all day.

The price is one more service to deploy and to watch. So I move only the program that hurts, not all four.

### Many people say

"I scale up to a bigger plan." The shop is faster on Monday, so it looks right. But the background program also gets the bigger machine and uses it. And we pay for this size on all seven days.

### Follow-up

You measure it. The four programs together need five minutes a day, at night. The slow shop has another reason. Do you still move them?

### Follow-up answer

No, then they stay. As WebJobs in this plan, they cost nothing extra and disturb nobody at night. Moving them would give us four new things to deploy, without a gain. I would write down one limit, for example ten percent of the CPU. If a program needs more than that, it moves out.

## Q4 · Tickets for a festival go on sale on Saturday at ten. In the test, one instance could take three hundred requests a second. We expect six thousand. A colleague plans twenty instances, and autoscale for the rest. Do you agree?

seconds: 150

### Points

- Twenty is only enough when each instance works at full load
- Plans a reserve, so about twenty-nine instances
- A failed zone takes a third of the instances away
- App Service Premium ends at thirty instances
- Scales out before ten o'clock, not after the load comes
- Takes load away with a cache in front

### Good answer

No. Twenty times three hundred is exactly six thousand, so each instance would work at its limit.

I plan with seventy percent. Then one instance takes two hundred and ten, and I need twenty-nine. Now I ask what happens when a zone fails. With three zones, I lose about ten of them. The other nineteen can take only five thousand seven hundred. With thirty, twenty are left, and they are completely full. And at thirty, the Premium plan ends.

This tells me two things. We are on the edge of the service, and I must make the load smaller. The event page and the pictures are the same for everybody. A cache at Front Door can answer them, and maybe half of the requests never reach us.

Autoscale is fine for surprises, but this is not a surprise. A rule reacts when the load is already there, and new instances need time. So I raise the number on Saturday at half past nine.

And I test the database with the full load. It usually breaks first.

### Many people say

"Autoscale will handle it." It will, but some minutes too late. Ticket sales are decided in the first minutes. The calculation also hides that twenty has no reserve at all, not even for one broken instance.

### Follow-up

Next year they expect twelve thousand requests a second, and the cache can't take more away. Do you stay with App Service?

### Follow-up answer

One Premium plan can't do it. The Isolated plan allows more instances, but it is a bigger step. I can also put two equal plans behind Front Door. That changes no code. If the app is already in a container, I look at Container Apps, which can run many more copies of one app. First I check the database. Sixty instances with a hundred connections each would break it.

## Q5 · A company has twelve small internal web apps. For safety, each one has its own App Service plan with two instances. The bill is high. The team wants to move all of them to Kubernetes, to pack them tightly. Your opinion?

seconds: 120

### Points

- Twenty-four machines mostly wait, and that is the real problem
- Many quiet apps can share one or two plans
- Packing tightly doesn't need Kubernetes
- A cluster also needs machines, updates and people
- A critical app keeps its own plan

### Good answer

The team has found a real problem, but the wrong repair.

Twelve plans with two instances are twenty-four machines. For small internal apps, most of them do nothing. The team thinks Kubernetes is the way to fill machines better. But App Service can do this too. Many apps can live in one plan.

So I measure CPU and memory for two weeks. Then I put perhaps ten apps together on one plan with three instances. That is three machines and not twenty. No code changes, and we can do it in some days.

One app may be critical, for example the time clock for the salaries. It gets its own plan, so that no neighbour can take its memory.

What do we lose? The apps in one plan scale together, and a bad app can slow down the others. For quiet internal tools, I accept that.

Kubernetes would also fill the machines. But then somebody must update the cluster several times a year.

### Many people say

"Yes, Kubernetes saves money, because containers share machines." The second half is right. But the apps can share machines today, without a new platform. Before I change the service, I check if I use the old one correctly.

### Follow-up

A year later, each of the twelve apps has its own worker with a queue. They are busy at different times and quiet at night. What now?

### Follow-up answer

Now each part needs its own scaling, and a shared plan can't do that. This is a good reason for Container Apps. Each worker follows its own queue and goes to zero at night. The websites can stay on App Service. I still don't need Kubernetes, because nobody here uses its special functions.

## Tips

- Name the shape of the traffic first: all day, only in peaks, or started by an event.
- Say the biggest number of the service aloud, and how far away you are from it.
- When somebody wants a new platform, ask first if the old one is used in the right way.
