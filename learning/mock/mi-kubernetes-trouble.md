---
title: Kubernetes when it goes wrong
topic: Operations
level: Senior
minutes: 30
interviewer: Kiran
role: SRE
read: k8s-pod-lifecycle, k8s-autoscaling, k8s-interview-tier3, sa-m02
summary: Crash loops, memory kills, slow scaling, a node drain that never ends, and a CPU graph that hides the truth.
---

## Intro

Hi, I am Kiran, and I am on call for our clusters. All my questions come from nights when my phone rang. Tell me what you would look at first, and what you would leave alone.

## Q1 · A pod is in CrashLoopBackOff. Tell me your first three minutes.

seconds: 90

### Points

- Asks if users are affected and if old pods still work
- Reads the logs of the previous, crashed container
- Reads the exit code and events with describe
- Asks what changed, such as image, config or secret
- Rolls back if a new release caused it
- Explains that Kubernetes waits longer between each restart

### Good answer

First, are users affected? If it is a new release and the old pods still work, I have time. If all pods crash, I think about rollback immediately.

CrashLoopBackOff is not the reason. It only means the container starts, ends, and Kubernetes waits longer before each new try.

So I read the logs of the crashed container, not the new one. That is kubectl logs with the option previous. Often the answer is in the last ten lines, for example, a missing setting.

Then I use describe. I look at the exit code and the events. Was it an error in the app, was it killed for memory, or did the liveness probe fail?

Then I ask, what changed? A new image, a config map, a secret, an expired password?

If the last release caused it, I roll back first and search later. For example, a new version expects a variable that exists only in the test system. I roll back, add the variable, and release again.

### Many people say
"I delete the pod, then Kubernetes creates a fresh one." It feels like a restart, and sometimes a restart helps. But Kubernetes is already restarting the container all the time. The new pod has the same image and the same settings. And with the old pod, we also lose the easy way to its last logs.

### Follow-up

The previous logs are empty. What now?

### Follow-up answer

Then the app ended before it could write anything. I check the exit code, the start command and the file permissions. I check if the image was built for the right processor type. I can also start the same image with a shell command, or use a debug container, and try the start command by hand.

## Q2 · A container ends with exit code 137. The developer shows you a memory graph and says memory was fine. How can both be true?

seconds: 120

### Points

- Code 137 means the process was killed from outside
- Checks if the reason is really OOMKilled
- A failed liveness check can also end this way
- The graph takes a sample only now and then and misses short peaks
- The graph may show only the managed heap, not all memory
- Reduces the peak or raises the limit after measuring

### Good answer

Code 137 means the process got a kill signal from outside. The usual reason is memory, but not always. So first I read the last state of the container. Does it say OOMKilled?

If it does not, I look at the liveness probe. When the probe fails, Kubernetes asks the app to stop, waits, and then kills it. That can also give 137.

If it is OOMKilled, then the graph hides something. One reason is time. The graph takes a value maybe every thirty seconds. A big export can use all the memory in two seconds. The container is dead before the next sample.

The other reason is what we measure. The developer may show the .NET heap only. But the limit counts everything: heap, threads, native libraries and buffers.

So I look for a large request just before the kill. Then I make the peak smaller, for example read the export as a stream. If the need is real, I raise the limit with a measured number.

### Many people say
"The graph may be wrong, so I double the memory limit." Perhaps the kills stop, and everybody is happy. But if a failed health check was the reason, nothing changes. If it was one big export, we wait for a bigger one. The status of the container tells us which case it is, in one minute.

### Follow-up

What is the difference between OOMKilled and a pod that is evicted?

### Follow-up answer

OOMKilled usually means that one container went over its own limit, and it restarts in the same pod. Eviction means the machine itself has too little memory or disk. Then the kubelet removes whole pods, first those that use more than they requested. So for evictions, I check the requests of all pods on that machine.

## Q3 · Our traffic becomes five times bigger in two minutes. Autoscaling is on, but users still get errors for eight minutes. Explain why, and make it better.

seconds: 150

### Points

- New pods and new nodes are two separate steps, one after another
- Pod scaling reacts only after the CPU is already high
- Pods wait in Pending until a new machine is ready
- Image download and app start add more time
- Keeps spare capacity ready before the known peak
- Scales on an earlier signal, such as queue length or requests

### Good answer

I add up the waiting times. First, the pod autoscaler sees high CPU, but only after some time, because it reads the metrics every few seconds and the load is already there. Then it creates pods.

