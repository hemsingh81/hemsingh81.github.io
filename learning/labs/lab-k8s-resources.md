---
title: Enough memory, enough copies
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-pod-lifecycle, k8s-control-plane, k8s-autoscaling
summary: Set requests, limits, replicas and a disruption budget from measured numbers.
---

## Story

The checkout service runs in one pod. At busy times, Kubernetes stops the container with the reason "OOMKilled": it used more memory than its limit. For one minute nobody can pay. Last night there was a second surprise. Manoj wanted to update the nodes of the cluster, and the update stood still for hours. A disruption budget said "one pod must always run", and there was only one pod, so Kubernetes was never allowed to move it. Manoj measured the service for a week. At the busiest time, one pod uses 380 MiB of memory and 0.2 CPU cores. Now he sets the numbers again.

## Your task

1. Set the memory request to at least the measured 380 MiB, and the memory limit between 450Mi and 1Gi.
2. Set a CPU request between 200m and 1 core. (`1000m` is one core.)
3. Run 3 to 6 replicas.
4. Change the disruption budget: at least 2 pods always run, and Kubernetes may still move at least one pod. It must select the checkout pods.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout
spec:
  replicas: 1
  selector:
    matchLabels:
      app: checkout
  template:
    metadata:
      labels:
        app: checkout
    spec:
      containers:
        - name: api
          image: registry.example.com/checkout:3.2.0
          resources:
            # The numbers were a guess. No CPU request at all.
            requests:
              memory: 64Mi
            limits:
              memory: 256Mi
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: checkout
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app: checkout
```

## Check

```js
const dep = kind("Deployment").spec || {};
const pdb = kind("PodDisruptionBudget").spec || {};
const res = dep.template?.spec?.containers?.[0]?.resources || {};
const replicas = dep.replicas ?? 1;
const mib = (v) => {
  const m = /^([\d.]+)(Ki|Mi|Gi|k|M|G)?$/.exec(String(v ?? ""));
  if (!m) return NaN;
  return m[1] * { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, k: 1e3, M: 1e6, G: 1e9 }[m[2]] / 1024 ** 2 || m[1] / 1024 ** 2;
};
const cpu = (v) => (v == null ? NaN : /m$/.test(String(v)) ? parseFloat(v) : Number(v) * 1000);
const count = (v) => (/%$/.test(String(v)) ? Math.ceil((parseFloat(v) / 100) * replicas) : Number(v));
const mustRun = pdb.minAvailable != null ? count(pdb.minAvailable) : pdb.maxUnavailable != null ? replicas - count(pdb.maxUnavailable) : NaN;

test("The node keeps enough memory for the busiest time", () => {
  const r = mib(res.requests?.memory);
  ok(r >= 380, `The memory request is ${res.requests?.memory ?? "missing"}, but a pod uses 380 MiB.`);
});

test("The memory limit has some reserve, but isn't endless", () => {
  const l = mib(res.limits?.memory);
  ok(l >= 450 && l <= 1024, `The memory limit is ${res.limits?.memory ?? "missing"}. It must be from 450Mi to 1Gi.`);
  ok(l >= mib(res.requests?.memory), "The limit is lower than the request, and Kubernetes refuses this.");
});

test("The pod asks for the CPU that it needs", () => {
  const c = cpu(res.requests?.cpu);
  ok(c >= 200 && c <= 1000, `The CPU request is ${res.requests?.cpu ?? "missing"}. It must be from 200m to 1 core.`);
  if (res.limits?.cpu != null) ok(cpu(res.limits.cpu) >= c, "The CPU limit is lower than the CPU request.");
});

test("One lost pod doesn't stop the checkout", () => {
  ok(replicas >= 3 && replicas <= 6, `There are ${replicas} replicas. Use 3 to 6.`);
});

test("At least two pods always run during an update of the nodes", () => {
  ok(mustRun >= 2, `The budget keeps only ${mustRun} of ${replicas} pods running.`);
});

test("Kubernetes may move a pod of the checkout", () => {
  ok(replicas - mustRun >= 1, "The budget doesn't allow Kubernetes to move even one pod, so an update of the nodes stands still.");
  const want = Object.entries(pdb.selector?.matchLabels || {});
  const have = dep.template?.metadata?.labels || {};
  ok(want.length > 0 && want.every(([k, v]) => have[k] === v), "The budget doesn't select the checkout pods.");
});
```

## Hint 1

A request is what the node keeps free for the pod. A limit is the most that the container may use. Start from the measured numbers, not from a guess.

## Hint 2

For memory, take a request a little above 380Mi and a limit with some more room. Then write `cpu` under `requests`, next to `memory`.

## Hint 3

With 3 replicas, `minAvailable: 2` leaves exactly one pod that Kubernetes may move. You can also write `maxUnavailable: 1` in place of `minAvailable`, but not both.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout
spec:
  replicas: 3
  selector:
    matchLabels:
      app: checkout
  template:
    metadata:
      labels:
        app: checkout
    spec:
      containers:
        - name: api
          image: registry.example.com/checkout:3.2.0
          resources:
            requests:            # kept free on the node
              cpu: 250m
              memory: 400Mi      # measured: 380 MiB
            limits:
              memory: 512Mi      # above this, the container is stopped
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: checkout
spec:
  maxUnavailable: 1              # with 3 pods, 2 always run
  selector:
    matchLabels:
      app: checkout
```

## Why it works

The scheduler looks only at the requests when it chooses a node. If the request is too low, too many pods come to one node, and memory gets short. A container above its memory limit is stopped at once. CPU is different: above a CPU limit, the container only gets slower. So many teams set a CPU request and no CPU limit for web services.

The disruption budget is for planned work, such as an update of the nodes. It doesn't help when a node breaks. `maxUnavailable: 1` is a safe choice, because it still works when somebody changes the number of replicas. .NET reads the memory limit of the container and sizes its garbage collector to fit. Measure again after each big release.

## Try next

Set `minAvailable: 3` with 3 replicas and run. Then use `topologySpreadConstraints` to put the pods on different nodes: three pods on one node are still lost together.
