---
title: Four homes for one container
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Manoj
role: Platform engineer
read: why-container-apps, why-kubernetes
summary: The image is ready, but where does it run? Container Apps, AKS, App Service or Container Instances, with facts and a point where you change your mind.
---

## Intro

Hello, I am Manoj, and my team runs the platform. Every month somebody brings me a container and asks where to put it. Today you play my role, and I play the people who disagree.

## Q1 · Once a week, a tester needs a container for twenty minutes, and then never again until next week. One colleague says Container Instances, another says Container Apps. Who is right?

seconds: 90

### Points

- Chooses Container Instances: start it, use it, delete it
- No scaling, balancing or fixed address is needed here
- Container Instances is only one group of containers, nothing around it
- A regular task with retries and history fits a Container Apps job

### Good answer

Here I choose Container Instances. The tester needs one container, for a short time, and nobody else depends on it. I start it with one command, and after twenty minutes I delete it. We pay for the seconds.

Container Instances gives me a running container and almost nothing more. There is no scaling and no load balancer. The address can change after a restart. For a real service, all of this is missing. For a test tool, I don't miss it.

Container Apps would work too. But I need an environment first, with a network and a place for logs. For one tool, that is more to set up. If we have such an environment already, the difference is small, and I'd take what the team knows.

I must not forget one thing: something has to delete the container. A forgotten test container costs money all week. So I put the start and the end into the pipeline.

### Many people say

"Container Instances is only for beginners." No, it is a small building block, and small is sometimes right. It gets wrong when people put a customer service on it and later build scaling and restarts by hand.

### Follow-up

The same container should now run every night, and on Monday somebody asks if all runs were fine. Do you change your choice?

### Follow-up answer

Yes, now I take a Container Apps job. It has a timetable, it can try again after a failure, and it keeps a list of its runs. With Container Instances, I'd have to build these three things around it. The image stays the same, so the change is small.

## Q2 · Fifteen services run well on Container Apps. Now the security team has bought a scanner. It comes as a Kubernetes operator and must run on every machine. Do we move to AKS?

seconds: 120

### Points

- The tool as it is can't run on Container Apps
- There is no access to the Kubernetes API or the machines
- Asks first what security wants to find with the scanner
- Compares one other tool with moving fifteen services
- Moves when several needs point to Kubernetes, not one

### Good answer

As it is, this scanner can't run on Container Apps. We have no access to the Kubernetes API there, and we never see the machines. So we have really reached a border of the service.

But I don't move fifteen services because of one tool. First I ask what the scanner should find. Bad packages in our images? We can scan them in the registry, before they run. Strange behaviour at run time? I check what Microsoft's own protection really covers on Container Apps. I ask the maker of the scanner too. Many of them have a second version for platforms without machines.

If security says, "A rule demands exactly this, on each machine," then I agree, and AKS is the answer. The images can move without a change. But the scaling rules, the network and the way in must be written again. And from that day, my team has cluster updates several times a year.

So I put both prices on the table: another scanner, or a new platform with people who run it.

### Many people say

"I told you, we should have started with Kubernetes." It feels good, but it isn't an argument. For years, the team had no cluster work at all. One new need can change the decision, and that doesn't make the first one wrong.

### Follow-up

Two months later, three more wishes arrive: a database that is delivered as an operator, special GPU machines, and a service mesh of our own choice. What do you say now?

### Follow-up answer

Now I change my mind. One need is an exception, but four needs are a pattern. Container Apps has GPUs too, but only a few types. The other three need the Kubernetes API or control of the machines. I'd plan AKS, and I say clearly what it takes: at least two people who own the cluster. We move service by service, not in one night.

## Q3 · A company has one ASP.NET website, already in a container, with steady traffic. App Service, Container Apps or AKS? Please sell me the most boring answer.

seconds: 90

### Points

- Chooses App Service, which can run a container too
- One steady web app has nothing to schedule
- Slots give a safe release without extra parts
- Steady load gains little from payment per second
- Asks if the container is needed at all

### Good answer

The boring answer is App Service, and I like boring.

Many people think: container, so I need a container platform. But App Service can run a container as well. The company gets a certificate, scaling and slots for the release, and nobody looks after a machine.