But the machines are full. So the new pods stay in Pending. Now the node autoscaler sees them and asks Azure for a new machine. That takes some minutes. Then the machine downloads our image, and the app must start and warm up.

First, I keep free space. We raise the minimum number of pods before a known peak, and we keep some low priority pods that give their place at once when real pods need it.

Second, I use an earlier signal. Requests per second or queue length go up before the CPU does. KEDA can scale on such signals.

Third, I use a smaller image, so the start is quicker.

And for the first two minutes, we limit requests at the gateway, so the running pods survive.

### Many people say
"I set the CPU target lower, so it scales earlier." This really wins some seconds. But the new pods still have no machine to run on, and there we lose minutes. A lower target also means more pods during the whole day, and we pay for them. First write down how long each step takes.

### Follow-up

After the peak, the number of pods goes up and down all the time. What do you change?

### Follow-up answer

I make scaling down slower. The autoscaler has a stabilization window, so it waits some minutes before it removes pods. I also check the CPU request. The percentage is calculated from the request, so a very small request makes every little change look large. Then I test again with real load.

## Q4 · We are upgrading the cluster. One node has been draining for an hour and never finishes. On the other nodes, users saw short errors each time. What are the two problems?

seconds: 150

### Points

- A disruption budget probably allows no pod to leave
- One replica with minimum one available can never be moved
- Runs at least two replicas on different nodes
- The short errors come from pods that stop too quickly
- The app must finish open requests after the stop signal
- A short wait before stopping lets traffic move away

### Good answer

The node that never finishes: I think of a pod disruption budget. It tells Kubernetes how many pods must stay available. If an app has one replica and the budget says at least one must be available, the drain can never remove it. I look at which pod is left and at its budget. The repair is two or more replicas on different nodes, and a budget that allows one to leave.

Tonight, I can start a second replica, and then the drain continues.

The short errors: when a pod is removed, two things happen at the same time. The app gets the stop signal, and the pod is taken out of the load balancing. The second one needs a moment. If the app stops immediately, some requests still arrive and fail.

So I add a short wait before the stop, some seconds. And the app must stop taking new work, finish the open requests, and then exit. ASP.NET Core can do this if we give it enough time.

### Many people say
"I delete the last pod by hand, so the upgrade can go on." The node becomes free, that is true. But if it was the only copy, its users have no app until a new pod is ready. At the next upgrade, we wait at the same place. And the short errors on the other nodes aren't explained.

### Follow-up

What do you check before you start the next upgrade?

### Follow-up answer

I check if we use any API versions that the new Kubernetes version removes. I read the release notes, and I upgrade a test cluster first. I look at all disruption budgets and at apps with one replica. I also check that we have free quota and addresses for extra nodes during the upgrade.

## Q5 · An API is slow. Its CPU graph shows only forty percent of the limit. A colleague says, so CPU is not the problem. Do you agree?

seconds: 120

### Points

- Does not agree yet, because the graph shows an average
- The CPU limit is counted in very short time periods
- Many threads can use the whole share in a moment and then wait
- Looks at the throttling metric to prove it
- Raises or removes the limit and compares response times

### Good answer

Not yet. Forty percent is an average over maybe one minute. The CPU limit works in very short periods, normally a tenth of a second.

Think of a container with a limit of one CPU. In each period, it may use a hundred milliseconds of CPU time. If a request starts four threads that all work hard, they use this share in twenty-five milliseconds. Then all of them must stop and wait for seventy-five milliseconds, until the next period.

After that, the app is quiet for a while. So the average is low, but the user waited. We call this CPU throttling.

I don't guess. The container metrics have a counter for throttled periods. I put it on the same graph as the slow requests. If both go up together, we have the reason.

Then I test with a higher limit on one Deployment and compare the slowest requests before and after. If nothing changes, I was wrong, and I look at the database calls next.

### Many people say
"Yes, sixty percent is free, so I look at the database." The database is often the reason, and it may be here too. But there is a trap. When the app itself is stopped for a moment, its own clock keeps running. Then its measurements show slow database calls, although the database answered quickly.

### Follow-up

Some teams remove CPU limits completely. Would you do it?

### Follow-up answer

It can be right, if every pod has an honest CPU request. Then each one still gets its share when the machine is busy, and it can use free CPU at other times. The risk is one pod that takes all the free CPU, so response times change more. For memory, I always keep a limit.

## Tips

- Start every answer with the effect on users. Then go to commands.
- Say the difference between the sign and the reason. CrashLoopBackOff and 137 are only signs.
- Name one thing you would not do, such as delete pods before you have read the logs.
