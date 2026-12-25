---
title: Do we need Kubernetes, and what if it waits?
topic: Operations
level: Senior
minutes: 25
interviewer: Ritu
role: Platform engineer
read: why-kubernetes, why-container-apps
summary: When a cluster is right and when it isn't, pods that wait, and the two levels of scaling that many people mix up.
---

## Intro

Hi, I am Ritu, a platform engineer. I like Kubernetes, and I have also told many teams not to use it. Today we do both: we decide if somebody needs a cluster, and we look at some evenings when a cluster didn't do what people expected.

## Q1 · A hospital group runs a good AKS platform with a team of six. A new project with two small services wants Container Apps instead, "because it is simpler". You decide for the group. Do you allow it?

seconds: 120

### Points

- For two services alone, Container Apps would be the simpler choice
- But the cluster and its team already exist
- A second platform needs its own rules, network, logs and knowledge
- Chooses AKS here and makes the start easy
- Names a need that would justify an exception

### Good answer

In an empty company, I would agree at once. Two small services don't need a cluster.

But this group isn't empty. The cluster is there, and six people look after it. Security has checked it, the logs go to the right place, and the network to the hospital systems is ready. With Container Apps, we'd build all of this a second time, for two services. And at night, the person on call must know two platforms.

So I say no, in a friendly way, and I choose AKS. But I take the complaint seriously. If the project says "too complicated", our platform is maybe hard to use. The team should get a ready template: a repository, a pipeline and a namespace on the first day. They should never have to write a long file.

The price is that the two services depend on the speed of our platform team.

I'd allow an exception for a real need, for example a service that must live apart from everything else.

### Many people say

"For two services, always Container Apps." As a rule for a new company, this is good. But the question had a fact in it: the platform exists and works. Cost is not only what a service needs. It is also what the company already has.

### Follow-up

Now change one thing. The cluster was built by one person, and this person leaves in March. The platform team doesn't exist. What do you decide?

### Follow-up answer

Then I'd put the two services on Container Apps, and I'd look at the cluster too. A cluster that nobody understands is a danger, not a platform. Either the group hires people for it, or we move the old services step by step. New projects should not make this problem bigger.

## Q2 · Twenty pods are in the state "Pending". The autoscaler for pods wants even more. A colleague raises its maximum from forty to eighty. What will happen now, and what would you do?

seconds: 120

### Points

- Nothing improves, only more pods will wait
- Pending means no machine has enough free space
- Pods and machines scale on two separate levels
- Reads the events of one pod for the exact reason
- Adds machines, or repairs requests that are too big

### Good answer

We will get more waiting pods, and nothing else.

There are two levels. The first autoscaler decides how many pods we want. It has done its job. The second level is the machines. A pod in Pending has found no machine with enough free space. So a higher maximum on the first level doesn't touch the problem.

I describe one of the pods and read the events. There I see the reason. It can be CPU, memory, a rule about zones, or a disk that is somewhere else.

If it is CPU or memory, I look at the autoscaler for machines. Is it switched on? Has it reached its own maximum, or a quota of the subscription? This is often the hidden wall.

Then I look at the wishes of the pods. Free space is calculated from what pods ask for, not from what they use. If each pod asks for two CPUs and uses a tenth of one, the machines are "full" and bored. Then smaller requests help more than new machines.

### Many people say

"The cluster needs time, just wait." Sometimes this is true, because a new machine needs some minutes. But then the events say that a machine is on its way. If they don't, we can wait all evening.

### Follow-up

A machine needs about five minutes to start. Each Friday at eight, thousands of users arrive within one minute. The settings are all correct. Is that enough?

### Follow-up answer

No. Correct autoscaling still comes five minutes too late. For a known time, I raise the minimum of pods and machines at half past seven. For surprises, I keep some spare room with pods of low priority. They do nothing, and they leave when real pods need the place. That costs money, so I ask how much waiting the business accepts.

## Q3 · Our workers take messages from a queue. They scale on CPU, with a target of sixty percent. Ten thousand messages are waiting, and the autoscaler removes workers. Is it broken, or did we choose the wrong tool?

seconds: 120

### Points

- The autoscaler does exactly what we told it
- The workers wait for a database, so their CPU is low
- CPU is the wrong signal for work in a queue
- Chooses KEDA, which reads the length of the queue
- Sets a maximum that the database can carry

### Good answer

It isn't broken. We asked the wrong question.

The autoscaler looks at the CPU. Our workers spend most of the time waiting, for a database or another service. So their CPU is maybe at fifteen percent. For the autoscaler, this looks like "too many workers", and it removes some. It doesn't know that a queue exists.

