---
title: The quota that let one team take everything
kind: yaml
topic: Operations
level: Easy
minutes: 20
read: k8s-security, k8s-pod-lifecycle
summary: Limit what one team can take from a shared cluster, without breaking the pods that ask for nothing.
---

## Story

Three teams share one cluster with 48 CPU cores and 192 GiB of memory. On Monday, the media team started a test with big pods. They took nearly all the memory, and the shop of another team became slow. "But the media team has a quota!" says Ritu. She looks at it: at most 60 pods. It counts pods, not cores and not memory. She adds the missing lines, and one hour later the media team calls. Now no new pod starts at all. Their Deployment says nothing about resources, and the quota refuses such pods. Ritu wants both: a real limit, and pods that still start.

## Your task

Work in the namespace `media`.

1. The team may request at most 16 cores and 64Gi of memory, and its memory limits may add up to at most 96Gi. Give it at least 8 cores and 32Gi.
2. Add a `LimitRange`. It gives values to containers that say nothing.
3. No single container may have more than 4 cores or 16Gi.
4. The Deployment `thumbnails` runs 20 small pods. All of them must start. Don't change this Deployment.

## Starter

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: media
  namespace: media
spec:
  hard:
    pods: "60"
    # Work here: how much may the pods take together?
---
# Work here: a LimitRange is missing.

# Nobody wrote down what these pods need.
apiVersion: apps/v1
kind: Deployment
metadata:
  name: thumbnails
  namespace: media
spec:
  replicas: 20
  selector:
    matchLabels:
      app: thumbnails
  template:
    metadata:
      labels:
        app: thumbnails
    spec:
      containers:
        - name: worker
          image: registry.example.com/thumbnails:1.3.0
```

## Check

```js
const G = 2 ** 30;
const num = (v) => { const m = /^([\d.]+)(m|Ki|Mi|Gi|Ti|k|M|G|T)?$/.exec(String(v)); return m ? Number(m[1]) * ({ m: 1e-3, Ki: 2 ** 10, Mi: 2 ** 20, Gi: G, Ti: 2 ** 40, k: 1e3, M: 1e6, G: 1e9, T: 1e12 }[m[2]] ?? 1) : NaN; };
const mine = (k) => docs.filter((d) => d.kind === k && d.metadata?.namespace === "media");
// Two names for the same thing: cpu is short for requests.cpu
const quota = (name) => Math.min(...mine("ResourceQuota").flatMap((q) => [q.spec?.hard?.[name], q.spec?.hard?.[name.replace("requests.", "")]]).filter((v) => v != null).map(num));
const ranges = () => mine("LimitRange").flatMap((l) => l.spec?.limits || []).filter((l) => l.type === "Container");
// What Kubernetes writes into a container that says nothing
const filled = () => {
  const out = { requests: {}, limits: {} };
  for (const l of ranges()) for (const r of ["cpu", "memory"]) {
    const limit = l.default?.[r] ?? l.max?.[r], request = l.defaultRequest?.[r] ?? limit ?? l.min?.[r];
    if (limit != null) out.limits[r] ??= num(limit);
    if (request != null) out.requests[r] ??= num(request);
  }
  return out;
};
const need = [["requests", "cpu"], ["requests", "memory"], ["limits", "memory"], ["limits", "cpu"]];

test("The team can't take more than its part of the cluster", () => {
  const c = quota("requests.cpu"), m = quota("requests.memory"), l = quota("limits.memory");
  ok(c <= 16, "Nothing keeps the CPU requests of the team at 16 cores or below.");
  ok(m <= 64 * G, "Nothing keeps the memory requests of the team at 64Gi or below.");
  ok(l <= 96 * G, "Nothing keeps the memory limits of the team at 96Gi or below.");
});

test("The team has enough room for its work", () => {
  ok(quota("requests.cpu") >= 8, "The team gets fewer than 8 cores.");
  ok(quota("requests.memory") >= 32 * G && quota("limits.memory") >= 32 * G, "The team gets less than 32Gi of memory.");
});

