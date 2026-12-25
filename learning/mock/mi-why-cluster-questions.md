---
title: Pods, probes and lost machines
topic: Operations
level: Senior
minutes: 25
interviewer: Ritu
role: Platform engineer
read: why-short, why-kubernetes, k8s-pod-lifecycle
summary: A container that ends without an error, one health check for three questions, machines counted by CPU only, cheap machines that disappear, and a cluster for each service.
---

## Intro

Hi, I am Ritu from the platform team. Teams bring me their containers when something is strange. Today you sit next to me and get five of these cases. I like it when you first say what Kubernetes sees, and then what you would change.

## Q1 · A new container starts, runs for two seconds, stops, and starts again, all day long. The exit code is zero. The developer says, "Zero means no error. So Kubernetes is broken." What is happening?

seconds: 90

### Points

- Zero means the program ended normally, by itself
- A Deployment wants it to run all the time
- So it starts the container again after each end
- One-time work belongs in a Job or CronJob
- A service that should stay has a wrong start

### Good answer

The developer is right about the zero, but not about Kubernetes.

Zero means that the program did its work and ended. But we put it into a Deployment. A Deployment is a wish: "One copy must always run." So when the program ends, Kubernetes starts the container again in the same pod, after a longer and longer pause. The status even says CrashLoopBackOff, although nothing crashed. For Kubernetes, a program that ends is a problem, also when it ends happily.

So I ask, "Should this program end?" If yes, for example an import that reads one file, it is in the wrong home. It belongs in a Job. A Job is happy when the work is done. If it must run each night, I take a CronJob.

If the program should stay, such as a web service, then it starts wrongly. Maybe the start command only prints the version. Or the main method doesn't wait for the server. I start the same image by hand and watch where it ends.

### Many people say

"I look for the error in the log." There is none, and people lose an hour with an empty log. The exit code already said it: no error. The interesting question isn't why it crashed. It is why it had nothing more to do.

### Follow-up

Another container also restarts all the time, but its exit code is one. It worked in the test cluster yesterday. Where do you look?

### Follow-up answer

Code one is usually an error of the program itself. I read the log of the run before, because the new one may be empty. The image is the same, so I compare what is different outside: settings, secrets, the way to the database. Very often, one setting exists only in the test cluster.

## Q2 · Last night our database was slow for one minute. But the ticket API in front of it was gone for nine. All three probes of the API call the same address, and this address also asks the database. Explain the nine minutes, and repair it.

seconds: 150

### Points

- Liveness failed, so Kubernetes restarted all copies
- A restart doesn't repair a slow database
- All copies start together and load the database again
- Liveness asks only if this process is frozen
- Startup and readiness get their own questions

### Good answer

The database was slow, so the health address didn't answer in time. The liveness probe uses this address too. For Kubernetes, that means: this container is dead, restart it. And because all copies ask the same database, all copies were restarted together.

Then all of them started at the same moment. They opened new connections and filled their caches from a database that was already tired. Some failed again. So one slow minute became nine.

Three probes, three questions. Startup: have you finished starting? Liveness: are you frozen? A "no" restarts the container, so it must not ask anybody else. Readiness: can you take requests now? If not, the copy gets no traffic, but it keeps running.

Should readiness ask the database? I'm careful. If it does, all copies leave at once, and users get an empty error page. I prefer that the API stays in and says, "Tickets are not available for a moment," for the parts that need the database.

### Many people say

"We make the timeout longer." With a longer timeout, one slow minute may pass without a restart. But then a copy that is really frozen also stays longer in service. And after five slow minutes, the same evening comes back. The wrong question is still there, only slower.

### Follow-up

The next version of this API needs two minutes to start. Now Kubernetes kills it again and again before it is ready. What do you add?

### Follow-up answer

A startup probe that allows more than it needs, for example three minutes. Until it succeeds, the two other probes wait. After that, liveness can be strict again. But I also ask why the start takes two minutes. When many users come suddenly, each new copy arrives two minutes too late. That is the bigger problem.

## Q3 · A team adds up the CPU of all its pods and orders four machines. For the CPU, this is enough. Still, a quarter of the pods wait in "Pending". The machines look bored. What did they not count? Calculate it with your own numbers.

seconds: 150

### Points

- Calculates memory in the same way as CPU
- The larger of the two results counts
- The scheduler counts requests, not real use
- Each machine keeps a part for the system
- Adds room for one lost zone

### Good answer

I think they forgot the memory.

Let me take forty-eight pods. Each one asks for half a CPU and three gigabytes. A machine has eight CPUs and thirty-two gigabytes. The system keeps a part, so about seven CPUs and twenty-seven gigabytes are free.

