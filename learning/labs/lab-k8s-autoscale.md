---
title: Scale up fast, scale down calmly
kind: yaml
topic: Operations
level: Hard
minutes: 25
read: k8s-autoscaling, sd-scaling
summary: Repair an autoscaler that can't measure, has no sensible limits and removes pods too early.
---

## Story

The search service gets many requests at lunch and few at night. Manoj added a HorizontalPodAutoscaler, which changes the number of pods by itself. It doesn't work. The CPU value shows "unknown", because the pods don't say how much CPU they ask for. So the team put in a number by hand. One day it started 80 pods, and the database refused new connections. After each short quiet moment, it removed most of the pods, and one minute later they were missing. Each deployment also set the number of pods back to 2, in the middle of lunch. Kiran, who is on call, wants a calm system.

## Your task

1. Give the container a CPU request, so that the autoscaler can calculate a percentage. Remove `replicas` from the Deployment, because the autoscaler owns this number.
2. The target is an average CPU use of 50 to 75 percent.
3. Use at least 2 pods, and at most 10. The database has connections for 10 pods.
4. Scale down calmly: look back at least 300 seconds, and remove at most 2 pods (or 25 percent) each minute.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: search
spec:
  replicas: 2
  selector:
    matchLabels:
      app: search
  template:
    metadata:
      labels:
        app: search
    spec:
      containers:
        - name: api
          image: registry.example.com/search:7.3.0
          resources:
            requests:
              memory: 400Mi
            limits:
              memory: 512Mi
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: search
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: search
  minReplicas: 1
  maxReplicas: 100
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 95
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 15
```

## Check

```js
const dep = kind("Deployment");
const hpa = kind("HorizontalPodAutoscaler");
const s = hpa.spec || {};
const cpuOf = (v) => (v == null ? 0 : /m$/.test(String(v)) ? parseFloat(v) : Number(v) * 1000);

test("The autoscaler can measure the CPU use in percent", () => {
  const list = dep.spec?.template?.spec?.containers || [];
  ok(list.length > 0 && list.every((c) => cpuOf(c.resources?.requests?.cpu) > 0), "A container has no CPU request, so the use in percent stays unknown.");
  equal([hpa.apiVersion, s.scaleTargetRef?.kind, s.scaleTargetRef?.name], ["autoscaling/v2", "Deployment", dep.metadata?.name], "The autoscaler doesn't point to your Deployment.");
});

test("A new deployment doesn't set the number of pods back", () => {
  ok(dep.kind === "Deployment" && dep.spec?.replicas === undefined, "The Deployment still has a fixed number of replicas.");
});

test("New pods start before the old ones are full", () => {
  const m = (s.metrics || []).find((x) => x.type === "Resource" && x.resource?.name === "cpu")?.resource?.target;
  const u = m?.type === "Utilization" ? m.averageUtilization : undefined;
  ok(u >= 50 && u <= 75, `The target for the CPU use is ${u ?? "missing"}. It must be 50 to 75 percent.`);
});

test("There are always 2 pods, and never more than the database can serve", () => {
  const min = s.minReplicas ?? 1;
  ok(min >= 2, `At night there can be only ${min} pod. If it stops, nobody can search.`);
  ok(s.maxReplicas <= 10 && s.maxReplicas > min, `The maximum is ${s.maxReplicas}. The database has connections for 10 pods, and the service needs room to grow.`);
});

test("A short quiet moment doesn't remove pods", () => {
  const w = s.behavior?.scaleDown?.stabilizationWindowSeconds ?? 300;
  ok(w >= 300 && w <= 3600, `The autoscaler looks back ${w} seconds before it removes pods. Use at least 300 (Kubernetes allows up to 3600).`);
});

test("Pods leave in small steps", () => {
  const d = s.behavior?.scaleDown || {};
  ok(d.selectPolicy !== "Disabled", "The autoscaler never removes a pod now, so you pay for all of them at night.");
  const calm = (p) => p.value > 0 && (p.type === "Pods" ? p.value / p.periodSeconds <= 2 / 60 : p.type === "Percent" && p.value / p.periodSeconds <= 25 / 60);
  const p = d.policies || [];
  ok(p.length > 0, "Without a policy, Kubernetes may remove all extra pods at once.");
  ok(d.selectPolicy === "Min" ? p.some(calm) : p.every(calm), "A policy allows more than 2 pods or 25 percent in one minute.");
});
```

## Hint 1

"70 percent" of what? The autoscaler compares the real CPU use with the CPU request of the pod. Without a request, it can't calculate.

## Hint 2

In the Deployment, delete the line `replicas` and add `cpu` under `requests`. In the autoscaler, change the minimum, the maximum and the target.

## Hint 3

Under `scaleDown`, set `stabilizationWindowSeconds` to 300. Change the policy to `type: Pods` with `value: 2` and `periodSeconds: 60`.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: search
spec:
  # no replicas here: the autoscaler decides
  selector:
    matchLabels:
      app: search
  template:
    metadata:
      labels:
        app: search
    spec:
      containers:
        - name: api
          image: registry.example.com/search:7.3.0
          resources:
            requests:
              cpu: 250m          # 100 percent for the autoscaler
              memory: 400Mi
            limits:
              memory: 512Mi
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: search
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: search
  minReplicas: 2                 # one can stop, one still answers
  maxReplicas: 10                # the database can't serve more
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 65
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Pods
          value: 2
          periodSeconds: 60
```

## Why it works

The formula: wanted pods = pods now × (use now ÷ target), rounded up. With 4 pods at 90 percent and a target of 65, it wants 6. A new pod needs time to start, so 95 leaves no room.

When it scales down, the autoscaler takes the highest number of the last 5 minutes. So a short quiet moment changes nothing. Scaling up has no such wait, because too few pods hurt users.

The maximum protects what is behind the service. More pods don't help when the database is the slow part. For work from a queue, KEDA can scale by the number of waiting messages. Be careful when you remove `replicas` from a running Deployment: Kubernetes can go to 1 pod for a moment.

## Try next

Change the CPU request from 250m to 500m and use the formula again with the same load. The number of pods changes, but the load is the same. What does this say about a guessed request?
