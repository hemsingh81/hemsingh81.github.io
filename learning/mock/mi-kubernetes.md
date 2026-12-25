---
title: First steps in Kubernetes
topic: Operations
level: Junior
minutes: 20
interviewer: Kavita
role: Staff engineer
read: k8s-containers, k8s-pod-lifecycle, k8s-networking, k8s-interview-tier1, why-kubernetes
summary: Pods, services, probes, requests and limits, explained simply, and what to do when a new pod does not start.
---

## Intro

Hello, I am Kavita, and I help our teams with Kubernetes. You don't need to know everything today. If you don't know a word, tell me how you would find out, and we go on.

## Q1 · We already have containers. Why does Kubernetes use pods, and who creates the pods in a normal project?

seconds: 60

### Points

- A pod is the smallest unit that Kubernetes runs
- It holds one container, or a few that must stay together
- Containers in one pod share the same network address
- We normally write a Deployment, not single pods
- The Deployment keeps the wanted number of pods running

### Good answer

A pod is the smallest thing that Kubernetes starts and stops. Most pods have one container, our app. Sometimes a second small container helps the first one, for example to send logs. They share one IP address, and they always run on the same machine.

But I don't normally create a pod by hand. If a single pod dies with its machine, nobody brings it back.

I write a Deployment. In it I say, I want three copies of this image. Kubernetes compares what I want with what is running, again and again. If one pod is lost, it starts a new one.

The Deployment also helps with a new version. It starts new pods and stops the old ones step by step, so users can continue to work. For example, I change the image version in the file and apply it, and Kubernetes does the rest.

### Many people say
"A pod is just another word for a container." In many projects it looks like this, because each pod has only one. But one day the list of pods shows "2/2", and this person can't explain it. They also can't say who starts a new pod when a machine dies.

### Follow-up

Would you put the web app and its database in the same pod?

### Follow-up answer

No. They would always start, stop and scale together. If I want three copies of the web app, I would also get three separate databases. The database needs its own life and its own storage. I put things in one pod only when they really can't work apart.

## Q2 · Pods are replaced all the time, and every new pod gets a new address. How does one application find another one?

seconds: 90

### Points

- Uses a Service, which gives a stable name and address
- The Service finds its pods by their labels
- Other apps call it with a DNS name
- Traffic is shared between the pods that are ready
- A wrong label means the Service has no pods behind it

### Good answer

An app should never use the address of a pod. It uses a Service.

A Service is a stable name and a stable address in front of a group of pods. If I create a Service with the name orders, another app in the same namespace can simply call http, orders. Kubernetes has its own DNS and finds the address.

How does the Service know its pods? By labels. My pods have a label, for example app equals orders. The Service has a selector with the same label. When a pod is replaced, the new pod has the same label, so the Service finds it automatically.

The traffic goes only to pods that say they are ready.

One mistake is easy to make. If the label in the Service is written a little differently, the Service exists, but there is no pod behind it, and every call fails. So I check the endpoints of the Service first.

### Many people say
"I look up the address of the pod and write it into the settings." In a first test, this works. After the next release, the address is gone. It can even be worse: later, the same address may belong to a pod of a different application, and our calls go to a stranger.

### Follow-up

How does a user from the internet reach the app?

### Follow-up answer

The normal Service type, ClusterIP, works only inside the cluster. For users outside, we use an Ingress or the newer Gateway API. It is one entry point that looks at the web address and sends the request to the right Service. A Service of type LoadBalancer also works, but then each app needs its own public address.

## Q3 · Kubernetes has three kinds of health checks. Tell me the difference between liveness, readiness and startup probes.

seconds: 90

### Points

- Liveness asks if the container must be restarted
- Readiness asks if the pod can take traffic now
- A failed readiness check does not restart the container
- Startup gives a slow app time to begin
- Liveness should not check the database or other services

### Good answer

They answer three different questions.

Liveness asks, is this container still alive, or is it stuck? If this check fails several times, Kubernetes restarts the container.

Readiness asks, can this pod take requests right now? If it fails, the pod gets no traffic from the Service, but it is not restarted. When the check is good again, the traffic comes back.