By CPU: twenty-four divided by seven, so four machines. By memory: only nine pods fit on one machine. Four machines take thirty-six pods, and twelve wait. That is our quarter. So I need six machines. The larger result always counts.

Why do they look bored? The scheduler doesn't look at real use. It looks at what each pod asks for. If a pod asks for three gigabytes and uses one, the place is still taken. So before I buy, I compare the wishes with the measured values.

Then one more step. The machines stand in three zones. If one zone is lost, two must carry everything. Six machines in two zones, so three in each zone, nine together.

### Many people say

"The cluster autoscaler adds machines, so I don't calculate." It helps, if its maximum allows it. But then the bill is the first place where I see that the wishes are three times too high. The calculation takes two minutes and shows it before the money is gone.

### Follow-up

The finance team sees your nine machines. Their CPU is mostly free. "We pay for something that nobody uses." How can you save money without risk?

### Follow-up answer

They are right. We buy these machines for their memory. So I look for a machine type with more memory for each CPU. Then more pods fit on one, and I need fewer. And I correct the wishes of the pods with measured values. The room for a lost zone stays. It looks unused until we need it.

## Q4 · We convert old films on Spot machines, because they are cheap. One film needs forty minutes. For a week now, the same films start again and again and never get finished. No error in the code. What is going on, and what do you change?

seconds: 120

### Points

- The cloud can take a Spot machine back anytime
- The warning is short, two minutes on AWS
- Each new try begins from zero
- Cuts a film into short pieces and saves each
- Uses several machine types, or normal machines after some tries

### Good answer

The cloud takes the machines back. That is the deal: Spot is cheap, because it is free capacity, and we lose it when others need it.

We get a warning, about two minutes on AWS. On Azure it is about half a minute, and I don't count on it. A film needs forty. So the work is lost, and the next machine begins from zero. When there is a lot of free capacity, nobody notices. This week there is little, and no machine lives long enough.

Spot is still right for this work, but the pieces are too large. I cut each film into parts of about one minute of computing and save each finished part in storage. If a machine goes, we lose one small part.

Then I allow several types of machines, because one type can be empty while others are free. And after three failed tries, a part goes to a normal machine. So each film has an end, even in a bad week.

### Many people say

"Then Spot was a mistake, we go back to normal machines." It would work, and for a few films a day it is the simplest repair. But the machines did what was promised. The work was built as if a machine lives for ever, and this is never true, not even for normal ones.

### Follow-up

The finance team is happy with the price and asks, "Let's also move the login service there. It has two copies." What do you say?

### Follow-up answer

Not both copies. They can disappear in the same minute, because they use the same type of machine in the same place. Then nobody can sign in. The copies that we always need stay on normal machines. On a busy evening, extra copies may run on Spot. If they go, the login gets slower, but it is still there.

## Q5 · Eleven services run in one production cluster. An auditor says, "Payment must stand alone." Now the team plans eleven clusters, one for each service. "Then all of them are safe, and it's the same everywhere." Do you sign the plan?

seconds: 120

### Points

- Agrees with the auditor for payment only
- Containers on one machine share the same system kernel
- Each cluster needs upgrades, monitoring and spare machines
- Other services stay together with namespaces, limits and network rules
- Production and test always stay apart

### Good answer

I sign two clusters, not eleven.

The auditor has a point. Containers on one machine share the kernel, the inner part of the operating system. A namespace is good for order, but it isn't a wall against an attacker. For payment data, with its own rules and its own audit, a separate cluster is a fair price.

The other ten services have no such rule. And a cluster isn't only a line on a drawing. Each one needs upgrades several times a year, monitoring, network, rights and some spare machines. If each has at least three machines, eleven clusters have thirty-three, and most of them wait. Who does eleven upgrades with a small team? Soon, some clusters are old, and old means less safe.

So the ten stay together. Each team gets a namespace, a limit for CPU and memory, small rights, and network rules that say who may talk to whom.

And I ask if test is already separate. That is more important than the ten.

### Many people say

"More separation is always safer." On paper, yes. But safety also needs hands. One cluster that is updated and watched protects better than eleven that nobody has time for. The auditor asked for one wall, and the team wants to build ten more without a reason.

### Follow-up

You keep the ten together. In the next upgrade of this cluster, something goes wrong, and all ten services have trouble. The team says, "We told you so." What is your answer?

### Follow-up answer

They have found the real price of my choice, and I say so. To make it smaller, the test cluster gets each upgrade first, some weeks earlier. In production, we upgrade the machines group by group. For a big change, I build a second cluster and move the traffic slowly. Then the way back is open.

## Tips

- Say what Kubernetes sees and what it was told to do. Often it did exactly that.
- Calculate CPU and memory, then add the lost zone.
- For each probe, ask what happens after a "no".
