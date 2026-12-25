---
title: Thirty teams on one cluster
topic: Operations
level: Architect
minutes: 25
interviewer: Kiran
role: SRE
read: k8s-security, k8s-autoscaling, k8s-aks-vs-aca, k8s-control-plane
summary: Sharing Kubernetes between many teams, with requests and quotas, a late upgrade, and the one part that everybody shares.
---

## Intro

Hi, I am Kiran, and I run Kubernetes for a train company. Thirty teams put their applications there, from ticket sale to staff plans. I will give you real situations from such a platform, and I want to hear how you decide.

## Q1 · We have thirty teams. Should each team get its own cluster, or should they all share one?

seconds: 120

### Points

- Starts with a few shared clusters, not one and not thirty
- Always keeps production apart from development and test
- Each team gets a namespace with rights, quotas and network rules
- Says a namespace is not a hard security wall
- A cluster version and its extensions are the same for everybody
- Gives an own cluster for strict rules or untrusted code

### Good answer

I would choose a few shared clusters. One for production, one for everything before production, and maybe a separate one for the payment teams, because an auditor looks at them.

Thirty clusters mean thirty upgrades, thirty sets of monitoring, and a lot of half-empty machines.

In the shared cluster, each team gets a namespace. It has its own access rights, a quota, and network rules that close everything by default.

But I am honest about the limits. A namespace is a border for order, not a hard wall. All pods on a machine share the same Linux kernel. And some things exist only once: the Kubernetes version, and extensions such as a certificate manager. If one team needs a newer version, all thirty get it.

So a team gets its own cluster when it runs code we don't trust, when a law or contract asks for it, or when it needs its own upgrade time. The price is more work for us, and we say this openly.

### Many people say

"One namespace per team, then they are isolated." The namespace alone only separates names. Without network rules, a pod can normally call every other pod. Without quotas, one team can take the whole cluster. And cluster-wide extensions are still shared.

### Follow-up

One team wants to run small programs that customers upload. Can they stay in the shared cluster?

### Follow-up answer

Not on normal shared machines. This is code we don't know. I would run it in a separate cluster, or at least on separate nodes with stronger isolation, where each pod has its own small virtual machine. It gets no rights to the Kubernetes API, no identity with access to data, and only the network it really needs.

## Q2 · New pods can't start, because the cluster is full. But the machines use only twenty percent of their CPU. A developer says the scheduler is broken. Is that right?

seconds: 120

### Points

- No, the scheduler counts requests, not real use
- Teams ask for much more CPU than they need
- Compares requests with real use for each team
- Lowers CPU requests step by step, using measured values
- Is more careful with memory, because too little kills containers
- Shows each team its unused share, so they keep it correct

### Good answer

No, it works as designed. The scheduler does not look at how busy a machine is. It adds up the requests of all pods. A request is the amount that a team reserves. If all requests together fill the machine, it is full, even when nobody works.

So we have a reservation problem. Somebody copied "one CPU" from an example, and it was never changed.

First I make a list per team: what they reserve, and what they used in the last two weeks. Suppose ticket search reserves forty CPUs and uses six at the busiest time. Then we go down to maybe ten, in two steps, and watch the response time.

With memory I am more careful. If CPU is short, a pod gets slower. If memory is short, a container is killed. So memory requests stay near the highest normal use.

A one-time cleaning is not enough. Every team sees a monthly page with "reserved" and "used". If they pay for what they reserve, the numbers stay good.

### Many people say

"The cluster is full, so we add more machines." New machines help for some weeks, and then they are also reserved and empty. The cause is still there, and the bill is higher. More machines are right only when the use is really high.

### Follow-up

A team says: fine, then we remove all requests, and we always fit. What is wrong with this idea?

### Follow-up answer

Then the scheduler is blind and can put far too many pods on one machine. When the machine has no memory left, pods without requests are the first to be removed. The team saves money on paper and gets random restarts on the busiest day.

## Q3 · We did no Kubernetes upgrade for a year. Now our version loses its support, and most teams say: not this month. How do you do it?

seconds: 150

### Points

- Explains the risk: soon no security repairs and no help
- Looks first for old API versions that were removed
- After a control plane upgrade, going back is often impossible
- Moves small applications first, and the important ones later
- Builds a new cluster next to the old one if possible
- Afterwards a fixed upgrade calendar, so it stays small

### Good answer

The question is not if, only when. Without support we get no security repairs. The teams can choose the week, but not "never".

The most important question is the way back. On many platforms, the control plane, the brain of the cluster, can't return to the old version. Some clouds allow it, but only by one version and for a few days, so I check the current docs. My own way back must exist before I start.