Startup is for apps that begin slowly. Until this check succeeds, the other two wait. Without it, a slow app can be killed again and again before it is even ready.

For example, our app loads a big list when it starts, and that needs forty seconds. A startup probe gives it this time.

One important rule: liveness should be very simple. It should not check the database. If the database is slow for one minute, a restart of all our pods does not help. It makes the problem bigger.

### Many people say
"All three check if the app is healthy, so I use the same address for all." It is easy to write, and many projects do it. But the results are very different. One check takes the traffic away for a while, another one restarts the container. A short problem shouldn't always end with a restart.

### Follow-up

What happens if you don't write any probes?

### Follow-up answer

Kubernetes only looks at the process. If the process ends, the container starts again. But a pod gets traffic as soon as its container runs, even if the app is not ready. So users can see errors during every deployment. And an app that is stuck but still running stays there until a person sees it.

## Q4 · You deploy a new version, and the new pod stays in Pending for ten minutes. What do you check, step by step?

seconds: 90

### Points

- Pending mostly means no machine was found for the pod
- Runs kubectl describe and reads the events at the end
- Checks if the pod asks for too much CPU or memory
- Checks node rules and storage that is not ready
- Asks for help with the exact message from the events

### Good answer

Pending normally means that Kubernetes accepted my pod but has not found a machine for it. So the app has not started, and there are no logs to read.

My first command is kubectl describe pod, and I read the events at the end. Kubernetes usually tells the reason there in plain words.

The most common reason is, not enough CPU or memory. Maybe my pod asks for four gigabytes, and no machine has so much free. Then I check if I really need that number. Maybe somebody typed a zero too many. If the number is right, we need another machine, or we wait for the autoscaler to add one.

Other reasons are rules about the machines, for example only GPU machines, or a disk that can't be created.

The old version is still running, because the Deployment waits for the new pod. So users are safe, and I have time. If I can't solve it, I ask a colleague and bring the exact message.

### Many people say
"I read the logs of the pod." With a running app, this is a good first step. Here the logs are empty, because nothing has started. Many people then search in their code for an hour. But the empty log is already a clue: the problem comes before our code.

### Follow-up

Now the status is ImagePullBackOff. Is it the same problem?

### Follow-up answer

No. Now a machine was found, but it can't download the image. I check the image name and the tag, letter by letter. Then I check if the cluster has the right to read from our registry. Describe shows me if the image was not found or if the access was refused.

## Q5 · A container has a CPU limit and a memory limit. The app wants more than both. What happens, and is it the same for CPU and memory?

seconds: 90

### Points

- Says CPU and memory behave differently
- Over the CPU limit, the app is slowed down, not killed
- Over the memory limit, the container is killed and restarted
- Requests are used to choose a machine for the pod
- Limits are the maximum while the pod is running

### Good answer

It is not the same, and many people mix this up.

CPU can be shared in small pieces of time. If my container wants more than its CPU limit, it must wait. The app becomes slower, but it stays alive.

Memory can't be taken back like that. If the container uses more than its memory limit, the system kills it. In the status I see OOMKilled, out of memory, and Kubernetes starts the container again.

There is one more pair of words: request and limit. The request is what I ask for. Kubernetes uses it to choose a machine with enough free space. The limit is the maximum when the pod is running.

For example, my API normally needs two hundred megabytes and sometimes three hundred. I would request about three hundred and put the limit a little higher. I take these numbers from real measurements, not from a feeling.

### Many people say
"The container is killed, because it uses more than allowed." For memory, this is right. But with CPU, there is no kill, no restart and no error message. Somebody who waits for one of these signs doesn't see the real problem: the app is alive, and it is only slow.

### Follow-up

You write only a limit and no request. What will Kubernetes use as the request?

### Follow-up answer

It uses the same number as the limit. So if I write a very high limit just to be safe, the pod also asks for that much, and it reserves a lot of space that it never uses. Then other pods may stay in Pending. So I write both numbers and check them later.

## Tips

- Use the same three commands in every answer: get, describe, logs. It shows you have really done it.
- Say in one sentence what a thing is for, before you say how it works.
- "I don't know, but I would look at the events" is a good answer for a junior.