I use KEDA for this. It is an add-on that scales by events. It reads the queue and calculates: ten thousand messages, one worker should have a hundred, so we need a hundred workers. When the queue is empty, it can go down to zero. The CPU rule can't do that.

But a hundred workers may be too many for the database. So I set a maximum. Say the database is fine with thirty workers. Then the queue gets shorter a bit slower, and everything stays healthy.

In Container Apps, KEDA is already inside. If queue workers are all that this team has, I'd ask if they need a cluster at all.

### Many people say

"I set the target to twenty percent, then it starts more workers." It helps today, by chance. Tomorrow the database is slower, the CPU falls to ten percent, and the workers are removed again. The number has nothing to do with the waiting messages.

### Follow-up

Now it is a web service that calculates routes. Each request uses the CPU fully for half a second. KEDA or the normal autoscaler?

### Follow-up answer

Here the normal autoscaler on CPU is right. The CPU shows exactly how much work there is, and no queue exists. I keep the target at sixty or seventy percent, so that new pods have time to start. And I check that each pod has a CPU request, because the percentage is measured against it. KEDA would be one more part without a gain.

## Q4 · For the evening of a big lottery we need three hundred pods. A developer divides by the size of our machines and orders exactly nineteen. Why will the evening go wrong?

seconds: 150

### Points

- A machine never gives all of its CPU to our pods
- Pods don't fill the machines without gaps
- Calculates again with the space that is really free
- One zone may fail, so the others must carry everything
- Checks the quota and starts the machines before the evening

### Good answer

Let me say a pod asks for half a CPU, and a machine has eight. Then three hundred pods need one hundred and fifty CPUs, and that is nearly nineteen machines. The division is right, but the world isn't.

First, a machine keeps a part for itself: the operating system, the agent of Kubernetes, logs, monitoring. Perhaps seven CPUs are free for us. So fourteen pods fit on one machine, and I need twenty-two.

Second, something will break. I spread the machines over three zones. If one zone is lost, the other two must carry all three hundred pods. So each zone needs eleven machines. That makes thirty-three.

Now somebody from finance looks at me. Then I ask: what does one hour without the lottery cost? If it is little, twenty-two are fine, and we accept the risk in writing.

I also order early. The quota must allow it, and the machines should run before the evening starts. After the lottery, they go away on the same night.

### Many people say

"The cluster autoscaler adds what is missing." It tries. But on this evening, minutes count, the quota can be too small, and the region may have few free machines. For an evening that is in the calendar, I don't want to depend on luck.

### Follow-up

The lottery happens once a year. In all other weeks, five pods are enough. Is AKS still the right home for this application?

### Follow-up answer

If this is the only application, I'd look at Container Apps first. It can run hundreds of copies for one evening, and nobody looks after a cluster in the other fifty-one weeks. I must check the quota for CPUs early, and test the full load. If the company has a cluster for other systems anyway, then the lottery is only a guest there.

## Q5 · A team runs three pods, "so a broken machine can't hurt us". Last night one machine died, and the service was gone for six minutes. Nobody had changed anything. How is that possible?

seconds: 120

### Points

- All three pods were on the same machine
- Nothing forces Kubernetes to spread them strictly
- Pods on a dead machine are replaced only after minutes
- Adds rules to spread pods over machines and zones
- Tests it by emptying one machine at midday

### Good answer

I think all three pods were on the machine that died. Three copies in one house don't help when the house burns.

Many people believe that Kubernetes always spreads the copies. It tries to, but this is only a wish and not a promise. After an upgrade or on a full evening, all of them can land on one machine.

The six minutes fit too. Kubernetes needs almost a minute until it believes that a machine is gone. Then, by default, it waits five more minutes before it starts the pods somewhere else.

My repair has three parts. A spread rule says: put the copies on different machines and different zones. A disruption budget makes sure that an upgrade never takes too many at once. And enough free room lets a new pod start at once.

Then I test it. At midday, when everybody is awake, I empty one machine and look at the error rate. If users feel it, we aren't finished.

### Many people say

"We need five pods and not three." Five pods can also sit on one machine. The number of copies says nothing about safety, if they share the same risk. Ask first where they are, then how many they are.

### Follow-up

The team is annoyed: "On Container Apps, this would not have happened to us." Are they right?

### Follow-up answer

Partly. There, the platform replaces lost copies, and nobody thinks about machines. But protection against a failed zone must be switched on when the environment is created, and I need at least two copies. A team that doesn't set this can also have a bad night. So we have fewer rules to know, but not zero.

## Tips

- Say first which level you talk about: pods or machines.
- Do the calculation aloud, and then take a zone away.
- Be fair to both sides. "The team already has a cluster" is a strong fact.
