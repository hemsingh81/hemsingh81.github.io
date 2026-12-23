---
title: Twenty lost requests in every release
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: services-deployments, k8s-pod-lifecycle
summary: Repair an update in which Kubernetes stops the old pods too early and trusts the new pods too soon.
---

## Story

Anjali releases the ticket service three times a week. The new version is good, and the file says "RollingUpdate". But in every release, about twenty customers see "502 Bad Gateway". Kiran, who is on call, compares the times. Some errors come from new pods that are still starting. Other errors come from old pods that have just received the order to stop. The rest of the cluster needs a few seconds to learn that a pod is going away, and it still sends requests there. Also, some customers create a long PDF. This takes up to 25 seconds, and the old pod is killed in the middle.

## Your task

The page `/health/ready` answers with 200 only when a pod can work.

1. During an update, there are always at least 4 pods that are ready.
2. A new pod gets requests only after `/health/ready` on port 8080 gives a good answer.
3. An old pod waits 5 to 20 seconds before it gets the signal to stop. Use a `preStop` hook.
4. After this wait, a running request still has its 25 seconds. But a pod that hangs is killed after at most 120 seconds.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: tickets
spec:
  replicas: 4
  strategy:
    type: RollingUpdate
    rollingUpdate:
      # Work here: how many pods may be missing during an update?
      maxUnavailable: 1
      maxSurge: 0
  selector:
    matchLabels:
      app: tickets
  template:
    metadata:
      labels:
        app: tickets
    spec:
      # After this time, Kubernetes kills the container.
      terminationGracePeriodSeconds: 20
      containers:
        - name: api
          image: registry.example.com/tickets:5.1.0
          ports:
            - name: http
              containerPort: 8080
          # Work here: when is a new pod ready, and how does an old pod stop?
```

## Check

```js
const d = kind("Deployment").spec || {};
const pod = d.template?.spec || {};
const c = pod.containers?.[0] || {};
const n = d.replicas ?? 1;
const roll = d.strategy?.rollingUpdate || {};
// Kubernetes rounds a percentage of maxUnavailable down, and of maxSurge up
const count = (v, round) => (/%$/.exec(String(v)) ? round((n * parseFloat(v)) / 100) : Number(v));
const missing = count(roll.maxUnavailable ?? "25%", Math.floor);
const extra = count(roll.maxSurge ?? "25%", Math.ceil);
// How long does the preStop hook wait? The sleep action, or the program "sleep"
const hook = c.lifecycle?.preStop;
const pause = hook?.sleep ? Number(hook.sleep.seconds) : Number(/\bsleep["',\s]+(\d+)/.exec([].concat(hook?.exec?.command || []).join(" "))?.[1] ?? 0);

test("At least 4 pods are ready at every moment of the update", () => {
  equal(d.strategy?.type ?? "RollingUpdate", "RollingUpdate", "This strategy stops all old pods first.");
  ok(n - missing >= 4, `With ${n} replicas, the update may go down to ${n - missing} ready pods.`);
});

test("The update can move at all", () => {
  ok(missing > 0 || extra > 0, "No pod may be missing and no extra pod is allowed. Kubernetes refuses this Deployment.");
});

test("A new pod gets requests only when it can work", () => {
  const p = c.readinessProbe;
  ok(p, "The container has no readinessProbe, so a pod counts as ready as soon as the process runs.");
  equal(p.httpGet?.path, "/health/ready", "The readiness probe asks the wrong page.");
  ok([8080, "http"].includes(p.httpGet?.port), `The readiness probe asks port ${p.httpGet?.port}, but the container listens on 8080.`);
});

test("An old pod keeps working while the cluster learns that it goes away", () => {
  ok(hook, "The container has no preStop hook. It gets the signal to stop at once, while requests still arrive.");
  ok(pause >= 5 && pause <= 20, `The preStop hook waits ${pause} seconds. It must be 5 to 20.`);
});

test("A PDF that takes 25 seconds is finished before the kill", () => {
  const all = pod.terminationGracePeriodSeconds ?? 30;
  const left = all - pause;
  ok(left >= 25, `Kubernetes kills the container after ${all} seconds, and the preStop hook uses ${pause} of them. Only ${left} are left for the request.`);
  ok(all <= 120, `A pod that hangs would stay for ${all} seconds. This is too long.`);
});
```

## Hint 1

There are two groups of errors. For the new pods, ask: how does Kubernetes know that they can work? For the old pods, ask: who still sends them requests, and for how long?

## Hint 2

With `maxUnavailable: 0`, Kubernetes must start a new pod before it stops an old one. For this it needs room for one more pod. So `maxSurge` can't be 0 too.

## Hint 3

The hook is `lifecycle`, then `preStop`, then `sleep`, then `seconds: 10`. The clock of `terminationGracePeriodSeconds` starts **before** the hook, not after it. Add the two times: 10 + 25, and some reserve.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: tickets
spec:
  replicas: 4
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0       # never fewer than 4 ready pods
      maxSurge: 1             # first one new pod, then stop an old one
  selector:
    matchLabels:
      app: tickets
  template:
    metadata:
      labels:
        app: tickets
    spec:
      # 10 seconds of waiting + 25 for the longest request + 5 reserve
      terminationGracePeriodSeconds: 40
      containers:
        - name: api
          image: registry.example.com/tickets:5.1.0
          ports:
            - name: http
              containerPort: 8080
          readinessProbe:
            httpGet:
              path: /health/ready
              port: http
            periodSeconds: 5
          lifecycle:
            preStop:
              sleep:
                seconds: 10   # the pod still answers during this time
```

## Why it works

When a pod must stop, two things start at the same time. The node stops the container, and the cluster removes the address of the pod from its lists. Nobody waits for the other. The `preStop` hook makes the first one slower, so the second one can finish.

The surprise is the clock. The grace period includes the hook. With 30 seconds and a hook of 10, a request has only 20.

Your code must help too. After the signal SIGTERM, ASP.NET Core takes no new requests and finishes the running ones, but only until its `ShutdownTimeout`. Here it needs at least 25 seconds (default: 30). An old cluster doesn't know the `sleep` action. The older way, `exec` with the program `sleep`, fails in small images without this program.

## Try next

Change `maxUnavailable` to `10%` and run. The check stays green, because Kubernetes rounds this number down to 0. Now think about 20 replicas: how many pods may be missing with the same line?