AKS is very good at one thing: it places many different containers on many machines. With one website, there is nothing to place. We would do all the work and get no gain.

Container Apps is much closer. But its best points are scaling to zero and scaling from a queue. This website works all day and has no queue. Paying per second doesn't help much when every second is used.

I would also ask one question: why a container? If there is no special reason, we can deploy the plain code. Then Azure updates .NET for us, and nobody has to build a new image every month.

### Many people say

"It is a container, so App Service is out." This is simply an old idea. App Service has run containers for years. The form of the package doesn't decide. What decides is how the app works and who looks after it.

### Follow-up

The website now gets six workers that read from queues. At night they have nothing to do. Is App Service still the best home?

### Follow-up answer

For the website it is still fine, but not for the workers. On App Service, they would share the machines and wait all night. I'd put the workers into Container Apps, where each one follows its queue and goes to zero. Later I may move the website too, only to have one platform and not two.

## Q4 · To save money, we moved a steady API from App Service to Container Apps. The bill doubled. On a normal Tuesday, thirty copies are running. We only raised the maximum, all other scaling settings are the defaults. What do you check?

seconds: 150

### Points

- Looks at requests per second for each copy
- The default target for one copy is very small: ten
- Three hundred requests a second divided by ten makes thirty copies
- Finds the real number with a load test of one copy
- Checks if a steady API saves anything with payment per second

### Good answer

Thirty copies on a normal day is a strange number, so I calculate backwards. How many requests come? If it is three hundred a second, I have my answer. The setting for HTTP scaling has a default of ten. The name sounds like "ten at the same time", but in practice it works like ten requests a second for each copy. Three hundred divided by ten is thirty.

One copy can probably do much more. So I test one copy alone and look where it gets slow. Say it can take a hundred. Then I set the target to seventy, and we need five copies.

That repairs the bill. But I also ask if the move was a good idea. Container Apps saves money when an app often has nothing to do. This API works all day and all night. It never uses the best part of the price model.

I would tell the team: compare five copies all month with two or three App Service machines, with real prices.

### Many people say

"Container Apps is just more expensive." The team would go back without knowing what was wrong. The setting was made for safety, not for this API. First I look at our own configuration, then at the price list.

### Follow-up

After the repair, five copies run all day, and both services cost nearly the same. Do you move back to App Service?

### Follow-up answer

No, not for the same price. A move is work and risk, and the customers get nothing from it. I'd stay and use what we have now, for example a new version for ten percent of the users first. Only if the difference is large every month would I think about it again.

## Q5 · A manager has compared prices. "In AKS, the smallest cluster management costs nothing. We pay only for machines. So for our six services, AKS is cheaper than Container Apps." Where is the mistake?

seconds: 120

### Points

- The management part is free, but machines run day and night
- Machines are never full, and some space must stay free
- The free level has no promise for availability
- People's time for updates is missing in the table
- With many services and full machines, the manager can be right

### Good answer

The first sentence is right. AKS has a level where the management part costs nothing, but without a promise of availability. For production, I'd take the paid level.

The mistake is in "only for machines". We pay for a machine when it is half empty, and also at three in the morning. Some machines run parts of the cluster itself. And I keep space free, so that the services survive when one machine fails. For six small services, this waste is large.

In Container Apps, we pay for the copies that run. Quiet services go down to zero.

Then there is the line that is missing in the table: people. A new Kubernetes version comes about every four months. Somebody must test and install it, and also look after add-ons and network rules. Even two days a month cost more than some machines.

So for six services I stay with Container Apps. I'd show the manager both tables, with the hours in them.

### Many people say

"AKS is always more expensive." This is also wrong, only in the other direction. A full machine is often cheaper for each CPU than payment per second. It depends on how full the machines are, and that can be measured.

### Follow-up

Three years later, you have sixty services, they are busy day and night, and there is a platform team of five. Does the manager win now?

### Follow-up answer

Now I think so. With sixty busy services, the machines are well filled, and a full machine is cheaper than many single copies. The work for updates is shared by sixty services, not by six. And the team exists already. I'd test it with ten services first and compare the real bills.

## Tips

- Ask who looks after the platform next year, before you talk about functions.
- A container is only a package. It doesn't decide the home.
- Say which need would make you move, and how many of them you want to see.
