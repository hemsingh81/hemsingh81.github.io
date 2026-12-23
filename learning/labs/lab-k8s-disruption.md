---
title: Six copies, and all of them in one place
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-pod-lifecycle, k8s-stateful-storage
summary: Spread the pods over the zones and repair a disruption budget that protects nobody.
---

## Story

The booking service of a cinema has six pods. "Six copies, so we are safe," the team says. On Tuesday night, Manoj updates the nodes. The update empties many nodes together. All six pods stop, and for four minutes nobody can buy a ticket. But there is a disruption budget! On Friday, one zone (a separate data centre of the region) loses its power, and the service is gone again. Each pod had its own node, but all six nodes were in this one zone. Manoj reads the file again. It looks right, and Kubernetes never showed an error.

## Your task

The cluster has nodes in three zones. Each node has the label `topology.kubernetes.io/zone`.

1. Spread the six pods evenly over the zones: a difference of at most 1. This must be a hard rule, not a wish.
2. Repair the disruption budget. It must protect the pods of the booking service.
3. In planned work, at least 4 pods keep running, and at least one pod may always move.
4. Keep 6 replicas and the labels of the pods.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: booking
spec:
  replicas: 6
  selector:
    matchLabels:
      app: booking
  template:
    metadata:
      labels:
        app: booking
        part-of: cinema
    spec:
      # Work here: where may the pods run?
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              app: booking
      containers:
        - name: api
          image: registry.example.com/booking:2.8.0
          ports:
            - containerPort: 8080
---
# Work here: the update of the nodes didn't care about this budget.
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: booking
spec:
  minAvailable: 4
  selector:
    matchLabels:
      app: booking-api
```

## Check

```js
const d = kind("Deployment").spec || {};
const labels = d.template?.metadata?.labels || {};
const n = d.replicas ?? 1;
// Does a selector fit the labels of the booking pods?
const fits = (s) => {
  const one = Object.entries(s?.matchLabels || {}), more = s?.matchExpressions || [];
  if (one.length + more.length === 0) return false;
  return one.every(([k, v]) => labels[k] === v) && more.every((e) =>
    e.operator === "In" ? (e.values || []).includes(labels[e.key]) : e.operator === "Exists" ? e.key in labels : e.operator === "NotIn" ? !(e.values || []).includes(labels[e.key]) : e.operator === "DoesNotExist" ? !(e.key in labels) : false);
};
const zoneRules = () => {
  const all = (d.template?.spec?.topologySpreadConstraints || []).filter((r) => r.topologyKey === "topology.kubernetes.io/zone");
  ok(all.length > 0, "No rule spreads the pods over the zones.");
  return all;
};
const budgets = docs.filter((x) => x.kind === "PodDisruptionBudget");

test("The service still has 6 pods with the same labels", () => {
  equal(n, 6, "The number of replicas is wrong.");
  equal([labels.app, labels["part-of"]], ["booking", "cinema"], "The labels of the pods have changed.");
  equal(d.selector?.matchLabels, { app: "booking" }, "The selector of the Deployment has changed. Kubernetes doesn't allow this for a running Deployment.");
});

test("The rule for the zones counts the booking pods", () => {
  ok(zoneRules().some((r) => fits(r.labelSelector)), "The rule for the zones has a labelSelector that doesn't fit these pods. So it counts nothing.");
});

test("Each zone has two pods, so one lost zone leaves four", () => {
  const good = zoneRules().filter((r) => fits(r.labelSelector));
  ok(good.some((r) => r.whenUnsatisfiable === "DoNotSchedule"), "When a zone is full, Kubernetes may still put the pods into the other zones. The rule is only a wish.");
  ok(good.some((r) => r.maxSkew === 1 && r.whenUnsatisfiable === "DoNotSchedule"), "The difference between two zones may be too big.");
});

test("The budget protects the booking pods", () => {
  ok(budgets.length > 0, "There is no PodDisruptionBudget.");
  equal(budgets.filter((b) => fits(b.spec?.selector)).length, 1, "The number of budgets that fit the labels of these pods is wrong.");
});

test("Planned work leaves at least 4 pods, and can still go on", () => {
  const s = budgets.find((b) => fits(b.spec?.selector))?.spec;
  ok(s, "No budget fits the labels of these pods, so planned work may take all of them.");
  ok((s.minAvailable == null) !== (s.maxUnavailable == null), "Set minAvailable or maxUnavailable, but not both.");
  // Kubernetes rounds both percentages up
  const count = (v) => (/%$/.exec(String(v)) ? Math.ceil((n * parseFloat(v)) / 100) : Number(v));
  const away = s.minAvailable != null ? n - count(s.minAvailable) : count(s.maxUnavailable);
  ok(away <= 2, `Planned work may take ${away} pods at the same time. Then fewer than 4 are left.`);
  ok(away >= 1, "The budget never allows a pod to move, so the update of the nodes stands still.");
});
```

## Hint 1

A selector that fits no pod isn't an error for Kubernetes. It is only a budget for zero pods. Compare the labels in both parts of the file, letter by letter.

## Hint 2

A budget helps only with planned work, such as an update of the nodes. When a zone has no power, nobody asks the budget. For this case, the pods must already be in different zones.

## Hint 3

Add a second item to `topologySpreadConstraints`, with `topologyKey: topology.kubernetes.io/zone`. Look at the word after `whenUnsatisfiable`: `ScheduleAnyway` means "try it", and `DoNotSchedule` means "you must".

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: booking
spec:
  replicas: 6
  selector:
    matchLabels:
      app: booking
  template:
    metadata:
      labels:
        app: booking
        part-of: cinema
    spec:
      topologySpreadConstraints:
        # Must: two pods in each of the three zones
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: booking
        # Wish: different nodes inside a zone
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              app: booking
      containers:
        - name: api
          image: registry.example.com/booking:2.8.0
          ports:
            - containerPort: 8080
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: booking
spec:
  minAvailable: 4
  selector:
    matchLabels:
      app: booking      # the same label as on the pods
```

## Why it works

There are two kinds of trouble, and each needs its own tool. For planned work, Kubernetes asks the budget before it moves a pod. For a sudden fault, nobody asks. Only the places of the pods help then.

Both tools find the pods by labels, and a wrong label gives no error. So test it: `kubectl get pdb` shows how many disruptions are allowed now. If it is 0 on a healthy service, look at the selector and the numbers.

The hard rule has a price. When one zone has no free place, a new pod waits and stays "Pending". For a service where more pods matter more than equal zones, `ScheduleAnyway` can be right. Kubernetes checks the rule only when it places a pod.

## Try next

Change `minAvailable` to `maxUnavailable: 25%` and run. Kubernetes rounds 1.5 pods up to 2. Which form is safer when somebody changes the number of replicas to 20?