After one year, several versions wait for us, and normally we can't jump over them. So I prefer a new cluster next to the old one. We install everything there from Git, then move small applications, then the big ones. If ticket sale has a problem, we send its traffic back to the old cluster.

Before that, I search for old API versions in the files of all teams. If a version was removed, the deployment fails. I give the teams a list with exact lines to change.

The price is two clusters for some weeks. And then we make a calendar: a small upgrade every few months. Small steps are boring, and that is good.

### Many people say

"We take a maintenance window at night and press upgrade." At night nobody from the teams is there to test. And if an important extension does not work with the new version, there may be no button to go back.

### Follow-up

One application keeps its data on disks inside the cluster. Can it also move to the new cluster so easily?

### Follow-up answer

No, this one needs its own plan. I can't run it in both clusters and split the traffic, because the data would differ. I copy the data and keep it in sync, stop writing for a short time, and switch. Often it is a good moment to move the data into a managed database.

## Q4 · For ten minutes, nobody could deploy, and kubectl gave timeouts. But the ticket sale worked normally the whole time. Then we saw that one team's job had created eight thousand small jobs. Explain this to me.

seconds: 150

### Points

- The control plane was overloaded, not the applications
- Running pods work without the API server
- But no repair, no scaling and no release in this time
- Stops the source first: pause the job, then clean up slowly
- Sets a limit on the number of objects per namespace
- Finished jobs must delete themselves after some time

### Good answer

Two different parts are mixed here. The pods with ticket sale run on the machines. The API server is the door to the brain of the cluster. All teams share this door, and one team blocked it.

Eight thousand new jobs mean thousands of new pods, status changes and events. So the API server became slow.

The running pods don't need it to answer users. That is why customers saw nothing. But it was not harmless. In these ten minutes, no pod could move away from a broken machine, and nothing could scale. With one more fault, it would have been a real outage.

First I pause the job that creates them. Then I delete the old jobs in small groups, because deleting is also work for the API server.

Later I set a limit on how many jobs a namespace may have. Finished jobs get an end time and disappear. And a new run must not start while the old one is still working.

### Many people say

"The cluster needs bigger machines." More machines for the pods don't help the API server at all. The noisy neighbour here used the brain of the cluster, not the CPU of the machines, and CPU quotas don't stop that.

### Follow-up

The team really has eight thousand small tasks every hour. What do you offer them?

### Follow-up answer

A queue. The tasks go in as messages, and maybe twenty workers read them one after the other. The number of workers can grow with the queue. For Kubernetes, that is twenty pods and not eight thousand jobs. It is also faster, because a task does not wait for a new pod to start.

## Q5 · A team's release hangs. The three old pods are healthy, there is no crash and no waiting pod, and the machines have much free room. The team changed only the image. What do you suspect?

seconds: 120

### Points

- A pod that was never created shows no error itself
- Looks at the events of the ReplicaSet, not at the pods
- Suspects the quota of the namespace is used up
- A release needs room for one extra pod for a short time
- Checks other rules that refuse a pod before it exists
- Gives quotas some free room for releases

### Good answer

The strange thing is that there is no fourth pod, not even a waiting one. If the image were wrong, I would see a pod with an error. So something says no before the pod exists.

My first idea is the quota. In a normal release, Kubernetes first starts one new pod, and then stops an old one. For a short time, the team needs four pods, not three. If the quota has room for exactly three, the new one is refused, and the release waits.

The team doesn't see it, because everybody looks at the list of pods. The message is at the ReplicaSet, the object that creates the pods. Its events say "exceeded quota".

If not, I look there for another rule, for example a security policy that refuses the image.

For now, I raise the quota a little. For the future, every quota gets room for a release. And our pipeline must show this message to the team, so they don't search for an hour.

### Many people say

"I check the logs of the new pod." There is no new pod, so there are no logs. Many engineers know only the way from pod to logs. Here you need the way up: deployment, ReplicaSet, events.

### Follow-up

The team says: quotas only bring trouble, please remove them. Do you?

### Follow-up answer

No. Without a quota, one mistake of a team can fill the cluster for all the others. But the complaint is fair, because we gave them a limit without a warning. So they get a message when they use eighty percent, and they can ask for more with a small pull request. Most requests we accept the same day.

## Tips

- Say which part is shared: machines, network or the control plane. Problems between teams start there.
- Name the way back before you name the upgrade steps.
- Remember the difference between reserved and used. It explains full clusters and high bills.