test("A container that says nothing still gets into the namespace", () => {
  ok(ranges().length > 0, "There is no LimitRange for containers in the namespace media.");
  const f = filled();
  for (const [a, r] of need) if (Number.isFinite(quota(`${a}.${r}`))) ok(f[a][r] > 0, `The quota counts ${a}.${r}, but the new pod has no such value. Kubernetes refuses it.`);
  for (const l of ranges()) for (const r of ["cpu", "memory"]) ok(!(num(l.default?.[r]) > num(l.max?.[r])), `The default limit for ${r} is bigger than the maximum. Kubernetes refuses this LimitRange.`);
  for (const r of ["cpu", "memory"]) ok(!(f.requests[r] > f.limits[r]), `The default request for ${r} is bigger than the default limit. Kubernetes refuses this LimitRange.`);
});

test("All 20 small pods fit into the quota", () => {
  const n = kind("Deployment").spec?.replicas;
  equal(n, 20, "The number of thumbnail pods has changed.");
  equal(kind("Deployment").spec?.template?.spec?.containers?.[0]?.resources, undefined, "The Deployment has changed. Another Deployment without values would still not start.");
  ok(ranges().length > 0, "There is no LimitRange for containers in the namespace media.");
  const f = filled(), show = (r, v) => (r === "cpu" ? `${+v.toFixed(2)} cores` : `${+(v / G).toFixed(1)} GiB`);
  for (const [a, r] of need) if (Number.isFinite(quota(`${a}.${r}`))) ok(n * f[a][r] <= quota(`${a}.${r}`), `20 pods need ${show(r, n * f[a][r])} for ${a}.${r}, and the quota is ${show(r, quota(`${a}.${r}`))}.`);
  ok(!(n > quota("pods")), "The quota allows fewer than 20 pods.");
});

test("One container can't take everything", () => {
  const top = (r) => Math.min(...ranges().map((l) => l.max?.[r]).filter((v) => v != null).map(num));
  ok(top("cpu") <= 4, "One container may have more than 4 cores.");
  ok(top("memory") <= 16 * G, "One container may have more than 16Gi.");
});
```

## Hint 1

A quota counts only what you write down. The names are `requests.cpu`, `requests.memory` and `limits.memory`, in the list `hard`.

## Hint 2

When a quota counts `requests.cpu`, each new pod must say its `requests.cpu`. A `LimitRange` writes the value into the pod if the pod says nothing.

## Hint 3

A LimitRange has `spec.limits`, a list with one item: `type: Container`, `defaultRequest`, `default` and `max`. If you write only `max`, Kubernetes uses it as the default too. Then 20 small pods ask for 20 times 4 cores. So give small defaults: 20 pods × 200m are 4 cores.

## Solution

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: media
  namespace: media
spec:
  hard:                       # for all pods of the team together
    pods: "60"
    requests.cpu: "16"
    requests.memory: 64Gi
    limits.memory: 96Gi
---
apiVersion: v1
kind: LimitRange
metadata:
  name: media
  namespace: media
spec:
  limits:
    - type: Container
      defaultRequest:         # for containers that say nothing
        cpu: 200m
        memory: 256Mi
      default:                # the default limit
        cpu: "1"
        memory: 512Mi
      max:                    # for every single container
        cpu: "4"
        memory: 16Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: thumbnails
  namespace: media
spec:
  replicas: 20
  selector:
    matchLabels:
      app: thumbnails
  template:
    metadata:
      labels:
        app: thumbnails
    spec:
      containers:
        - name: worker
          image: registry.example.com/thumbnails:1.3.0
```

## Why it works

The two objects do different jobs. The quota looks at the sum of all pods in the namespace. The LimitRange looks at one container, and fills in values that are missing.

The fault in the story is hard to find. When you apply such a Deployment, you see no error. The reason is in the events of its ReplicaSet: use `kubectl describe replicaset`.

Both objects work only for new pods. Running pods stay as they are until the next restart. A quota is also not a reservation. It says what the team may take, not what it surely gets. If the quotas of all teams together are bigger than the cluster, the first one wins. And defaults are only a start: measure, and write real values.

## Try next

Remove `defaultRequest` and `default`, keep only `max`, and run. Read the message: how many cores do the 20 pods want now? This is why a LimitRange with only a maximum surprises many teams.
